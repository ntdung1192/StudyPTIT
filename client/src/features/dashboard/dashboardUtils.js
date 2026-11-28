/** Backend giới hạn mỗi danh sách trong `/dashboard/summary` tối đa 10 phần tử. */
export const SUMMARY_LIST_LIMIT = 10;

export const TASK_STATUS_LABELS = {
  TODO: 'Cần làm',
  IN_PROGRESS: 'Đang làm',
  DONE: 'Hoàn thành',
};

export function taskStatusLabel(status) {
  return TASK_STATUS_LABELS[status] ?? status;
}

/** Đếm phần tử; thêm dấu `+` khi danh sách đã chạm giới hạn của backend (có thể còn nhiều hơn). */
export function cappedCount(items, limit = SUMMARY_LIST_LIMIT) {
  const count = Array.isArray(items) ? items.length : 0;
  return count >= limit ? `${count}+` : String(count);
}

export function activeGoals(goals) {
  return (Array.isArray(goals) ? goals : []).filter((goal) => goal.status !== 'COMPLETED');
}

/** Tiến độ mục tiêu ép về số nguyên 0–100. */
export function goalProgress(goal) {
  const value = Number(goal?.progress);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}
