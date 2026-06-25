/**
 * Sentry 服务端配置（Node.js 端）
 */
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN,

  // 采样率 - 生产环境 10%，开发环境 100%
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,

  // 环境标识
  environment: process.env.NODE_ENV || "development",

  // 性能追踪
  enableTracing: true,

  // 忽略特定错误
  ignoreErrors: [
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
  ],

  // 过滤敏感信息
  beforeSend(event) {
    if (event.request) {
      delete event.request.cookies;
      delete event.request.headers;
    }
    if (event.exception?.values) {
      for (const ex of event.exception.values) {
        if (ex.stacktrace?.frames) {
          for (const frame of ex.stacktrace.frames) {
            if (frame.vars) {
              for (const key of Object.keys(frame.vars)) {
                const lower = key.toLowerCase();
                if (['password', 'token', 'secret', 'apikey', 'authorization', 'cookie', 'email', 'phone', 'creditcard', 'bankcard'].includes(lower)) {
                  frame.vars[key] = '[REDACTED]';
                }
              }
            }
          }
        }
      }
    }
    return event;
  },
});
