/**
 * Sentry 客户端配置（浏览器端）
 */
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN,

  // 采样率
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
  replaysSessionSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 0.5,
  replaysOnErrorSampleRate: 1.0,

  // 环境标识
  environment: process.env.NODE_ENV || "development",

  // 集成
  integrations: [
    Sentry.replayIntegration({
      maskAllText: true,
      blockAllMedia: true,
    }),
    Sentry.browserTracingIntegration(),
  ],

  // 忽略特定错误
  ignoreErrors: [
    "ResizeObserver loop limit exceeded",
    "Non-Error promise rejection captured",
  ],

  // 发送前过滤
  beforeSend(event) {
    // 在开发环境减少噪音
    if (process.env.NODE_ENV !== "production") {
      return event;
    }
    return event;
  },
});

/**
 * Sentry 路由导航追踪
 * 自动捕获 Next.js App Router 的页面切换事件
 */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
