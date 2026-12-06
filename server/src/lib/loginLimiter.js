export const MAX_FAILED_LOGINS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// Đếm số lần đăng nhập sai theo cặp IP + email, giữ trong bộ nhớ của tiến trình.
// shortcut: bộ đếm mất khi khởi động lại và không chia sẻ giữa nhiều máy chủ; khi chạy nhiều instance thì chuyển sang Redis hoặc MongoDB.
export function createLoginLimiter({
  maxFailures = MAX_FAILED_LOGINS,
  windowMs = LOGIN_WINDOW_MS,
  now = () => Date.now(),
} = {}) {
  const failures = new Map();

  const current = (key) => {
    const entry = failures.get(key);
    if (entry && now() - entry.firstAt >= windowMs) {
      failures.delete(key);
      return null;
    }
    return entry ?? null;
  };

  return {
    // Số giây còn bị khóa, 0 nếu được phép thử.
    retryAfterSeconds(key) {
      const entry = current(key);
      if (!entry || entry.count < maxFailures) return 0;
      return Math.ceil((entry.firstAt + windowMs - now()) / 1000);
    },
    recordFailure(key) {
      const entry = current(key);
      if (entry) entry.count += 1;
      else failures.set(key, { count: 1, firstAt: now() });
      // Dọn bớt khóa cũ để Map không phình mãi.
      if (failures.size > 10000) for (const k of failures.keys()) current(k);
    },
    reset(key) {
      failures.delete(key);
    },
  };
}

export const loginLimiter = createLoginLimiter();
