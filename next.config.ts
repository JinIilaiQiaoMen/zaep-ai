import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import path from 'path';

const nextConfig: NextConfig = {
  ...(process.platform !== 'win32' ? { output: 'standalone' } : {}),
  outputFileTracingRoot: path.resolve(__dirname),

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

  onDemandEntries: {
    maxInactiveAge: 25 * 1000,
    pagesBufferLength: 2,
  },

  typescript: {
    ignoreBuildErrors: false,
  },

  eslint: {
    ignoreDuringBuilds: false,
  },

  transpilePackages: [],

  serverExternalPackages: ['playwright', 'playwright-core', 'pdf-parse', 'pdfjs-dist'],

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

export default withSentryConfig(nextConfig, {
  // Sentry 构建配置
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT || "zaep",
  silent: true,
  // 上传 sourcemaps 到 Sentry
  ...(process.env.SENTRY_AUTH_TOKEN ? {
    authToken: process.env.SENTRY_AUTH_TOKEN,
  } : {}),
}, {
  // 高级配置
  widenClientFileUpload: true,
  hideSourceMaps: true,
  disableLogger: true,
});
