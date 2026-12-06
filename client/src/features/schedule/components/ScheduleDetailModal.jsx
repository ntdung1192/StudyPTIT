import Modal from '../../groups/components/Modal';
import { formatDuration, formatSessionRange, minutesBetween, subjectColor } from '../scheduleUtils';

export default function ScheduleDetailModal({
  schedule,
  subject,
  task,
  timeZone,
  onClose,
  onEdit,
  onDelete,
}) {
  return (
    <Modal title="Chi tiết buổi học" onClose={onClose}>
      <div className="sc-detail">
        <div className="sc-detail-title">
          <i style={{ background: subjectColor(schedule.subjectId) }} aria-hidden="true" />
          <strong>{schedule.title}</strong>
        </div>
        <dl className="sc-detail-list">
          <div>
            <dt>Thời gian</dt>
            <dd>
              {formatSessionRange(schedule.startsAt, schedule.endsAt, timeZone)}
              <span className="sc-muted">
                {' '}
                ({formatDuration(minutesBetween(schedule.startsAt, schedule.endsAt))})
              </span>
            </dd>
          </div>
          <div>
            <dt>Môn học</dt>
            <dd>{subject ? subject.name : schedule.subjectId ? 'Môn học đã liên kết' : '—'}</dd>
          </div>
          <div>
            <dt>Công việc</dt>
            <dd>{task ? task.title : schedule.taskId ? 'Công việc đã liên kết' : '—'}</dd>
          </div>
          <div>
            <dt>Địa điểm</dt>
            <dd>{schedule.location || '—'}</dd>
          </div>
          <div>
            <dt>Ghi chú</dt>
            <dd className="sc-detail-notes">{schedule.notes || '—'}</dd>
          </div>
        </dl>
      </div>
      <div className="gp-modal-actions">
        <button type="button" className="gp-btn gp-btn-danger" onClick={onDelete}>
          Xóa
        </button>
        <button type="button" className="gp-btn" onClick={onClose}>
          Đóng
        </button>
        <button type="button" className="gp-btn gp-btn-primary" onClick={onEdit}>
          Sửa
        </button>
      </div>
    </Modal>
  );
}
