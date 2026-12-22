// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import { generateTokenPair, type UserPayload } from "@/lib/auth";

describe("页面级登录保护（middleware）", () => {
  let accessToken: string;

  beforeAll(async () => {
    process.env.JWT_SECRET = "zaep-dev-jwt-secret-at-least-32-chars";
    const user: UserPayload = {
      id: "u-page-1",
      email: "page@zaep.local",
      role: "user",
      permissions: ["agents:read"],
    };
    const pair = await generateTokenPair(user);
    accessToken = pair.accessToken;
  });

  function req(path: string, cookie?: string) {
    return new NextRequest("http://localhost" + path, {
      headers: cookie ? { cookie } : {},
    });
  }

  it("未登录访问业务页面重定向到 /login 并携带 redirect", async () => {
    const res = await middleware(req("/dashboard"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login");
    expect(res.headers.get("location")).toContain("redirect=");
  });

  it("携带有效 access_token 访问业务页面不被重定向", async () => {
    const res = await middleware(req("/dashboard", "access_token=" + accessToken));
    expect(res.status).not.toBe(307);
    expect(res.headers.get("location")).toBeNull();
  });

  it("静态资源无需登录，不被重定向", async () => {
    const res = await middleware(req("/favicon.ico"));
    expect(res.status).not.toBe(307);
    expect(res.headers.get("location")).toBeNull();
  });

  it("公开页面 /login 无需登录", async () => {
    const res = await middleware(req("/login"));
    expect(res.status).not.toBe(307);
    expect(res.headers.get("location")).toBeNull();
  });
});
