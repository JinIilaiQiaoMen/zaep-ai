import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import path from 'path';

const nextConfig: NextConfig = {
  ...(process.platform !== 'win32' ? { output: 'standalone' } : {}),
  outputFileTracingRoot: path.resolve(__dirname),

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

  transpilePackages: [],

  serverExternalPackages: ['playwright', 'playwright-core', 'pdf-parse', 'pdfjs-dist', 'better-sqlite3'],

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
