/**
 * Sentry 配置文件
 * 提供 @sentry/nextjs 构建时的自动检测配置
 */
import { defineConfig } from "@sentry/nextjs";

export default defineConfig({
  org: process.env.SENTRY_ORG || "your-org",
  project: process.env.SENTRY_PROJECT || "zaep",
  sentryUrl: "https://sentry.io/",

  // 自动注入 Sentry 到 Next.js 构建
  typescript: {
    tsconfigPath: "./tsconfig.json",
  },

  // 构建时清理中间产物
  cleanArtifacts: true,

  // 上传 sourcemaps
  sourcemaps: {
    filesToDeleteAfterUpload: [".next/**/*.map"],
  },
});
