/**
 * 任务类型定义
 * 
 * 本文件整合了任务相关的所有类型定义，避免在多个文件中重复定义
 */

// 从数据库 schema 重新导出基础类型
export type { 
  Task, 
  InsertTask, 
  UpdateTask,
  TaskDeliverable,
} from '@/storage/database/shared/schema';

/**
 * 任务状态
 */
export type TaskStatus = 
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * 任务优先级
 */
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

/**
 * 前端任务展示类型（包含 UI 计算字段）
 */
export interface TaskWithDetails {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedAgentId?: string;
  assignedAgentName?: string;
  department?: string;
  parentId?: string;
  dueDate?: string;
  tags?: string[];
  // 统计字段
  progress: number;
  subTaskCount: number;
  completedSubTasks: number;
  deliverableCount: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

/**
 * 任务摘要（用于列表展示）
 */
export interface TaskSummary {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedAgentName?: string;
  dueDate?: string;
  progress: number;
}

/**
 * 任务统计数据
 */
export interface TaskStats {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  failed: number;
  avgCompletionTime?: number;
}

/**
 * 任务分配请求
 */
export interface TaskAssignRequest {
  taskId: string;
  agentId?: string;
  autoAssign?: boolean;
  reason?: string;
}

/**
 * 任务执行结果
 */
export interface TaskExecutionResult {
  success: boolean;
  taskId: string;
  output?: any;
  error?: string;
  duration?: number;
}

/**
 * 任务进度更新
 */
export interface TaskProgressUpdate {
  taskId: string;
  progress: number;
  status?: TaskStatus;
  message?: string;
}

/**
 * 子任务
 */
export interface SubTask {
  id: string;
  parentId: string;
  title: string;
  status: TaskStatus;
  assignedAgentId?: string;
  order: number;
}

/**
 * 任务筛选条件
 */
export interface TaskFilter {
  status?: TaskStatus[];
  priority?: TaskPriority[];
  assignedAgentId?: string;
  department?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

/**
 * 任务排序
 */
export interface TaskSort {
  field: 'createdAt' | 'updatedAt' | 'dueDate' | 'priority' | 'status';
  direction: 'asc' | 'desc';
}
