"use client";

import { Skeleton } from "@/components/ui/skeleton";

interface PageSkeletonProps {
  /** 是否显示侧边栏骨架 */
  withSidebar?: boolean;
  /** 是否显示顶部统计卡片行 */
  withStats?: boolean;
  /** 行数（内容区域骨架行数） */
  rows?: number;
}

/**
 * 页面骨架屏 - 在 loading.tsx 中使用
 * 提供一致的加载过渡体验，消除页面跳转时的空白阻塞
 */
export function PageSkeleton({
  withSidebar = true,
  withStats = true,
  rows = 3,
}: PageSkeletonProps) {
  return (
    <div className="flex h-screen overflow-hidden">
      {/* 侧边栏骨架 */}
      {withSidebar && (
        <aside className="hidden lg:flex w-64 flex-col border-r bg-background p-4 gap-3">
          <Skeleton className="h-8 w-32" />
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-md" />
          ))}
        </aside>
      )}

      {/* 主内容区域 */}
      <main className="flex-1 overflow-auto">
        {/* 顶部导航栏骨架 */}
        <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur-sm">
          <div className="flex items-center justify-between h-14 px-6">
            <Skeleton className="h-6 w-48" />
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <Skeleton className="h-8 w-24" />
            </div>
          </div>
        </div>

        {/* 页面内容 */}
        <div className="p-6 space-y-6">
          {/* 页面标题 */}
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96" />
          </div>

          {/* 统计卡片行 */}
          {withStats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border p-4 space-y-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-8 w-16" />
                  <Skeleton className="h-3 w-32" />
                </div>
              ))}
            </div>
          )}

          {/* 内容骨架行 */}
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="rounded-xl border p-6 space-y-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-8 w-24" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

/**
 * 简洁的加载骨架（用于不需要完整侧边栏的页面）
 */
export function SimplePageSkeleton() {
  return (
    <div className="p-6 space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border p-4 space-y-3">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border p-6 space-y-4">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    </div>
  );
}

/**
 * 全屏居中加载（用于简单页面如登录/注册）
 */
export function CenteredSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="space-y-4 text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <Skeleton className="h-5 w-32 mx-auto" />
      </div>
    </div>
  );
}
