import { useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import {
  DEFAULT_TIME_ZONE,
  dateKeyOf,
  dayRangeUtc,
  formatDateKey,
  formatDateTime,
  formatDayLabel,
  formatDuration,
  formatSessionRange,
  formatTime,
} from '../../schedule/scheduleUtils';
import { useAsyncData } from '../../schedule/useAsyncData';
import { useTodayKey } from '../../schedule/useTodayKey';
import DataPanel, { ErrorBlock } from '../components/DataPanel';
import { dashboardApi } from '../dashboardApi';
import { activeGoals, cappedCount, goalProgress, taskStatusLabel } from '../dashboardUtils';
import '../dashboard.css';
import Icon from '../../../components/Icon';

function StatCard({ to, icon, tone, label, value, note }) {
  return (
    <Link className="overview-card sd-card-link" to={to}>
      <span className={`overview-icon ${tone}`} aria-hidden="true">
        {icon}
      </span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
      <span className="card-note">{note}</span>
    </Link>
  );
}

function StatSkeletonCard() {
  return (
    <section className="overview-card" aria-hidden="true">
      <span className="overview-icon sd-skeleton" />
      <div className="sd-skeleton-lines">
        <span className="sd-skeleton sd-skeleton-short" />
        <span className="sd-skeleton sd-skeleton-number" />
      </div>
      <span className="card-note">
        <span className="sd-skeleton sd-skeleton-short" />
      </span>
    </section>
  );
}

function EmptyMessage({ icon, message, children }) {
  return (
    <>
      <span className="sd-empty-icon" aria-hidden="true">
        {icon}
      </span>
      <p>{message}</p>
      <div className="sd-empty-actions">{children}</div>
    </>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const timeZone = user?.timeZone || DEFAULT_TIME_ZONE;
  const todayKey = useTodayKey(timeZone);

  const summary = useAsyncData(dashboardApi.summary);
  const fetchToday = useCallback(
    () => dashboardApi.schedulesInRange(dayRangeUtc(todayKey, timeZone)),
    [todayKey, timeZone]
  );
  const today = useAsyncData(fetchToday);

  const summaryLoading = summary.isLoading && !summary.data;
  const data = summary.data;

  return (
    <main className="workspace-page dashboard-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BẢNG ĐIỀU KHIỂN CỦA BẠN</p>
          <h1>Tổng quan học tập</h1>
          <p className="page-description">
            Chào mừng bạn trở lại. Đây là không gian để sắp xếp hành trình học tập.
          </p>
        </div>
        <button className="primary-action" type="button" onClick={() => navigate('/schedule')}>
          ＋ <span>Lên lịch học</span>
        </button>
      </div>

      {summaryLoading ? (
        <div className="overview-grid" aria-busy="true">
          <StatSkeletonCard />
          <StatSkeletonCard />
          <StatSkeletonCard />
          <StatSkeletonCard />
        </div>
      ) : summary.error ? (
        <div className="sd-block-error">
          <ErrorBlock error={summary.error} onRetry={summary.reload} />
        </div>
      ) : (
        <div className="overview-grid">
          <StatCard
            to="/subjects"
            icon={<Icon name="book" />}
            tone="blue"
            label="Môn học"
            value={data.subjectCount}
            note="Môn học của bạn"
          />
          <StatCard
            to="/tasks"
            icon={<Icon name="tasks" />}
            tone="orange"
            label="Công việc cần làm"
            value={data.openTaskCount}
            note="Chưa hoàn thành"
          />
          <StatCard
            to="/schedule"
            icon={<Icon name="calendar" />}
            tone="violet"
            label="Lịch học sắp tới"
            value={cappedCount(data.upcomingSchedules)}
            note="Trong 7 ngày tới"
          />
          <StatCard
            to="/goals"
            icon={<Icon name="target" />}
            tone="green"
            label="Mục tiêu đang tiến hành"
            value={cappedCount(activeGoals(data.goals))}
            note="Chưa đạt 100%"
          />
        </div>
      )}

      <div className="dashboard-lower-grid">
        <DataPanel
          title="Lịch trình hôm nay"
          subtitle="Các hoạt động học tập của bạn"
          aside={<span className="panel-date">{formatDayLabel(todayKey)}</span>}
          state={today}
          isEmpty={(items) => items.length === 0}
          empty={
            <EmptyMessage
              icon={<Icon name="calendar" />}
              message="Hôm nay bạn chưa có buổi học nào."
            >
              <Link className="sd-btn sd-btn-primary" to="/schedule">
                Thêm buổi học
              </Link>
              <Link className="sd-btn" to="/schedule?planner=1">
                Dùng Smart Planner
              </Link>
            </EmptyMessage>
          }
        >
          {(items) => (
            <ul className="sd-list">
              {items.map((item) => (
                <li key={item.id}>
                  <span className="sd-time">
                    {formatTime(item.startsAt, timeZone)}
                    <small>{formatTime(item.endsAt, timeZone)}</small>
                  </span>
                  <span className="sd-item-main">
                    <strong>{item.title}</strong>
                    <small>
                      {formatDuration(
                        Math.round((new Date(item.endsAt) - new Date(item.startsAt)) / 60000)
                      )}
                      {item.location ? ` · ${item.location}` : ''}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DataPanel>

        <DataPanel
          title="Việc cần hoàn thành"
          subtitle="Quá hạn và đến hạn trong 7 ngày tới"
          aside={
            <Link className="sd-more" to="/tasks">
              Xem tất cả
            </Link>
          }
          state={summary}
          isEmpty={(value) =>
            value.upcomingTasks.length === 0 && (value.overdueTasks ?? []).length === 0
          }
          empty={
            <EmptyMessage
              icon={<Icon name="tasks" />}
              message="Bạn chưa có công việc nào sắp đến hạn."
            >
              <Link className="sd-btn sd-btn-primary" to="/tasks">
                Quản lý công việc
              </Link>
            </EmptyMessage>
          }
        >
          {(value) => (
            <ul className="sd-list">
              {(value.overdueTasks ?? []).map((task) => (
                <li key={task.id}>
                  <span className="sd-item-main">
                    <strong>{task.title}</strong>
                    <small>
                      Hạn {formatDateTime(task.dueAt, timeZone)} ·{' '}
                      {formatDuration(task.estimatedMinutes)}
                    </small>
                  </span>
                  <span className="sd-pill sd-pill-overdue">Quá hạn</span>
                </li>
              ))}
              {value.upcomingTasks.map((task) => (
                <li key={task.id}>
                  <span className="sd-item-main">
                    <strong>{task.title}</strong>
                    <small>
                      Hạn {formatDateTime(task.dueAt, timeZone)} ·{' '}
                      {formatDuration(task.estimatedMinutes)}
                    </small>
                  </span>
                  <span className={`sd-pill sd-pill-${String(task.status).toLowerCase()}`}>
                    {taskStatusLabel(task.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DataPanel>
      </div>

      <div className="dashboard-lower-grid sd-second-row">
        <DataPanel
          title="Lịch học sắp tới"
          subtitle="7 ngày tới, tính từ bây giờ"
          aside={
            <Link className="sd-more" to="/schedule">
              Mở lịch
            </Link>
          }
          state={summary}
          isEmpty={(value) => value.upcomingSchedules.length === 0}
          empty={
            <EmptyMessage
              icon={<Icon name="calendar" />}
              message="Chưa có buổi học nào trong 7 ngày tới."
            >
              <Link className="sd-btn sd-btn-primary" to="/schedule">
                Tạo lịch học
              </Link>
              <Link className="sd-btn" to="/schedule?planner=1">
                Dùng Smart Planner
              </Link>
            </EmptyMessage>
          }
        >
          {(value) => (
            <ul className="sd-list">
              {value.upcomingSchedules.map((item) => (
                <li key={item.id}>
                  <span className="sd-item-main">
                    <strong>{item.title}</strong>
                    <small>
                      {formatSessionRange(item.startsAt, item.endsAt, timeZone)}
                      {item.location ? ` · ${item.location}` : ''}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DataPanel>

        <DataPanel
          title="Mục tiêu & nhóm"
          subtitle="Tiến độ mục tiêu và nhiệm vụ nhóm"
          aside={
            <Link className="sd-more" to="/goals">
              Xem mục tiêu
            </Link>
          }
          state={summary}
          isEmpty={(value) => value.goals.length === 0 && value.groupTaskCount === 0}
          empty={
            <EmptyMessage
              icon={<Icon name="target" />}
              message="Bạn chưa đặt mục tiêu và chưa có nhiệm vụ nhóm nào."
            >
              <Link className="sd-btn sd-btn-primary" to="/goals">
                Đặt mục tiêu
              </Link>
              <Link className="sd-btn" to="/groups">
                Nhóm học tập
              </Link>
            </EmptyMessage>
          }
        >
          {(value) => (
            <>
              {value.goals.length === 0 ? (
                <p className="sd-inline-empty">
                  Chưa có mục tiêu nào. <Link to="/goals">Đặt mục tiêu đầu tiên</Link>
                </p>
              ) : (
                <ul className="sd-list">
                  {value.goals.map((goal) => {
                    const progress = goalProgress(goal);
                    return (
                      <li key={goal.id} className="sd-goal">
                        <span className="sd-item-main">
                          <strong>{goal.title}</strong>
                          <small>
                            {goal.dueAt
                              ? `Hạn ${formatDateKey(dateKeyOf(goal.dueAt, timeZone))}`
                              : 'Không đặt hạn'}
                            {goal.status === 'COMPLETED' ? ' · Đã hoàn thành' : ''}
                          </small>
                          <span
                            className="sd-progress"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={progress}
                            aria-label={`Tiến độ ${goal.title}`}
                          >
                            <i style={{ width: `${progress}%` }} />
                          </span>
                        </span>
                        <span className="sd-percent">{progress}%</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="sd-group-line">
                <span>Nhiệm vụ trong các nhóm của bạn</span>
                <Link to="/groups">
                  <strong>{value.groupTaskCount}</strong> · Xem nhóm
                </Link>
              </p>
            </>
          )}
        </DataPanel>
      </div>
    </main>
  );
}
