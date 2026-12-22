import { describe, it, expect } from 'vitest';
import { 
  AppError, 
  ErrorCodes, 
  successResponse, 
  errorResponse, 
  withErrorHandler,
  validateRequest,
  getPaginationParams
} from './api-utils';
import { z } from 'zod';
import { NextResponse } from 'next/server';

describe('AppError', () => {
  it('should create an error with code and message', () => {
    const error = new AppError(ErrorCodes.NOT_FOUND, 'Resource not found', 404);
    expect(error.code).toBe(ErrorCodes.NOT_FOUND);
    expect(error.message).toBe('Resource not found');
    expect(error.statusCode).toBe(404);
  });

  it('should create notFound error', () => {
    const error = AppError.notFound('User not found');
    expect(error.code).toBe(ErrorCodes.NOT_FOUND);
    expect(error.message).toBe('User not found');
    expect(error.statusCode).toBe(404);
  });

  it('should create unauthorized error', () => {
    const error = AppError.unauthorized();
    expect(error.code).toBe(ErrorCodes.UNAUTHORIZED);
    expect(error.message).toBe('未授权访问');
    expect(error.statusCode).toBe(401);
  });
});

describe('successResponse', () => {
  it('should return success response with data', () => {
    const data = { id: 1, name: 'Test' };
    const response = successResponse(data);
    
    expect(response).toBeInstanceOf(NextResponse);
  });

  it('should return success response with message', () => {
    const data = { id: 1 };
    const response = successResponse(data, 'Success');
    
    expect(response).toBeInstanceOf(NextResponse);
  });

  it('should return 201 created response', () => {
    const data = { id: 1 };
    const response = successResponse(data, 201);
    
    expect(response).toBeInstanceOf(NextResponse);
  });
});

describe('errorResponse', () => {
  it('should return error response with string message', () => {
    const response = errorResponse('Test error');
    
    expect(response).toBeInstanceOf(NextResponse);
  });

  it('should return error response with AppError', () => {
    const error = AppError.notFound();
    const response = errorResponse(error);
    
    expect(response).toBeInstanceOf(NextResponse);
  });

  it('should handle ZodError', () => {
    const schema = z.object({ name: z.string() });
    try {
      schema.parse({ name: 123 });
    } catch (error) {
      const response = errorResponse(error);
      expect(response).toBeInstanceOf(NextResponse);
    }
  });
});

describe('withErrorHandler', () => {
  it('should return successful response', async () => {
    const handler = async () => successResponse({ data: 'test' });
    const wrapped = withErrorHandler(handler);
    
    const result = await wrapped();
    expect(result).toBeInstanceOf(NextResponse);
  });

  it('should catch and handle errors', async () => {
    const handler = async () => {
      throw new Error('Test error');
    };
    const wrapped = withErrorHandler(handler);
    
    const result = await wrapped();
    expect(result).toBeInstanceOf(NextResponse);
  });
});

describe('validateRequest', () => {
  const schema = z.object({
    email: z.string().email(),
    age: z.number().min(18),
  });

  it('should validate and return data', () => {
    const data = { email: 'test@example.com', age: 25 };
    const result = validateRequest(data, schema);
    
    expect(result).toEqual(data);
  });

  it('should throw validation error for invalid data', () => {
    const data = { email: 'invalid', age: 17 };
    
    expect(() => validateRequest(data, schema)).toThrow();
  });
});

describe('getPaginationParams', () => {
  it('should return default params', () => {
    const params = new URLSearchParams();
    const result = getPaginationParams(params);
    
    expect(result).toEqual({ limit: 20, offset: 0 });
  });

  it('should return custom params', () => {
    const params = new URLSearchParams('limit=50&offset=100');
    const result = getPaginationParams(params);
    
    expect(result).toEqual({ limit: 50, offset: 100 });
  });

  it('should limit max limit', () => {
    const params = new URLSearchParams('limit=200');
    const result = getPaginationParams(params, 20, 100);
    
    expect(result.limit).toBe(100);
  });
});
