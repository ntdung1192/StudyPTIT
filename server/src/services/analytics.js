import { fail, serialize } from '../lib/http.js';
import { localToUtc } from './planner.js';

export const ALLOWED_ANALYTICS_DAYS = [7, 14, 30];
const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function parseAnalyticsDays(raw) {
  if (raw === undefined || raw === '') return 7;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    fail(400, 'VALIDATION_ERROR', 'Tham số khoảng ngày không hợp lệ.', [
      { field: 'days', message: 'days phải là 7, 14 hoặc 30.' },
    ]);
  }
  const value = Number(raw);
  if (!ALLOWED_ANALYTICS_DAYS.includes(value)) {
    fail(400, 'VALIDATION_ERROR', 'Tham số khoảng ngày không hợp lệ.', [
      { field: 'days', message: 'days phải là 7, 14 hoặc 30.' },
    ]);
  }
  return value;
}

export function localDateKeyOf(date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(date));
  const map = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function addDaysToKey(dateKey, deltaDays) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10);
}

export function resolveAnalyticsRange(days, timeZone = DEFAULT_TIME_ZONE, now = new Date()) {
  const toDateKey = localDateKeyOf(now, timeZone);
  const fromDateKey = addDaysToKey(toDateKey, -(days - 1));
  const dateKeys = Array.from({ length: days }, (_, index) => addDaysToKey(fromDateKey, index));
  const rangeStartUtc = localToUtc(fromDateKey, 0, timeZone);
  const rangeEndUtc = localToUtc(toDateKey, 1440, timeZone);
  return { days, timeZone, fromDateKey, toDateKey, dateKeys, rangeStartUtc, rangeEndUtc };
}

function overlapMs(startA, endA, startB, endB) {
  const start = Math.max(startA, startB);
  const end = Math.min(endA, endB);
  return end > start ? end - start : 0;
}

