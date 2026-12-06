import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { scheduleApi } from '../scheduleApi';
import {
  MAX_PLANNER_DAYS,
  PLANNER_REASON_LABELS,
  addDays,
  dateKeyOf,
  errorMessage,
  formatDateTime,
  formatDayLabel,
  formatDuration,
  formatTime,
  groupSuggestionsByDay,
  minutesBetween,
  plannerRangeError,
  subjectColor,
} from '../scheduleUtils';

const STEPS = ['Thiết lập', 'Xem trước', 'Xác nhận'];

/** Tìm thông tin công việc cho các gợi ý; công việc chưa có trong danh sách thì tải riêng. */
async function resolveTaskMap(taskIds, knownTasks) {
  const map = new Map(knownTasks.map((task) => [task.id, task]));
  const missing = [...new Set(taskIds)].filter((id) => !map.has(id));
  const results = await Promise.allSettled(missing.map((id) => scheduleApi.getTask(id)));
  results.forEach((result) => {
    if (result.status === 'fulfilled') map.set(result.value.id, result.value);
  });
  return map;
}

/**
 * Smart Planner 3 bước: (1) chọn khoảng ngày → (2) xem trước gợi ý → (3) xác nhận lưu.
 * Backend chỉ tính gợi ý; "xác nhận lưu" = tạo từng buổi học bằng POST /schedules kèm taskId.
 */
