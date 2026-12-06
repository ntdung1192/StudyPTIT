import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { asyncRoute, fail } from '../lib/http.js';

export const requireAuth = asyncRoute(async (req, res, next) => {
  // Các router cùng gắn ở /api/v1 đều chạy requireAuth; chỉ tra cứu User một lần mỗi request.
  if (req.user) return next();
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) fail(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập.');
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    fail(401, 'UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  }
  const user = await User.findById(payload.sub);
  if (!user) fail(401, 'UNAUTHENTICATED', 'Tài khoản không còn tồn tại.');
  // Token phát trước lần đăng xuất hoặc đổi mật khẩu gần nhất thì không còn dùng được.
  if ((payload.ver ?? 0) !== (user.tokenVersion ?? 0))
    fail(401, 'UNAUTHENTICATED', 'Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.');
  req.user = user;
  next();
});

export function requireJwtSecret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
    throw new Error('JWT_SECRET must contain at least 32 characters.');
}
