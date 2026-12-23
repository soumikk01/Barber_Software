import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { AuthUser, PaginationMeta } from '@barber-pos/shared';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = rawBaseUrl ? rawBaseUrl.replace(/\/+$/, '') : '/api/v1';

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onSessionExpired: ((reason?: string) => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setSessionExpiredHandler(handler: ((reason?: string) => void) | null): void {
  onSessionExpired = handler;
}

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isNetworkError: boolean;
  readonly isCancelled: boolean;

  constructor(params: {
    message: string;
    statusCode?: number;
    code?: string;
    details?: unknown;
    isNetworkError?: boolean;
    isCancelled?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.statusCode = params.statusCode ?? 0;
    this.code = params.code ?? 'REQUEST_FAILED';
    this.details = params.details;
    this.isNetworkError = Boolean(params.isNetworkError);
    this.isCancelled = Boolean(params.isCancelled);
  }
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta;
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
  _skipAuth?: boolean;
}

export function normalizeAxiosError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) return error;

  if (axios.isCancel(error)) {
    return new ApiClientError({
      message: 'Request cancelled',
      code: 'CANCELLED',
      isCancelled: true,
    });
  }

  if (axios.isAxiosError(error)) {
    const axErr = error as AxiosError<{
      error?: { message?: string; code?: string; statusCode?: number; details?: unknown };
      message?: string;
    }>;

    if (axErr.code === 'ECONNABORTED') {
      return new ApiClientError({
        message: 'Request timed out. Please check your connection and try again.',
        code: 'TIMEOUT',
        isNetworkError: true,
      });
    }

    if (!axErr.response) {
      return new ApiClientError({
        message: 'Unable to reach the server. Check your internet connection.',
        code: 'NETWORK_ERROR',
        isNetworkError: true,
      });
    }

    const body = axErr.response.data;
    const statusCode = body?.error?.statusCode ?? axErr.response.status;
    const details = body?.error?.details;
    let message =
      body?.error?.message ?? body?.message ?? `Request failed (${axErr.response.status})`;

    if (Array.isArray(details) && details.length > 0 && typeof details[0] === 'string') {
      message = details[0];
    }

    return new ApiClientError({
      message,
      statusCode,
      code: body?.error?.code ?? 'REQUEST_FAILED',
      details,
    });
  }

  if (error instanceof Error) {
    return new ApiClientError({ message: error.message });
  }

  return new ApiClientError({ message: 'An unexpected error occurred' });
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Separate bare client for refresh to avoid interceptor loops
const refreshClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 12_000,
});

export async function refreshAccessToken(): Promise<{
  accessToken: string;
  user: AuthUser;
} | null> {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<{ success: boolean; data: { accessToken: string; user: AuthUser } }>('/auth/refresh')
      .then((res) => {
        const nextToken = res.data?.data?.accessToken;
        if (!nextToken) return null;
        setAccessToken(nextToken);
        return JSON.stringify(res.data.data);
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  const raw = await refreshPromise;
  if (!raw) return null;
  return JSON.parse(raw) as { accessToken: string; user: AuthUser };
}

httpClient.interceptors.request.use((config) => {
  const cfg = config as RetryableConfig;
  if (!cfg._skipAuth && accessToken) {
    cfg.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return cfg;
});

httpClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(normalizeAxiosError(error));
    }

    const original = error.config as RetryableConfig;
    const isUnauthorized = error.response?.status === 401;
    const isAuthRoute =
      typeof original.url === 'string' &&
      (original.url.includes('/auth/login') || original.url.includes('/auth/refresh'));

    if (isUnauthorized && !original._retried && !original._skipAuth && !isAuthRoute) {
      original._retried = true;
      const refreshed = await refreshAccessToken();
      if (refreshed?.accessToken) {
        original.headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
        return httpClient.request(original);
      }

      onSessionExpired?.('Your session has expired. Please sign in again.');
    }

    return Promise.reject(normalizeAxiosError(error));
  },
);

export async function apiGet<T>(
  url: string,
  options?: { params?: Record<string, unknown>; signal?: AbortSignal; skipAuth?: boolean },
): Promise<T> {
  const res = await httpClient.get<{ success: boolean; data: T }>(url, {
    params: options?.params,
    signal: options?.signal,
    ...({ _skipAuth: options?.skipAuth } as object),
  });
  return res.data.data;
}

export async function apiGetPaginated<T>(
  url: string,
  options?: { params?: Record<string, unknown>; signal?: AbortSignal },
): Promise<PaginatedResult<T>> {
  const res = await httpClient.get<{ success: boolean; data: T[]; meta: PaginationMeta }>(url, {
    params: options?.params,
    signal: options?.signal,
  });
  return {
    data: res.data.data ?? [],
    meta: res.data.meta ?? { page: 1, limit: 20, total: 0, totalPages: 1 },
  };
}

export async function apiPost<T>(
  url: string,
  body?: unknown,
  options?: { skipAuth?: boolean; signal?: AbortSignal; timeout?: number },
): Promise<T> {
  const res = await httpClient.post<{ success: boolean; data: T }>(url, body, {
    signal: options?.signal,
    timeout: options?.timeout,
    ...({ _skipAuth: options?.skipAuth } as object),
  });
  return res.data.data;
}

export async function apiPatch<T>(
  url: string,
  body?: unknown,
  options?: { signal?: AbortSignal },
): Promise<T> {
  const res = await httpClient.patch<{ success: boolean; data: T }>(url, body, {
    signal: options?.signal,
  });
  return res.data.data;
}
