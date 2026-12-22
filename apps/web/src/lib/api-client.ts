/**
 * 前端API客户端模块
 * 提供统一的API调用封装、错误处理和用户提示
 */

import { useState, useCallback } from 'react';
import { logger } from './logger';

// ============================================
// 类型定义
// ============================================

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string | { code: string; message: string; status?: number };
  message?: string;
  code?: string;
  details?: any;
}

export interface ApiError {
  code: string;
  message: string;
  status?: number;
  details?: any;
}

export interface RequestOptions extends RequestInit {
  showLoading?: boolean;
  showErrorToast?: boolean;
  showSuccessToast?: boolean;
  successMessage?: string;
}

// ============================================
// 错误消息映射
// ============================================

const ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: '登录已过期，请重新登录',
  FORBIDDEN: '您没有权限执行此操作',
  NOT_FOUND: '请求的资源不存在',
  VALIDATION_ERROR: '输入参数验证失败',
  DUPLICATE_RESOURCE: '资源已存在',
  RATE_LIMIT_EXCEEDED: '请求过于频繁，请稍后再试',
  INTERNAL_ERROR: '服务器内部错误，请稍后重试',
  NETWORK_ERROR: '网络连接异常，请检查网络后重试',
  TIMEOUT_ERROR: '请求超时，请稍后重试',
};

// ============================================
// 全局配置
// ============================================

const config = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL || '/api',
  timeout: 30000,
  /** 5xx 自动重试次数上限（4xx 不重试） */
  maxRetries: 3,
  defaultShowLoading: false,
  defaultShowErrorToast: true,
  defaultShowSuccessToast: false,
};

// ============================================
// URL / 令牌 工具
// ============================================

/**
 * 归一化请求地址，避免 baseUrl 与 endpoint 重复前缀。
 * 例：baseUrl='/api'，endpoint='/api/agent-api-configs' → '/api/agent-api-configs'
 *     baseUrl='/api'，endpoint='/auth/login'            → '/api/auth/login'
 */
