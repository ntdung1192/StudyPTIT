import { useState } from 'react';
import Modal from '../../groups/components/Modal';
import { scheduleApi } from '../scheduleApi';
import {
  addMinutesToInput,
  errorMessage,
  fromInputDateTime,
  toInputDateTime,
  validateScheduleForm,
} from '../scheduleUtils';

const DEFAULT_DURATION_MINUTES = 60;

function buildInitialForm(schedule, initial, timeZone) {
  if (schedule) {
    return {
      title: schedule.title ?? '',
      subjectId: schedule.subjectId ?? '',
      taskId: schedule.taskId ?? '',
      startsAt: toInputDateTime(schedule.startsAt, timeZone),
      endsAt: toInputDateTime(schedule.endsAt, timeZone),
      location: schedule.location ?? '',
      notes: schedule.notes ?? '',
    };
  }
  return {
    title: '',
    subjectId: '',
    taskId: '',
    startsAt: toInputDateTime(initial?.startsAt, timeZone),
    endsAt: toInputDateTime(initial?.endsAt, timeZone),
    location: '',
    notes: '',
  };
}

/** Tạo buổi học (không truyền `schedule`) hoặc sửa buổi học (truyền `schedule`). */
export default function ScheduleFormModal({
  schedule,
  initial,
  subjects,
  tasks,
  timeZone,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(() => buildInitialForm(schedule, initial, timeZone));
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setSaving] = useState(false);

  // Công việc chưa xong, cộng thêm công việc đang liên kết (kể cả đã xong) để không mất lựa chọn.
  const taskOptions = tasks.filter(
    (task) => task.status !== 'DONE' || task.id === schedule?.taskId
  );
  const hasUnknownTask = Boolean(form.taskId) && !tasks.some((task) => task.id === form.taskId);
  const hasUnknownSubject =
    Boolean(form.subjectId) && !subjects.some((subject) => subject.id === form.subjectId);

  function update(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    setError('');
  }

  function handleStartChange(value) {
    setForm((prev) => {
      const next = { ...prev, startsAt: value };
      const start = fromInputDateTime(value, timeZone);
      const end = fromInputDateTime(prev.endsAt, timeZone);
      if (start && (!end || new Date(end) <= new Date(start))) {
        next.endsAt = addMinutesToInput(value, DEFAULT_DURATION_MINUTES, timeZone);
      }
      return next;
    });
    setFieldErrors((prev) => ({ ...prev, startsAt: undefined, endsAt: undefined }));
    setError('');
  }

  function handleTaskChange(taskId) {
    const task = tasks.find((item) => item.id === taskId);
    setForm((prev) => ({
      ...prev,
      taskId,
      title: !prev.title.trim() && task ? task.title : prev.title,
      subjectId: !prev.subjectId && task?.subjectId ? task.subjectId : prev.subjectId,
    }));
    setFieldErrors((prev) => ({ ...prev, title: undefined }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const { errors, startsAt, endsAt } = validateScheduleForm(form, timeZone);
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }
    setSaving(true);
    setError('');
    const body = {
      title: form.title.trim(),
      startsAt,
      endsAt,
      subjectId: form.subjectId || null,
      taskId: form.taskId || null,
      location: form.location.trim(),
      notes: form.notes.trim(),
    };
    try {
      const saved = schedule
        ? await scheduleApi.updateSchedule(schedule.id, body)
        : await scheduleApi.createSchedule(body);
      onSaved(saved, schedule ? 'update' : 'create');
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={schedule ? 'Sửa buổi học' : 'Thêm buổi học'} onClose={onClose}>
      <form className="gp-form sc-schedule-form" onSubmit={handleSubmit} noValidate>
        <label className="gp-field">
          <span>Tiêu đề *</span>
          <input
            value={form.title}
            maxLength={200}
            onChange={(event) => update('title', event.target.value)}
            placeholder="Ví dụ: Ôn chương 1 - Cơ sở dữ liệu"
            autoFocus
          />
          {fieldErrors.title ? <small className="sc-field-error">{fieldErrors.title}</small> : null}
        </label>

        <div className="gp-field-row">
          <label className="gp-field">
            <span>Bắt đầu *</span>
            <input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => handleStartChange(event.target.value)}
            />
            {fieldErrors.startsAt ? (
              <small className="sc-field-error">{fieldErrors.startsAt}</small>
            ) : null}
          </label>
          <label className="gp-field">
            <span>Kết thúc *</span>
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => update('endsAt', event.target.value)}
            />
            {fieldErrors.endsAt ? (
              <small className="sc-field-error">{fieldErrors.endsAt}</small>
            ) : null}
          </label>
        </div>

        <div className="gp-field-row">
          <label className="gp-field">
            <span>Môn học</span>
            <select
              value={form.subjectId}
              onChange={(event) => update('subjectId', event.target.value)}
            >
              <option value="">Không liên kết</option>
              {hasUnknownSubject ? <option value={form.subjectId}>Môn học đã chọn</option> : null}
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
          <label className="gp-field">
            <span>Công việc</span>
            <select value={form.taskId} onChange={(event) => handleTaskChange(event.target.value)}>
              <option value="">Không liên kết</option>
              {hasUnknownTask ? <option value={form.taskId}>Công việc đã chọn</option> : null}
              {taskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="gp-field">
          <span>Địa điểm</span>
          <input
            value={form.location}
            maxLength={200}
            onChange={(event) => update('location', event.target.value)}
            placeholder="Thư viện, phòng học, online... (không bắt buộc)"
          />
          {fieldErrors.location ? (
            <small className="sc-field-error">{fieldErrors.location}</small>
          ) : null}
        </label>

        <label className="gp-field">
          <span>Ghi chú</span>
          <textarea
            rows={3}
            value={form.notes}
            maxLength={2000}
            onChange={(event) => update('notes', event.target.value)}
            placeholder="Nội dung cần học, tài liệu cần mang... (không bắt buộc)"
          />
          {fieldErrors.notes ? <small className="sc-field-error">{fieldErrors.notes}</small> : null}
        </label>

        {error ? (
          <p className="gp-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="gp-modal-actions">
          <button type="button" className="gp-btn" onClick={onClose} disabled={isSaving}>
            Hủy
          </button>
          <button type="submit" className="gp-btn gp-btn-primary" disabled={isSaving}>
            {isSaving ? 'Đang lưu...' : schedule ? 'Lưu thay đổi' : 'Thêm buổi học'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
