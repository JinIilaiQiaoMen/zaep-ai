import { describe, it, expect, beforeEach } from 'vitest';
import { apiClient } from '../../../src/lib/api-client';

describe('apiClient', () => {
  beforeEach(() => {
  });

  it('should be defined', () => {
    expect(apiClient).toBeDefined();
  });

  it('should support basic operations', () => {
    expect(typeof apiClient.get).toBe('function');
    expect(typeof apiClient.post).toBe('function');
  });
});
