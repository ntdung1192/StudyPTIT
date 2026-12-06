import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { asyncRoute, fail, requiredString } from '../lib/http.js';
import { loginLimiter } from '../lib/loginLimiter.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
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
