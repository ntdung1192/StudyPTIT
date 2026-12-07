import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    timeZone: { type: String, required: true, default: 'Asia/Ho_Chi_Minh' },
    passwordHash: { type: String, required: true, select: false },
    // Tăng lên khi đăng xuất hoặc đổi mật khẩu: mọi token cũ mang số cũ sẽ bị từ chối.
    tokenVersion: { type: Number, required: true, default: 0, min: 0 },
    // Quên mật khẩu: chỉ lưu SHA-256 của mã trong link gửi qua email, kèm hạn dùng.
    resetPasswordHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
    // Chỉ dùng làm khóa ghi trong transaction để các request tạo lịch của cùng người chạy lần lượt.
    scheduleLock: { type: Number, default: 0, select: false },
  },
  { timestamps: true, collection: 'users' }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
