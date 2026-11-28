import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays,
  addMinutesToInput,
  dateKeyOf,
  dayRangeUtc,
  daySegment,
  diffDays,
  errorMessage,
  findAvailabilityConflict,
  formatDuration,
  formatSessionRange,
  fromInputDateTime,
  groupAvailabilityByDay,
  groupSuggestionsByDay,
  isoWeekday,
  localToUtc,
  minuteToTime,
  normalizeTime24Input,
  plannerRangeError,
  startOfWeek,
  subjectColor,
  timeToMinute,
  toInputDateTime,
  validateAvailabilityForm,
  validateScheduleForm,
  visibleHourRange,
  weekDays,
  weekRangeUtc,
} from './scheduleUtils.js';

const VN = 'Asia/Ho_Chi_Minh';
const NY = 'America/New_York';

test('localToUtc và dateKeyOf dùng đúng múi giờ tài khoản (không lệch ngày UTC)', () => {
  // 00:30 ngày 25/11 giờ VN = 17:30 ngày 24/11 UTC
  const iso = localToUtc('2026-11-25', 30, VN).toISOString();
  assert.equal(iso, '2026-11-24T17:30:00.000Z');
  assert.equal(dateKeyOf(iso, VN), '2026-11-25');
  assert.equal(dateKeyOf(iso, 'UTC'), '2026-11-24');
  // Múi giờ có DST: tháng 7 là UTC-4, tháng 12 là UTC-5
  assert.equal(localToUtc('2026-07-10', 9 * 60, NY).toISOString(), '2026-07-10T13:00:00.000Z');
  assert.equal(localToUtc('2026-12-10', 9 * 60, NY).toISOString(), '2026-12-10T14:00:00.000Z');
  // 24:00 = 00:00 ngày kế tiếp
  assert.equal(localToUtc('2026-11-25', 1440, VN).toISOString(), '2026-11-25T17:00:00.000Z');
});

test('phép tính tuần: thứ ISO, đầu tuần là Thứ Hai, 7 ngày', () => {
  assert.equal(isoWeekday('2026-11-23'), 1); // Thứ Hai
  assert.equal(isoWeekday('2026-11-29'), 7); // Chủ Nhật
  assert.equal(startOfWeek('2026-11-29'), '2026-11-23');
  assert.equal(startOfWeek('2026-11-23'), '2026-11-23');
  assert.equal(startOfWeek('2026-11-27'), '2026-11-23');
  assert.deepEqual(weekDays('2026-11-23'), [
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
    '2026-11-27',
    '2026-11-28',
    '2026-11-29',
  ]);
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffDays('2026-11-23', '2026-11-29'), 6);
});

test('weekRangeUtc lùi 1 ngày ở đầu và kết thúc đúng 00:00 Thứ Hai tuần sau', () => {
  const range = weekRangeUtc('2026-11-23', VN);
  assert.equal(range.from, '2026-11-21T17:00:00.000Z'); // 00:00 ngày 22/11 giờ VN
  assert.equal(range.to, '2026-11-29T17:00:00.000Z'); // 00:00 ngày 30/11 giờ VN
  assert.deepEqual(dayRangeUtc('2026-11-25', VN), {
    from: '2026-11-24T17:00:00.000Z',
    to: '2026-11-25T17:00:00.000Z',
  });
});

test('daySegment cắt buổi học theo ranh giới ngày địa phương', () => {
  const session = {
    startsAt: localToUtc('2026-11-24', 23 * 60, VN).toISOString(),
    endsAt: localToUtc('2026-11-25', 60, VN).toISOString(),
  };
  assert.deepEqual(daySegment(session, '2026-11-24', VN), {
    startMinute: 1380,
    endMinute: 1440,
    continuesBefore: false,
    continuesAfter: true,
  });
  assert.deepEqual(daySegment(session, '2026-11-25', VN), {
    startMinute: 0,
    endMinute: 60,
    continuesBefore: true,
    continuesAfter: false,
  });
  assert.equal(daySegment(session, '2026-11-26', VN), null);
  assert.equal(daySegment(session, '2026-11-23', VN), null);
  // Buổi kết thúc đúng 00:00 không lấn sang ngày sau
  const touching = {
    startsAt: localToUtc('2026-11-24', 22 * 60, VN).toISOString(),
    endsAt: localToUtc('2026-11-25', 0, VN).toISOString(),
  };
  assert.equal(daySegment(touching, '2026-11-25', VN), null);
});

