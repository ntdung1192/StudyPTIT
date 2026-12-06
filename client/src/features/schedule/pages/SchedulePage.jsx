import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import ConfirmModal from '../../groups/components/ConfirmModal';
import '../../groups/groups.css';
import AvailabilityPanel from '../components/AvailabilityPanel';
import PlannerDrawer from '../components/PlannerDrawer';
import ScheduleDetailModal from '../components/ScheduleDetailModal';
import ScheduleFormModal from '../components/ScheduleFormModal';
import WeekCalendar from '../components/WeekCalendar';
import { scheduleApi } from '../scheduleApi';
import {
  DEFAULT_TIME_ZONE,
  addDays,
  dateKeyOf,
  errorMessage,
  formatSessionRange,
  formatWeekRange,
  localToUtc,
  minuteOfDay,
  startOfWeek,
  weekRangeUtc,
} from '../scheduleUtils';
import { useAsyncData } from '../useAsyncData';
import { useTodayKey } from '../useTodayKey';
import '../schedule.css';
import Icon from '../../../components/Icon';

const EMPTY_LIST = [];

export default function SchedulePage() {
  const { user } = useAuth();
  const timeZone = user?.timeZone || DEFAULT_TIME_ZONE;
  const todayKey = useTodayKey(timeZone);

  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState('week'); // 'week' | 'availability'
  const [weekStart, setWeekStart] = useState(() => startOfWeek(todayKey));
  const [modal, setModal] = useState(null); // { type: 'create' | 'detail' | 'edit' | 'delete', ... }
  const [plannerOpen, setPlannerOpen] = useState(() => searchParams.get('planner') === '1');
  const [notice, setNotice] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setDeleting] = useState(false);

  // Mở Smart Planner từ liên kết `/schedule?planner=1` (nút trên Dashboard) rồi dọn tham số.
  useEffect(() => {
    if (searchParams.get('planner') === '1') setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const range = useMemo(() => weekRangeUtc(weekStart, timeZone), [weekStart, timeZone]);
  const fetchWeek = useCallback(() => scheduleApi.listSchedules(range), [range]);
  const week = useAsyncData(fetchWeek);
  const reference = useAsyncData(scheduleApi.loadReference);
  const availability = useAsyncData(scheduleApi.listAvailability);

  const subjects = reference.data?.subjects ?? EMPTY_LIST;
  const tasks = reference.data?.tasks ?? EMPTY_LIST;
  const subjectsById = useMemo(
    () => new Map(subjects.map((subject) => [subject.id, subject])),
    [subjects]
  );
  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

  const weekReload = week.reload;
  const availabilityReload = availability.reload;

  /** Chuyển lịch tuần tới tuần chứa `iso` (nếu đang xem tuần khác) và tải lại dữ liệu. */
  const showWeekOf = useCallback(
    (iso) => {
      const target = startOfWeek(dateKeyOf(iso, timeZone));
      setTab('week');
      if (target === weekStart) weekReload();
      else setWeekStart(target);
    },
    [timeZone, weekStart, weekReload]
  );

  function openCreate(initial) {
    setNotice('');
    setModal({ type: 'create', initial });
  }

  function openCreateNow() {
    // Gợi ý mặc định: giờ tròn kế tiếp của hôm nay, 60 phút.
    const nextHour = (Math.floor(minuteOfDay(new Date(), timeZone) / 60) + 1) * 60;
    const startsAt = localToUtc(todayKey, Math.min(nextHour, 23 * 60), timeZone);
    openCreate({
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.valueOf() + 60 * 60000).toISOString(),
    });
  }

  function handleSaved(saved, mode) {
    setModal(null);
    setNotice(mode === 'create' ? 'Đã thêm buổi học vào lịch.' : 'Đã cập nhật buổi học.');
    showWeekOf(saved.startsAt);
  }

  async function confirmDelete() {
    setDeleting(true);
    setDeleteError('');
    try {
      await scheduleApi.deleteSchedule(modal.schedule.id);
      setModal(null);
      setNotice('Đã xóa buổi học.');
      weekReload();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function handlePlannerSaved({ count, firstStartsAt }) {
    setPlannerOpen(false);
    setNotice(`Đã lưu ${count} buổi học từ Smart Planner vào lịch.`);
    showWeekOf(firstStartsAt);
  }

  const schedules = week.data ?? EMPTY_LIST;
  const detailSchedule = modal?.schedule;

  return (
    <main className="workspace-page gp-page sc-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDYPTIT</p>
          <h1>Lịch học</h1>
          <p className="page-description">
            Quản lý buổi học theo tuần, khung giờ rảnh và để Smart Planner gợi ý lịch học.
          </p>
        </div>
        <div className="gp-header-actions">
          <button
            type="button"
            className="gp-btn sc-planner-btn"
            onClick={() => {
              setNotice('');
              setPlannerOpen(true);
            }}
          >
            <Icon name="sparkles" /> Smart Planner
          </button>
          <button className="primary-action" type="button" onClick={openCreateNow}>
            ＋ <span>Thêm buổi học</span>
          </button>
        </div>
      </div>

      {notice ? (
        <p className="gp-notice sc-notice" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="gp-icon-btn"
            onClick={() => setNotice('')}
            aria-label="Ẩn thông báo"
          >
            ✕
          </button>
        </p>
      ) : null}

      {reference.error ? (
        <div className="sc-state sc-state-warn" role="alert">
          <p>
            Không tải được danh sách môn học/công việc: {errorMessage(reference.error)} Bạn vẫn có
            thể thêm buổi học nhưng chưa chọn được môn/công việc.
          </p>
          <button type="button" className="gp-btn gp-btn-small" onClick={reference.reload}>
            Thử lại
          </button>
        </div>
      ) : null}

      <div className="gp-tabs" role="tablist" aria-label="Khu vực lịch học">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'week'}
          className={tab === 'week' ? 'active' : ''}
          onClick={() => setTab('week')}
        >
          Lịch tuần
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'availability'}
          className={tab === 'availability' ? 'active' : ''}
          onClick={() => setTab('availability')}
        >
          Khung giờ rảnh
        </button>
      </div>

      {tab === 'week' ? (
        <section className="gp-panel sc-week-panel">
          <div className="sc-toolbar">
            <div className="sc-toolbar-nav">
              <button
                type="button"
                className="gp-btn gp-btn-small"
                onClick={() => setWeekStart((current) => addDays(current, -7))}
              >
                ‹ Tuần trước
              </button>
              <button
                type="button"
                className="gp-btn gp-btn-small"
                onClick={() => setWeekStart(startOfWeek(todayKey))}
                disabled={weekStart === startOfWeek(todayKey)}
              >
                Tuần này
              </button>
              <button
                type="button"
                className="gp-btn gp-btn-small"
                onClick={() => setWeekStart((current) => addDays(current, 7))}
              >
                Tuần sau ›
              </button>
            </div>
            <strong className="sc-toolbar-range">{formatWeekRange(weekStart)}</strong>
            <span className="sc-legend">
              <i className="sc-legend-free" aria-hidden="true" /> Khung giờ rảnh
            </span>
          </div>

          {week.isLoading && !week.data ? (
            <p className="gp-empty" aria-busy="true">
              Đang tải lịch tuần...
            </p>
          ) : week.error ? (
            <div className="sc-state sc-state-error" role="alert">
              <p>{errorMessage(week.error)}</p>
              <button type="button" className="gp-btn gp-btn-small" onClick={week.reload}>
                Thử lại
              </button>
            </div>
          ) : (
            <div className={week.isLoading ? 'sc-dim' : undefined} aria-busy={week.isLoading}>
              <WeekCalendar
                weekStart={weekStart}
                schedules={schedules}
                availability={availability.data ?? EMPTY_LIST}
                subjectsById={subjectsById}
                timeZone={timeZone}
                todayKey={todayKey}
                onSelect={(schedule) => setModal({ type: 'detail', schedule })}
                onCreateAt={openCreate}
              />
              {schedules.length === 0 ? (
                <p className="sc-week-empty">
                  Tuần này chưa có buổi học. Nhấp vào ô trống trên lịch, bấm &quot;Thêm buổi
                  học&quot; hoặc dùng Smart Planner để tạo lịch.
                </p>
              ) : null}
            </div>
          )}
        </section>
      ) : (
        <AvailabilityPanel
          list={availability.data}
          isLoading={availability.isLoading}
          error={availability.error}
          onChanged={availabilityReload}
          onRetry={availabilityReload}
        />
      )}

      {modal?.type === 'create' ? (
        <ScheduleFormModal
          initial={modal.initial}
          subjects={subjects}
          tasks={tasks}
          timeZone={timeZone}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {modal?.type === 'edit' ? (
        <ScheduleFormModal
          schedule={detailSchedule}
          subjects={subjects}
          tasks={tasks}
          timeZone={timeZone}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {modal?.type === 'detail' ? (
        <ScheduleDetailModal
          schedule={detailSchedule}
          subject={subjectsById.get(detailSchedule.subjectId)}
          task={tasksById.get(detailSchedule.taskId)}
          timeZone={timeZone}
          onClose={() => setModal(null)}
          onEdit={() => setModal({ type: 'edit', schedule: detailSchedule })}
          onDelete={() => {
            setDeleteError('');
            setModal({ type: 'delete', schedule: detailSchedule });
          }}
        />
      ) : null}

      {modal?.type === 'delete' ? (
        <ConfirmModal
          title="Xóa buổi học"
          message={
            <>
              Bạn có chắc muốn xóa &quot;{detailSchedule.title}&quot; (
              {formatSessionRange(detailSchedule.startsAt, detailSchedule.endsAt, timeZone)}) không?
              Thao tác này không thể hoàn tác.
              {deleteError ? <span className="sc-inline-error">{deleteError}</span> : null}
            </>
          }
          confirmLabel="Xóa buổi học"
          danger
          busy={isDeleting}
          onConfirm={confirmDelete}
          onCancel={() => setModal({ type: 'detail', schedule: detailSchedule })}
        />
      ) : null}

      {plannerOpen ? (
        <PlannerDrawer
          timeZone={timeZone}
          tasks={tasks}
          subjectsById={subjectsById}
          availabilityCount={availability.data ? availability.data.length : null}
          onClose={() => setPlannerOpen(false)}
          onChanged={weekReload}
          onSaved={handlePlannerSaved}
          onGoAvailability={() => {
            setPlannerOpen(false);
            setTab('availability');
          }}
        />
      ) : null}
    </main>
  );
}
