/**
 * 输入验证模块
 * 提供统一的请求数据验证功能
 */

import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * 验证错误类型
 */
export interface ValidationError {
  field: string;
  message: string;
  value?: unknown;
}

/**
 * 验证结果
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  data?: Record<string, unknown>;
}

/**
 * 字段验证规则
 */
export interface FieldRule {
  type?: 'string' | 'number' | 'boolean' | 'array' | 'object' | 'email' | 'url' | 'uuid' | 'date';
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: RegExp;
  enum?: (string | number)[];
  custom?: (value: unknown) => boolean | string;
  sanitize?: (value: unknown) => unknown;
  default?: unknown;
  transform?: (value: unknown) => unknown;
}

/**
 * 验证规则
 */
export type ValidationSchema = Record<string, FieldRule>;

/**
 * 内置验证器
 */
const validators = {
  string: (value: unknown): boolean => typeof value === 'string',
  number: (value: unknown): boolean => typeof value === 'number' && !isNaN(value as number),
  boolean: (value: unknown): boolean => typeof value === 'boolean',
  array: (value: unknown): boolean => Array.isArray(value),
  object: (value: unknown): boolean => typeof value === 'object' && value !== null && !Array.isArray(value),
  email: (value: unknown): boolean => {
    if (typeof value !== 'string') return false;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  },
  url: (value: unknown): boolean => {
    if (typeof value !== 'string') return false;
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  },
  uuid: (value: unknown): boolean => {
    if (typeof value !== 'string') return false;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  },
  date: (value: unknown): boolean => {
    if (typeof value !== 'string' && typeof value !== 'number') return false;
    const date = new Date(value as string | number);
    return !isNaN(date.getTime());
  },
};

/**
 * XSS 过滤函数
 */
function sanitizeXSS(value: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;',
  };
  return value.replace(/[&<>"'/]/g, char => map[char]);
}

/**
 * SQL 注入过滤函数
 */
function sanitizeSQL(value: string): string {
  // 移除危险字符
  return value.replace(/['";\\]/g, '');
}

/**
 * 通用输入清理
 */
function sanitizeValue(value: unknown, type?: string): unknown {
  if (typeof value !== 'string') return value;
  
  // XSS 过滤
  let sanitized = sanitizeXSS(value);
  
  // 如果是字符串类型，也进行 SQL 注入过滤
  if (type === 'string') {
    sanitized = sanitizeSQL(sanitized);
  }
  
  return sanitized;
}

/**
 * 验证单个字段
 */
function validateField(
  value: unknown,
  rules: FieldRule,
  fieldName: string
): ValidationError[] {
  const errors: ValidationError[] = [];
  
  // 检查必填
  if (rules.required && (value === undefined || value === null || value === '')) {
    errors.push({
      field: fieldName,
      message: `字段 "${fieldName}" 是必填项`,
      value,
    });
    return errors;
  }
  
  // 如果不是必填且值为空，直接返回
  if (!rules.required && (value === undefined || value === null || value === '')) {
    return errors;
  }
  
  // 类型检查
  if (rules.type) {
    const validator = validators[rules.type];
    if (validator && !validator(value)) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 类型必须是 ${rules.type}`,
        value,
      });
      return errors;
    }
  }
  
  // 字符串长度检查
  if (typeof value === 'string') {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 长度不能少于 ${rules.minLength} 个字符`,
        value,
      });
    }
    if (rules.maxLength !== undefined && value.length > rules.maxLength) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 长度不能超过 ${rules.maxLength} 个字符`,
        value,
      });
    }
  }
  
  // 数值范围检查
  if (typeof value === 'number') {
    if (rules.min !== undefined && value < rules.min) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 值不能小于 ${rules.min}`,
        value,
      });
    }
    if (rules.max !== undefined && value > rules.max) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 值不能大于 ${rules.max}`,
        value,
      });
    }
  }
  
  // 数组长度检查
  if (Array.isArray(value)) {
    if (rules.minLength !== undefined && value.length < rules.minLength) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 数组长度不能少于 ${rules.minLength}`,
        value,
      });
    }
    if (rules.maxLength !== undefined && value.length > rules.maxLength) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 数组长度不能超过 ${rules.maxLength}`,
        value,
      });
    }
  }
  
  // 正则表达式检查
  if (rules.pattern && typeof value === 'string') {
    if (!rules.pattern.test(value)) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 格式不正确`,
        value,
      });
    }
  }
  
  // 枚举值检查
  if (rules.enum) {
    if (!rules.enum.includes(value as string | number)) {
      errors.push({
        field: fieldName,
        message: `字段 "${fieldName}" 值必须是 ${rules.enum.join(', ')} 之一`,
        value,
      });
    }
  }
  
  // 自定义验证
  if (rules.custom) {
    const result = rules.custom(value);
    if (result !== true) {
      errors.push({
        field: fieldName,
        message: typeof result === 'string' ? result : `字段 "${fieldName}" 验证失败`,
        value,
      });
    }
  }
  
  return errors;
}

