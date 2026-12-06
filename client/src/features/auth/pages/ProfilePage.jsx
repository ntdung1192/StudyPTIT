import { useState } from 'react';
import { useAuth } from '../useAuth';
import '../../personal/personal.css';

// Danh sách múi giờ IANA của trình duyệt; giữ múi giờ hiện tại nếu trình duyệt không có
function getTimeZones(current) {
  const zones = Intl.supportedValuesOf?.('timeZone') ?? [];
  return current && !zones.includes(current) ? [current, ...zones] : zones;
}

const EMPTY_PASSWORD_FORM = { currentPassword: '', newPassword: '', confirmPassword: '' };

function ChangePasswordPanel() {
  const { changePassword } = useAuth();
  const [form, setForm] = useState(EMPTY_PASSWORD_FORM);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (form.newPassword !== form.confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }
    setIsSaving(true);
    try {
      await changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setForm(EMPTY_PASSWORD_FORM);
      setMessage('Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.');
    } catch (err) {
      setError(err.message);
    }
    setIsSaving(false);
  }

  return (
    <section className="crud-panel">
      <h2>Đổi mật khẩu</h2>
      {error && <p className="crud-error">{error}</p>}
      <form className="crud-form" onSubmit={handleSubmit}>
        <div className="crud-field">
          <label htmlFor="current-password">Mật khẩu hiện tại</label>
          <input
            id="current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={handleChange}
            required
          />
        </div>
        <div className="crud-field">
          <label htmlFor="new-password">Mật khẩu mới</label>
          <input
            id="new-password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            value={form.newPassword}
            onChange={handleChange}
            minLength={8}
            maxLength={128}
            required
          />
        </div>
        <div className="crud-field">
          <label htmlFor="confirm-password">Nhập lại mật khẩu mới</label>
          <input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={handleChange}
            minLength={8}
            maxLength={128}
            required
          />
        </div>
        <div className="crud-actions">
          <button type="submit" className="crud-btn crud-btn-primary" disabled={isSaving}>
            {isSaving ? 'Đang đổi...' : 'Đổi mật khẩu'}
          </button>
          {message && (
            <p className="crud-note" role="status">
              {message}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}

export default function ProfilePage() {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState({ name: user?.name || '', timeZone: user?.timeZone || '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setMessage('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setIsSaving(true);
    try {
      await updateProfile({ name: form.name.trim(), timeZone: form.timeZone });
      setMessage('Đã lưu hồ sơ.');
    } catch (err) {
      setError(err.message);
    }
    setIsSaving(false);
  }

  return (
    <main className="workspace-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDYPTIT</p>
          <h1>Hồ sơ cá nhân</h1>
          <p className="page-description">Cập nhật tên hiển thị, múi giờ và mật khẩu của bạn.</p>
        </div>
      </div>

      {error && <p className="crud-error">{error}</p>}

      <section className="crud-panel">
        <h2>Thông tin tài khoản</h2>
        <form className="crud-form" onSubmit={handleSubmit}>
          <div className="crud-field">
            <label htmlFor="profile-name">Họ và tên</label>
            <input
              id="profile-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              maxLength={100}
              required
            />
          </div>
          <div className="crud-field">
            <label htmlFor="profile-email">Email</label>
            <input id="profile-email" value={user?.email || ''} disabled />
          </div>
          <div className="crud-field">
            <label htmlFor="profile-timezone">Múi giờ</label>
            <select
              id="profile-timezone"
              name="timeZone"
              value={form.timeZone}
              onChange={handleChange}
              required
            >
              {getTimeZones(form.timeZone).map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>
          <div className="crud-actions">
            <button type="submit" className="crud-btn crud-btn-primary" disabled={isSaving}>
              {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
            {message && (
              <p className="crud-note" role="status">
                {message}
              </p>
            )}
          </div>
        </form>
      </section>

      <ChangePasswordPanel />
    </main>
  );
}
