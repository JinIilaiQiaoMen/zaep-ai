import { PageSkeleton } from "@/components/loading/PageSkeleton";

/**
 * 根路由加载状态
 * 首页使用完整骨架（含侧边栏）
 */
export default function RootLoading() {
  return <PageSkeleton withSidebar withStats rows={4} />;
}
