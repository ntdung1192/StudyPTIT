import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../../services/api';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại không khớp.');
      return;
    }
    setIsSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      navigate('/login', {
        replace: true,
        state: { notice: 'Đã đặt mật khẩu mới. Hãy đăng nhập lại.' },
      });
    } catch (err) {
      setError(err.message || 'Không đặt được mật khẩu. Vui lòng thử lại.');
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <h1 className="auth-brand">StudyPTIT</h1>
      <h2 className="auth-title">Đặt mật khẩu mới</h2>

      {token ? (
        <form className="auth-form" onSubmit={handleSubmit}>
          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="auth-field">
            <label htmlFor="password">Mật khẩu mới</label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Ít nhất 8 ký tự"
              minLength={8}
              maxLength={128}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="confirm-password">Nhập lại mật khẩu mới</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={8}
              maxLength={128}
              disabled={isSubmitting}
              required
            />
          </div>

          <button className="btn-primary auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Đang lưu...' : 'Đặt mật khẩu mới'}
          </button>

          <p className="auth-switch">
            Link hết hạn? <Link to="/forgot-password">Gửi lại link</Link>
          </p>
        </form>
      ) : (
        <div className="auth-form">
          <p className="auth-error" role="alert">
            Link đặt lại mật khẩu không hợp lệ.
          </p>
          <p className="auth-switch">
            <Link to="/forgot-password">Yêu cầu link mới</Link>
          </p>
        </div>
      )}
    </main>
  );
}
