import { useMemo } from 'react';
import {
  WEEKDAYS,
  daySegment,
  formatMinute,
  isoWeekday,
  localToUtc,
  subjectColor,
  visibleHourRange,
  weekDays,
} from '../scheduleUtils';

const HOUR_PX = 48;
const MIN_EVENT_PX = 24;
const SNAP_MINUTES = 30;
const DEFAULT_NEW_DURATION = 60;

/** Lưới 7 ngày của một tuần. Nhấp vào buổi học để xem, nhấp vào ô trống để tạo buổi học mới. */
export default function WeekCalendar({
  weekStart,
  schedules,
  availability,
  subjectsById,
  timeZone,
  todayKey,
  onSelect,
  onCreateAt,
}) {
  const days = useMemo(() => weekDays(weekStart), [weekStart]);

  const columns = useMemo(
    () =>
      days.map((dayKey) => ({
        dayKey,
        events: schedules
          .map((schedule) => ({ schedule, segment: daySegment(schedule, dayKey, timeZone) }))
          .filter((item) => item.segment),
        windows: availability.filter((window) => window.dayOfWeek === isoWeekday(dayKey)),
      })),
    [days, schedules, availability, timeZone]
  );

  const { startHour, endHour } = visibleHourRange(
    columns.flatMap((column) => column.events.map((item) => item.segment))
  );
  const gridMinutes = (endHour - startHour) * 60;
  const gridHeight = (gridMinutes / 60) * HOUR_PX;
  const toPx = (minute) => ((minute - startHour * 60) / 60) * HOUR_PX;
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);

  function handleColumnClick(event, dayKey) {
    if (event.target.closest('.sc-event')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const offset = Math.max(0, Math.min(gridHeight - 1, event.clientY - rect.top));
    const rawMinute = startHour * 60 + (offset / HOUR_PX) * 60;
    const minute = Math.floor(rawMinute / SNAP_MINUTES) * SNAP_MINUTES;
    const startsAt = localToUtc(dayKey, minute, timeZone);
    const endsAt = new Date(startsAt.valueOf() + DEFAULT_NEW_DURATION * 60000);
    onCreateAt({ startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() });
  }

  return (
    <div className="sc-week-scroll">
      <div className="sc-week">
        <div className="sc-week-head">
          <div className="sc-gutter-head" />
          {days.map((dayKey) => {
            const weekday = WEEKDAYS[isoWeekday(dayKey) - 1];
            const [, month, day] = dayKey.split('-');
            return (
              <div
                key={dayKey}
                className={`sc-day-head${dayKey === todayKey ? ' is-today' : ''}`}
                aria-current={dayKey === todayKey ? 'date' : undefined}
              >
                <span>{weekday.short}</span>
                <strong>
                  {day}/{month}
                </strong>
              </div>
            );
          })}
        </div>

        <div className="sc-week-body">
          <div className="sc-gutter" style={{ height: gridHeight }} aria-hidden="true">
            {hours.map((hour) => (
              <span key={hour} style={{ top: (hour - startHour) * HOUR_PX }}>
                {formatMinute(hour * 60)}
              </span>
            ))}
          </div>

          {columns.map(({ dayKey, events, windows }) => (
            <div
              key={dayKey}
              className={`sc-day-col${dayKey === todayKey ? ' is-today' : ''}`}
              style={{ height: gridHeight, '--sc-hour': `${HOUR_PX}px` }}
              onClick={(event) => handleColumnClick(event, dayKey)}
              role="presentation"
            >
              {windows.map((window) => {
                const top = Math.max(0, toPx(window.startMinute));
                const bottom = Math.min(gridHeight, toPx(window.endMinute));
                if (bottom <= top) return null;
                return (
                  <div
                    key={window.id}
                    className="sc-free"
                    style={{ top, height: bottom - top }}
                    title={`Rảnh ${formatMinute(window.startMinute)} – ${formatMinute(window.endMinute)}`}
                  />
                );
              })}
              {events.map(({ schedule, segment }) => {
                const subject = subjectsById.get(schedule.subjectId);
                const height = Math.max(
                  MIN_EVENT_PX,
                  toPx(segment.endMinute) - toPx(segment.startMinute)
                );
                return (
                  <button
                    key={`${schedule.id}-${dayKey}`}
                    type="button"
                    className="sc-event"
                    style={{
                      top: toPx(segment.startMinute),
                      height,
                      '--sc-color': subjectColor(schedule.subjectId),
                    }}
                    onClick={() => onSelect(schedule)}
                    aria-label={`${schedule.title}, ${formatMinute(segment.startMinute)} đến ${formatMinute(segment.endMinute)}`}
                  >
                    <strong>{schedule.title}</strong>
                    <span>
                      {segment.continuesBefore ? '… ' : ''}
                      {formatMinute(segment.startMinute)} –{' '}
                      {segment.endMinute === 1440 ? '24:00' : formatMinute(segment.endMinute)}
                      {segment.continuesAfter ? ' …' : ''}
                    </span>
                    {subject && height >= 56 ? <em>{subject.name}</em> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
