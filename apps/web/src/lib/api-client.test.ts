import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  apiRequest,
  apiGet,
  apiPost,
  apiPut,
  apiDelete,
  configureApiClient,
  ApiErrorCode,
} from './api-client';

// Mock fetch
vi.stubGlobal('fetch', vi.fn());

describe('API Client', () => {
  const mockFetch = vi.mocked(fetch);

  beforeEach(() => {
    mockFetch.mockClear();
    configureApiClient({ baseUrl: '/api' });
  });

  it('should make GET request', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { id: 1 } }),
    } as Response);

    const response = await apiGet('/test');
    expect(mockFetch).toHaveBeenCalledWith('/api/test', expect.any(Object));
    expect(response.success).toBe(true);
    expect(response.data).toEqual({ id: 1 });
  });

  it('should make POST request with body', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: { id: 1 } }),
    } as Response);

    const body = { name: 'test' };
    await apiPost('/test', body);
    
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/test',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(body),
      })
    );
  });

  it('should handle network error', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const response = await apiGet('/test', { showErrorToast: false });
    expect(response.success).toBe(false);
    expect(response.error).toBe('网络连接异常，请检查网络后重试');
    expect(response.code).toBe(ApiErrorCode.NETWORK_ERROR);
  });

  it('should handle timeout error', async () => {
    mockFetch.mockImplementationOnce(() => 
      new Promise((_, reject) => {
        setTimeout(() => reject(new DOMException('AbortError', 'AbortError')), 100);
      })
    );

    const response = await apiGet('/test', { showErrorToast: false });
    expect(response.success).toBe(false);
    expect(response.error).toBe('请求超时');
    expect(response.code).toBe(ApiErrorCode.TIMEOUT_ERROR);
  });

  it('should handle HTTP error status', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ success: false, error: 'Not Found' }),
    } as Response);

    const response = await apiGet('/not-found', { showErrorToast: false });
    expect(response.success).toBe(false);
    expect(response.error).toBe('Not Found');
  });

  it('should include authorization header when token exists', async () => {
    localStorage.setItem('token', 'test-token');
    
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    } as Response);

    await apiGet('/test');
    
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/test',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer test-token',
        }),
      })
    );
  });
});