test('visibleHourRange mở rộng khi có buổi ngoài giờ mặc định', () => {
  assert.deepEqual(visibleHourRange([]), { startHour: 7, endHour: 21 });
  assert.deepEqual(visibleHourRange([{ startMinute: 5 * 60 + 30, endMinute: 23 * 60 + 15 }]), {
    startHour: 5,
    endHour: 24,
  });
});

test('toInputDateTime và fromInputDateTime đi vòng không đổi theo múi giờ tài khoản', () => {
  const iso = '2026-11-24T17:30:00.000Z';
  assert.equal(toInputDateTime(iso, VN), '2026-11-25T00:30');
  assert.equal(fromInputDateTime('2026-11-25T00:30', VN), iso);
  assert.equal(fromInputDateTime(toInputDateTime(iso, NY), NY), iso);
  assert.equal(toInputDateTime('', VN), '');
  assert.equal(fromInputDateTime('', VN), null);
  assert.equal(fromInputDateTime('khong-hop-le', VN), null);
  assert.equal(fromInputDateTime('2026-02-30T10:00', VN), null);
  assert.equal(addMinutesToInput('2026-11-25T23:30', 60, VN), '2026-11-26T00:30');
});

test('validateScheduleForm kiểm tra trường bắt buộc và thứ tự giờ', () => {
  const ok = validateScheduleForm(
    { title: ' Ôn CSDL ', startsAt: '2026-11-25T09:00', endsAt: '2026-11-25T10:30' },
    VN
  );
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.startsAt, '2026-11-25T02:00:00.000Z');
  assert.equal(ok.endsAt, '2026-11-25T03:30:00.000Z');

  const empty = validateScheduleForm({ title: '  ', startsAt: '', endsAt: '' }, VN);
  assert.ok(empty.errors.title && empty.errors.startsAt && empty.errors.endsAt);

  const reversed = validateScheduleForm(
    { title: 'A', startsAt: '2026-11-25T10:00', endsAt: '2026-11-25T10:00' },
    VN
  );
  assert.equal(reversed.errors.endsAt, 'Giờ kết thúc phải sau giờ bắt đầu.');
  assert.equal(reversed.errors.startsAt, undefined);
});

test('timeToMinute: 00:00 và 24:00 ở giờ kết thúc nghĩa là hết ngày', () => {
  assert.equal(normalizeTime24Input('9'), '09:00');
  assert.equal(normalizeTime24Input('14'), '14:00');
  assert.equal(normalizeTime24Input('930'), '09:30');
  assert.equal(normalizeTime24Input('1330'), '13:30');
  assert.equal(normalizeTime24Input('9:05'), '09:05');
  assert.equal(normalizeTime24Input('24', { asEnd: true }), '24:00');
  assert.equal(normalizeTime24Input('24'), '24');
  assert.equal(timeToMinute('09:30'), 570);
  assert.equal(timeToMinute('1330'), 810);
  assert.equal(timeToMinute('00:00'), 0);
  assert.equal(timeToMinute('00:00', { asEnd: true }), 1440);
  assert.equal(timeToMinute('24:00', { asEnd: true }), 1440);
  assert.equal(timeToMinute('24:00'), null);
  assert.equal(timeToMinute(''), null);
  assert.equal(minuteToTime(1440), '00:00');
  assert.equal(minuteToTime(570), '09:30');
});

