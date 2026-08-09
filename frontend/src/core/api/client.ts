import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { useSnackbar } from 'notistack';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const TOKEN_KEY = 'nboton_token';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Token ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

export function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

type ApiErrorBody = { error?: { message?: unknown } };

function parseErrorBody(data: unknown): ApiErrorBody | undefined {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as ApiErrorBody;
    } catch {
      return undefined;
    }
  }
  return (data ?? undefined) as ApiErrorBody | undefined;
}

export function getErrorMessage(error: unknown, fallback = 'خطا در ارتباط با سرور'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'عدم دسترسی به شبکه';
    const data = parseErrorBody(error.response.data);
    const message = data?.error?.message;
    if (typeof message === 'string') return message;
    if (message && typeof message === 'object') {
      const first = Object.values(message)[0];
      if (first && typeof first === 'string') return first;
    }
    if (error.response.status === 403) return 'شما به این عملیات دسترسی ندارید';
    if (error.response.status === 404) return 'موردی یافت نشد';
    if (error.response.status === 500) return 'خطای داخلی سرور';
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

export async function apiRequest<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.request<T>(config);
  return response.data;
}

export async function downloadFile(url: string, filename: string): Promise<void> {
  let response;
  try {
    response = await apiClient.get(url, { responseType: 'blob' });
  } catch (error) {
    // پاسخ خطا هم Blob است؛ متن آن خوانده می‌شود تا پیام واقعی سرور از دست نرود
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      error.response.data = await error.response.data.text();
    }
    throw error;
  }
  const objectUrl = URL.createObjectURL(response.data as Blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }
}

export function useNotifyError() {
  const { enqueueSnackbar } = useSnackbar();
  return (error: unknown, fallback?: string) =>
    enqueueSnackbar(getErrorMessage(error, fallback), { variant: 'error' });
}
