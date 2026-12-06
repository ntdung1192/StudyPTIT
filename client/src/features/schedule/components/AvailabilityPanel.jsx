import { useState } from 'react';
import ConfirmModal from '../../groups/components/ConfirmModal';
import { scheduleApi } from '../scheduleApi';
import { errorMessage, formatMinute, groupAvailabilityByDay } from '../scheduleUtils';
import AvailabilityFormModal from './AvailabilityFormModal';

/** Quản lý khung giờ rảnh lặp hằng tuần: xem theo thứ, thêm, sửa, xóa. */
export default function AvailabilityPanel({ list, isLoading, error, onChanged, onRetry }) {
  const [form, setForm] = useState(null); // { window?, initialDay? }
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [notice, setNotice] = useState('');

  const groups = groupAvailabilityByDay(list ?? []);
  const total = list?.length ?? 0;

  function handleSaved(_saved, mode) {
    setForm(null);
    setNotice(mode === 'create' ? 'Đã thêm khung giờ rảnh.' : 'Đã cập nhật khung giờ rảnh.');
    onChanged();
  }

  async function confirmDelete() {
    setIsDeleting(true);
    setDeleteError('');
    try {
      await scheduleApi.deleteAvailability(deleting.id);
      setDeleting(null);
      setNotice('Đã xóa khung giờ rảnh.');
      onChanged();
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="gp-panel sc-avail">
      <div className="gp-panel-head">
        <div>
          <h2>Khung giờ rảnh hằng tuần</h2>
          <p className="gp-hint">
            Smart Planner chỉ xếp lịch học vào những khung giờ này. Giờ theo múi giờ tài khoản.
          </p>
        </div>
        <button
          type="button"
          className="gp-btn gp-btn-primary"
          onClick={() => setForm({ initialDay: 1 })}
        >
          ＋ Thêm khung giờ
        </button>
      </div>

      {notice ? (
        <p className="gp-notice" role="status">
          {notice}
        </p>
      ) : null}

      {isLoading && !list ? (
        <p className="gp-empty" aria-busy="true">
          Đang tải khung giờ rảnh...
        </p>
      ) : error ? (
        <div className="sc-state sc-state-error" role="alert">
          <p>{errorMessage(error)}</p>
          <button type="button" className="gp-btn gp-btn-small" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      ) : total === 0 ? (
        <div className="sc-state">
          <p>Bạn chưa khai báo khung giờ rảnh nào. Thêm khung giờ để dùng Smart Planner.</p>
          <button
            type="button"
            className="gp-btn gp-btn-primary"
            onClick={() => setForm({ initialDay: 1 })}
          >
            Thêm khung giờ đầu tiên
          </button>
        </div>
      ) : (
        <ul className="gp-list sc-avail-days">
          {groups.map((day) => (
            <li key={day.value} className="gp-row sc-avail-day">
              <div className="sc-avail-day-name">
                <strong>{day.label}</strong>
                <button
                  type="button"
                  className="gp-btn gp-btn-small"
                  onClick={() => setForm({ initialDay: day.value })}
                  aria-label={`Thêm khung giờ vào ${day.label}`}
                >
                  ＋
                </button>
              </div>
              <div className="sc-avail-windows">
                {day.windows.length === 0 ? (
                  <span className="sc-muted">Chưa có khung giờ rảnh</span>
                ) : (
                  day.windows.map((slot) => (
                    <span key={slot.id} className="sc-chip">
                      <b>
                        {formatMinute(slot.startMinute)} – {formatMinute(slot.endMinute)}
                      </b>
                      <button
                        type="button"
                        onClick={() => setForm({ window: slot })}
                        aria-label={`Sửa khung giờ ${day.label} ${formatMinute(slot.startMinute)}`}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        onClick={() => {
                          setDeleteError('');
                          setDeleting(slot);
                        }}
                        aria-label={`Xóa khung giờ ${day.label} ${formatMinute(slot.startMinute)}`}
                      >
                        Xóa
                      </button>
                    </span>
                  ))
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {form ? (
        <AvailabilityFormModal
          window={form.window}
          initialDay={form.initialDay}
          existing={list ?? []}
          onClose={() => setForm(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {deleting ? (
        <ConfirmModal
          title="Xóa khung giờ rảnh"
          message={
            <>
              Bạn có chắc muốn xóa khung giờ {formatMinute(deleting.startMinute)} –{' '}
              {formatMinute(deleting.endMinute)} không?
              {deleteError ? <span className="sc-inline-error">{deleteError}</span> : null}
            </>
          }
          confirmLabel="Xóa"
          danger
          busy={isDeleting}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      ) : null}
    </section>
  );
}