test('validateAvailabilityForm bắt lỗi thứ tự giờ và chồng lấn cùng thứ', () => {
  const existing = [
    { id: 'a', dayOfWeek: 1, startMinute: 540, endMinute: 660 },
    { id: 'b', dayOfWeek: 2, startMinute: 540, endMinute: 660 },
  ];
  const good = validateAvailabilityForm(
    { dayOfWeek: '1', startTime: '13:00', endTime: '15:00' },
    existing
  );
  assert.deepEqual(good.errors, {});
  assert.deepEqual(good.values, { dayOfWeek: 1, startMinute: 780, endMinute: 900 });

  const reversed = validateAvailabilityForm(
    { dayOfWeek: 1, startTime: '15:00', endTime: '13:00' },
    existing
  );
  assert.ok(reversed.errors.endTime);

  const overlap = validateAvailabilityForm(
    { dayOfWeek: 1, startTime: '10:00', endTime: '12:00' },
    existing
  );
  assert.match(overlap.errors.endTime, /Trùng/);

  // Sửa chính khung đó thì không tự xung đột với nó
  const editSelf = validateAvailabilityForm(
    { dayOfWeek: 1, startTime: '09:30', endTime: '10:30' },
    existing,
    'a'
  );
  assert.deepEqual(editSelf.errors, {});

  // Khác thứ thì không chồng
  assert.equal(
    findAvailabilityConflict(existing, { dayOfWeek: 3, startMinute: 540, endMinute: 660 }),
    null
  );
  // Hai khung chỉ chạm nhau không bị coi là chồng (khớp điều kiện < / > của backend)
  assert.equal(
    findAvailabilityConflict(existing, { dayOfWeek: 1, startMinute: 660, endMinute: 720 }),
    null
  );
  // Hết ngày: 00:00 làm giờ kết thúc
  const endOfDay = validateAvailabilityForm({ dayOfWeek: 5, startTime: '20:00', endTime: '00:00' });
  assert.deepEqual(endOfDay.errors, {});
  assert.equal(endOfDay.values.endMinute, 1440);
});

test('groupAvailabilityByDay luôn trả đủ 7 thứ và sắp theo giờ bắt đầu', () => {
  const groups = groupAvailabilityByDay([
    { id: '2', dayOfWeek: 3, startMinute: 780, endMinute: 840 },
    { id: '1', dayOfWeek: 3, startMinute: 480, endMinute: 540 },
  ]);
  assert.equal(groups.length, 7);
  assert.deepEqual(
    groups[2].windows.map((window) => window.id),
    ['1', '2']
  );
  assert.equal(groups[0].windows.length, 0);
});

test('plannerRangeError khớp luật backend (1–14 ngày, kết thúc >= bắt đầu)', () => {
  assert.equal(plannerRangeError('2026-11-24', '2026-11-24'), '');
  assert.equal(plannerRangeError('2026-11-24', '2026-12-07'), ''); // đúng 14 ngày
  assert.ok(plannerRangeError('2026-11-24', '2026-12-08')); // 15 ngày
  assert.ok(plannerRangeError('2026-11-24', '2026-11-23'));
  assert.ok(plannerRangeError('', '2026-11-23'));
  assert.ok(plannerRangeError('2026-02-30', '2026-03-02'));
});

test('groupSuggestionsByDay nhóm theo ngày địa phương, không theo ngày UTC', () => {
  const groups = groupSuggestionsByDay(
    [
      { taskId: 'b', startsAt: '2026-11-25T02:00:00.000Z', endsAt: '2026-11-25T03:00:00.000Z' },
      { taskId: 'a', startsAt: '2026-11-24T17:30:00.000Z', endsAt: '2026-11-24T18:30:00.000Z' },
    ],
    VN
  );
  // 17:30Z ngày 24 = 00:30 ngày 25 giờ VN → cùng ngày 25 với 09:00 giờ VN
  assert.equal(groups.length, 1);
  assert.equal(groups[0].dateKey, '2026-11-25');
  assert.deepEqual(
    groups[0].items.map((item) => item.taskId),
    ['a', 'b']
  );
});

test('định dạng hiển thị và màu môn học', () => {
  assert.equal(formatDuration(45), '45 phút');
  assert.equal(formatDuration(120), '2 giờ');
  assert.equal(formatDuration(90), '1 giờ 30 phút');
  assert.equal(
    formatSessionRange('2026-11-25T02:00:00.000Z', '2026-11-25T03:30:00.000Z', VN),
    'Thứ Tư, 25/11 · 09:00 – 10:30'
  );
  assert.equal(subjectColor('abc'), subjectColor('abc'));
  assert.match(subjectColor(null), /^#[0-9a-f]{6}$/i);
});

test('errorMessage gộp chi tiết lỗi từ API', () => {
  assert.equal(errorMessage(null), '');
  assert.equal(errorMessage({ message: 'Lỗi.', details: [] }), 'Lỗi.');
  assert.equal(
    errorMessage({
      message: 'Lỗi.',
      details: [{ message: 'Sai giờ.' }, { message: 'Thiếu tên.' }],
    }),
    'Lỗi. Sai giờ. Thiếu tên.'
  );
});
