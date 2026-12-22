import type { Metadata } from 'next';
import { Inspector } from 'react-dev-inspector';
import ErrorBoundary from '@/components/ErrorBoundary';
import { ToastContainer } from '@/components/Toast';
import { Toaster } from 'sonner';
import { AutoSaveProvider } from '@/lib/auto-save-context';
import { AuthProvider } from '@/components/AuthProvider';
import { FontOptimizer } from '@/components/FontOptimizer';
import { CookieConsentBanner } from '@/components/CookieConsent';
import { ForbiddenGuard } from '@/components/ForbiddenGuard';
import '@/lib/global-error-handler';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '智元企业AI中台 | 企业级AI智能化管理平台',
    template: '%s | 智元企业AI中台',
  },
  icons: {
    icon: '/favicon.svg',
  },
  description:
    '智元企业AI中台是一站式AI智能化管理平台，提供智能体引擎、企业知识库、工作流自动化、多平台集成等核心能力，让AI成为企业核心竞争力。',
  keywords: [
    '智元AI中台',
    '企业AI平台',
    '智能体',
    'AI知识库',
    '工作流自动化',
    '企业AI管理',
    '多租户AI',
    'AI中台',
    '智能体引擎',
    'RPA自动化',
  ],
  authors: [{ name: '智元科技', url: 'https://zaep.com' }],
  creator: '智元科技',
  publisher: '智元科技',
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || 'https://zaep.com'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: '智元企业AI中台 | 让AI成为企业核心竞争力',
    description:
      '一站式智能体管理、知识库构建、工作流自动化平台。从对话到决策，让AI真正赋能业务。',
    url: 'https://zaep.com',
    siteName: '智元企业AI中台',
    locale: 'zh_CN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '智元企业AI中台 | 企业级AI智能化管理平台',
    description:
      '一站式智能体管理、知识库构建、工作流自动化平台。从对话到决策，让AI真正赋能业务。',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  category: 'technology',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isDev = process.env.NODE_ENV === 'development';

  return (
    <html lang="zh-CN">
      <body className={`antialiased`} suppressHydrationWarning>
        <FontOptimizer />
        <ErrorBoundary>
          {isDev && <Inspector />}
          <AuthProvider>
            <AutoSaveProvider>
              {children}
            </AutoSaveProvider>
          </AuthProvider>
        </ErrorBoundary>
        <ToastContainer />
        <Toaster position="top-center" richColors />
        <CookieConsentBanner />
        <ForbiddenGuard />
      </body>
    </html>
  );
}
