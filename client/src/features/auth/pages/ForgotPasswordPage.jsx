import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      const data = await api.post('/auth/forgot-password', { email: email.trim() });
      setMessage(`${data.message} Hãy kiểm tra cả hộp thư Spam.`);
    } catch (err) {
      setError(err.message || 'Không gửi được yêu cầu. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <h1 className="auth-brand">StudyPTIT</h1>
      <h2 className="auth-title">Quên mật khẩu</h2>

      <form className="auth-form" onSubmit={handleSubmit}>
        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="auth-success" role="status">
            {message}
          </p>
        ) : null}

        <div className="auth-field">
          <label htmlFor="email">Email đã đăng ký</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Nhập email"
            disabled={isSubmitting}
            required
          />
        </div>

        <button className="btn-primary auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Đang gửi...' : 'Gửi link đặt lại mật khẩu'}
        </button>

        <p className="auth-switch">
          Nhớ ra mật khẩu? <Link to="/login">Đăng nhập</Link>
        </p>
      </form>
    </main>
  );
}
