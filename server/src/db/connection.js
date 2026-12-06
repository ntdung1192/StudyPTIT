import mongoose from 'mongoose';

export async function connectDatabase() {
  const { MONGODB_URI } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is not set. Create server/.env from server/.env.example.');
  }

  // Giữ sẵn kết nối tới Atlas: mỗi kết nối mới mất ~300ms bắt tay TLS, nên các truy vấn song song bị chậm nếu pool phải mở thêm.
  await mongoose.connect(MONGODB_URI, { minPoolSize: 20 });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
