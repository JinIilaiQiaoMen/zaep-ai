"use client";

import { usePageTitle } from "@/components/layout";
import { WorkflowEditor } from "@/components/workflow-editor/WorkflowEditor";

// ==================== 主组件 ====================

export default function WorkflowEditorPage() {
  usePageTitle("工作流编辑器");

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)]">
      <WorkflowEditor />
    </div>
  );
}
