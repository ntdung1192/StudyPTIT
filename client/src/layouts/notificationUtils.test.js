import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNotificationFeed, formatBadgeCount, formatDueBadge } from './notificationUtils.js';

test('buildNotificationFeed tách lời mời, việc quá hạn, việc sắp đến hạn và bỏ qua việc DONE', () => {
  const now = new Date('2026-11-28T10:00:00.000Z');
  const feed = buildNotificationFeed({
    now,
    invitations: [
      { id: 'inv-1', createdAt: '2026-11-27T08:00:00.000Z', group: { id: 'g1', name: 'Nhóm A' } },
      { id: 'inv-2', createdAt: '2026-11-28T08:00:00.000Z', group: { id: 'g2', name: 'Nhóm B' } },
    ],
    tasks: [
      { id: 't1', title: 'Quá hạn', status: 'TODO', dueAt: '2026-11-26T00:00:00.000Z' },
      { id: 't1', title: 'Trùng ID', status: 'TODO', dueAt: '2026-11-26T00:00:00.000Z' },
      { id: 't2', title: 'Đã xong', status: 'DONE', dueAt: '2026-11-27T00:00:00.000Z' },
      { id: 't3', title: 'Sắp tới', status: 'IN_PROGRESS', dueAt: '2026-11-30T00:00:00.000Z' },
      { id: 't4', title: 'Quá xa', status: 'TODO', dueAt: '2026-12-20T00:00:00.000Z' },
    ],
  });

  assert.deepEqual(
    feed.invitations.map((item) => item.id),
    ['inv-2', 'inv-1']
  );
  assert.deepEqual(
    feed.overdueTasks.map((item) => item.id),
    ['t1']
  );
  assert.deepEqual(
    feed.upcomingTasks.map((item) => item.id),
    ['t3']
  );
  assert.equal(feed.totalCount, 4);
});

test('formatDueBadge hiển thị nhãn quá hạn và sắp đến hạn theo múi giờ tài khoản', () => {
  // 2026-11-28 17:00 UTC+7
  const now = new Date('2026-11-28T10:00:00.000Z');
  assert.equal(
    formatDueBadge('2026-11-28T05:00:00.000Z', now, 'Asia/Ho_Chi_Minh'),
    'Quá hạn hôm nay'
  );
  assert.equal(
    formatDueBadge('2026-11-26T10:00:00.000Z', now, 'Asia/Ho_Chi_Minh'),
    'Quá hạn 2 ngày'
  );
  assert.equal(
    formatDueBadge('2026-11-28T14:00:00.000Z', now, 'Asia/Ho_Chi_Minh'),
    'Đến hạn hôm nay'
  );
  assert.equal(
    formatDueBadge('2026-11-29T10:00:00.000Z', now, 'Asia/Ho_Chi_Minh'),
    'Đến hạn ngày mai'
  );
  assert.equal(
    formatDueBadge('2026-12-01T10:00:00.000Z', now, 'Asia/Ho_Chi_Minh'),
    'Còn 3 ngày (01/12/2026)'
  );
});

test('formatBadgeCount ẩn khi bằng 0 và giới hạn 99+', () => {
  assert.equal(formatBadgeCount(0), '');
  assert.equal(formatBadgeCount(5), '5');
  assert.equal(formatBadgeCount(120), '99+');
});
