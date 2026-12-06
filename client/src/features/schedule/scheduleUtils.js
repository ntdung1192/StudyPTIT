/**
 * Tiện ích ngày giờ cho Lịch học / Khung giờ rảnh / Smart Planner / Dashboard.
 *
 * Quy ước (khớp backend `server/src/services/planner.js`):
 * - API lưu và trả thời điểm dưới dạng ISO 8601 UTC.
 * - "Ngày địa phương" là chuỗi `YYYY-MM-DD` theo múi giờ IANA của tài khoản (`user.timeZone`),
 *   không theo múi giờ của trình duyệt, để tuần/ngày hiển thị luôn khớp với Smart Planner.
 * - Khung giờ rảnh dùng thứ ISO (1 = Thứ Hai … 7 = Chủ Nhật) và số phút trong ngày (0–1440).
 */

export const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const MAX_PLANNER_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const INPUT_DATE_TIME_REGEX = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;
const TIME_REGEX = /^(\d{2}):(\d{2})$/;

export const WEEKDAYS = [
  { value: 1, label: 'Thứ Hai', short: 'T2' },
  { value: 2, label: 'Thứ Ba', short: 'T3' },
  { value: 3, label: 'Thứ Tư', short: 'T4' },
  { value: 4, label: 'Thứ Năm', short: 'T5' },
  { value: 5, label: 'Thứ Sáu', short: 'T6' },
  { value: 6, label: 'Thứ Bảy', short: 'T7' },
  { value: 7, label: 'Chủ Nhật', short: 'CN' },
];

export const PLANNER_REASON_LABELS = {
  OVERDUE: 'Đã quá hạn',
  NO_SLOT_BEFORE_DUE_DATE: 'Không có khung giờ rảnh đủ dài trước hạn',
};

const pad = (value) => String(value).padStart(2, '0');

/* ------------------------------------------------------------------ */
/* Múi giờ                                                             */
/* ------------------------------------------------------------------ */

const formatters = new Map();

function partsFormatter(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Các thành phần ngày giờ của một thời điểm theo múi giờ `timeZone`. */
export function zonedParts(dateLike, timeZone = DEFAULT_TIME_ZONE) {
  const parts = partsFormatter(timeZone).formatToParts(new Date(dateLike));
  return Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
}

/** Ngày địa phương `YYYY-MM-DD` của một thời điểm theo múi giờ `timeZone`. */
export function dateKeyOf(dateLike, timeZone = DEFAULT_TIME_ZONE) {
  const { year, month, day } = zonedParts(dateLike, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Số phút kể từ 00:00 địa phương của thời điểm đó (0–1439). */
export function minuteOfDay(dateLike, timeZone = DEFAULT_TIME_ZONE) {
  const { hour, minute } = zonedParts(dateLike, timeZone);
  return hour * 60 + minute;
}

/**
 * Đổi (ngày địa phương, phút trong ngày) sang thời điểm UTC.
 * Cùng thuật toán với `localToUtc` ở backend để hai bên không lệch nhau.
 * `minute` có thể bằng 1440 (24:00 = 00:00 ngày kế tiếp).
 */
export function localToUtc(dateKey, minute, timeZone = DEFAULT_TIME_ZONE) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day, Math.floor(minute / 60), minute % 60);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const p = zonedParts(guess, timeZone);
    const represented = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const delta = target - represented;
    if (!delta) break;
    guess += delta;
  }
  return new Date(guess);
}

/* ------------------------------------------------------------------ */
/* Phép tính lịch (thuần theo ngày, không phụ thuộc múi giờ)           */
/* ------------------------------------------------------------------ */

function keyToUtcMs(dateKey) {
  const match = DATE_KEY_REGEX.exec(dateKey);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function utcMsToKey(ms) {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isValidDateKey(value) {
  const match = typeof value === 'string' ? DATE_KEY_REGEX.exec(value) : null;
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === day
  );
}

export function addDays(dateKey, amount) {
  return utcMsToKey(keyToUtcMs(dateKey) + amount * DAY_MS);
}

/** Số ngày từ `fromKey` đến `toKey` (có thể âm). */
export function diffDays(fromKey, toKey) {
  return Math.round((keyToUtcMs(toKey) - keyToUtcMs(fromKey)) / DAY_MS);
}

/** Thứ ISO của một ngày: 1 = Thứ Hai … 7 = Chủ Nhật. */
export function isoWeekday(dateKey) {
  const day = new Date(keyToUtcMs(dateKey)).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Ngày Thứ Hai đầu tuần chứa `dateKey`. */
export function startOfWeek(dateKey) {
  return addDays(dateKey, 1 - isoWeekday(dateKey));
}

export function weekDays(weekStartKey) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStartKey, index));
}

