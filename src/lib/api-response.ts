/**
 * API 响应辅助工具
 * 
 * @deprecated 此文件已合并到 api-utils.ts
 * 请直接从 '@/lib/api-utils' 导入
 * 
 * 此文件保留用于向后兼容，将在未来版本中移除
 */

// 从 api-utils 重新导出所有内容
export {
  // 类型
  type ApiResponse,
  type PaginatedData,
  type ErrorCode,
  
  // 错误码
  ErrorCodes,
  
  // 错误类
  AppError,
  
  // 成功响应函数
  successResponse,
  createdResponse,
  noContentResponse,
  paginatedResponse,
  
  // 错误响应函数
  createErrorResponse,
  errorResponse,
  errorResponseSimple,
  notFoundResponse,
  unauthorizedResponse,
  forbiddenResponse,
  validationErrorResponse,
  
  // 兼容别名
  apiResponse,
  apiError,
  apiNotFound,
  
  // 包装器
  withErrorHandler,
  handleApiError,
  
  // 请求工具
  validateRequest,
  parseJson,
  getQueryParams,
  getPaginationParams,
  getPathParam,
} from './api-utils';
