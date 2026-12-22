import type { ApiErrorResponse, ApiSuccessResponse, PaginationMeta } from '@barber-pos/shared';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '/api/v1';

let accessTokenMemory: string | null = null;
let onAuthExpired: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function setAuthExpiredHandler(handler: (() => void) | null) {
  onAuthExpired = handler;
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta & { totalAmountPaise?: number };
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) {
        accessTokenMemory = null;
        return null;
      }
      const json = (await res.json()) as ApiSuccessResponse<{ accessToken: string }>;
      const newToken = json.data?.accessToken ?? null;
      accessTokenMemory = newToken;
      return newToken;
    } catch {
      accessTokenMemory = null;
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  isRetry?: boolean;
}

async function rawRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiSuccessResponse<T>> {
  const { body, skipAuth, isRetry, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (!skipAuth && accessTokenMemory) {
    headers.Authorization = `Bearer ${accessTokenMemory}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && !skipAuth && !isRetry && path !== '/auth/login' && path !== '/auth/refresh') {
    const renewed = await refreshAccessToken();
    if (renewed) {
      return rawRequest<T>(path, { ...options, isRetry: true });
    }
    onAuthExpired?.();
  }

  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');

  if (!res.ok) {
    if (isJson) {
      const errJson = (await res.json()) as ApiErrorResponse;
      throw new ApiError(
        res.status,
        errJson.error?.code ?? 'REQUEST_FAILED',
        errJson.error?.message ?? 'Request failed',
        errJson.error?.details,
      );
    }
    throw new ApiError(res.status, 'REQUEST_FAILED', `Request failed with status ${res.status}`);
  }

  return (await res.json()) as ApiSuccessResponse<T>;
}

export const api = {
  async get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
    const url = buildQueryPath(path, params);
    const json = await rawRequest<T>(url, { method: 'GET' });
    return json.data;
  },

  async getPaginated<T>(
    path: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<PaginatedResult<T>> {
    const url = buildQueryPath(path, params);
    const json = await rawRequest<T[]>(url, { method: 'GET' });
    return {
      data: json.data,
      meta: (json.meta ?? { page: 1, limit: json.data.length, total: json.data.length, totalPages: 1 }) as PaginatedResult<T>['meta'],
    };
  },

  async post<T>(path: string, body?: unknown, options?: { skipAuth?: boolean }): Promise<T> {
    const json = await rawRequest<T>(path, { method: 'POST', body, skipAuth: options?.skipAuth });
    return json.data;
  },

  async patch<T>(path: string, body?: unknown): Promise<T> {
    const json = await rawRequest<T>(path, { method: 'PATCH', body });
    return json.data;
  },

  async delete<T>(path: string): Promise<T> {
    const json = await rawRequest<T>(path, { method: 'DELETE' });
    return json.data;
  },

  async downloadFile(
    path: string,
    filename: string,
    params?: Record<string, string | number | boolean | undefined>,
  ): Promise<void> {
    const url = buildQueryPath(path, params);
    const headers: Record<string, string> = {};
    if (accessTokenMemory) {
      headers.Authorization = `Bearer ${accessTokenMemory}`;
    }
    const res = await fetch(`${BASE_URL}${url}`, { headers, credentials: 'include' });
    if (!res.ok) {
      throw new ApiError(res.status, 'DOWNLOAD_FAILED', 'Failed to export file');
    }
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objUrl);
  },
};

function buildQueryPath(path: string, params?: Record<string, string | number | boolean | undefined>): string {
  if (!params) return path;
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      search.set(k, String(v));
    }
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}
