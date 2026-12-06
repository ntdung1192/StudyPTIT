import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyChartBars,
  formatShortDuration,
  percentage,
  shortDateLabel,
  shouldShowBarLabel,
} from './analyticsUtils.js';

test('percentage xử lý chia cho 0 và kẹp trong 0–100', () => {
  assert.equal(percentage(0, 0), 0);
  assert.equal(percentage(3, 4), 75);
  assert.equal(percentage(15, 10), 100);
  assert.equal(percentage(-2, 10), 0);
});

test('formatShortDuration hiển thị phút và giờ gọn gàng', () => {
  assert.equal(formatShortDuration(0), '0 phút');
  assert.equal(formatShortDuration(45), '45 phút');
  assert.equal(formatShortDuration(60), '1 giờ');
  assert.equal(formatShortDuration(95), '1g 35p');
});

test('shortDateLabel chuyển YYYY-MM-DD sang DD/MM', () => {
  assert.equal(shortDateLabel('2026-11-28'), '28/11');
  assert.equal(shortDateLabel(''), '');
});

test('buildDailyChartBars tính chiều cao cột và đánh dấu ngày cao nhất', () => {
  const bars = buildDailyChartBars([
    { dateKey: '2026-11-27', minutes: 0, sessions: 0 },
    { dateKey: '2026-11-28', minutes: 120, sessions: 2 },
    { dateKey: '2026-11-29', minutes: 5, sessions: 1 },
  ]);

  assert.equal(bars[0].heightPercent, 0);
  assert.equal(bars[0].isPeak, false);
  assert.equal(bars[1].heightPercent, 100);
  assert.equal(bars[1].isPeak, true);
  assert.equal(bars[2].heightPercent, 6); // chiều cao tối thiểu cho ngày có học
  assert.equal(bars[2].shortDate, '29/11');
});

test('shouldShowBarLabel giãn nhãn khi hiển thị 14 hoặc 30 ngày', () => {
  assert.equal(shouldShowBarLabel(3, 7), true);
  assert.equal(shouldShowBarLabel(0, 30), true);
  assert.equal(shouldShowBarLabel(29, 30), true);
  assert.equal(shouldShowBarLabel(1, 30), false);
  assert.equal(shouldShowBarLabel(5, 30), true);
});
