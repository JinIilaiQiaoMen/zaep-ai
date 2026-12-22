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
  STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE',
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

  // 灰度门控：能力对当前租户/阶段未开放（显式拒绝，不做静默降级）
  FEATURE_DISABLED: 'FEATURE_DISABLED',
  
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

  /**
   * 依赖的存储层不可用（DB 未就绪 / 写入失败）。
   * 用于替代此前"返回假对象 + 200/201"的静默降级——写入失败必须让调用方感知。
   */
  static serviceUnavailable(message: string = '存储服务暂时不可用，请稍后重试', details?: Record<string, any>) {
    return new AppError(ErrorCodes.STORAGE_UNAVAILABLE, message, 503, details);
  }

  static rateLimit(message: string = '请求过于频繁，请稍后再试', details?: Record<string, any>) {
    return new AppError(ErrorCodes.RATE_LIMIT_EXCEEDED, message, 429, details);
  }

  /**
   * 灰度能力未开放。用 403 而非静默降级/200，
   * 让调用方明确知道「这次写没有生效」，避免把未落库当成落库成功。
   */
  static featureDisabled(message: string, details?: Record<string, any>) {
    return new AppError(ErrorCodes.FEATURE_DISABLED, message, 403, details);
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

  // 通用错误：真实错误详情只记服务端日志，绝不返回堆栈或内部细节给客户端
  const isProd = process.env.NODE_ENV === 'production';
  const internalMessage = error instanceof Error ? error.message : String(error);
  console.error('[API Error][INTERNAL]', internalMessage, error instanceof Error ? error.stack : '');

  const errorMessage = isProd
    ? (message || '服务器内部错误')
    : (error instanceof Error ? error.message : (message || '服务器内部错误'));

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
 * 解析请求体并用 zod schema 校验（推荐的边界校验入口）。
 *
 * 用法（一行接入）：
 *   const body = await parseBody(request, createWorkflowSchema);
 *
 * 失败时抛出 AppError.validation（400），details 含字段级错误明细，
 * 由 createErrorResponse 统一格式化为 { success:false, error, details:{fields} }。
 */
/** 请求体大小上限（字节），可用环境变量覆盖 */
const MAX_BODY_BYTES = (() => {
  const raw = Number(process.env.MAX_REQUEST_BODY_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : 1_000_000;
})();

/** JSON 嵌套深度上限，防止超深结构拖垮解析/递归 */
const MAX_BODY_DEPTH = 20;

/** 原型污染高危键，直接拒绝 */
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * 递归检查已解析的 JSON 值：
 * - 拒绝原型污染高危键
 * - 限制嵌套深度
 */
function assertSafeJson(value: unknown, depth = 0, trail = "$"): void {
  if (value === null || typeof value !== "object") return;

  if (depth > MAX_BODY_DEPTH) {
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      `请求体嵌套层级超过上限（${MAX_BODY_DEPTH}）`,
      400,
      { fields: [{ field: trail, message: "嵌套过深" }] }
    );
  }

  if (Array.isArray(value)) {
    value.forEach((item, i) => assertSafeJson(item, depth + 1, `${trail}[${i}]`));
    return;
  }

  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new AppError(ErrorCodes.VALIDATION_ERROR, "请求体包含非法字段", 400, {
        fields: [{ field: `${trail}.${key}`, message: "禁止的字段名" }],
      });
    }
    assertSafeJson((value as Record<string, unknown>)[key], depth + 1, `${trail}.${key}`);
  }
}

/**
 * 读取并做基线安全校验的请求体。
 *
 * 适用于尚未定义 zod schema 的路由：至少保证
 * 1. 是合法 JSON；2. 是对象（拒绝数组/标量）；3. 不超过体积上限；
 * 4. 不含原型污染高危键；5. 嵌套深度受限。
 *
 * 返回 any 以兼容存量代码，字段级校验应逐步补充 zod schema。
 */
export async function readJsonBody(request: Request): Promise<any> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "无法读取请求体", 400);
  }

  if (text.length > MAX_BODY_BYTES) {
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      `请求体过大（上限 ${MAX_BODY_BYTES} 字节）`,
      413
    );
  }

  if (text.trim() === "") {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "请求体不能为空", 400);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "无效的 JSON 格式", 400);
  }

  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new AppError(ErrorCodes.VALIDATION_ERROR, "请求体必须是 JSON 对象", 400);
  }

  assertSafeJson(raw);
  return raw;
}

/**
 * 解析并校验请求体。
 *
 * - 传入 schema：走 zod 校验，失败返回字段级 400。
 * - 不传 schema：走基线安全校验（readJsonBody），保证存量路由也能获得最小防护。
 */
export async function parseBody<T = any>(
  request: Request,
  schema?: { safeParse: (data: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ path: (string | number | symbol)[]; message: string }> } } }
): Promise<T> {
  const raw = await readJsonBody(request);

  if (!schema) return raw as T;

  const result = schema.safeParse(raw);
  if (!result.success || result.data === undefined) {
    const issues = result.error?.issues ?? [];
    throw new AppError(
      ErrorCodes.VALIDATION_ERROR,
      issues.length > 0 ? "参数验证失败" : "请求体校验失败",
      400,
      { fields: issues.map((e) => ({ field: e.path.join('.'), message: e.message })) }
    );
  }
  return result.data;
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