export function buildAnalyticsSummary({
  range,
  tasks = [],
  schedules = [],
  subjects = [],
  goals = [],
  groupCount = 0,
  groupTasks = [],
  userId,
  now = new Date(),
}) {
  const nowMs = new Date(now).valueOf();
  const rangeStartMs = range.rangeStartUtc.valueOf();
  const rangeEndMs = range.rangeEndUtc.valueOf();

  // 1. Personal tasks
  let todo = 0;
  let inProgress = 0;
  let done = 0;
  let overdue = 0;
  let estimatedMinutesRemaining = 0;

  for (const task of tasks) {
    if (task.status === 'DONE') {
      done += 1;
      continue;
    }
    if (task.status === 'IN_PROGRESS') inProgress += 1;
    else todo += 1;

    estimatedMinutesRemaining += Number(task.estimatedMinutes) || 0;
    if (task.dueAt && new Date(task.dueAt).valueOf() < nowMs) overdue += 1;
  }

  const totalTasks = tasks.length;
  const completionRate = totalTasks ? Math.round((done / totalTasks) * 100) : 0;

  // 2. Study time from schedules within [rangeStartUtc, rangeEndUtc)
  const subjectById = new Map(
    subjects.map((subject) => [
      String(subject._id ?? subject.id),
      { name: subject.name, code: subject.code ?? null },
    ])
  );

  const dayBuckets = range.dateKeys.map((dateKey) => ({
    dateKey,
    startMs: localToUtc(dateKey, 0, range.timeZone).valueOf(),
    endMs: localToUtc(dateKey, 1440, range.timeZone).valueOf(),
    ms: 0,
    sessions: 0,
  }));

  const subjectBuckets = new Map();
  let totalStudyMs = 0;
  let sessionCount = 0;

  for (const session of schedules) {
    const startMs = new Date(session.startsAt).valueOf();
    const endMs = new Date(session.endsAt).valueOf();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    const clippedRangeMs = overlapMs(startMs, endMs, rangeStartMs, rangeEndMs);
    if (!clippedRangeMs) continue;

    sessionCount += 1;
    totalStudyMs += clippedRangeMs;

    const rawSubjectId = session.subjectId ? String(session.subjectId) : null;
    const subjectKey = rawSubjectId ?? '__none__';
    const subjectMeta = rawSubjectId ? subjectById.get(rawSubjectId) : null;
    const existingSubject = subjectBuckets.get(subjectKey) ?? {
      subjectId: rawSubjectId,
      name: subjectMeta?.name ?? (rawSubjectId ? 'Môn học đã xóa' : 'Chưa gắn môn học'),
      code: subjectMeta?.code ?? null,
      ms: 0,
      sessions: 0,
    };
    existingSubject.ms += clippedRangeMs;
    existingSubject.sessions += 1;
    subjectBuckets.set(subjectKey, existingSubject);

    for (const bucket of dayBuckets) {
      const clippedDayMs = overlapMs(startMs, endMs, bucket.startMs, bucket.endMs);
      if (clippedDayMs > 0) {
        bucket.ms += clippedDayMs;
        bucket.sessions += 1;
      }
    }
  }

  const totalMinutes = Math.round(totalStudyMs / 60000);
  const daily = dayBuckets.map(({ dateKey, ms, sessions }) => ({
    dateKey,
    minutes: Math.round(ms / 60000),
    sessions,
  }));
  const bySubject = [...subjectBuckets.values()]
    .map(({ subjectId, name, code, ms, sessions }) => ({
      subjectId,
      name,
      code,
      minutes: Math.round(ms / 60000),
      sessions,
    }))
    .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name, 'vi'));

  // 3. Goals
  let completedGoals = 0;
  let progressSum = 0;
  const serializedGoals = goals
    .map((goal) => {
      const progress = Math.min(100, Math.max(0, Math.round(Number(goal.progress) || 0)));
      const status = progress === 100 ? 'COMPLETED' : 'ACTIVE';
      if (status === 'COMPLETED') completedGoals += 1;
      progressSum += progress;
      const base = serialize(goal);
      return {
        id: base.id,
        title: base.title,
        progress,
        status,
        dueAt: base.dueAt ?? null,
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'ACTIVE' ? -1 : 1;
      return b.progress - a.progress;
    });

  const totalGoals = goals.length;
  const averageProgress = totalGoals ? Math.round(progressSum / totalGoals) : 0;

  // 4. Groups & group tasks
  const currentUserId = String(userId ?? '');
  const groupStatus = { todo: 0, inProgress: 0, done: 0 };
  let myAssignedTotal = 0;
  let myAssignedDone = 0;
  let myAssignedOpen = 0;
  let myAssignedOverdue = 0;

  for (const task of groupTasks) {
    if (task.status === 'DONE') groupStatus.done += 1;
    else if (task.status === 'IN_PROGRESS') groupStatus.inProgress += 1;
    else groupStatus.todo += 1;

    if (String(task.assigneeId) === currentUserId) {
      myAssignedTotal += 1;
      if (task.status === 'DONE') {
        myAssignedDone += 1;
      } else {
        myAssignedOpen += 1;
        if (task.dueAt && new Date(task.dueAt).valueOf() < nowMs) myAssignedOverdue += 1;
      }
    }
  }

  return {
    range: {
      days: range.days,
      fromDateKey: range.fromDateKey,
      toDateKey: range.toDateKey,
      timeZone: range.timeZone,
    },
    tasks: {
      total: totalTasks,
      todo,
      inProgress,
      done,
      overdue,
      completionRate,
      estimatedMinutesRemaining,
    },
    studyTime: {
      totalMinutes,
      sessionCount,
      avgMinutesPerDay: Math.round(totalMinutes / range.days),
      daily,
      bySubject,
    },
    goals: {
      total: totalGoals,
      active: totalGoals - completedGoals,
      completed: completedGoals,
      averageProgress,
      items: serializedGoals.slice(0, 8),
    },
    groups: {
      groupCount,
      totalTasks: groupTasks.length,
      statusBreakdown: groupStatus,
      myAssignedTotal,
      myAssignedDone,
      myAssignedOpen,
      myAssignedOverdue,
    },
  };
}
