import assert from 'node:assert/strict';
import test from 'node:test';
import { endOfDayIso, isOverdue, toDateKey } from './taskUtils.js';

test('endOfDayIso và toDateKey đi vòng giữ nguyên ngày', () => {
  assert.equal(toDateKey(endOfDayIso('2026-11-20')), '2026-11-20');
  assert.equal(toDateKey(endOfDayIso('2026-01-01')), '2026-01-01');
});

test('công việc hạn hôm nay chưa quá hạn cho tới hết ngày', () => {
  const due = endOfDayIso('2026-11-20');
  const noon = new Date('2026-11-20T12:00:00').getTime();
  const nextDay = new Date('2026-11-21T00:00:01').getTime();
  assert.equal(isOverdue({ status: 'TODO', dueAt: due }, noon), false);
  assert.equal(isOverdue({ status: 'TODO', dueAt: due }, nextDay), true);
  assert.equal(isOverdue({ status: 'DONE', dueAt: due }, nextDay), false);
});
