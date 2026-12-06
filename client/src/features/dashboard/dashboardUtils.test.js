import assert from 'node:assert/strict';
import test from 'node:test';
import { activeGoals, cappedCount, goalProgress, taskStatusLabel } from './dashboardUtils.js';

test('cappedCount thêm dấu + khi chạm giới hạn của backend', () => {
  assert.equal(cappedCount([]), '0');
  assert.equal(cappedCount(new Array(9).fill(0)), '9');
  assert.equal(cappedCount(new Array(10).fill(0)), '10+');
  assert.equal(cappedCount(undefined), '0');
});

test('activeGoals chỉ giữ mục tiêu chưa hoàn thành', () => {
  const goals = [
    { id: '1', status: 'ACTIVE' },
    { id: '2', status: 'COMPLETED' },
    { id: '3', status: 'ACTIVE' },
  ];
  assert.deepEqual(
    activeGoals(goals).map((goal) => goal.id),
    ['1', '3']
  );
  assert.deepEqual(activeGoals(null), []);
});

test('goalProgress ép về 0–100 và xử lý giá trị lạ', () => {
  assert.equal(goalProgress({ progress: 35 }), 35);
  assert.equal(goalProgress({ progress: 120 }), 100);
  assert.equal(goalProgress({ progress: -4 }), 0);
  assert.equal(goalProgress({}), 0);
  assert.equal(goalProgress({ progress: 'abc' }), 0);
});

test('taskStatusLabel trả nhãn tiếng Việt', () => {
  assert.equal(taskStatusLabel('TODO'), 'Cần làm');
  assert.equal(taskStatusLabel('IN_PROGRESS'), 'Đang làm');
  assert.equal(taskStatusLabel('KHAC'), 'KHAC');
});
