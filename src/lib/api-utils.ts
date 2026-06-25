/**
 * API 工具模块
 * 统一的响应格式、错误处理和请求工具
 * 
 * 本文件整合了原 api-response.ts 和 api-utils.ts 的功能
 */

import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

// ============================================
// 类型定义
// ============================================

/**
 * 统一 API 响应格式
 */
export type ApiResponse<T = any> = {
  success: boolean;
  data?: T;
  error?: string | { code: string; message: string; status?: number };
  message?: string;
  code?: string;
  details?: any;
};

/**
 * 分页数据结构
 */
export type PaginatedData<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
};

// ============================================
// 错误码定义
// ============================================

/**
 * API 错误码定义
 */
export const ErrorCodes = {
  // 通用错误
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  
  // 认证相关
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  INVALID_TOKEN: 'INVALID_TOKEN',
  
  // 业务错误
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  DUPLICATE_RESOURCE: 'DUPLICATE_RESOURCE',
  OPERATION_FAILED: 'OPERATION_FAILED',
  
  // 限流
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
} as const;

export type ErrorCode = typeof ErrorCodes[keyof typeof ErrorCodes];

// ============================================
// 错误类
// ============================================

/**
 * 应用错误类
 * 支持错误码、状态码和详细信息
 */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public statusCode: number = 500,
    public details?: Record<string, any>
  ) {
    super(message);
    this.name = 'AppError';
  }

  static notFound(message: string = '资源不存在', details?: Record<string, any>) {
    return new AppError(ErrorCodes.NOT_FOUND, message, 404, details);
  }

  static unauthorized(message: string = '未授权访问', details?: Record<string, any>) {
    return new AppError(ErrorCodes.UNAUTHORIZED, message, 401, details);
  }

  static forbidden(message: string = '禁止访问', details?: Record<string, any>) {
    return new AppError(ErrorCodes.FORBIDDEN, message, 403, details);
  }

  static validation(message: string, details?: Record<string, any>) {
    return new AppError(ErrorCodes.VALIDATION_ERROR, message, 400, details);
  }

  static duplicate(message: string = '资源已存在', details?: Record<string, any>) {
    return new AppError(ErrorCodes.DUPLICATE_RESOURCE, message, 409, details);
  }

  static conflict(message: string = '资源冲突', details?: Record<string, any>) {
    return new AppError(ErrorCodes.DUPLICATE_RESOURCE, message, 409, details);
  }

  static internal(message: string = '服务器内部错误', details?: Record<string, any>) {
    return new AppError(ErrorCodes.INTERNAL_ERROR, message, 500, details);
  }

  static rateLimit(message: string = '请求过于频繁，请稍后再试', details?: Record<string, any>) {
    return new AppError(ErrorCodes.RATE_LIMIT_EXCEEDED, message, 429, details);
  }
}

// ============================================
// 成功响应函数
// ============================================

/**
 * 成功响应
 * 支持多种调用方式：
 * 1. successResponse(data) - 默认 200 状态码
 * 2. successResponse(data, message) - 带消息
 * 3. successResponse(data, statusCode) - 指定状态码（数字）
 * 4. successResponse(data, message, statusCode) - 带消息和状态码
 */
export function successResponse<T>(
  data: T, 
  messageOrStatus?: string | number,
  statusCode: number = 200
): NextResponse {
  // 如果第二个参数是数字，则作为状态码处理
  if (typeof messageOrStatus === 'number') {
    return NextResponse.json(
      {
        success: true,
        data,
      } as ApiResponse<T>,
      { status: messageOrStatus }
    );
  }
  
  // 否则作为消息处理
  return NextResponse.json(
    {
      success: true,
      data,
      ...(messageOrStatus && { message: messageOrStatus }),
    } as ApiResponse<T>,
    { status: statusCode }
  );
}

/**
 * 创建成功响应（201 Created）
 */
