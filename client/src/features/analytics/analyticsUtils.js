import { WEEKDAYS, isoWeekday } from '../schedule/scheduleUtils.js';

export const ANALYTICS_RANGES = [
  { days: 7, label: '7 ngày' },
  { days: 14, label: '14 ngày' },
  { days: 30, label: '30 ngày' },
];

export function percentage(part, total) {
  const num = Number(part);
  const den = Number(total);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((num / den) * 100)));
}

/** Hiển thị ngắn gọn thời lượng học cho thẻ KPI và nhãn biểu đồ. */
export function formatShortDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total === 0) return '0 phút';
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest} phút`;
  return rest ? `${hours}g ${rest}p` : `${hours} giờ`;
}

/** `'2026-11-28'` -> `'28/11'` */
export function shortDateLabel(dateKey) {
  if (typeof dateKey !== 'string') return '';
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}`;
}

/** Chuẩn bị dữ liệu cột cho biểu đồ thời gian học theo ngày. */
export function buildDailyChartBars(daily = []) {
  const list = Array.isArray(daily) ? daily : [];
  const maxMinutes = list.reduce((max, item) => Math.max(max, Number(item.minutes) || 0), 0);

  return list.map((item, index) => {
    const minutes = Math.max(0, Math.round(Number(item.minutes) || 0));
    const sessions = Math.max(0, Math.round(Number(item.sessions) || 0));
    const weekday = WEEKDAYS[isoWeekday(item.dateKey) - 1]?.short ?? '';
    const rawPercent = maxMinutes > 0 ? Math.round((minutes / maxMinutes) * 100) : 0;
    const heightPercent = minutes > 0 ? Math.max(6, rawPercent) : 0;

    return {
      dateKey: item.dateKey,
      minutes,
      sessions,
      shortDate: shortDateLabel(item.dateKey),
      weekday,
      heightPercent,
      isPeak: maxMinutes > 0 && minutes === maxMinutes,
      showLabel: shouldShowBarLabel(index, list.length),
    };
  });
}

export function shouldShowBarLabel(index, total) {
  if (total <= 7) return true;
  if (index === 0 || index === total - 1) return true;
  if (total <= 14) return index % 2 === 0;
  return index % 5 === 0;
}
