/**
 * Next.js Instrumentation Hook
 * Sentry 在服务端和 Edge 运行时的初始化入口
 * Next.js 会在服务启动时自动调用此文件的 register 函数
 */
export async function register() {
  // 仅在配置了 Sentry DSN 时初始化（生产环境），开发环境跳过以减少开销
  const hasSentry = !!(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);
  if (!hasSentry) return;

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

/**
 * Next.js Request Error Hook
 * 捕获服务端组件和 API 路由中的未处理错误并上报到 Sentry
 *
 * Sentry 10.x 正确方式：直接调用 Sentry.captureException
 * 无需使用 captureRequestError（该方法在 10.x 中已变更）
 */
export const onRequestError = async (
  error: unknown,
  request: {
    path: string;
    method: string;
  },
  context: {
    routerKind: "App Router" | "Pages Router";
  }
) => {
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureException(error, {
    contexts: {
      request: {
        url: request.path,
        method: request.method,
      },
      runtime: {
        name: context.routerKind,
      },
    },
  });
};