export function createdResponse<T>(data: T, message?: string): NextResponse {
  return successResponse(data, message, 201);
}

/**
 * 无内容响应（204 No Content）
 */
export function noContentResponse(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

/**
 * 分页响应
 */
export function paginatedResponse<T>(
  items: T[],
  total: number,
  limit: number = 20,
  offset: number = 0,
  message?: string
): NextResponse {
  return NextResponse.json({
    success: true,
    data: {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    } as PaginatedData<T>,
    ...(message && { message }),
  });
}

// ============================================
// 错误响应函数
// ============================================

/**
 * 创建错误响应（通用版本）
 * 支持多种调用方式：
 * 1. createErrorResponse(error) - 从 Error 对象创建
 * 2. createErrorResponse(status, message, code) - 从参数创建
 */
export function createErrorResponse(
  errorOrStatus: unknown,
  message?: string,
  code?: string
): NextResponse {
  // 如果第一个参数是数字，按状态码处理
  if (typeof errorOrStatus === 'number') {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: code || `ERROR_${errorOrStatus}`,
          message: message || '请求失败',
          status: errorOrStatus,
        },
        data: null,
      } as ApiResponse,
      { status: errorOrStatus }
    );
  }

  // 否则按错误对象处理
  const error = errorOrStatus;
  console.error('[API Error]', error);

  // AppError 处理
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        code: error.code,
        ...(error.details && { details: error.details }),
      } as ApiResponse,
      { status: error.statusCode }
    );
  }

  // Zod 验证错误
  if (error instanceof ZodError) {
    const fieldErrors = error.issues.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    
    return NextResponse.json(
      {
        success: false,
        error: '参数验证失败',
        code: ErrorCodes.VALIDATION_ERROR,
        details: { fields: fieldErrors },
      } as ApiResponse,
      { status: 400 }
    );
  }

  // 数据库唯一约束错误
  if (error instanceof Error && error.message.includes('duplicate key')) {
    return NextResponse.json(
      {
        success: false,
        error: '资源已存在',
        code: ErrorCodes.DUPLICATE_RESOURCE,
      } as ApiResponse,
      { status: 409 }
    );
  }

  // 通用错误
  const errorMessage = error instanceof Error ? error.message : (message || '服务器内部错误');
  
  return NextResponse.json(
    {
      success: false,
      error: errorMessage,
      code: ErrorCodes.INTERNAL_ERROR,
    } as ApiResponse,
    { status: 500 }
  );
}

/**
 * 错误响应（智能版本）
 * 支持多种调用方式：
 * 1. errorResponse(error) - 处理错误对象
 * 2. errorResponse(message, statusCode) - 快速返回错误消息（旧版兼容）
 * 3. errorResponse(error, defaultMessage) - 处理错误对象并提供默认消息
 */
export function errorResponse(
  errorOrMessage: unknown,
  statusOrMessage?: string | number
): NextResponse {
  // 如果第一个参数是字符串，按简单错误消息处理（旧版兼容）
  if (typeof errorOrMessage === 'string') {
    const status = typeof statusOrMessage === 'number' ? statusOrMessage : 500;
    return NextResponse.json(
      {
        success: false,
        error: errorOrMessage,
        code: `ERROR_${status}`,
      } as ApiResponse,
      { status }
    );
  }

  // 否则按错误对象处理
  const error = errorOrMessage;
  const defaultMessage = typeof statusOrMessage === 'string' ? statusOrMessage : '服务器内部错误';
  
  return createErrorResponse(error, defaultMessage);
}

/**
 * 简单错误响应
 * 用于快速返回错误信息
 */
export function errorResponseSimple(
  error: string,
  status: number = 500,
  details?: any
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error,
      ...(details && { details }),
    } as ApiResponse,
    { status }
  );
}

/**
 * 未找到响应
 */
