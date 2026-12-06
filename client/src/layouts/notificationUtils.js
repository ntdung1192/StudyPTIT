import {
  DEFAULT_TIME_ZONE,
  dateKeyOf,
  diffDays,
  formatDateKey,
} from '../features/schedule/scheduleUtils.js';

export const NOTIFICATION_WINDOW_DAYS = 7;

/** Chuẩn hóa danh sách lời mời và công việc cần chú ý cho hộp thông báo trên topbar. */
export function buildNotificationFeed({
  invitations = [],
  tasks = [],
  now = new Date(),
  windowDays = NOTIFICATION_WINDOW_DAYS,
}) {
  const nowMs = new Date(now).valueOf();
  const limitMs = nowMs + windowDays * 86400000;

  const sortedInvitations = [...(Array.isArray(invitations) ? invitations : [])].sort(
    (a, b) => new Date(b.createdAt).valueOf() - new Date(a.createdAt).valueOf()
  );

  const uniqueOpenTasks = new Map();
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (!task || !task.id || task.status === 'DONE' || !task.dueAt) continue;
    uniqueOpenTasks.set(task.id, task);
  }

  const overdueTasks = [];
  const upcomingTasks = [];

  for (const task of uniqueOpenTasks.values()) {
    const dueMs = new Date(task.dueAt).valueOf();
    if (!Number.isFinite(dueMs)) continue;
    if (dueMs < nowMs) overdueTasks.push(task);
    else if (dueMs <= limitMs) upcomingTasks.push(task);
  }

  overdueTasks.sort((a, b) => new Date(a.dueAt).valueOf() - new Date(b.dueAt).valueOf());
  upcomingTasks.sort((a, b) => new Date(a.dueAt).valueOf() - new Date(b.dueAt).valueOf());

  const totalCount = sortedInvitations.length + overdueTasks.length + upcomingTasks.length;

  return {
    invitations: sortedInvitations,
    overdueTasks,
    upcomingTasks,
    totalCount,
  };
}

/** Chuỗi mô tả ngắn khoảng cách đến hạn / quá hạn theo ngày địa phương. */
export function formatDueBadge(dueAt, now = new Date(), timeZone = DEFAULT_TIME_ZONE) {
  const dueDate = new Date(dueAt);
  const nowDate = new Date(now);
  if (Number.isNaN(dueDate.valueOf())) return '';

  const todayKey = dateKeyOf(nowDate, timeZone);
  const dueKey = dateKeyOf(dueDate, timeZone);
  const deltaDays = diffDays(todayKey, dueKey);

  if (dueDate.valueOf() < nowDate.valueOf()) {
    if (deltaDays >= 0) return 'Quá hạn hôm nay';
    return `Quá hạn ${Math.abs(deltaDays)} ngày`;
  }
  if (deltaDays <= 0) return 'Đến hạn hôm nay';
  if (deltaDays === 1) return 'Đến hạn ngày mai';
  return `Còn ${deltaDays} ngày (${formatDateKey(dueKey)})`;
}

export function formatBadgeCount(count) {
  const value = Math.max(0, Math.floor(Number(count) || 0));
  if (value === 0) return '';
  return value > 99 ? '99+' : String(value);
}
