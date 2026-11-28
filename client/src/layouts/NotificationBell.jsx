import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/useAuth';
import { groupsApi } from '../features/groups/groupsApi';
import {
  DEFAULT_TIME_ZONE,
  dateKeyOf,
  errorMessage,
  formatDateKey,
} from '../features/schedule/scheduleUtils';
import { api } from '../services/api';
import {
  NOTIFICATION_WINDOW_DAYS,
  buildNotificationFeed,
  formatBadgeCount,
  formatDueBadge,
} from './notificationUtils';

const MAX_ITEMS_PER_SECTION = 5;

async function fetchNotificationFeed() {
  const now = new Date();
  const dueBefore = new Date(now.valueOf() + NOTIFICATION_WINDOW_DAYS * 86400000).toISOString();
  const [invitations, todoTasks, inProgressTasks] = await Promise.all([
    groupsApi.myInvitations(),
    api.get(`/tasks?status=TODO&dueBefore=${encodeURIComponent(dueBefore)}&limit=50`),
    api.get(`/tasks?status=IN_PROGRESS&dueBefore=${encodeURIComponent(dueBefore)}&limit=50`),
  ]);

  return {
    ...buildNotificationFeed({
      invitations,
      tasks: [...todoTasks, ...inProgressTasks],
      now,
    }),
    fetchedAt: now.toISOString(),
  };
}

function BellIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5" />
      <path d="M9.5 17a2.5 2.5 0 0 0 5 0" />
    </svg>
  );
}

export default function NotificationBell() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const timeZone = user?.timeZone || DEFAULT_TIME_ZONE;

  const containerRef = useRef(null);

  const [isOpen, setOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [feed, setFeed] = useState({
    invitations: [],
    overdueTasks: [],
    upcomingTasks: [],
    totalCount: 0,
    fetchedAt: null,
  });
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyInvitationId, setBusyInvitationId] = useState(null);

  const reload = useCallback(() => {
    setLoading(true);
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    let active = true;
    fetchNotificationFeed()
      .then((next) => {
        if (!active) return;
        setFeed(next);
        setError('');
      })
      .catch((err) => {
        if (active) setError(errorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pathname, refreshKey]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  function handleToggle() {
    setOpen((open) => {
      const next = !open;
      if (next) {
        setActionError('');
        reload();
      }
      return next;
    });
  }

  async function handleRespond(invitation, status) {
    setBusyInvitationId(invitation.id);
    setActionError('');
    try {
      await groupsApi.respondInvitation(invitation.id, status);
      reload();
      if (status === 'ACTIVE' && pathname === '/groups') {
        navigate(`/groups/${invitation.group.id}`);
        setOpen(false);
      }
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusyInvitationId(null);
    }
  }

  const badgeText = formatBadgeCount(feed.totalCount);
  const hasNotifications = feed.totalCount > 0;
  const referenceNow = feed.fetchedAt;

  return (
    <div className="nt-wrap" ref={containerRef}>
      <button
        className={`icon-button notification-button${isOpen ? ' is-open' : ''}`}
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={hasNotifications ? `Thông báo (${feed.totalCount} mục cần chú ý)` : 'Thông báo'}
        title="Thông báo"
      >
        <BellIcon />
        {hasNotifications ? <span className="nt-badge">{badgeText}</span> : null}
      </button>

      {isOpen ? (
        <section className="nt-popover" role="dialog" aria-label="Thông báo">
          <header className="nt-head">
            <div>
              <strong>Thông báo</strong>
              {hasNotifications ? <span className="nt-count">{feed.totalCount}</span> : null}
            </div>
            <button
              type="button"
              className="nt-refresh"
              onClick={reload}
              disabled={isLoading}
              aria-label="Tải lại thông báo"
            >
              {isLoading ? 'Đang tải...' : 'Làm mới'}
            </button>
          </header>

          {actionError ? (
            <p className="nt-alert" role="alert">
              {actionError}
            </p>
          ) : null}

          <div className="nt-body">
            {error && !hasNotifications ? (
              <div className="nt-state">
                <p>{error}</p>
                <button type="button" className="nt-btn" onClick={reload}>
                  Thử lại
                </button>
              </div>
            ) : !isLoading && !hasNotifications ? (
              <div className="nt-state">
                <p>Không có thông báo mới. Bạn chưa có lời mời nhóm hay việc sắp đến hạn.</p>
              </div>
            ) : (
              <>
                {feed.invitations.length > 0 ? (
                  <div className="nt-group">
                    <div className="nt-group-head">
                      <span>Lời mời vào nhóm ({feed.invitations.length})</span>
                      <Link to="/groups" onClick={() => setOpen(false)}>
                        Xem tất cả
                      </Link>
                    </div>
                    <ul className="nt-list">
                      {feed.invitations.slice(0, MAX_ITEMS_PER_SECTION).map((invitation) => (
                        <li key={invitation.id} className="nt-item nt-item-invite">
                          <Link
                            className="nt-item-link"
                            to="/groups"
                            onClick={() => setOpen(false)}
                          >
                            <strong>{invitation.group.name}</strong>
                            <span>
                              {invitation.invitedBy
                                ? `${invitation.invitedBy.name} đã mời bạn tham gia`
                                : 'Bạn nhận được lời mời vào nhóm'}
                            </span>
                          </Link>
                          <div className="nt-item-actions">
                            <button
                              type="button"
                              className="nt-btn nt-btn-primary"
                              disabled={busyInvitationId === invitation.id}
                              onClick={() => handleRespond(invitation, 'ACTIVE')}
                            >
                              Chấp nhận
                            </button>
                            <button
                              type="button"
                              className="nt-btn nt-btn-danger"
                              disabled={busyInvitationId === invitation.id}
                              onClick={() => handleRespond(invitation, 'DECLINED')}
                            >
                              Từ chối
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {feed.overdueTasks.length > 0 ? (
                  <div className="nt-group">
                    <div className="nt-group-head">
                      <span className="nt-danger-label">
                        Công việc quá hạn ({feed.overdueTasks.length})
                      </span>
                      <Link to="/tasks" onClick={() => setOpen(false)}>
                        Xem tất cả
                      </Link>
                    </div>
                    <ul className="nt-list">
                      {feed.overdueTasks.slice(0, MAX_ITEMS_PER_SECTION).map((task) => (
                        <li key={task.id} className="nt-item">
                          <Link
                            className="nt-item-link"
                            to="/tasks"
                            onClick={() => setOpen(false)}
                          >
                            <strong>{task.title}</strong>
                            <span className="nt-danger-label">
                              {formatDueBadge(task.dueAt, referenceNow, timeZone)} · Hạn{' '}
                              {formatDateKey(dateKeyOf(task.dueAt, timeZone))}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {feed.upcomingTasks.length > 0 ? (
                  <div className="nt-group">
                    <div className="nt-group-head">
                      <span>Sắp đến hạn ({feed.upcomingTasks.length})</span>
                      <Link to="/tasks" onClick={() => setOpen(false)}>
                        Xem tất cả
                      </Link>
                    </div>
                    <ul className="nt-list">
                      {feed.upcomingTasks.slice(0, MAX_ITEMS_PER_SECTION).map((task) => (
                        <li key={task.id} className="nt-item">
                          <Link
                            className="nt-item-link"
                            to="/tasks"
                            onClick={() => setOpen(false)}
                          >
                            <strong>{task.title}</strong>
                            <span>{formatDueBadge(task.dueAt, referenceNow, timeZone)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
