import { api } from '../../services/api';

export const analyticsApi = {
  summary: (days = 7) => api.get(`/analytics?days=${encodeURIComponent(days)}`),
};
