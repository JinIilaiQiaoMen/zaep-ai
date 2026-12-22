// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  verifyToken,
  verifyRefreshToken,
  extractToken,
  hasPermission,
  hasRole,
  UserPayload,
} from './auth';

describe('Token Generation', () => {
  const user: UserPayload = {
    id: 'test-user-id',
    userId: 'test-user-id',
    email: 'test@example.com',
    role: 'admin',
    permissions: ['*'],
  };

  it('should generate access token', async () => {
    const token = await generateAccessToken(user);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(0);
  });

  it('should generate refresh token', async () => {
    const token = await generateRefreshToken(user);
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
    expect(token.length).toBeGreaterThan(0);
  });

  it('should generate token pair', async () => {
    const pair = await generateTokenPair(user);
    expect(pair.accessToken).toBeDefined();
    expect(pair.refreshToken).toBeDefined();
    expect(pair.expiresIn).toBe(24 * 60 * 60 * 1000);
  });

  it('should generate different access and refresh tokens', async () => {
    const pair = await generateTokenPair(user);
    expect(pair.accessToken).not.toBe(pair.refreshToken);
  });
});

describe('Token Verification', () => {
  const user: UserPayload = {
    id: 'test-user-id',
    userId: 'test-user-id',
    email: 'test@example.com',
    role: 'admin',
    permissions: ['users:read', 'users:write'],
  };

  it('should verify valid access token', async () => {
    const token = await generateAccessToken(user);
    const decoded = await verifyToken(token);
    
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe(user.userId);
    expect(decoded?.email).toBe(user.email);
    expect(decoded?.role).toBe(user.role);
  });

  it('should return null for invalid token', async () => {
    const decoded = await verifyToken('invalid-token');
    expect(decoded).toBeNull();
  });

  it('should return null for refresh token when verifying access', async () => {
    const refreshToken = await generateRefreshToken(user);
    const decoded = await verifyToken(refreshToken);
    expect(decoded).toBeNull();
  });

  it('should verify refresh token', async () => {
    const refreshToken = await generateRefreshToken(user);
    const decoded = await verifyRefreshToken(refreshToken);
    
    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(user.id);
  });

  it('should return null for access token when verifying refresh', async () => {
    const accessToken = await generateAccessToken(user);
    const decoded = await verifyRefreshToken(accessToken);
    expect(decoded).toBeNull();
  });
});

describe('Token Extraction', () => {
  it('should extract Bearer token', () => {
    const token = extractToken('Bearer test-token-123');
    expect(token).toBe('test-token-123');
  });

  it('should return null when Bearer prefix missing', () => {
    // 实现采用严格 Bearer 校验（与 extractTokenFromHeader / 中间件一致）
    const token = extractToken('test-token-123');
    expect(token).toBeNull();
  });

  it('should return null for empty header', () => {
    const token = extractToken(null);
    expect(token).toBeNull();
  });
});

describe('Permission Check', () => {
  const adminUser: UserPayload = {
    id: 'admin',
    userId: 'admin',
    email: 'admin@example.com',
    role: 'admin',
    permissions: ['*'],
  };

  const regularUser: UserPayload = {
    id: 'user',
    userId: 'user',
    email: 'user@example.com',
    role: 'user',
    permissions: ['users:read', 'posts:write'],
  };

  const noPermissionUser: UserPayload = {
    id: 'guest',
    userId: 'guest',
    email: 'guest@example.com',
    role: 'guest',
    permissions: [],
  };

  it('should return true for admin with wildcard permission', () => {
    expect(hasPermission(adminUser, 'any:permission')).toBe(true);
  });

  it('should return true for user with matching permission', () => {
    expect(hasPermission(regularUser, 'users:read')).toBe(true);
    expect(hasPermission(regularUser, 'posts:write')).toBe(true);
  });

  it('should return false for user without permission', () => {
    expect(hasPermission(regularUser, 'users:write')).toBe(false);
  });

  it('should return false for user with no permissions', () => {
    expect(hasPermission(noPermissionUser, 'any:permission')).toBe(false);
  });
});

describe('Role Check', () => {
  const user: UserPayload = {
    id: 'test',
    userId: 'test',
    email: 'test@example.com',
    role: 'editor',
    permissions: [],
  };

  it('should return true for matching role', () => {
    expect(hasRole(user, ['editor', 'admin'])).toBe(true);
    expect(hasRole(user, ['editor'])).toBe(true);
  });

  it('should return false for non-matching role', () => {
    expect(hasRole(user, ['admin', 'guest'])).toBe(false);
  });
});
