import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { asyncRoute, fail, requiredString } from '../lib/http.js';
import { createLoginLimiter, loginLimiter } from '../lib/loginLimiter.js';
import { mailer } from '../lib/mailer.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const RESET_TTL_MINUTES = 30;
// Mỗi IP + email chỉ được xin 3 link trong 15 phút, tránh bị dùng để spam hộp thư người khác.
const forgotLimiter = createLoginLimiter({ maxFailures: 3 });
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const publicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  timeZone: user.timeZone,
});
const tokenFor = (user) =>
  jwt.sign({ ver: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: '24h',
  });
const validNewPassword = (value, field = 'password') => {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128)
    fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [
      { field, message: 'Mật khẩu phải có từ 8 đến 128 ký tự.' },
    ]);
  return value;
};
const escapeHtml = (value) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );
const validTimeZone = (value) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
};

router.post(
  '/register',
  asyncRoute(async (req, res) => {
    const name = requiredString(req.body.name, 'name', 100);
    const email = requiredString(req.body.email, 'email', 254).toLowerCase();
    const password = req.body.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [
        { field: 'email', message: 'Email không hợp lệ.' },
      ]);
    validNewPassword(password);
    const timeZone = req.body.timeZone ?? 'Asia/Ho_Chi_Minh';
    if (!validTimeZone(timeZone))
      fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [
        { field: 'timeZone', message: 'Mã IANA không hợp lệ.' },
      ]);
    const user = await User.create({
      name,
      email,
      timeZone,
      passwordHash: await bcrypt.hash(password, 12),
    });
    res.status(201).json({ data: { user: publicUser(user) } });
  })
);

router.post(
  '/login',
  asyncRoute(async (req, res) => {
    const email = requiredString(req.body.email, 'email', 254).toLowerCase();
    if (typeof req.body.password !== 'string')
      fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [
        { field: 'password', message: 'Mật khẩu là bắt buộc.' },
      ]);
    const limitKey = `${req.ip}|${email}`;
    const retryAfter = loginLimiter.retryAfterSeconds(limitKey);
    if (retryAfter) {
      res.set('Retry-After', String(retryAfter));
      fail(
        429,
        'TOO_MANY_ATTEMPTS',
        `Bạn đã nhập sai quá nhiều lần. Thử lại sau ${Math.ceil(retryAfter / 60)} phút.`
      );
    }
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
      loginLimiter.recordFailure(limitKey);
      fail(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
    }
    loginLimiter.reset(limitKey);
    res.json({ data: { user: publicUser(user), token: tokenFor(user) } });
  })
);

// Thu hồi mọi token đang có của tài khoản này (đăng xuất trên mọi thiết bị).
router.post(
  '/logout',
  requireAuth,
  asyncRoute(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    res.status(204).end();
  })
);

// Luôn trả cùng một câu trả lời để không lộ email nào đã đăng ký.
router.post(
  '/forgot-password',
  asyncRoute(async (req, res) => {
    const email = requiredString(req.body.email, 'email', 254).toLowerCase();
    const limitKey = `${req.ip}|${email}`;
    const retryAfter = forgotLimiter.retryAfterSeconds(limitKey);
    if (retryAfter) {
      res.set('Retry-After', String(retryAfter));
      fail(
        429,
        'TOO_MANY_ATTEMPTS',
        `Bạn đã yêu cầu quá nhiều lần. Thử lại sau ${Math.ceil(retryAfter / 60)} phút.`
      );
    }
    forgotLimiter.recordFailure(limitKey);
    const user = await User.findOne({ email });
    if (user) {
      const token = randomBytes(32).toString('hex');
      user.resetPasswordHash = sha256(token);
      user.resetPasswordExpires = new Date(Date.now() + RESET_TTL_MINUTES * 60 * 1000);
      await user.save();
      const appUrl = (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
      const link = `${appUrl}/reset-password?token=${token}`;
      // Không chờ gửi xong: thời gian phản hồi giống nhau dù email có tồn tại hay không.
      mailer
        .send({
          to: user.email,
          subject: 'Đặt lại mật khẩu StudyPTIT',
          text: `Chào ${user.name},\n\nBấm vào link sau để đặt mật khẩu mới (hết hạn sau ${RESET_TTL_MINUTES} phút):\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
          html: `<p>Chào ${escapeHtml(user.name)},</p><p>Bấm vào link sau để đặt mật khẩu mới (hết hạn sau ${RESET_TTL_MINUTES} phút):</p><p><a href="${link}">Đặt lại mật khẩu</a></p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
        })
        .catch((err) => console.error('[mail] Gửi email đặt lại mật khẩu thất bại:', err.message));
    }
    res.json({
      data: { message: 'Nếu email đã đăng ký, bạn sẽ nhận được link đặt lại mật khẩu.' },
    });
  })
);

router.post(
  '/reset-password',
  asyncRoute(async (req, res) => {
    const token = req.body.token;
    validNewPassword(req.body.password);
    const user =
      typeof token === 'string' && token
        ? await User.findOne({
            resetPasswordHash: sha256(token),
            resetPasswordExpires: { $gt: new Date() },
          })
        : null;
    if (!user)
      fail(
        400,
        'INVALID_RESET_TOKEN',
        'Link đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Hãy yêu cầu link mới.'
      );
    user.passwordHash = await bcrypt.hash(req.body.password, 12);
    user.tokenVersion += 1;
    user.resetPasswordHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();
    res.status(204).end();
  })
);

router.patch(
  '/password',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== 'string' || !currentPassword)
      fail(400, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không hợp lệ.', [
        { field: 'currentPassword', message: 'Mật khẩu hiện tại là bắt buộc.' },
      ]);
    validNewPassword(newPassword, 'newPassword');
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!(await bcrypt.compare(currentPassword, user.passwordHash)))
      fail(400, 'INVALID_CURRENT_PASSWORD', 'Mật khẩu hiện tại không đúng.', [
        { field: 'currentPassword', message: 'Mật khẩu hiện tại không đúng.' },
      ]);
    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.tokenVersion += 1;
    await user.save();
    // Token cũ (kể cả trên máy khác) hết hiệu lực; trả token mới để phiên hiện tại tiếp tục.
    res.json({ data: { user: publicUser(user), token: tokenFor(user) } });
  })
);

router.get('/me', requireAuth, (req, res) => res.json({ data: { user: publicUser(req.user) } }));

router.patch(
  '/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    const allowed = ['name', 'timeZone'];
    if (
      !Object.keys(req.body).length ||
      Object.keys(req.body).some((key) => !allowed.includes(key))
    )
      fail(400, 'VALIDATION_ERROR', 'Chỉ được cập nhật name và timeZone.');
    if (req.body.name !== undefined) req.user.name = requiredString(req.body.name, 'name', 100);
    if (req.body.timeZone !== undefined) {
      if (!validTimeZone(req.body.timeZone))
        fail(400, 'VALIDATION_ERROR', 'Mã IANA không hợp lệ.', [
          { field: 'timeZone', message: 'Mã IANA không hợp lệ.' },
        ]);
      req.user.timeZone = req.body.timeZone;
    }
    await req.user.save();
    res.json({ data: { user: publicUser(req.user) } });
  })
);

export default router;