export function notFoundResponse(resource: string = '资源'): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: `${resource}不存在`,
      code: ErrorCodes.NOT_FOUND,
    } as ApiResponse,
    { status: 404 }
  );
}

/**
 * 未授权响应
 */
export function unauthorizedResponse(message: string = '未授权访问'): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: message,
      code: ErrorCodes.UNAUTHORIZED,
    } as ApiResponse,
    { status: 401 }
  );
}

/**
 * 禁止访问响应
 */
export function forbiddenResponse(message: string = '禁止访问'): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: message,
      code: ErrorCodes.FORBIDDEN,
    } as ApiResponse,
    { status: 403 }
  );
}

/**
 * 验证错误响应
 */
export function validationErrorResponse(message: string, details?: any): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: message,
      code: ErrorCodes.VALIDATION_ERROR,
      ...(details && { details }),
    } as ApiResponse,
    { status: 400 }
  );
}

// ============================================
// 兼容旧 API 的别名
// ============================================

/**
 * @deprecated 使用 successResponse 代替
 */
export const apiResponse = successResponse;

/**
 * @deprecated 使用 errorResponseSimple 代替
 */
export const apiError = errorResponseSimple;

/**
 * @deprecated 使用 notFoundResponse 代替
 */
export const apiNotFound = notFoundResponse;

// ============================================
// 请求处理包装器
// ============================================

/**
 * 异步处理包装器
 * 自动捕获错误并返回统一格式
 */
export function withErrorHandler<T extends (...args: any[]) => Promise<NextResponse>>(
  handler: T
): T {
  return (async (...args: Parameters<T>) => {
    try {
      return await handler(...args);
    } catch (error: any) {
      console.error('[API Error]:', error);

      // 检查是否是 Next.js 响应（已经处理过的错误）
      if (error instanceof NextResponse) {
        return error;
      }

      // 返回统一格式的错误响应
      return errorResponse(error);
    }
  }) as T;
}

// ============================================
// 请求工具函数
// ============================================

/**
 * 请求参数验证
 */
export function validateRequest<T>(
  data: unknown,
  schema: { parse: (data: unknown) => T }
): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new AppError(
        ErrorCodes.VALIDATION_ERROR,
        '参数验证失败',
        400,
        { fields: error.issues.map(e => ({ field: e.path.join('.'), message: e.message })) }
      );
    }
    throw error;
  }
}

/**
 * 解析请求体 JSON
 */
export async function parseJson<T>(request: Request): Promise<T> {
  try {
    return await request.json();
  } catch {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, '无效的 JSON 格式', 400);
  }
}

/**
 * 获取查询参数
 */
export function getQueryParams(request: Request): URLSearchParams {
  const url = new URL(request.url);
  return url.searchParams;
}

/**
 * 获取分页参数
 */
export function getPaginationParams(
  searchParams: URLSearchParams,
  defaultLimit: number = 20,
  maxLimit: number = 100
): { limit: number; offset: number } {
  const limit = Math.min(
    parseInt(searchParams.get('limit') || String(defaultLimit)),
    maxLimit
  );
  const offset = parseInt(searchParams.get('offset') || '0');
  return { limit, offset };
}

/**
 * 获取路径参数
 */
export function getPathParam(
  request: Request,
  param: string
): string | null {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const index = segments.indexOf(param);
  return index !== -1 && segments[index + 1] ? segments[index + 1] : null;
}

// ============================================
// 错误处理增强工具
// ============================================

/**
 * 带参数的错误处理函数
 * 在原有 withErrorHandler 基础上提供参数传递支持
 */
export async function handleApiError<T>(
  handler: () => Promise<T>,
  errorMessage: string = '请求处理失败'
): Promise<T> {
  try {
    return await handler();
  } catch (error) {
    console.error('[API Error]', error);
    throw new AppError(
      ErrorCodes.INTERNAL_ERROR,
      errorMessage,
      500,
      { originalError: error instanceof Error ? error.message : String(error) }
    );
  }
}
