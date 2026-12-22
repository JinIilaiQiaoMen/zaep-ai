import { SimplePageSkeleton } from "@/components/loading/PageSkeleton";

/**
 * Agent Console 路由段加载状态
 * 显示简洁骨架屏，避免页面跳转时的空白阻塞
 * 注意：由于页面各自包裹 MainLayout，此处不包含侧边栏骨架以避免布局闪烁
 */
export default function AgentConsoleLoading() {
  return <SimplePageSkeleton />;
}
