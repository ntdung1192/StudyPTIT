import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildAnalyticsSummary,
  parseAnalyticsDays,
  resolveAnalyticsRange,
} from './analytics.js';

describe('analytics service', () => {
  it('validates allowed days parameter strictly', () => {
    assert.equal(parseAnalyticsDays(undefined), 7);
    assert.equal(parseAnalyticsDays(''), 7);
    assert.equal(parseAnalyticsDays('7'), 7);
    assert.equal(parseAnalyticsDays('14'), 14);
    assert.equal(parseAnalyticsDays('30'), 30);

    assert.throws(() => parseAnalyticsDays('10'), /VALIDATION_ERROR|khoảng ngày/i);
    assert.throws(() => parseAnalyticsDays('abc'), /VALIDATION_ERROR|khoảng ngày/i);
    assert.throws(() => parseAnalyticsDays('-7'), /VALIDATION_ERROR|khoảng ngày/i);
  });

  it('resolves inclusive local day range in Asia/Ho_Chi_Minh timezone', () => {
    // 2026-11-28 22:00 UTC+7 = 2026-11-28T15:00:00.000Z
    const now = new Date('2026-11-28T15:00:00.000Z');
    const range = resolveAnalyticsRange(7, 'Asia/Ho_Chi_Minh', now);

    assert.equal(range.fromDateKey, '2026-11-22');
    assert.equal(range.toDateKey, '2026-11-28');
    assert.equal(range.dateKeys.length, 7);
    assert.equal(range.rangeStartUtc.toISOString(), '2026-11-21T17:00:00.000Z');
    assert.equal(range.rangeEndUtc.toISOString(), '2026-11-28T17:00:00.000Z');
  });

  it('aggregates tasks, schedules clipped by timezone boundaries, goals, and groups', () => {
    const now = new Date('2026-11-28T10:00:00.000Z'); // 17:00 UTC+7
    const range = resolveAnalyticsRange(7, 'Asia/Ho_Chi_Minh', now);

    const summary = buildAnalyticsSummary({
      range,
      now,
      userId: 'u1',
      subjects: [
        { _id: 's1', name: 'Cơ sở dữ liệu', code: 'CSDL' },
        { _id: 's2', name: 'Mạng máy tính', code: 'MMT' },
      ],
      tasks: [
        { status: 'DONE', dueAt: '2026-11-27T00:00:00.000Z', estimatedMinutes: 60 },
        { status: 'IN_PROGRESS', dueAt: '2026-11-27T00:00:00.000Z', estimatedMinutes: 90 }, // overdue
        { status: 'TODO', dueAt: '2026-11-30T00:00:00.000Z', estimatedMinutes: 45 },
      ],
      schedules: [
        // 2026-11-28 08:00-10:00 UTC+7 (120 mins) -> s1
        {
          subjectId: 's1',
          startsAt: '2026-11-28T01:00:00.000Z',
          endsAt: '2026-11-28T03:00:00.000Z',
        },
        // Crosses local midnight: 2026-11-27 23:00 -> 2026-11-28 01:00 UTC+7 (60m on 27, 60m on 28) -> no subject
        {
          subjectId: null,
          startsAt: '2026-11-27T16:00:00.000Z',
          endsAt: '2026-11-27T18:00:00.000Z',
        },
        // Partially before range start (2026-11-21 23:00 -> 2026-11-22 00:30 UTC+7): only 30 mins count
        {
          subjectId: 's2',
          startsAt: '2026-11-21T16:00:00.000Z',
          endsAt: '2026-11-21T17:30:00.000Z',
        },
      ],
      goals: [
        { _id: 'g1', title: 'Đạt A CSDL', progress: 100, dueAt: null },
        { _id: 'g2', title: 'Hoàn thành đồ án', progress: 50, dueAt: '2026-12-10T00:00:00.000Z' },
      ],
      groupCount: 2,
      groupTasks: [
        { assigneeId: 'u1', status: 'DONE', dueAt: '2026-11-27T00:00:00.000Z' },
        { assigneeId: 'u1', status: 'TODO', dueAt: '2026-11-27T00:00:00.000Z' }, // my overdue
        { assigneeId: 'u2', status: 'IN_PROGRESS', dueAt: '2026-12-01T00:00:00.000Z' },
      ],
    });

    assert.deepEqual(summary.tasks, {
      total: 3,
      todo: 1,
      inProgress: 1,
      done: 1,
      overdue: 1,
      completionRate: 33,
      estimatedMinutesRemaining: 135,
    });

    assert.equal(summary.studyTime.totalMinutes, 270);
    assert.equal(summary.studyTime.sessionCount, 3);
    assert.equal(summary.studyTime.daily.find((d) => d.dateKey === '2026-11-22').minutes, 30);
    assert.equal(summary.studyTime.daily.find((d) => d.dateKey === '2026-11-27').minutes, 60);
    assert.equal(summary.studyTime.daily.find((d) => d.dateKey === '2026-11-28').minutes, 180);

    assert.equal(summary.studyTime.bySubject.length, 3);
    assert.equal(summary.studyTime.bySubject[0].name, 'Chưa gắn môn học');
    assert.equal(summary.studyTime.bySubject[0].minutes, 120);
    assert.equal(summary.studyTime.bySubject[1].name, 'Cơ sở dữ liệu');
    assert.equal(summary.studyTime.bySubject[1].minutes, 120);
    assert.equal(summary.studyTime.bySubject[2].name, 'Mạng máy tính');
    assert.equal(summary.studyTime.bySubject[2].minutes, 30);

    assert.equal(summary.goals.total, 2);
    assert.equal(summary.goals.completed, 1);
    assert.equal(summary.goals.active, 1);
    assert.equal(summary.goals.averageProgress, 75);
    assert.equal(summary.goals.items[0].id, 'g2'); // active goal listed first

    assert.deepEqual(summary.groups, {
      groupCount: 2,
      totalTasks: 3,
      statusBreakdown: { todo: 1, inProgress: 1, done: 1 },
      myAssignedTotal: 2,
      myAssignedDone: 1,
      myAssignedOpen: 1,
      myAssignedOverdue: 1,
    });
  });
});
