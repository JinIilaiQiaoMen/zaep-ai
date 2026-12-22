/**
 * Next.js Instrumentation API
 * 在应用启动时注册 Sentry 错误监控和定时任务调度器
 *
 * 参考: https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Node.js 运行时：加载服务端 Sentry 配置
    await import("../sentry.server.config");

    // 启动定时任务调度器
    const { startScheduler } = await import("./lib/scheduler");
    startScheduler().catch((e) => console.error("[Scheduler] 启动失败:", e));
  }
}
