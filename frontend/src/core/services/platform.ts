import { apiRequest } from '../api/client';
import { listResource } from './core';
import type { AppNotification, AppFile, ActivityLog, DashboardStats, QcAnalysis } from '../types';

export const notificationApi = {
  list: listResource<AppNotification>('/notifications/'),
  read: (id: number) => apiRequest<unknown>({ method: 'POST', url: `notifications/${id}/read/` }),
  readAll: () => apiRequest<unknown>({ method: 'POST', url: 'notifications/read_all/' }),
};

export const fileApi = {
  list: listResource<AppFile>('/files/'),
  upload: (formData: FormData) =>
    apiRequest<AppFile>({
      method: 'POST',
      url: 'files/',
      data: formData,
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  remove: (id: number) => apiRequest<unknown>({ method: 'DELETE', url: `files/${id}/` }),
};

export const activityApi = {
  list: listResource<ActivityLog>('/activity-logs/'),
};

export const userApi = {
  list: listResource<import('../types').AdminUser>('/users/'),
  create: (payload: Partial<import('../types').AdminUser> & { password?: string }) =>
    apiRequest<import('../types').AdminUser>({ method: 'POST', url: 'users/', data: payload }),
  update: (id: number, payload: Record<string, unknown>) =>
    apiRequest<import('../types').AdminUser>({ method: 'PATCH', url: `users/${id}/`, data: payload }),
  remove: (id: number) => apiRequest<unknown>({ method: 'DELETE', url: `users/${id}/` }),
};

export const meApi = {
  get: () => apiRequest<import('../types').FullUserData>({ method: 'GET', url: 'me/' }),
  update: (payload: { first_name?: string; last_name?: string; email?: string; phone_number?: string }) =>
    apiRequest<import('../types').FullUserData>({ method: 'PATCH', url: 'me/', data: payload }),
  changePassword: (payload: { old_password: string; new_password: string }) =>
    apiRequest<{ detail: string }>({ method: 'POST', url: 'me/change-password/', data: payload }),
};

export const membershipApi = {
  respond: (id: number, action: 'accept' | 'reject') =>
    apiRequest<{ detail: string; status: string }>({
      method: 'POST',
      url: `membership-requests/${id}/${action}/`,
    }),
};

export const labProfileApi = {
  list: listResource<import('../types').LabProfile>('/profiles/'),
  update: (id: number, payload: Record<string, unknown>) =>
    apiRequest<import('../types').LabProfile>({ method: 'PUT', url: `profiles/${id}/`, data: payload }),
};

export const dashboardApi = {
  stats: () => apiRequest<DashboardStats>({ method: 'GET', url: 'dashboard/' }),
};

export const analyticsApi = {
  summary: () => apiRequest<import('../types').AnalyticsData>({ method: 'GET', url: 'analytics/' }),
};

export const qcApi = {
  analysis: (sample: number, testType?: number) =>
    apiRequest<QcAnalysis>({
      method: 'GET',
      url: 'qc/analysis/',
      params: { sample, test_type: testType },
    }),
  summary: () => apiRequest<import('../types').QcSummary>({ method: 'GET', url: 'qc/summary/' }),
};

export const profileApi = {
  getList: listResource<never>('/profiles/'),
  update: (id: number, payload: Record<string, unknown>) =>
    apiRequest<never>({ method: 'PUT', url: `profiles/${id}/`, data: payload }),
};

export const ticketApi = {
  list: listResource<import('../types').Ticket>('/tickets/'),
  create: (payload: { title: string; priority?: string }) =>
    apiRequest<import('../types').Ticket>({ method: 'POST', url: 'tickets/', data: payload }),
  message: (payload: { ticket: number; message: string }) =>
    apiRequest<unknown>({ method: 'POST', url: 'ticket-messages/', data: payload }),
};

