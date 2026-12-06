import { useEffect, useRef, useState } from 'react';
import Modal from '../../groups/components/Modal';
import { scheduleApi } from '../scheduleApi';
import {
  WEEKDAYS,
  errorMessage,
  formatMinute,
  normalizeTime24Input,
  validateAvailabilityForm,
} from '../scheduleUtils';

const START_HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const END_HOURS = Array.from({ length: 25 }, (_, index) => String(index).padStart(2, '0'));
const STEP_MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));

function ClockIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/**
 * Ô nhập giờ 24h với dấu `:` cố định (không sửa/xóa được):
 * người dùng gõ trực tiếp số vào ô Giờ / Phút hoặc bấm biểu tượng đồng hồ để chọn nhanh.
 */
function Time24Input({ value, onChange, asEnd = false, label }) {
  const wrapRef = useRef(null);
  const hourInputRef = useRef(null);
  const minuteInputRef = useRef(null);
  const hourListRef = useRef(null);
  const minuteListRef = useRef(null);
  const [isOpen, setOpen] = useState(false);

  const [rawHour = '', rawMinute = ''] = String(value || '').split(':');
  const maxHour = asEnd ? 24 : 23;
  const isEndOfDay = asEnd && rawHour === '24';

  const normalized = normalizeTime24Input(value, { asEnd });
  const parsed = /^(\d{2}):(\d{2})$/.exec(normalized);
  const selectedHour = parsed ? parsed[1] : '';
  const selectedMinute = parsed ? parsed[2] : '';

  const hours = asEnd ? END_HOURS : START_HOURS;
  const minutes = isEndOfDay
    ? ['00']
    : asEnd && selectedHour === '00'
      ? STEP_MINUTES.slice(1)
      : STEP_MINUTES;

  useEffect(() => {
    if (!isOpen) return undefined;
    const scrollSelected = (listEl) => {
      const active = listEl?.querySelector('.is-selected');
      if (active) active.scrollIntoView({ block: 'nearest' });
    };
    scrollSelected(hourListRef.current);
    scrollSelected(minuteListRef.current);

    const onMouseDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isOpen]);

  function handleHourChange(input) {
    const digits = input.replace(/\D/g, '').slice(0, 2);
    if (asEnd && digits === '24') {
      onChange('24:00');
      return;
    }
    const nextMinute = rawMinute || '00';
    onChange(`${digits}:${nextMinute}`);
    if (digits.length === 2 && Number(digits) <= maxHour) {
      minuteInputRef.current?.focus();
      minuteInputRef.current?.select();
    }
  }

  // Đọc giá trị từ ô nhập: khi gõ đủ 2 số, focus nhảy sang phút trước khi React kịp render lại,
  // nên `rawHour` lúc này vẫn là giá trị cũ (vd. "1" thay vì "15").
  function handleHourBlur(event) {
    const hour = event.target.value;
    if (!hour) return;
    const padded = hour.padStart(2, '0');
    if (asEnd && padded === '24') {
      onChange('24:00');
      return;
    }
    if (padded !== hour) {
      onChange(`${padded}:${rawMinute || '00'}`);
    }
  }

  function handleMinuteChange(input) {
    if (isEndOfDay) return;
    const digits = input.replace(/\D/g, '').slice(0, 2);
    onChange(`${rawHour}:${digits}`);
  }

  function handleMinuteBlur() {
    if (isEndOfDay) return;
    if (!rawMinute) {
      if (rawHour) onChange(`${rawHour}:00`);
      return;
    }
    const padded = rawMinute.padStart(2, '0');
    if (padded !== rawMinute) {
      onChange(`${rawHour}:${padded}`);
    }
  }

  function handleHourKeyDown(event) {
    if (
      event.key === ':' ||
      (event.key === 'ArrowRight' && event.currentTarget.selectionStart === rawHour.length)
    ) {
      event.preventDefault();
      minuteInputRef.current?.focus();
      minuteInputRef.current?.select();
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const current = /^\d+$/.test(rawHour) ? Number(rawHour) : asEnd ? 11 : 9;
      const step = event.key === 'ArrowUp' ? 1 : -1;
      const next = (current + step + (maxHour + 1)) % (maxHour + 1);
      const nextHour = String(next).padStart(2, '0');
      if (asEnd && next === 24) onChange('24:00');
      else onChange(`${nextHour}:${rawMinute || '00'}`);
    }
  }

  function handleMinuteKeyDown(event) {
    if (
      (event.key === 'Backspace' && !rawMinute) ||
      (event.key === 'ArrowLeft' && event.currentTarget.selectionStart === 0)
    ) {
      event.preventDefault();
      hourInputRef.current?.focus();
      hourInputRef.current?.select();
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const current = /^\d+$/.test(rawMinute) ? Number(rawMinute) : 0;
      const step = event.key === 'ArrowUp' ? 5 : -5;
      const next = (current + step + 60) % 60;
      onChange(`${rawHour || (asEnd ? '11' : '09')}:${String(next).padStart(2, '0')}`);
    }
  }

  function pickHour(hour) {
    if (asEnd && hour === '24') {
      onChange('24:00');
      setOpen(false);
      return;
    }
    const baseMinute = selectedMinute || '00';
    const nextMinute = asEnd && hour === '00' && baseMinute === '00' ? '05' : baseMinute;
    onChange(`${hour}:${nextMinute}`);
  }

  function pickMinute(minute) {
    const baseHour = selectedHour || (asEnd ? '11' : '09');
    if (asEnd && baseHour === '24') {
      onChange('24:00');
    } else {
      onChange(`${baseHour}:${minute}`);
    }
    setOpen(false);
  }

  return (
    <div className="sc-time24-wrap" ref={wrapRef}>
      <div
        className="sc-time24-input"
        onClick={(event) => {
          if (event.target === event.currentTarget) hourInputRef.current?.focus();
        }}
      >
        <input
          ref={hourInputRef}
          type="text"
          inputMode="numeric"
          className="sc-time24-seg"
          value={rawHour}
          placeholder={asEnd ? '11' : '09'}
          maxLength={2}
          onFocus={(event) => event.target.select()}
          onChange={(event) => handleHourChange(event.target.value)}
          onBlur={handleHourBlur}
          onKeyDown={handleHourKeyDown}
          aria-label={`Giờ ${label} (00–${maxHour})`}
        />
        <span className="sc-time24-colon" aria-hidden="true">
          :
        </span>
        <input
          ref={minuteInputRef}
          type="text"
          inputMode="numeric"
          className="sc-time24-seg"
          value={isEndOfDay ? '00' : rawMinute}
          placeholder="00"
          maxLength={2}
          disabled={isEndOfDay}
          onFocus={(event) => event.target.select()}
          onChange={(event) => handleMinuteChange(event.target.value)}
          onBlur={handleMinuteBlur}
          onKeyDown={handleMinuteKeyDown}
          aria-label={`Phút ${label} (00–59)`}
        />
        <button
          type="button"
          className={`sc-time24-trigger${isOpen ? ' is-open' : ''}`}
          onClick={() => setOpen((open) => !open)}
          aria-label={`Chọn giờ ${label}`}
          aria-expanded={isOpen}
          title="Mở bảng chọn nhanh"
        >
          <ClockIcon />
        </button>
      </div>

      {isOpen ? (
        <div className="sc-time24-popover" role="dialog" aria-label={`Chọn giờ ${label}`}>
          <div className="sc-time24-col">
            <span className="sc-time24-col-head">Giờ</span>
            <div className="sc-time24-list" ref={hourListRef}>
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  className={selectedHour === hour ? 'is-selected' : ''}
                  onClick={() => pickHour(hour)}
                >
                  {hour}
                </button>
              ))}
            </div>
          </div>
          <div className="sc-time24-col">
            <span className="sc-time24-col-head">Phút</span>
            <div className="sc-time24-list" ref={minuteListRef}>
              {minutes.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  className={selectedMinute === minute ? 'is-selected' : ''}
                  onClick={() => pickMinute(minute)}
                >
                  {minute}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Thêm khung giờ rảnh (không truyền `window`) hoặc sửa khung giờ (truyền `window`). */
export default function AvailabilityFormModal({
  window: slot,
  initialDay = 1,
  existing,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState({
    dayOfWeek: String(slot?.dayOfWeek ?? initialDay),
    startTime: slot ? formatMinute(slot.startMinute) : '09:00',
    endTime: slot ? formatMinute(slot.endMinute) : '11:00',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setSaving] = useState(false);

  function update(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined, endTime: undefined }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const normalizedForm = {
      ...form,
      startTime: normalizeTime24Input(form.startTime),
      endTime: normalizeTime24Input(form.endTime, { asEnd: true }),
    };
    setForm(normalizedForm);

    const { errors, values } = validateAvailabilityForm(normalizedForm, existing, slot?.id ?? null);
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = slot
        ? await scheduleApi.updateAvailability(slot.id, values)
        : await scheduleApi.createAvailability(values);
      onSaved(saved, slot ? 'update' : 'create');
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={slot ? 'Sửa khung giờ rảnh' : 'Thêm khung giờ rảnh'} onClose={onClose}>
      <form className="gp-form sc-avail-form" onSubmit={handleSubmit} noValidate>
        <label className="gp-field">
          <span>Thứ trong tuần *</span>
          <select
            value={form.dayOfWeek}
            onChange={(event) => update('dayOfWeek', event.target.value)}
            autoFocus
          >
            {WEEKDAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </select>
          {fieldErrors.dayOfWeek ? (
            <small className="sc-field-error">{fieldErrors.dayOfWeek}</small>
          ) : null}
        </label>
        <div className="gp-field-row">
          <div className="gp-field">
            <span>Từ giờ *</span>
            <Time24Input
              value={form.startTime}
              onChange={(value) => update('startTime', value)}
              label="bắt đầu"
            />
            {fieldErrors.startTime ? (
              <small className="sc-field-error">{fieldErrors.startTime}</small>
            ) : null}
          </div>
          <div className="gp-field">
            <span>Đến giờ *</span>
            <Time24Input
              value={form.endTime}
              onChange={(value) => update('endTime', value)}
              asEnd
              label="kết thúc"
            />
            {fieldErrors.endTime ? (
              <small className="sc-field-error">{fieldErrors.endTime}</small>
            ) : null}
          </div>
        </div>
        <p className="gp-hint">
          Nhập trực tiếp theo định dạng 24 giờ (ví dụ 08:30, 13:00, 22:30, 24:00) hoặc bấm biểu
          tượng đồng hồ để chọn nhanh.
        </p>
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
            {isSaving ? 'Đang lưu...' : slot ? 'Lưu thay đổi' : 'Thêm khung giờ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
