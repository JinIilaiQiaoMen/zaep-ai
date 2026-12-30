import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import path from 'path';

const nextConfig: NextConfig = {
  // standalone 输出跨平台确定：Docker/FunctionWeb 均从 .next/standalone 启动
  output: 'standalone',
  // 显式把 tracing root 固定到 monorepo 根（部署源根）。
  // 不设置时 Next 会向上找"最外层 lockfile"：部署源位于 Temp/用户主目录下时，
  // root 会被误判到主目录，standalone 因此嵌套完整绝对路径
  // （.../standalone/AppData/.../apps/web），build.sh 找不到 apps/web 产物 → BUILD_OUTPUT_INVALID。
  // 注意：不能用 __dirname —— next.config.ts 在某些加载方式下是 ESM，__dirname 未定义会让
  // 配置解析阶段直接抛错。构建脚本固定先 cd 到 apps/web，因此 process.cwd() 就是 apps/web。
  outputFileTracingRoot: path.resolve(process.cwd(), '../../'),

  // pnpm 符号链接导致 tracing 漏包 — 强制包含 Next 运行时必需的内部依赖
  outputFileTracingIncludes: {
    // Next 运行时需要 styled-jsx、etag、cache-control 等包
    '**/node_modules/styled-jsx/**': [],
    '**/node_modules/next/dist/**': [],
  },
  outputFileTracingExcludes: {
    '**/node_modules/@playwright/**': [],
    '**/node_modules/pdf-parse/**': [],
    '**/node_modules/pdfjs-dist/**': [],
  },

  // monorepo：需要编译的 workspace 内部包（源码直出方案）
  // P1 阶段业务包尚未抽取，保持空数组；P2 起每抽一个包在此追加一行
  transpilePackages: [],

  allowedDevOrigins: ["127.0.0.1", "localhost"],

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lf-coze-web-cdn.coze.cn',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  compress: true,
  reactStrictMode: true,

  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'radix-ui'],
    optimizeCss: true,
    scrollRestoration: true,
  },

  poweredByHeader: false,

  productionBrowserSourceMaps: false,

  // 开发模式：延长 inactive 缓存时间避免频繁重新编译导致的页面跳转延迟
  onDemandEntries: {
    maxInactiveAge: 120 * 1000, // 120秒，避免频繁切换页面时的重新编译
    pagesBufferLength: 5,       // 缓冲更多页面以支撑快速跳转
  },

  typescript: {
    ignoreBuildErrors: false,
  },

  // 运行期保持外部化的原生/重依赖；better-sqlite3 仅用于一次性导入工具，不再进入 standalone 运行路径
  // pg 显式外部化：pnpm 严格布局 + FaaS(Turbopack 产物) 曾把 pg 复制为
  // .next/node_modules/pg-<hash> 却漏掉 pg-types 等传递依赖，导致 /api/auth、
  // /api/health 等路由在模块加载期抛 "Cannot find module 'pg-types'"。
  // 配合 package.json 中显式声明的 pg-* 直接依赖，交由 Node 原生解析与文件追踪。
  serverExternalPackages: [
    'pg',
    'pg-native',
    'playwright',
    'playwright-core',
    'pdf-parse',
    'pdfjs-dist',
  ],

  headers: async () => [
    {
      source: '/:path*',
      headers: [
        {
          key: 'X-DNS-Prefetch-Control',
          value: 'on',
        },
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'Referrer-Policy',
          value: 'origin-when-cross-origin',
        },
      ],
    },
    {
      source: '/api/:path*',
      headers: [
        {
          key: 'Cache-Control',
          value: 'no-cache, no-store, must-revalidate',
        },
        {
          key: 'Pragma',
          value: 'no-cache',
        },
      ],
    },
  ],
};

// 仅在 Sentry DSN 配置时启用 Sentry（生产环境），开发环境跳过以提升编译速度
const hasSentry = !!(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN);

const finalConfig = hasSentry
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT || "zaep",
      silent: true,
      ...(process.env.SENTRY_AUTH_TOKEN ? {
        authToken: process.env.SENTRY_AUTH_TOKEN,
      } : {}),
    }, {
      widenClientFileUpload: true,
      hideSourceMaps: true,
      disableLogger: true,
    })
  : nextConfig;

export default finalConfig;
