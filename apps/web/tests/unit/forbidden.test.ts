/**
 * 403 统一处理（回归保护）
 *
 * 背景：RBAC 生效后无权限接口返回 403，但页面处理不一致——
 * 部分页面 `if (response.ok) {...}` 没有 else 分支，403 后直接留白；
 * 部分页面出错不解除 loading，页面永远转圈。
 *
 * 约定：所有同源 403 必须被拦截并广播 zaep:forbidden 事件，
 *       由全局 ForbiddenGuard 提示 + 页面渲染「无权限」状态。
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import type { ForbiddenInfo } from "@/lib/forbidden";

type FetchLike = (...args: unknown[]) => Promise<Response>;

/** jsdom 的 window 上挂载/读取被拦截器包装过的 fetch */
const win = () => window as unknown as { fetch: FetchLike };

function fakeResponse(status: number, body: unknown) {
  return {
    status,
    ok: status >= 200 && status < 300,
    url: "/api/test",
    json: async () => body,
    clone: () => ({ json: async () => body }),
  } as unknown as Response;
}

describe("guardResponse：403 归类为 ForbiddenError", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("403 抛 ForbiddenError，并带上服务端返回的提示与所需权限", async () => {
    const { guardResponse, ForbiddenError } = await import("@/lib/forbidden");
    const res = fakeResponse(403, {
      success: false,
      error: "权限不足，无法访问该资源",
      code: "FORBIDDEN",
      required: "workflow:write",
    });

    await expect(guardResponse(res)).rejects.toBeInstanceOf(ForbiddenError);
    try {
      await guardResponse(fakeResponse(403, { error: "权限不足", required: "workflow:write" }));
    } catch (e) {
      const err = e as { status: number; required?: string; message: string };
      expect(err.status).toBe(403);
      expect(err.required).toBe("workflow:write");
      expect(err.message).toBe("权限不足");
    }
  });

  it("403 不能被当成普通的「请求失败」", async () => {
    const { guardResponse, isForbiddenError } = await import("@/lib/forbidden");
    try {
      await guardResponse(fakeResponse(403, { error: "无权限" }));
      expect.unreachable("应当抛错");
    } catch (e) {
      expect(isForbiddenError(e)).toBe(true);
      expect((e as Error).message).not.toContain("请求失败（403）");
    }
  });

  it("非 403 不抛 ForbiddenError", async () => {
    const { guardResponse, isForbiddenError } = await import("@/lib/forbidden");
    try {
      await guardResponse(fakeResponse(500, { error: "服务器错误" }));
      expect.unreachable("应当抛错");
    } catch (e) {
      expect(isForbiddenError(e)).toBe(false);
    }
  });

  it("2xx 正常返回解析后的 JSON", async () => {
    const { guardResponse } = await import("@/lib/forbidden");
    const data = await guardResponse(fakeResponse(200, { success: true, list: [1, 2] }));
    expect(data).toEqual({ success: true, list: [1, 2] });
  });
});

describe("fetch 拦截器", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function setup(fetchImpl: FetchLike) {
    win().fetch = fetchImpl;
    const mod = await import("@/lib/forbidden");
    const got: ForbiddenInfo[] = [];
    const off = mod.subscribeForbidden((info) => got.push(info));
    return { mod, got, off };
  }

  it("同源请求返回 403 时广播事件", async () => {
    const { got } = await setup(async () => fakeResponse(403, { error: "无权限", required: "crawler:read" }));
    await win().fetch("/api/crawler", { method: "GET" });

    expect(got).toHaveLength(1);
    expect(got[0].status).toBe(403);
    expect(got[0].method).toBe("GET");
    expect(got[0].message).toBe("无权限");
    expect(got[0].required).toBe("crawler:read");
  });

  it("200 / 500 不广播事件", async () => {
    const { got } = await setup(async () => fakeResponse(200, { success: true }));
    await win().fetch("/api/crawler");
    expect(got).toHaveLength(0);

    const { got: got2 } = await setup(async () => fakeResponse(500, { error: "boom" }));
    await win().fetch("/api/crawler");
    expect(got2).toHaveLength(0);
  });

  it("跨源请求被忽略，避免第三方接口误报无权限", async () => {
    const { got } = await setup(async () => fakeResponse(403, { error: "无权限" }));
    await win().fetch("https://third-party.example.com/api/x");
    expect(got).toHaveLength(0);
  });

  it("取消订阅后不再收到事件", async () => {
    const { got, off } = await setup(async () => fakeResponse(403, { error: "无权限" }));
    off();
    await win().fetch("/api/crawler");
    expect(got).toHaveLength(0);
  });
});
