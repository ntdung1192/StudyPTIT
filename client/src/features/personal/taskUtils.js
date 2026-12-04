export { isOverdue } from '../groups/groupUtils.js';

export const TASK_STATUS_LABELS = {
  TODO: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang thực hiện',
  DONE: 'Hoàn thành',
};

/** "2026-11-20" -> ISO của 23:59:59 ngày đó theo giờ máy, để hạn tính hết cả ngày. */
export function endOfDayIso(dateKey) {
  return new Date(`${dateKey}T23:59:59.999`).toISOString();
}

/** ISO -> "YYYY-MM-DD" theo giờ máy (giá trị cho ô input type="date"). */
export function toDateKey(iso) {
  const date = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
