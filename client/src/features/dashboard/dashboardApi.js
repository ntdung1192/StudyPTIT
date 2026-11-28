import { api } from '../../services/api';
import { scheduleApi } from '../schedule/scheduleApi';

export const dashboardApi = {
  /** Tổng hợp: số môn, số việc chưa xong, việc/buổi học 7 ngày tới, mục tiêu, số nhiệm vụ nhóm. */
  summary: () => api.get('/dashboard/summary'),
  /** Buổi học trong một ngày địa phương (`from` >=, `to` <, ISO UTC), gồm cả buổi đã bắt đầu. */
  schedulesInRange: (range) => scheduleApi.listSchedules(range),
};
