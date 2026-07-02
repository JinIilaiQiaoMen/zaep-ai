"use client";

import { ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { PageContextProvider, usePageContext } from "./PageContext";

/**
 * 嵌套布局 - 用于 route segment 的 layout.tsx
 * 包含 Sidebar + Header + PageContextProvider
 * 页面切换时 Sidebar 和 Header 保持挂载，仅内容区域变化
 */
function NestedLayoutInner({ children }: { children: ReactNode }) {
  const { title } = usePageContext();
  const showBack = !!title;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header title={title} showBack={showBack} />
        <main className="flex-1 overflow-auto p-6 grid-bg">
          <div className="max-w-7xl mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

/**
 * 嵌套布局（带 PageContext）
 * 用法：在 src/app/<segment>/layout.tsx 中使用
 *
 * 页面组件中调用 usePageTitle("标题") 来设置标题
 * 不需要再包裹 MainLayout
 */
export function NestedLayout({ children }: { children: ReactNode }) {
  return (
    <PageContextProvider>
      <NestedLayoutInner>{children}</NestedLayoutInner>
    </PageContextProvider>
  );
}