export default function PlannerDrawer({
  timeZone,
  tasks,
  subjectsById,
  availabilityCount,
  onClose,
  onChanged,
  onSaved,
  onGoAvailability,
}) {
  const [from, setFrom] = useState(() => dateKeyOf(new Date(), timeZone));
  const [to, setTo] = useState(() => addDays(dateKeyOf(new Date(), timeZone), 6));
  const [step, setStep] = useState('setup'); // 'setup' | 'preview'
  const [isLoading, setLoading] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]); // gợi ý kèm thông tin công việc
  const [unscheduled, setUnscheduled] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [results, setResults] = useState({}); // taskId -> { status: 'saved' | 'error', message? }
  const [hasTriedSave, setHasTriedSave] = useState(false);

  const busy = isLoading || isSaving;

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  const currentStep = step === 'setup' ? 0 : hasTriedSave ? 2 : 1;
  const pending = rows.filter(
    (row) => selected.has(row.taskId) && results[row.taskId]?.status !== 'saved'
  );
  const groups = groupSuggestionsByDay(rows, timeZone);

  async function handlePreview(event) {
    event.preventDefault();
    const rangeError = plannerRangeError(from, to);
    if (rangeError) {
      setError(rangeError);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await scheduleApi.suggest({ from, to });
      const taskMap = await resolveTaskMap(
        [...data.suggestions, ...data.unscheduledTasks].map((item) => item.taskId),
        tasks
      );
      const nextRows = data.suggestions.map((item) => ({
        ...item,
        task: taskMap.get(item.taskId) ?? null,
      }));
      setRows(nextRows);
      setUnscheduled(
        data.unscheduledTasks.map((item) => ({ ...item, task: taskMap.get(item.taskId) ?? null }))
      );
      setSelected(new Set(nextRows.filter((row) => row.task).map((row) => row.taskId)));
      setResults({});
      setHasTriedSave(false);
      setStep('preview');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  function toggle(taskId) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  async function handleConfirm() {
    if (!pending.length) return;
    setSaving(true);
    setHasTriedSave(true);
    setError('');
    const nextResults = { ...results };
    // Lưu tuần tự để mỗi buổi được backend kiểm tra xung đột độc lập với các buổi trước đó.
    for (const row of pending) {
      try {
        await scheduleApi.createSchedule({
          title: row.task.title,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          taskId: row.taskId,
          subjectId: row.task.subjectId ?? null,
        });
        nextResults[row.taskId] = { status: 'saved' };
      } catch (err) {
        nextResults[row.taskId] = { status: 'error', message: errorMessage(err) };
      }
    }
    setResults(nextResults);
    setSaving(false);

    const savedRows = rows.filter((row) => nextResults[row.taskId]?.status === 'saved');
    const failedCount = pending.filter((row) => nextResults[row.taskId]?.status === 'error').length;
    if (!failedCount) {
      const earliest = savedRows.map((row) => row.startsAt).sort()[0];
      onSaved({ count: savedRows.length, firstStartsAt: earliest });
      return;
    }
    if (savedRows.length) onChanged();
    setError(
      `${failedCount} buổi chưa lưu được. Các buổi còn lại đã được lưu vào lịch; bạn có thể thử lại các buổi lỗi.`
    );
  }

  return (
    <div
      className="sc-drawer-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <aside className="sc-drawer" role="dialog" aria-modal="true" aria-label="Smart Planner">
        <header className="sc-drawer-head">
          <div>
            <h2>Smart Planner</h2>
            <p>Gợi ý lịch học từ công việc, khung giờ rảnh và lịch hiện có.</p>
          </div>
          <button
            type="button"
            className="gp-icon-btn"
            onClick={onClose}
            disabled={busy}
            aria-label="Đóng Smart Planner"
          >
            ✕
          </button>
        </header>

        <ol className="sc-steps" aria-label="Các bước">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={
                index === currentStep ? 'is-current' : index < currentStep ? 'is-done' : ''
              }
              aria-current={index === currentStep ? 'step' : undefined}
            >
              <span>{index + 1}</span>
              {label}
            </li>
          ))}
        </ol>

        {step === 'setup' ? (
          <form className="sc-drawer-body" onSubmit={handlePreview} noValidate>
            <div className="gp-field-row">
              <label className="gp-field">
                <span>Từ ngày *</span>
                <input
                  type="date"
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                    setError('');
                  }}
                />
              </label>
              <label className="gp-field">
                <span>Đến ngày *</span>
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(event) => {
                    setTo(event.target.value);
                    setError('');
                  }}
                />
              </label>
            </div>
            <p className="gp-hint">
              Tối đa {MAX_PLANNER_DAYS} ngày. Planner xếp các công việc chưa hoàn thành có hạn đến
              hết ngày kết thúc (bỏ qua công việc đã có buổi học) vào khung giờ rảnh, trước hạn nộp
              và không trùng lịch hiện có. Gợi ý chưa được lưu cho đến khi bạn xác nhận.
            </p>
            {availabilityCount === 0 ? (
              <div className="sc-state sc-state-warn">
                <p>Bạn chưa khai báo khung giờ rảnh nên Planner không có chỗ để xếp lịch.</p>
                <button type="button" className="gp-btn gp-btn-small" onClick={onGoAvailability}>
                  Khai báo khung giờ rảnh
                </button>
              </div>
            ) : null}
            {error ? (
              <p className="gp-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="sc-drawer-actions">
              <button type="button" className="gp-btn" onClick={onClose} disabled={busy}>
                Hủy
              </button>
              <button type="submit" className="gp-btn gp-btn-primary" disabled={busy}>
                {isLoading ? 'Đang tính gợi ý...' : 'Xem gợi ý'}
              </button>
            </div>
          </form>
        ) : (
          <div className="sc-drawer-body">
            <p className="gp-hint">
              {formatDayLabel(from)} → {formatDayLabel(to)}
            </p>

            {availabilityCount === 0 ? (
              <div className="sc-state sc-state-warn">
                <p>Bạn chưa khai báo khung giờ rảnh nên chưa có gợi ý phù hợp.</p>
                <button type="button" className="gp-btn gp-btn-small" onClick={onGoAvailability}>
                  Khai báo khung giờ rảnh
                </button>
              </div>
            ) : null}

            {rows.length === 0 ? (
              availabilityCount === 0 ? null : unscheduled.length === 0 ? (
                <div className="sc-state">
                  <p>
                    Không có công việc nào cần xếp lịch trong khoảng này. Hãy tạo công việc (chưa
                    hoàn thành, có hạn nộp) rồi thử lại.
                  </p>
                  <Link className="gp-btn gp-btn-small" to="/tasks">
                    Đến trang Công việc
                  </Link>
                </div>
              ) : (
                <div className="sc-state">
                  <p>Planner chưa xếp được công việc nào vào khung giờ rảnh trong khoảng này.</p>
                </div>
              )
            ) : (
              groups.map((group) => (
                <section key={group.dateKey} className="sc-sug-day">
                  <h3>{formatDayLabel(group.dateKey)}</h3>
                  <ul className="gp-list">
                    {group.items.map((row) => {
                      const result = results[row.taskId];
                      const subject = subjectsById.get(row.task?.subjectId);
                      return (
                        <li
                          key={row.taskId}
                          className={`sc-sug${result?.status === 'saved' ? ' is-saved' : ''}`}
                          style={{ '--sc-color': subjectColor(row.task?.subjectId) }}
                        >
                          <label>
                            <input
                              type="checkbox"
                              checked={selected.has(row.taskId)}
                              disabled={busy || !row.task || result?.status === 'saved'}
                              onChange={() => toggle(row.taskId)}
                            />
                            <span className="sc-sug-main">
                              <strong>
                                {row.task ? row.task.title : 'Không tải được thông tin công việc'}
                              </strong>
                              <span>
                                {formatTime(row.startsAt, timeZone)} –{' '}
                                {formatTime(row.endsAt, timeZone)} ·{' '}
                                {formatDuration(minutesBetween(row.startsAt, row.endsAt))}
                                {subject ? ` · ${subject.name}` : ''}
                              </span>
                              {row.task ? (
                                <span className="sc-muted">
                                  Hạn: {formatDateTime(row.task.dueAt, timeZone)}
                                </span>
                              ) : null}
                              {result?.status === 'saved' ? (
                                <span className="sc-ok">✓ Đã lưu vào lịch</span>
                              ) : null}
                              {result?.status === 'error' ? (
                                <span className="sc-inline-error">{result.message}</span>
                              ) : null}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))
            )}

            {unscheduled.length > 0 ? (
              <section className="sc-sug-day">
                <h3>Chưa xếp được ({unscheduled.length})</h3>
                <ul className="gp-list">
                  {unscheduled.map((item) => (
                    <li key={item.taskId} className="sc-sug sc-sug-unscheduled">
                      <span className="sc-sug-main">
                        <strong>{item.task ? item.task.title : 'Công việc không rõ tên'}</strong>
                        <span className="sc-inline-error">
                          {PLANNER_REASON_LABELS[item.reason] ?? item.reason}
                        </span>
                        {item.task ? (
                          <span className="sc-muted">
                            Hạn: {formatDateTime(item.task.dueAt, timeZone)} · cần{' '}
                            {formatDuration(item.task.estimatedMinutes)}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {error ? (
              <p className="gp-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="sc-drawer-actions">
              <button
                type="button"
                className="gp-btn"
                onClick={() => {
                  setStep('setup');
                  setError('');
                }}
                disabled={busy}
              >
                ← Chọn lại ngày
              </button>
              <button
                type="button"
                className="gp-btn gp-btn-primary"
                onClick={handleConfirm}
                disabled={busy || pending.length === 0}
              >
                {isSaving
                  ? 'Đang lưu vào lịch...'
                  : `Xác nhận lưu vào lịch${pending.length ? ` (${pending.length})` : ''}`}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
