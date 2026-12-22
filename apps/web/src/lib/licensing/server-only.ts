/**
 * 服务端专属运行守卫（商业层/交付层模块的准入闸门）
 *
 * 与 tiers.ts 的分工：
 *   - tiers.ts 做**静态**边界检查（构建前/CI 拦截前端引用）
 *   - 本文件做**运行时**声明，供 API 路由等真正的服务端入口显式调用
 *
 * 刻意不在模块顶层自动执行：单元测试跑在 jsdom（有 window）环境下，
 * 顶层副作用会误伤测试。守卫应由服务端入口按需调用。
 */

export class LicensingError extends Error {
  constructor(
    message: string,
    public readonly code: string = "LICENSE_ERROR"
  ) {
    super(message);
    this.name = "LicensingError";
  }
}

/** 当前是否运行在真正的服务端（Node/Edge，无 window/document） */
export function isServerRuntime(): boolean {
  return typeof window === "undefined" && typeof document === "undefined";
}

/**
 * 声明「此处必须运行在服务端」。
 * 商业层算法只允许经由此类入口访问；一旦被打进浏览器包，调用即失败并留下明确错误。
 */
export function assertServerOnly(scope: string): void {
  if (!isServerRuntime()) {
    throw new LicensingError(
      `商业层模块「${scope}」不允许在客户端运行（方案 2.4 工程纪律：核心算法服务端化）`,
      "LICENSE_CLIENT_ACCESS"
    );
  }
}
