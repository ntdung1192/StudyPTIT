import { api } from '../../services/api';

function withQuery(path, params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, value);
  });
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'];

export const scheduleApi = {
  // Buổi học: `from` (>=) và `to` (<) lọc theo `startsAt`, ISO UTC.
  listSchedules: ({ from, to }) => api.get(withQuery('/schedules', { from, to, limit: 100 })),
  createSchedule: (body) => api.post('/schedules', body),
  updateSchedule: (scheduleId, body) => api.patch(`/schedules/${scheduleId}`, body),
  deleteSchedule: (scheduleId) => api.delete(`/schedules/${scheduleId}`),

  // Khung giờ rảnh hằng tuần
  listAvailability: () => api.get('/availability?limit=100'),
  createAvailability: (body) => api.post('/availability', body),
  updateAvailability: (availabilityId, body) => api.patch(`/availability/${availabilityId}`, body),
  deleteAvailability: (availabilityId) => api.delete(`/availability/${availabilityId}`),

  // Smart Planner: chỉ tính gợi ý, không ghi dữ liệu. Lưu = createSchedule từng gợi ý.
  suggest: ({ from, to }) => api.post('/planner/suggestions', { from, to }),

  // Dữ liệu tham chiếu cho form (môn học, công việc)
  listSubjects: () => api.get('/subjects?limit=100'),
  getTask: (taskId) => api.get(`/tasks/${taskId}`),
  /** Tải công việc theo từng trạng thái để không bị cắt bởi giới hạn 100 bản ghi/lần. */
  async listAllTasks() {
    const lists = await Promise.all(
      TASK_STATUSES.map((status) => api.get(withQuery('/tasks', { status, limit: 100 })))
    );
    return lists.flat();
  },
  async loadReference() {
    const [subjects, tasks] = await Promise.all([
      scheduleApi.listSubjects(),
      scheduleApi.listAllTasks(),
    ]);
    return { subjects, tasks };
  },
};
