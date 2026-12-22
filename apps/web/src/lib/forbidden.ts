/**
 * 403 统一处理（客户端）
 *
 * 背景：RBAC 生效后，无权限的接口会返回 403。此前各页面对 403 的处理不一致：
 *   - 部分页面 `if (response.ok) { ... }` 没有 else 分支 → 静默跳过，页面空白
 *   - 部分页面出错时不解除 loading → 永远转圈，看起来像白屏
 *   - 少数页面会 toast，但文案是「加载失败」，用户不知道其实是没权限
 *
 * 统一策略：
 *   1. 在浏览器侧包一层 fetch，捕获所有同源 403，广播 `zaep:forbidden` 事件；
 *   2. 全局 <ForbiddenGuard /> 订阅事件 → 弹出「无权限」提示条（可关闭）；
 *   3. 页面可用 useForbidden() 拿到被拦截的资源，渲染「无权限」空状态而不是空白页。
 */

export interface ForbiddenInfo {
  /** 被拒绝的请求 URL */
  url: string;
  /** 请求方法 */
  method: string;
  /** HTTP 状态码，固定 403 */
  status: number;
  /** 服务端返回的提示文案 */
  message: string;
  /** 服务端声明所需的权限（如 "workflow:write"），可能为空 */
  required?: string;
  /** 发生时间戳 */
  at: number;
}

export const FORBIDDEN_EVENT = "zaep:forbidden";

let patched = false;

function toUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (typeof URL !== "undefined" && input instanceof URL) return input.href;
  return (input as Request)?.url || "";
}

function isSameOrigin(url: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

/** 从 403 响应体里提取提示文案与所需权限（响应体可能不是 JSON） */
async function parseForbiddenBody(res: Response): Promise<{ message: string; required?: string }> {
  try {
    const data = await res.clone().json();
    return {
      message: typeof data?.error === "string" ? data.error : (data?.message || "无权限访问该资源"),
      required: typeof data?.required === "string" ? data.required : undefined,
    };
  } catch {
    return { message: "无权限访问该资源" };
  }
}

/**
 * 安装 fetch 拦截器。只拦截同源请求，避免第三方接口误报；
 * 只会读取 403 响应的副本，不影响原始响应流的消费。
 * 可重复调用，内部做了幂等保护。
 */
export function installForbiddenInterceptor(): void {
  if (typeof window === "undefined" || patched) return;
  patched = true;

  const original = window.fetch.bind(window);

  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const res = await original(...args);

    if (res && res.status === 403) {
      const url = toUrl(args[0]);
      if (isSameOrigin(url)) {
        const init = args[1] as RequestInit | undefined;
        const { message, required } = await parseForbiddenBody(res);
        const detail: ForbiddenInfo = {
          url,
          method: (init?.method || "GET").toUpperCase(),
          status: 403,
          message,
          required,
          at: Date.now(),
        };
        window.dispatchEvent(new CustomEvent<ForbiddenInfo>(FORBIDDEN_EVENT, { detail }));
      }
    }

    return res;
  };
}

/** 订阅 403 事件，返回取消订阅函数 */
export function subscribeForbidden(cb: (info: ForbiddenInfo) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => cb((e as CustomEvent<ForbiddenInfo>).detail);
  window.addEventListener(FORBIDDEN_EVENT, handler);
  return () => window.removeEventListener(FORBIDDEN_EVENT, handler);
}

/**
 * 模块加载即安装。
 * 组件的 useEffect 是「子组件先于父组件」执行，若只在 <ForbiddenGuard /> 的 effect 里安装，
 * 页面自己的首次请求会早于安装时机，导致首屏 403 漏报。这里在模块求值时就装好。
 */
if (typeof window !== "undefined") {
  installForbiddenInterceptor();
}

/** 供单元测试与页面主动上报使用 */
export function emitForbidden(info: ForbiddenInfo): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ForbiddenInfo>(FORBIDDEN_EVENT, { detail: info }));
}

/**
 * 403 错误类型：数据加载层遇到 403 时抛出，供页面状态机切到「无权限」。
 */
export class ForbiddenError extends Error {
  readonly status = 403;
  readonly required?: string;
  readonly url?: string;

  constructor(message: string, required?: string, url?: string) {
    super(message);
    this.name = "ForbiddenError";
    this.required = required;
    this.url = url;
  }
}

export function isForbiddenError(e: unknown): e is ForbiddenError {
  return e instanceof ForbiddenError;
}

/**
 * 校验响应：403 抛 ForbiddenError，其他非 2xx 抛普通 Error。
 * 页面里只需 `const data = await guardResponse(await fetch(url))`，
 * 就能让 403 统一走「无权限」而不是被当成普通加载失败。
 */
export async function guardResponse(res: Response): Promise<any> {
  if (res.status === 403) {
    const { message, required } = await parseForbiddenBody(res);
    throw new ForbiddenError(message, required, res.url);
  }
  if (!res.ok) {
    throw new Error(`请求失败（${res.status}）`);
  }
  return res.json();
}
