import { NextRequest, NextResponse } from 'next/server';

/**
 * 请求验证工具函数
 */

/**
 * 验证必填字符串参数
 */
export function validateRequiredString(
  value: unknown,
  fieldName: string,
  minLength = 1,
  maxLength?: number
): string {
  if (value === undefined || value === null) {
    throw new ValidationError(fieldName, '必填');
  }
  
  if (typeof value !== 'string') {
    throw new ValidationError(fieldName, '必须是字符串');
  }
  
  if (value.trim().length < minLength) {
    throw new ValidationError(fieldName, `长度至少${minLength}个字符`);
  }
  
  if (maxLength && value.length > maxLength) {
    throw new ValidationError(fieldName, `长度不能超过${maxLength}个字符`);
  }
  
  return value.trim();
}

/**
 * 验证可选字符串参数
 */
export function validateOptionalString(
  value: unknown,
  fieldName: string,
  maxLength?: number
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  
  if (typeof value !== 'string') {
    throw new ValidationError(fieldName, '必须是字符串');
  }
  
  if (maxLength && value.length > maxLength) {
    throw new ValidationError(fieldName, `长度不能超过${maxLength}个字符`);
  }
  
  return value.trim() || undefined;
}

/**
 * 验证数字参数
 */
export function validateNumber(
  value: unknown,
  fieldName: string,
  min?: number,
  max?: number
): number {
  if (value === undefined || value === null) {
    throw new ValidationError(fieldName, '必填');
  }
  
  const num = typeof value === 'number' ? value : parseInt(String(value), 10);
  
  if (isNaN(num)) {
    throw new ValidationError(fieldName, '必须是数字');
  }
  
  if (min !== undefined && num < min) {
    throw new ValidationError(fieldName, `不能小于${min}`);
  }
  
  if (max !== undefined && num > max) {
    throw new ValidationError(fieldName, `不能大于${max}`);
  }
  
  return num;
}

/**
 * 验证布尔参数
 */
export function validateBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  
  if (value === 'true' || value === '1') {
    return true;
  }
  
  if (value === 'false' || value === '0') {
    return false;
  }
  
  throw new ValidationError(fieldName, '必须是布尔值');
}

/**
 * 验证枚举参数
 */
export function validateEnum<T extends string>(
  value: unknown,
  fieldName: string,
  enumValues: readonly T[] | T[]
): T {
  const validValues = Array.isArray(enumValues) ? [...enumValues] : enumValues;
  if (!validValues.includes(value as T)) {
    throw new ValidationError(fieldName, `必须是以下值之一: ${validValues.join(', ')}`);
  }
  return value as T;
}

/**
 * 验证数组参数
 */
export function validateArray<T>(
  value: unknown,
  fieldName: string,
  itemValidator?: (item: unknown, index: number) => T
): T[] {
  if (!Array.isArray(value)) {
    throw new ValidationError(fieldName, '必须是数组');
  }
  
  if (itemValidator) {
    return value.map((item, index) => itemValidator(item, index));
  }
  
  return value as T[];
}

/**
 * 验证对象参数
 */
export function validateObject<T extends Record<string, unknown>>(
  value: unknown,
  fieldName: string,
  validator?: (obj: Record<string, unknown>) => T
): T {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError(fieldName, '必须是对象');
  }
  
  if (validator) {
    return validator(value as Record<string, unknown>);
  }
  
  return value as T;
}

/**
 * 从请求体中提取并验证参数
 */
export async function validateRequestBody<T>(
  request: NextRequest,
  validator: (body: Record<string, unknown>) => T
): Promise<T> {
  try {
    const body = await request.json();
    return validator(body);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw error;
    }
    throw new ValidationError('body', '无效的JSON格式');
  }
}

/**
 * 验证分页参数
 */
export interface PaginationParams {
  page: number;
  pageSize: number;
  offset: number;
  limit: number;
}

export function validatePagination(
  params: Record<string, unknown>
): PaginationParams {
  const page = validateNumber(params.page, 'page', 1) || 1;
  const pageSize = validateNumber(params.pageSize, 'pageSize', 1, 100) || 20;
  
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
    limit: pageSize,
  };
}

/**
 * 自定义验证错误类
 */
export class ValidationError extends Error {
  public field: string;
  public statusCode = 400;

  constructor(field: string, message: string) {
    super(message);
    this.field = field;
    this.name = 'ValidationError';
  }
}

/**
 * 创建验证错误响应
 */
export function createValidationErrorResponse(error: ValidationError): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: error.message,
        field: error.field,
      },
    },
    { status: error.statusCode }
  );
}
