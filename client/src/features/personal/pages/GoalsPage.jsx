import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import '../personal.css';

// items = danh sách việc cần làm của mục tiêu, mỗi việc có dạng { title, done }
const emptyForm = { title: '', description: '', dueAt: '', items: [] };

export default function GoalsPage() {
  // 1. State
  const [goals, setGoals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [newItem, setNewItem] = useState(''); // chữ đang gõ trong ô "Việc cần làm"
  const [editingId, setEditingId] = useState(null); // null = đang thêm mới
  const [isSaving, setIsSaving] = useState(false);
  const [reloadCount, setReloadCount] = useState(0); // tăng lên để tải lại danh sách

  // 2. Tải danh sách khi mở trang và mỗi khi reloadCount đổi
  useEffect(() => {
    async function loadGoals() {
      try {
        const data = await api.get('/goals?limit=100');
        setGoals(data);
        setError('');
      } catch (err) {
        setError(err.message);
      }
      setIsLoading(false);
    }
    loadGoals();
  }, [reloadCount]);

  // 3. Xử lý form và các nút
  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function resetForm() {
    setForm(emptyForm);
    setNewItem('');
    setEditingId(null);
  }

  function startEdit(goal) {
    setEditingId(goal.id);
    setNewItem('');
    setForm({
      title: goal.title,
      description: goal.description || '',
      dueAt: goal.dueAt ? goal.dueAt.slice(0, 10) : '', // "2026-12-20T00:00:00.000Z" -> "2026-12-20"
      items: goal.items,
    });
  }

  // Thêm / xóa việc trong form (cùng cách làm với TodoApp trong bài React Hooks)
  function addItem() {
    const title = newItem.trim();
    if (!title) return;
    setForm((prev) => ({ ...prev, items: [...prev.items, { title, done: false }] }));
    setNewItem('');
  }

  function removeItem(index) {
    setForm((prev) => ({ ...prev, items: prev.items.filter((item, i) => i !== index) }));
  }

  function handleNewItemKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault(); // Enter chỉ thêm việc, không gửi cả form
      addItem();
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSaving(true);
    try {
      // Việc đang gõ dở mà chưa bấm "Thêm việc" thì tự thêm vào luôn
      const typed = newItem.trim();
      const items = typed ? [...form.items, { title: typed, done: false }] : form.items;
      const body = { title: form.title, description: form.description, dueAt: form.dueAt, items };
      if (editingId) {
        await api.patch(`/goals/${editingId}`, body);
      } else {
        await api.post('/goals', body);
      }
      resetForm();
      setReloadCount((count) => count + 1);
    } catch (err) {
      setError(err.message);
    }
    setIsSaving(false);
  }

  // Tick / bỏ tick một việc: server tự tính lại % tiến độ rồi trả về mục tiêu mới
  async function toggleItem(goal, index) {
    setError('');
    const items = goal.items.map((item, i) => (i === index ? { ...item, done: !item.done } : item));
    // Hiện dấu tick mới ngay để bấm liên tiếp nhiều việc không bị lệch
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, items } : g)));
    try {
      const updated = await api.patch(`/goals/${goal.id}`, { items });
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    } catch (err) {
      setError(err.message);
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? goal : g))); // lỗi thì trả về như cũ
    }
  }

  async function handleDelete(goal) {
    if (!window.confirm(`Xóa mục tiêu "${goal.title}"?`)) return;
    setError('');
    try {
      await api.delete(`/goals/${goal.id}`);
      if (editingId === goal.id) resetForm();
      setReloadCount((count) => count + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  // 4. Giao diện
  const submitLabel = editingId ? 'Lưu thay đổi' : 'Thêm mục tiêu';

  return (
    <main className="workspace-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">STUDYFLOW PRO</p>
          <h1>Mục tiêu</h1>
          <p className="page-description">
            Chia mục tiêu thành các việc cần làm. Xong việc nào thì tick, thanh tiến độ tự chạy.
          </p>
        </div>
      </div>

      {error && <p className="crud-error">{error}</p>}

      <section className="crud-panel">
        <h2>{editingId ? 'Sửa mục tiêu' : 'Thêm mục tiêu'}</h2>
        <form className="crud-form" onSubmit={handleSubmit}>
          <div className="crud-field crud-field-wide">
            <label htmlFor="goal-title">Tên mục tiêu</label>
            <input
              id="goal-title"
              name="title"
              value={form.title}
              onChange={handleChange}
              required
            />
          </div>
          <div className="crud-field">
            <label htmlFor="goal-due">Hạn hoàn thành (không bắt buộc)</label>
            <input
              id="goal-due"
              name="dueAt"
              type="date"
              value={form.dueAt}
              onChange={handleChange}
            />
          </div>
          <div className="crud-field crud-field-wide">
            <label htmlFor="goal-new-item">Việc cần làm</label>
            <div className="crud-add-row">
              <input
                id="goal-new-item"
                value={newItem}
                onChange={(event) => setNewItem(event.target.value)}
                onKeyDown={handleNewItemKeyDown}
                placeholder="Ví dụ: Làm bài tập A"
              />
              <button type="button" className="crud-btn" onClick={addItem}>
                Thêm việc
              </button>
            </div>
            {form.items.length > 0 && (
              <ul className="crud-checklist">
                {form.items.map((item, index) => (
                  <li key={index} className="crud-check-row">
                    <span>{item.title}</span>
                    <button
                      type="button"
                      className="crud-btn crud-btn-small crud-btn-danger"
                      onClick={() => removeItem(index)}
                    >
                      Xóa
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="crud-field crud-field-wide">
            <label htmlFor="goal-description">Mô tả (không bắt buộc)</label>
            <input
              id="goal-description"
              name="description"
              value={form.description}
              onChange={handleChange}
            />
          </div>
          <div className="crud-actions">
            <button type="submit" className="crud-btn crud-btn-primary" disabled={isSaving}>
              {isSaving ? 'Đang lưu...' : submitLabel}
            </button>
            {editingId && (
              <button type="button" className="crud-btn" onClick={resetForm}>
                Hủy
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="crud-panel">
        <h2>Danh sách mục tiêu</h2>
        {isLoading && <p className="crud-note">Đang tải...</p>}
        {!isLoading && goals.length === 0 && <p className="crud-note">Chưa có mục tiêu nào.</p>}
        <ul className="crud-list">
          {goals.map((goal) => (
            <li key={goal.id} className="crud-item">
              <div className="crud-item-main">
                <p className="crud-item-title">
                  {goal.title}
                  {goal.status === 'COMPLETED' && <span className="crud-badge">Hoàn thành</span>}
                </p>
                {goal.description && <p className="crud-item-text">{goal.description}</p>}
                {goal.dueAt && (
                  <p className="crud-item-meta">
                    <span>Hạn: {new Date(goal.dueAt).toLocaleDateString('vi-VN')}</span>
                  </p>
                )}
                <div className="crud-progress-row">
                  <progress value={goal.progress} max="100" />
                  <span>{goal.progress}%</span>
                </div>
                {goal.items.length === 0 && (
                  <p className="crud-note">Chưa có việc cần làm. Bấm Sửa để thêm việc.</p>
                )}
                <ul className="crud-checklist">
                  {goal.items.map((item, index) => (
                    <li key={index}>
                      <label className="crud-check">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => toggleItem(goal, index)}
                        />
                        <span>{item.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="crud-item-actions">
                <button
                  type="button"
                  className="crud-btn crud-btn-small"
                  onClick={() => startEdit(goal)}
                >
                  Sửa
                </button>
                <button
                  type="button"
                  className="crud-btn crud-btn-small crud-btn-danger"
                  onClick={() => handleDelete(goal)}
                >
                  Xóa
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
