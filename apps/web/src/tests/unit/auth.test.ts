// @vitest-environment node
/**
 * Auth 工具单元测试
 */

import { describe, it, expect } from "vitest";
import { createToken, verifyToken, extractTokenFromHeader } from "../../lib/auth";

describe("Auth Utilities", () => {
  const testUser = {
    id: "test-user-123",
    email: "test@example.com",
    name: "Test User",
    role: "user",
  };

  describe("createToken", () => {
    it("should create a token", async () => {
      const token = await createToken(testUser);
      expect(typeof token).toBe("string");
      expect(token.length).toBeGreaterThan(0);
    });
  });

  describe("verifyToken", () => {
    it("should verify a valid token", async () => {
      const token = await createToken(testUser);
      const payload = await verifyToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.id).toBe(testUser.id);
      expect(payload?.email).toBe(testUser.email);
    });

    it("should return null for invalid token", async () => {
      const payload = await verifyToken("invalid-token");
      expect(payload).toBeNull();
    });
  });

  describe("extractTokenFromHeader", () => {
    it("should extract token from Bearer header", () => {
      const token = extractTokenFromHeader("Bearer abc123");
      expect(token).toBe("abc123");
    });

    it("should return null for missing header", () => {
      expect(extractTokenFromHeader(undefined)).toBeNull();
    });

    it("should return null for non-Bearer header", () => {
      expect(extractTokenFromHeader("Basic abc123")).toBeNull();
    });
  });
});