/**
 * Khoảng UTC dùng để gọi `GET /schedules` cho một tuần.
 * Lùi `from` thêm 1 ngày để vẫn lấy được buổi học bắt đầu cuối Chủ Nhật tuần trước
 * và kéo qua nửa đêm sang Thứ Hai (backend lọc theo `startsAt`).
 */
export function weekRangeUtc(weekStartKey, timeZone = DEFAULT_TIME_ZONE) {
  return {
    from: localToUtc(addDays(weekStartKey, -1), 0, timeZone).toISOString(),
    to: localToUtc(addDays(weekStartKey, 7), 0, timeZone).toISOString(),
  };
}

/** Khoảng UTC của đúng một ngày địa phương: [00:00, 24:00). */
export function dayRangeUtc(dateKey, timeZone = DEFAULT_TIME_ZONE) {
  return {
    from: localToUtc(dateKey, 0, timeZone).toISOString(),
    to: localToUtc(dateKey, 1440, timeZone).toISOString(),
  };
}

/**
 * Phần của một buổi học nằm trong ngày `dayKey` (cắt theo ranh giới ngày địa phương).
 * Trả về `null` nếu buổi học không giao với ngày đó.
 */
export function daySegment(schedule, dayKey, timeZone = DEFAULT_TIME_ZONE) {
  const dayStart = localToUtc(dayKey, 0, timeZone).valueOf();
  const dayEnd = localToUtc(dayKey, 1440, timeZone).valueOf();
  const start = new Date(schedule.startsAt).valueOf();
  const end = new Date(schedule.endsAt).valueOf();
  if (!(start < dayEnd && end > dayStart)) return null;
  return {
    startMinute: Math.round((Math.max(start, dayStart) - dayStart) / 60000),
    endMinute: Math.round((Math.min(end, dayEnd) - dayStart) / 60000),
    continuesBefore: start < dayStart,
    continuesAfter: end > dayEnd,
  };
}

/** Khoảng giờ (số nguyên) hiển thị của lưới tuần: mặc định 07–21h, tự mở rộng nếu có buổi ngoài giờ. */
export function visibleHourRange(segments, defaults = { startHour: 7, endHour: 21 }) {
  let startHour = defaults.startHour;
  let endHour = defaults.endHour;
  segments.forEach((segment) => {
    startHour = Math.min(startHour, Math.floor(segment.startMinute / 60));
    endHour = Math.max(endHour, Math.ceil(segment.endMinute / 60));
  });
  return { startHour: Math.max(0, startHour), endHour: Math.min(24, endHour) };
}

/* ------------------------------------------------------------------ */
/* Định dạng hiển thị                                                  */
/* ------------------------------------------------------------------ */

export function formatMinute(minute) {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
}

export function formatTime(dateLike, timeZone = DEFAULT_TIME_ZONE) {
  return formatMinute(minuteOfDay(dateLike, timeZone));
}

/** `Thứ Hai, 24/11` */
export function formatDayLabel(dateKey) {
  const [, month, day] = dateKey.split('-');
  return `${WEEKDAYS[isoWeekday(dateKey) - 1].label}, ${day}/${month}`;
}

/** `24/11/2026` */
export function formatDateKey(dateKey) {
  const [year, month, day] = dateKey.split('-');
  return `${day}/${month}/${year}`;
}

/** `24/11 – 30/11/2026` */
export function formatWeekRange(weekStartKey) {
  const endKey = addDays(weekStartKey, 6);
  const [, startMonth, startDay] = weekStartKey.split('-');
  return `${startDay}/${startMonth} – ${formatDateKey(endKey)}`;
}

/** `24/11/2026 09:00` */
export function formatDateTime(dateLike, timeZone = DEFAULT_TIME_ZONE) {
  if (!dateLike) return '—';
  return `${formatDateKey(dateKeyOf(dateLike, timeZone))} ${formatTime(dateLike, timeZone)}`;
}

/** `Thứ Hai, 24/11 · 09:00 – 10:30` (hoặc có ngày kết thúc nếu qua ngày khác). */
export function formatSessionRange(startsAt, endsAt, timeZone = DEFAULT_TIME_ZONE) {
  const startKey = dateKeyOf(startsAt, timeZone);
  const endKey = dateKeyOf(endsAt, timeZone);
  const start = formatTime(startsAt, timeZone);
  const end = formatTime(endsAt, timeZone);
  if (startKey === endKey) return `${formatDayLabel(startKey)} · ${start} – ${end}`;
  return `${formatDayLabel(startKey)} ${start} → ${formatDayLabel(endKey)} ${end}`;
}

export function minutesBetween(startsAt, endsAt) {
  return Math.round((new Date(endsAt).valueOf() - new Date(startsAt).valueOf()) / 60000);
}

