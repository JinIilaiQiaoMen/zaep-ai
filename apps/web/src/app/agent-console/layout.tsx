import { NestedLayout } from "@/components/layout";

/**
 * Agent Console 嵌套布局
 * Sidebar 和 Header 在子页面切换时保持挂载，消除重复渲染开销
 *
 * 子页面用法：
 *   import { usePageTitle } from "@/components/layout";
 *   usePageTitle("智能体管理");
 *   // 不需要再包裹 MainLayout
 */
export default function AgentConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <NestedLayout>{children}</NestedLayout>;
}