/**
 * 验证请求数据
 */
export function validate(
  data: Record<string, unknown>,
  schema: ValidationSchema
): ValidationResult {
  const errors: ValidationError[] = [];
  const sanitizedData: Record<string, unknown> = {};
  
  for (const [fieldName, rules] of Object.entries(schema)) {
    let value = data[fieldName];
    
    // 应用默认值
    if (value === undefined && rules.default !== undefined) {
      value = rules.default;
    }
    
    // 执行验证
    const fieldErrors = validateField(value, rules, fieldName);
    errors.push(...fieldErrors);
    
    // 如果验证通过，进行清理和转换
    if (fieldErrors.length === 0) {
      // 应用自定义清理函数
      if (rules.sanitize) {
        value = rules.sanitize(value);
      } else {
        // 默认清理
        value = sanitizeValue(value, rules.type);
      }
      
      // 应用转换函数
      if (rules.transform) {
        value = rules.transform(value);
      }
      
      sanitizedData[fieldName] = value;
    }
  }
  
  return {
    valid: errors.length === 0,
    errors,
    data: errors.length === 0 ? sanitizedData : undefined,
  };
}

/**
 * 从请求中提取并验证 JSON 数据
 */
export async function validateRequest(
  request: NextRequest,
  schema: ValidationSchema
): Promise<{ valid: boolean; data?: Record<string, unknown>; response?: NextResponse }> {
  try {
    const body = await request.json();
    const result = validate(body, schema);
    
    if (!result.valid) {
      return {
        valid: false,
        response: NextResponse.json(
          {
            success: false,
            error: '输入验证失败',
            details: result.errors,
            code: 'VALIDATION_ERROR',
          },
          { status: 400 }
        ),
      };
    }
    
    return { valid: true, data: result.data };
  } catch (error) {
    return {
      valid: false,
      response: NextResponse.json(
        {
          success: false,
          error: '请求体解析失败',
          code: 'INVALID_JSON',
        },
        { status: 400 }
      ),
    };
  }
}

/**
 * 验证查询参数
 */
export function validateQueryParams(
  request: NextRequest,
  schema: ValidationSchema
): ValidationResult {
  const { searchParams } = new URL(request.url);
  const data: Record<string, unknown> = {};
  
  for (const [fieldName, rules] of Object.entries(schema)) {
    const paramValue = searchParams.get(fieldName);
    
    // 类型转换
    if (paramValue !== null) {
      if (rules.type === 'number') {
        const num = Number(paramValue);
        data[fieldName] = isNaN(num) ? paramValue : num;
      } else if (rules.type === 'boolean') {
        data[fieldName] = paramValue === 'true' || paramValue === '1';
      } else if (rules.type === 'array') {
        data[fieldName] = paramValue.split(',').filter(Boolean);
      } else {
        data[fieldName] = paramValue;
      }
    }
  }
  
  return validate(data, schema);
}

/**
 * 常用验证规则
 */
export const commonRules = {
  // ID 验证
  id: {
    type: 'string' as const,
    required: true,
    pattern: /^[a-zA-Z0-9-_]+$/,
    minLength: 1,
    maxLength: 50,
  },
  
  // UUID 验证
  uuid: {
    type: 'uuid' as const,
    required: true,
  },
  
  // 邮箱验证
  email: {
    type: 'email' as const,
    required: true,
    maxLength: 255,
  },
  
  // 密码验证
  password: {
    type: 'string' as const,
    required: true,
    minLength: 8,
    maxLength: 128,
    pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d@$!%*?&]{8,}$/,
  },
  
  // 用户名验证
  username: {
    type: 'string' as const,
    required: true,
    minLength: 3,
    maxLength: 50,
    pattern: /^[a-zA-Z0-9_]+$/,
  },
  
  // URL 验证
  url: {
    type: 'url' as const,
    required: true,
    maxLength: 2048,
  },
  
  // 可选 URL 验证
  optionalUrl: {
    type: 'url' as const,
    required: false,
    maxLength: 2048,
  },
  
  // 标题验证
  title: {
    type: 'string' as const,
    required: true,
    minLength: 1,
    maxLength: 200,
  },
  
  // 描述验证
  description: {
    type: 'string' as const,
    required: false,
    maxLength: 2000,
  },
  
  // 分页验证
  page: {
    type: 'number' as const,
    required: false,
    min: 1,
    default: 1,
  },
  
  // 每页数量验证
  pageSize: {
    type: 'number' as const,
    required: false,
    min: 1,
    max: 100,
    default: 20,
  },
  
  // 状态验证
  status: {
    type: 'string' as const,
    required: false,
    enum: ['active', 'inactive', 'pending', 'archived'],
    default: 'active',
  },
};