export function resolveUrl(endpoint: string): string {
  const base = (config.baseUrl || '').replace(/\/+$/, '');
  // 允许 endpoint 使用绝对地址（如第三方 API）
  if (/^https?:\/\//i.test(endpoint)) return endpoint;

  let path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  if (base && (path === base || path.startsWith(`${base}/`))) {
    path = path.slice(base.length);
    if (!path.startsWith('/')) path = `/${path}`;
  }
  return `${base}${path}`;
}

/**
 * 令牌策略：优先 HttpOnly Cookie（浏览器自动随请求携带，JS 不可读，防 XSS 窃取）。
 * 前端仅在内存中保存一份访问令牌副本用于非 Cookie 场景（如跨域 API），绝不写入 localStorage。
 * 兼容：若历史版本曾在 localStorage 残留令牌键，读取时兜底并在下次清理时移除。
 */
const ACCESS_TOKEN_KEY = 'accessToken';
const REFRESH_TOKEN_KEY = 'refreshToken';
/** 兼容历史遗留的 'token' 键 */
const LEGACY_TOKEN_KEY = 'token';

/** 内存态访问令牌（刷新/登出时更新，页面刷新即失效，改由 Cookie 承载） */
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  // 只读兜底：清理历史遗留的 localStorage 令牌键（不再写入）
  if (typeof window !== 'undefined') {
    try {
      const legacy =
        localStorage.getItem(ACCESS_TOKEN_KEY) ||
        localStorage.getItem(LEGACY_TOKEN_KEY);
      if (legacy) {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
        localStorage.removeItem(LEGACY_TOKEN_KEY);
        return legacy;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function getRefreshToken(): string | null {
  // 刷新令牌只存于 HttpOnly Cookie，前端不再读取 localStorage
  return null;
}

export function clearAuthTokens(): void {
  inMemoryAccessToken = null;
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** 并发请求只触发一次刷新 */
let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      // 刷新令牌存于 HttpOnly Cookie，服务端从 Cookie 读取；前端无需也无法读取明文
      const res = await fetch(resolveUrl('/auth'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'refresh' }),
      });
      if (!res.ok) return false;

      const data = (await res.json()) as ApiResponse<{
        accessToken?: string;
        refreshToken?: string;
      }>;
      if (!data.success) return false;

      // 服务端已在响应中通过 Set-Cookie 下发新令牌；此处仅更新内存副本，不写 localStorage
      if (data.data?.accessToken) {
        inMemoryAccessToken = data.data.accessToken;
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 带鉴权自愈的 fetch：Cookie 中的访问令牌过期（401）时自动刷新并重放一次。
 *
 * 访问令牌 Cookie 只有 1 小时有效期，而刷新令牌有 7 天。
 * 直接用裸 fetch 的页面在令牌过期后会静默拿到 401（页面看起来还登录着），
 * 于是模型列表/提供商列表变空、生效模型徽标消失。此助手用于消除该断层。
 *
 * 需要统一包裹结构（{success, data}）时仍请使用 apiRequest。
 */
export async function fetchWithAuth(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const url = resolveUrl(input);
  const request: RequestInit = { credentials: 'include', ...init };

  const response = await fetch(url, request);
  if (response.status !== 401) return response;

  const refreshed = await refreshAccessToken();
  if (!refreshed) return response;

  return fetch(url, request);
}


// ============================================
// 工具函数
// ============================================

function getErrorMessage(error: ApiResponse | ApiError | string): string {
  if (typeof error === 'string') {
    return error;
  }
  if ('success' in error) {
    return error.error ? (typeof error.error === 'string' ? error.error : error.error.message) : '未知错误';
  }
  return ERROR_MESSAGES[error.code] || error.message || '未知错误';
}

function isApiResponse(data: unknown): data is ApiResponse {
  return typeof data === 'object' && data !== null && 'success' in data;
}

// ============================================
// 请求拦截器
// ============================================

function applyRequestInterceptors(options: RequestOptions): RequestOptions {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return {
    ...options,
    headers,
    credentials: 'include',
  };
}

// ============================================
// 响应拦截器
// ============================================

async function handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
  let data: unknown;

  try {
    data = await response.json();
  } catch {
    data = { success: false, error: '响应格式错误' };
  }

  if (!response.ok) {
    const error = (isApiResponse(data) ? data.error : '请求失败') || '请求失败';
    logger.error('API请求失败', {
      url: response.url,
      status: response.status,
      error,
    });

    return {
      success: false,
      error,
      code: `HTTP_${response.status}`,
    };
  }

  if (!isApiResponse(data)) {
    return { success: true, data: data as T };
  }

  return data;
}

// ============================================
// 核心API调用函数
// ============================================

/**
 * 发起API请求
 * @param endpoint - API端点路径
 * @param options - 请求选项
 * @returns Promise<ApiResponse<T>>
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const url = resolveUrl(endpoint);
  const {
    showLoading = config.defaultShowLoading,
    showErrorToast = config.defaultShowErrorToast,
    showSuccessToast = config.defaultShowSuccessToast,
    successMessage,
    ...requestOptions
  } = options;

  let attempt = 0;
  let didRefresh = false;

  // 循环负责：401 刷新重放一次 + 5xx/网络错误指数退避重试
  for (;;) {
    const finalOptions = applyRequestInterceptors(requestOptions);
    logger.info('发起API请求', { url, method: finalOptions.method || 'GET', attempt });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), config.timeout);

    try {
      const response = await fetch(url, { ...finalOptions, signal: controller.signal });
      clearTimeout(timeoutId);

      // 401：尝试刷新令牌后重放一次（4xx 不做重试）
      if (response.status === 401 && !didRefresh) {
        didRefresh = true;
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          attempt = 0;
          continue;
        }
        clearAuthTokens();
      }

      // 5xx：自动重试（最多 maxRetries 次）
      if (response.status >= 500 && attempt < config.maxRetries) {
        attempt++;
        await sleep(Math.min(2 ** attempt * 200, 2000));
        continue;
      }

      const result = await handleResponse<T>(response);

      if (result.success && showSuccessToast && successMessage) {
        showToast(successMessage, 'success');
      }
      if (!result.success && showErrorToast) {
        showToast(getErrorMessage(result), 'error');
      }

      return result;
    } catch (error) {
      clearTimeout(timeoutId);

      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      const isNetwork = error instanceof TypeError;

      // 网络类错误重试；超时不重试
      if (isNetwork && !isAbort && attempt < config.maxRetries) {
        attempt++;
        await sleep(Math.min(2 ** attempt * 200, 2000));
        continue;
      }

      let errorResponse: ApiResponse<T>;
      if (isAbort) {
        errorResponse = { success: false, error: '请求超时', code: 'TIMEOUT_ERROR' };
      } else if (isNetwork) {
        errorResponse = { success: false, error: '网络连接异常，请检查网络后重试', code: 'NETWORK_ERROR' };
      } else {
        errorResponse = {
          success: false,
          error: error instanceof Error ? error.message : '未知错误',
          code: 'INTERNAL_ERROR',
        };
      }

      logger.error('API请求异常', { url, error: errorResponse.error });

      if (showErrorToast) {
        showToast(getErrorMessage(errorResponse), 'error');
      }

      return errorResponse;
    }
  }
}

// ============================================
// 便捷请求方法
// ============================================

/**
 * GET请求
 */
export async function apiGet<T>(
  endpoint: string,
  options?: Omit<RequestOptions, 'method'>
): Promise<ApiResponse<T>> {
  return apiRequest<T>(endpoint, { ...options, method: 'GET' });
}

/**
 * POST请求
 */
export async function apiPost<T>(
  endpoint: string,
  body?: unknown,
  options?: Omit<RequestOptions, 'method'>
): Promise<ApiResponse<T>> {
  return apiRequest<T>(endpoint, {
    ...options,
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * PUT请求
 */
export async function apiPut<T>(
  endpoint: string,
  body?: unknown,
  options?: Omit<RequestOptions, 'method'>
): Promise<ApiResponse<T>> {
  return apiRequest<T>(endpoint, {
    ...options,
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  });
}

/**
 * DELETE请求
 */
export async function apiDelete<T>(
  endpoint: string,
  options?: Omit<RequestOptions, 'method'>
): Promise<ApiResponse<T>> {
  return apiRequest<T>(endpoint, { ...options, method: 'DELETE' });
}

// ============================================
// Toast提示函数
// ============================================

function showToast(message: string, type: 'success' | 'error' | 'info' | 'warning') {
  const event = new CustomEvent('showToast', {
    detail: { message, type },
  });
  window.dispatchEvent(event);
}

// ============================================
// 批量请求工具
// ============================================

/**
 * 并行发起多个请求
 */
export async function apiBatch<T extends unknown[]>(
  requests: Promise<ApiResponse<any>>[]
): Promise<ApiResponse<T>> {
  const results = await Promise.all(requests);
  const success = results.every((r) => r.success);

  if (!success) {
    const errors = results.filter((r) => !r.success).map((r) => r.error);
    logger.error('批量请求失败', { errors });
    return {
      success: false,
      error: `批量请求失败: ${errors.join(', ')}`,
      code: 'BATCH_ERROR',
    };
  }

  return {
    success: true,
    data: results.map((r) => r.data) as T,
  };
}

// ============================================
// 错误处理Hook
// ============================================

export interface UseApiErrorState {
  error: ApiError | null;
  isLoading: boolean;
  hasError: boolean;
}

export interface UseApiErrorActions {
  setError: (error: ApiError | null) => void;
  setLoading: (loading: boolean) => void;
  clearError: () => void;
  handleApiResponse: <T>(response: ApiResponse<T>) => T | null;
}

export function useApiError(): UseApiErrorState & UseApiErrorActions {
  const [error, setError] = useState<ApiError | null>(null);
  const [isLoading, setLoading] = useState(false);

  return {
    error,
    isLoading,
    hasError: !!error,
    setError: (next) => setError(next),
    setLoading: (loading) => setLoading(loading),
    clearError: () => setError(null),
    handleApiResponse: <T>(response: ApiResponse<T>): T | null => {
      if (!response.success) {
        setError({
          code: response.code || 'UNKNOWN',
          message:
            typeof response.error === 'string'
              ? response.error
              : response.error?.message || '未知错误',
          details: response.details,
        });
        return null;
      }
      setError(null);
      return response.data || null;
    },
  };
}

// ============================================
// 导出配置函数
// ============================================

export function configureApiClient(newConfig: Partial<typeof config>) {
  Object.assign(config, newConfig);
}

// ============================================
// 导出错误码常量
// ============================================

export const ApiErrorCode = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  DUPLICATE_RESOURCE: 'DUPLICATE_RESOURCE',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT_ERROR: 'TIMEOUT_ERROR',
};
