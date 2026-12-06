import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import DataPanel, { ErrorBlock } from '../../dashboard/components/DataPanel';
import '../../dashboard/dashboard.css';
import {
  formatDateKey,
  formatDayLabel,
  formatDuration,
  subjectColor,
} from '../../schedule/scheduleUtils';
import { useAsyncData } from '../../schedule/useAsyncData';
import { analyticsApi } from '../analyticsApi';
import {
  ANALYTICS_RANGES,
  buildDailyChartBars,
  formatShortDuration,
  percentage,
} from '../analyticsUtils';
import '../analytics.css';
import Icon from '../../../components/Icon';

function KpiSkeleton() {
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

export default function AnalyticsPage() {
  const [days, setDays] = useState(7);
  const fetcher = useCallback(() => analyticsApi.summary(days), [days]);
  const state = useAsyncData(fetcher);

  const isInitialLoading = state.isLoading && !state.data;
  const data = state.data;
  const bars = data ? buildDailyChartBars(data.studyTime.daily) : [];

  return (
    <main className="workspace-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDYPTIT</p>
          <h1>Thống kê học tập</h1>
          <p className="page-description">
            Theo dõi thời gian học, tỉ lệ hoàn thành công việc, tiến độ mục tiêu và hoạt động nhóm.
          </p>
        </div>
        <div className="an-range-tabs" role="group" aria-label="Chọn khoảng thời gian thống kê">
          {ANALYTICS_RANGES.map((option) => (
            <button
              key={option.days}
              type="button"
              className={days === option.days ? 'is-active' : ''}
              aria-pressed={days === option.days}
              onClick={() => setDays(option.days)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isInitialLoading ? (
        <div className="overview-grid" aria-busy="true">
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
        </div>
      ) : state.error ? (
        <div className="sd-block-error">
          <ErrorBlock error={state.error} onRetry={state.reload} />
        </div>
      ) : (
        <div className={state.isLoading ? 'an-dim' : undefined} aria-busy={state.isLoading}>
          <div className="overview-grid">
            <Link className="overview-card sd-card-link" to="/schedule">
              <span className="overview-icon blue" aria-hidden="true">
                <Icon name="clock" />
              </span>
              <div>
                <p>Thời gian học ({days} ngày)</p>
                <strong>{formatShortDuration(data.studyTime.totalMinutes)}</strong>
              </div>
              <span className="card-note">
                {data.studyTime.sessionCount} buổi · TB{' '}
                {formatShortDuration(data.studyTime.avgMinutesPerDay)}/ngày
              </span>
            </Link>

            <Link className="overview-card sd-card-link" to="/tasks">
              <span className="overview-icon orange" aria-hidden="true">
                <Icon name="tasks" />
              </span>
              <div>
                <p>Hoàn thành công việc</p>
                <strong>{data.tasks.completionRate}%</strong>
              </div>
              <span className={`card-note${data.tasks.overdue > 0 ? ' an-note-danger' : ''}`}>
                {data.tasks.done}/{data.tasks.total} đã xong
                {data.tasks.overdue > 0 ? ` · ${data.tasks.overdue} quá hạn` : ''}
              </span>
            </Link>

            <Link className="overview-card sd-card-link" to="/goals">
              <span className="overview-icon green" aria-hidden="true">
                <Icon name="target" />
              </span>
              <div>
                <p>Tiến độ mục tiêu TB</p>
                <strong>{data.goals.averageProgress}%</strong>
              </div>
              <span className="card-note">
                {data.goals.completed}/{data.goals.total} mục tiêu hoàn thành
              </span>
            </Link>

            <Link className="overview-card sd-card-link" to="/groups">
              <span className="overview-icon violet" aria-hidden="true">
                <Icon name="users" />
              </span>
              <div>
                <p>Nhiệm vụ nhóm của tôi</p>
                <strong>
                  {data.groups.myAssignedDone}/{data.groups.myAssignedTotal}
                </strong>
              </div>
              <span
                className={`card-note${data.groups.myAssignedOverdue > 0 ? ' an-note-danger' : ''}`}
              >
                {data.groups.groupCount} nhóm
                {data.groups.myAssignedOverdue > 0
                  ? ` · ${data.groups.myAssignedOverdue} quá hạn`
                  : ` · ${data.groups.totalTasks} việc nhóm`}
              </span>
            </Link>
          </div>

          <div className="an-grid">
            <DataPanel
              title="Thời gian học theo ngày"
              subtitle={`${formatDateKey(data.range.fromDateKey)} – ${formatDateKey(
                data.range.toDateKey
              )}`}
              aside={
                <Link className="sd-more" to="/schedule">
                  Mở lịch học
                </Link>
              }
              state={state}
              isEmpty={(value) => value.studyTime.totalMinutes === 0}
              empty={
                <>
                  <span className="sd-empty-icon" aria-hidden="true">
                    <Icon name="calendar" />
                  </span>
                  <p>Chưa có buổi học nào trong {days} ngày gần đây.</p>
                  <div className="sd-empty-actions">
                    <Link className="sd-btn sd-btn-primary" to="/schedule">
                      Thêm buổi học
                    </Link>
                    <Link className="sd-btn" to="/schedule?planner=1">
                      Dùng Smart Planner
                    </Link>
                  </div>
                </>
              }
            >
              {() => (
                <div className="an-chart">
                  <div
                    className="an-chart-bars"
                    style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
                  >
                    {bars.map((bar) => (
                      <div
                        key={bar.dateKey}
                        className="an-bar-col"
                        title={`${formatDayLabel(bar.dateKey)}: ${formatDuration(bar.minutes)} (${
                          bar.sessions
                        } buổi)`}
                      >
                        {days <= 7 && bar.minutes > 0 ? (
                          <span className="an-bar-value">{formatShortDuration(bar.minutes)}</span>
                        ) : null}
                        <div className="an-bar-track">
                          <div
                            className={`an-bar-fill${bar.isPeak ? ' is-peak' : ''}${
                              bar.minutes === 0 ? ' is-empty' : ''
                            }`}
                            style={
                              bar.minutes > 0 ? { height: `${bar.heightPercent}%` } : undefined
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    className="an-chart-labels"
                    style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
                  >
                    {bars.map((bar) => (
                      <span key={bar.dateKey} className="an-bar-label">
                        {bar.showLabel ? (
                          <>
                            {days <= 7 ? <b>{bar.weekday}</b> : null}
                            {bar.shortDate}
                          </>
                        ) : null}
                      </span>
                    ))}
                  </div>
                  <div className="an-chart-foot">
                    <span>
                      Tổng: <strong>{formatDuration(data.studyTime.totalMinutes)}</strong>
                    </span>
                    <span>
                      Trung bình:{' '}
                      <strong>{formatDuration(data.studyTime.avgMinutesPerDay)} / ngày</strong>
                    </span>
                  </div>
                </div>
              )}
            </DataPanel>

            <DataPanel
              title="Phân bổ công việc cá nhân"
              subtitle="Tất cả công việc hiện có của bạn"
              aside={
                <Link className="sd-more" to="/tasks">
                  Quản lý việc
                </Link>
              }
              state={state}
              isEmpty={(value) => value.tasks.total === 0}
              empty={
                <>
                  <span className="sd-empty-icon" aria-hidden="true">
                    <Icon name="tasks" />
                  </span>
                  <p>Bạn chưa tạo công việc nào.</p>
                  <div className="sd-empty-actions">
                    <Link className="sd-btn sd-btn-primary" to="/tasks">
                      Thêm công việc
                    </Link>
                  </div>
                </>
              }
            >
              {(value) => {
                const { total, done, inProgress, todo, overdue, estimatedMinutesRemaining } =
                  value.tasks;
                return (
                  <>
                    <div
                      className="an-stacked"
                      role="img"
                      aria-label={`Hoàn thành ${done}, đang làm ${inProgress}, chưa làm ${todo} trên tổng ${total} công việc`}
                    >
                      <span
                        className="an-seg-done"
                        style={{ width: `${percentage(done, total)}%` }}
                      />
                      <span
                        className="an-seg-progress"
                        style={{ width: `${percentage(inProgress, total)}%` }}
                      />
                      <span
                        className="an-seg-todo"
                        style={{ width: `${percentage(todo, total)}%` }}
                      />
                    </div>
                    <ul className="an-stat-rows">
                      <li>
                        <span className="an-stat-label">
                          <i className="an-dot an-dot-done" aria-hidden="true" />
                          Hoàn thành
                        </span>
                        <strong>
                          {done} ({percentage(done, total)}%)
                        </strong>
                      </li>
                      <li>
                        <span className="an-stat-label">
                          <i className="an-dot an-dot-progress" aria-hidden="true" />
                          Đang thực hiện
                        </span>
                        <strong>
                          {inProgress} ({percentage(inProgress, total)}%)
                        </strong>
                      </li>
                      <li>
                        <span className="an-stat-label">
                          <i className="an-dot an-dot-todo" aria-hidden="true" />
                          Chưa bắt đầu
                        </span>
                        <strong>
                          {todo} ({percentage(todo, total)}%)
                        </strong>
                      </li>
                      <li>
                        <span className="an-stat-label">
                          <i className="an-dot an-dot-overdue" aria-hidden="true" />
                          Quá hạn (chưa xong)
                        </span>
                        <strong className={overdue > 0 ? 'an-note-danger' : undefined}>
                          {overdue}
                        </strong>
                      </li>
                    </ul>
                    <p className="an-subnote">
                      Khối lượng còn lại ước tính:{' '}
                      <strong>{formatDuration(estimatedMinutesRemaining)}</strong>
                    </p>
                  </>
                );
              }}
            </DataPanel>
          </div>

          <div className="an-grid an-grid-equal">
            <DataPanel
              title="Thời gian học theo môn học"
              subtitle={`Trong ${days} ngày gần đây`}
              aside={
                <Link className="sd-more" to="/subjects">
                  Xem môn học
                </Link>
              }
              state={state}
              isEmpty={(value) => value.studyTime.bySubject.length === 0}
              empty={
                <>
                  <span className="sd-empty-icon" aria-hidden="true">
                    <Icon name="book" />
                  </span>
                  <p>Chưa có buổi học nào để phân bổ theo môn.</p>
                  <div className="sd-empty-actions">
                    <Link className="sd-btn sd-btn-primary" to="/schedule">
                      Lên lịch học
                    </Link>
                  </div>
                </>
              }
            >
              {(value) => (
                <ul className="an-subject-list">
                  {value.studyTime.bySubject.map((item) => {
                    const share = percentage(item.minutes, value.studyTime.totalMinutes);
                    const color = subjectColor(item.subjectId);
                    return (
                      <li key={item.subjectId ?? '__none__'} className="an-subject-item">
                        <div className="an-subject-top">
                          <span className="an-subject-name">
                            <i
                              className="an-dot"
                              style={{ background: color }}
                              aria-hidden="true"
                            />
                            <span>
                              {item.name}
                              {item.code ? ` (${item.code})` : ''}
                            </span>
                          </span>
                          <span className="an-subject-meta">
                            {formatShortDuration(item.minutes)} · {item.sessions} buổi ({share}%)
                          </span>
                        </div>
                        <div className="an-meter">
                          <i style={{ width: `${Math.max(4, share)}%`, background: color }} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </DataPanel>

            <DataPanel
              title="Mục tiêu & Nhóm học tập"
              subtitle="Tiến độ mục tiêu cá nhân và nhiệm vụ trong nhóm"
              aside={
                <Link className="sd-more" to="/goals">
                  Xem mục tiêu
                </Link>
              }
              state={state}
              isEmpty={(value) => value.goals.total === 0 && value.groups.groupCount === 0}
              empty={
                <>
                  <span className="sd-empty-icon" aria-hidden="true">
                    <Icon name="target" />
                  </span>
                  <p>Bạn chưa có mục tiêu hoặc nhóm học tập nào.</p>
                  <div className="sd-empty-actions">
                    <Link className="sd-btn sd-btn-primary" to="/goals">
                      Đặt mục tiêu
                    </Link>
                    <Link className="sd-btn" to="/groups">
                      Nhóm học tập
                    </Link>
                  </div>
                </>
              }
            >
              {(value) => (
                <>
                  {value.goals.items.length === 0 ? (
                    <p className="sd-inline-empty">
                      Chưa có mục tiêu nào. <Link to="/goals">Đặt mục tiêu đầu tiên</Link>
                    </p>
                  ) : (
                    <ul className="sd-list">
                      {value.goals.items.slice(0, 5).map((goal) => (
                        <li key={goal.id}>
                          <span className="sd-item-main">
                            <strong>{goal.title}</strong>
                            <span
                              className="sd-progress"
                              role="progressbar"
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={goal.progress}
                              aria-label={`Tiến độ ${goal.title}`}
                            >
                              <i style={{ width: `${goal.progress}%` }} />
                            </span>
                          </span>
                          <span className="sd-percent">{goal.progress}%</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="an-divider" />

                  <div className="an-group-boxes">
                    <div className="an-mini-box">
                      <span>Nhóm đang tham gia</span>
                      <strong>{value.groups.groupCount}</strong>
                    </div>
                    <div className="an-mini-box">
                      <span>Nhiệm vụ nhóm</span>
                      <strong>{value.groups.totalTasks}</strong>
                    </div>
                    <div className="an-mini-box">
                      <span>Việc giao cho tôi</span>
                      <strong>
                        {value.groups.myAssignedOpen} mở / {value.groups.myAssignedDone} xong
                      </strong>
                    </div>
                  </div>
                  <p className="sd-group-line">
                    <span>
                      Trạng thái việc nhóm: {value.groups.statusBreakdown.done} xong ·{' '}
                      {value.groups.statusBreakdown.inProgress} đang làm ·{' '}
                      {value.groups.statusBreakdown.todo} cần làm
                    </span>
                    <Link to="/groups">Xem nhóm →</Link>
                  </p>
                </>
              )}
            </DataPanel>
          </div>
        </div>
      )}
    </main>
  );
}
