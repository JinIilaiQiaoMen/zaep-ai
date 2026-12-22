import { describe, it, expect } from 'vitest';
import {
  resolveUrl,
  setAccessToken,
  getAccessToken,
  clearAuthTokens,
  apiGet,
  apiPost,
} from '../../../src/lib/api-client';

describe('api-client 基础能力', () => {
  it('应导出核心请求函数', () => {
    expect(typeof apiGet).toBe('function');
    expect(typeof apiPost).toBe('function');
    expect(typeof resolveUrl).toBe('function');
  });

  it('resolveUrl 应正确拼接 endpoint', () => {
    expect(resolveUrl('/test')).toContain('/test');
  });

  it('token 存取应保持一致', () => {
    setAccessToken('test-token-123');
    expect(getAccessToken()).toBe('test-token-123');

    clearAuthTokens();
    expect(getAccessToken()).toBeNull();
  });
});
