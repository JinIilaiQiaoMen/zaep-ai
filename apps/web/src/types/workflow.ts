// 工作流类型定义
export interface Workflow {
  id: string;
  name: string;
  description: string | null;
  type: string;
  tags: string[] | null;
  status: string;
  isTemplate: boolean;
  metadata: unknown;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date | null;
  lastRunAt: Date | null;
  runCount: number;
  successCount: number;
  failCount: number;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: string;
  triggerType: string;
  triggerBy: string;
  input: unknown;
  output: Record<string, any> | null;
  completedAt: Date | null;
  errorMessage: string | null;
  logs: unknown | null;
  metadata: unknown;
  createdAt: Date;
}

export interface WorkflowStepExecution {
  id: string;
  executionId: string;
  stepId: string;
  nodeId: string;
  nodeName: string;
  nodeType: string;
  status: string;
  input: Record<string, any> | null;
  output: Record<string, any> | null;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  duration: number | null;
  retryCount: number;
  createdAt: Date;
}
