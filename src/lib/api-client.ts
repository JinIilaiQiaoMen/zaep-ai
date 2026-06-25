/**
 * 前端API客户端模块
 * 提供统一的API调用封装、错误处理和用户提示
 */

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
  defaultShowLoading: false,
  defaultShowErrorToast: true,
  defaultShowSuccessToast: false,
};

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

  const token = localStorage.getItem('token');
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
  const url = `${config.baseUrl}${endpoint}`;
  const {
    showLoading = config.defaultShowLoading,
    showErrorToast = config.defaultShowErrorToast,
    showSuccessToast = config.defaultShowSuccessToast,
    successMessage,
    ...requestOptions
  } = options;

  const finalOptions = applyRequestInterceptors(requestOptions);

  logger.info('发起API请求', { url, method: finalOptions.method || 'GET' });

  // 创建超时控制器
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, config.timeout);

  try {
    const response = await fetch(url, {
      ...finalOptions,
      signal: controller.signal,
    });

    const result = await handleResponse<T>(response);

    if (result.success && showSuccessToast && successMessage) {
      showToast(successMessage, 'success');
    }

    return result;
  } catch (error) {
    let errorResponse: ApiResponse<T>;

    if (error instanceof DOMException && error.name === 'AbortError') {
      errorResponse = {
        success: false,
        error: '请求超时',
        code: 'TIMEOUT_ERROR',
      };
    } else if (error instanceof TypeError && error.message.includes('fetch')) {
      errorResponse = {
        success: false,
        error: '网络连接异常',
        code: 'NETWORK_ERROR',
      };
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
  } finally {
    clearTimeout(timeoutId);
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
  const state = {
    error: null as ApiError | null,
    isLoading: false,
    hasError: false,
  };

  const setState = (newState: Partial<UseApiErrorState>) => {
    Object.assign(state, newState);
  };

  return {
    ...state,
    setError: (error) => setState({ error, hasError: !!error }),
    setLoading: (isLoading) => setState({ isLoading }),
    clearError: () => setState({ error: null, hasError: false }),
    handleApiResponse: <T>(response: ApiResponse<T>): T | null => {
      if (!response.success) {
        setState({
          error: {
            code: response.code || 'UNKNOWN',
            message: typeof response.error === 'string' ? response.error : response.error?.message || '未知错误',
            details: response.details,
          },
          hasError: true,
        });
        return null;
      }
      setState({ error: null, hasError: false });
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