/** `1 giờ 30 phút`, `45 phút`, `2 giờ` */
export function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} phút`;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
}

/* ------------------------------------------------------------------ */
/* Màu theo môn học (backend không có trường màu)                      */
/* ------------------------------------------------------------------ */

export const DEFAULT_SESSION_COLOR = '#3478f6';
const SUBJECT_COLORS = [
  '#3478f6',
  '#8868df',
  '#36a477',
  '#e89a37',
  '#e0576f',
  '#1fa2b8',
  '#a8823a',
  '#6b7bd6',
];

export function subjectColor(subjectId) {
  if (!subjectId) return DEFAULT_SESSION_COLOR;
  let hash = 0;
  const text = String(subjectId);
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
}

/* ------------------------------------------------------------------ */
/* Form buổi học                                                       */
/* ------------------------------------------------------------------ */

/** ISO (UTC) -> giá trị `<input type="datetime-local">` theo múi giờ tài khoản. */
export function toInputDateTime(iso, timeZone = DEFAULT_TIME_ZONE) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return '';
  return `${dateKeyOf(date, timeZone)}T${formatTime(date, timeZone)}`;
}

/** Giá trị `<input type="datetime-local">` (giờ địa phương tài khoản) -> ISO (UTC) hoặc `null`. */
export function fromInputDateTime(value, timeZone = DEFAULT_TIME_ZONE) {
  const match = typeof value === 'string' ? INPUT_DATE_TIME_REGEX.exec(value) : null;
  if (!match || !isValidDateKey(match[1])) return null;
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  if (hour > 23 || minute > 59) return null;
  return localToUtc(match[1], hour * 60 + minute, timeZone).toISOString();
}

/** Cộng thêm `minutes` phút vào một giá trị `datetime-local`. */
export function addMinutesToInput(value, minutes, timeZone = DEFAULT_TIME_ZONE) {
  const iso = fromInputDateTime(value, timeZone);
  if (!iso) return '';
  return toInputDateTime(new Date(new Date(iso).valueOf() + minutes * 60000), timeZone);
}

/**
 * Kiểm tra form buổi học ở client (backend vẫn kiểm tra lại).
 * Trả về `{ errors, startsAt, endsAt }`; `errors` rỗng nghĩa là hợp lệ.
 */
export function validateScheduleForm(form, timeZone = DEFAULT_TIME_ZONE) {
  const errors = {};
  const title = (form.title ?? '').trim();
  if (!title) errors.title = 'Vui lòng nhập tiêu đề buổi học.';
  else if (title.length > 200) errors.title = 'Tiêu đề tối đa 200 ký tự.';

  const startsAt = fromInputDateTime(form.startsAt, timeZone);
  const endsAt = fromInputDateTime(form.endsAt, timeZone);
  if (!startsAt) errors.startsAt = 'Vui lòng chọn giờ bắt đầu.';
  if (!endsAt) errors.endsAt = 'Vui lòng chọn giờ kết thúc.';
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    errors.endsAt = 'Giờ kết thúc phải sau giờ bắt đầu.';
  }
  if ((form.location ?? '').length > 200) errors.location = 'Địa điểm tối đa 200 ký tự.';
  if ((form.notes ?? '').length > 2000) errors.notes = 'Ghi chú tối đa 2000 ký tự.';
  return { errors, startsAt, endsAt };
}

/* ------------------------------------------------------------------ */
/* Khung giờ rảnh                                                      */
/* ------------------------------------------------------------------ */

/**
 * Chuẩn hóa chuỗi giờ 24h người dùng gõ từ bàn phím (`9`, `14`, `930`, `1330`, `9:30`, `24:00`)
 * sang dạng `HH:mm`. Trả nguyên chuỗi nếu không hợp lệ để bộ kiểm tra báo lỗi rõ ràng.
 */
export function normalizeTime24Input(value, { asEnd = false } = {}) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';

  let hour;
  let minute;
  const colon = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  const digitsOnly = /^(\d{1,4})$/.exec(trimmed);

  if (colon) {
    hour = Number(colon[1]);
    minute = Number(colon[2]);
  } else if (digitsOnly) {
    const digits = digitsOnly[1];
    if (digits.length <= 2) {
      hour = Number(digits);
      minute = 0;
    } else if (digits.length === 3) {
      hour = Number(digits.slice(0, 1));
      minute = Number(digits.slice(1));
    } else {
      hour = Number(digits.slice(0, 2));
      minute = Number(digits.slice(2));
    }
  } else {
    return trimmed;
  }

  if (asEnd && hour === 24 && minute === 0) return '24:00';
  if (hour > 23 || minute > 59) return trimmed;
  return `${pad(hour)}:${pad(minute)}`;
}

/**
 * `HH:mm` -> số phút.
 * Với giờ kết thúc (`asEnd: true`), cả `24:00` và `00:00` đều được hiểu là hết ngày (1440),
 * vì khung qua nửa đêm không được hỗ trợ.
 */
export function timeToMinute(value, { asEnd = false } = {}) {
  const normalized = normalizeTime24Input(value, { asEnd });
  const match = typeof normalized === 'string' ? TIME_REGEX.exec(normalized) : null;
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (asEnd && hour === 24 && minute === 0) return 1440;
  if (hour > 23 || minute > 59) return null;
  const total = hour * 60 + minute;
  return asEnd && total === 0 ? 1440 : total;
}

/** Số phút -> `HH:mm` cho `<input type="time">` (1440 hiển thị là `00:00`). */
export function minuteToTime(minute) {
  return formatMinute(minute % 1440);
}

export function sortAvailability(list) {
  return [...list].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute);
}

export function groupAvailabilityByDay(list) {
  const sorted = sortAvailability(list);
  return WEEKDAYS.map((day) => ({
    ...day,
    windows: sorted.filter((window) => window.dayOfWeek === day.value),
  }));
}

/** Khung giờ khác trong cùng thứ bị chồng với `candidate` (khớp `availabilityOverlap` ở backend). */
export function findAvailabilityConflict(list, candidate, excludeId = null) {
  return (
    list.find(
      (window) =>
        window.id !== excludeId &&
        window.dayOfWeek === candidate.dayOfWeek &&
        window.startMinute < candidate.endMinute &&
        window.endMinute > candidate.startMinute
    ) ?? null
  );
}

/**
 * Kiểm tra form khung giờ rảnh. `form` = { dayOfWeek, startTime, endTime }.
 * Trả về `{ errors, values }` với `values` = { dayOfWeek, startMinute, endMinute } khi hợp lệ.
 */
export function validateAvailabilityForm(form, existing = [], excludeId = null) {
  const errors = {};
  const dayOfWeek = Number(form.dayOfWeek);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
    errors.dayOfWeek = 'Vui lòng chọn thứ trong tuần.';
  }
  const startMinute = timeToMinute(form.startTime);
  const endMinute = timeToMinute(form.endTime, { asEnd: true });
  if (startMinute === null) errors.startTime = 'Vui lòng chọn giờ bắt đầu.';
  if (endMinute === null) errors.endTime = 'Vui lòng chọn giờ kết thúc.';
  if (startMinute !== null && endMinute !== null && endMinute <= startMinute) {
    errors.endTime = 'Giờ kết thúc phải sau giờ bắt đầu (không hỗ trợ khung qua nửa đêm).';
  }

  const values = { dayOfWeek, startMinute, endMinute };
  if (!Object.keys(errors).length) {
    const conflict = findAvailabilityConflict(existing, values, excludeId);
    if (conflict) {
      errors.endTime = `Trùng với khung ${formatMinute(conflict.startMinute)} – ${formatMinute(
        conflict.endMinute
      )} cùng ngày. Hãy sửa khung đó hoặc chọn giờ khác.`;
    }
  }
  return { errors, values };
}

/* ------------------------------------------------------------------ */
/* Smart Planner                                                       */
/* ------------------------------------------------------------------ */

/** Kiểm tra khoảng ngày của Planner; trả về chuỗi lỗi hoặc `''` nếu hợp lệ. */
export function plannerRangeError(from, to) {
  if (!isValidDateKey(from) || !isValidDateKey(to))
    return 'Vui lòng chọn đủ ngày bắt đầu và kết thúc.';
  const days = diffDays(from, to) + 1;
  if (days < 1) return 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
  if (days > MAX_PLANNER_DAYS) return `Khoảng ngày tối đa ${MAX_PLANNER_DAYS} ngày.`;
  return '';
}

/** Nhóm gợi ý của Planner theo ngày địa phương, mỗi ngày sắp theo giờ bắt đầu. */
export function groupSuggestionsByDay(suggestions, timeZone = DEFAULT_TIME_ZONE) {
  const groups = new Map();
  [...suggestions]
    .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))
    .forEach((suggestion) => {
      const key = dateKeyOf(suggestion.startsAt, timeZone);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(suggestion);
    });
  return [...groups.entries()].map(([dateKey, items]) => ({ dateKey, items }));
}

/* ------------------------------------------------------------------ */
/* Lỗi API                                                             */
/* ------------------------------------------------------------------ */

export function errorMessage(error) {
  if (!error) return '';
  const details = Array.isArray(error.details)
    ? error.details.map((item) => item?.message).filter(Boolean)
    : [];
  const base = error.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.';
  return details.length ? `${base} ${details.join(' ')}` : base;
}
