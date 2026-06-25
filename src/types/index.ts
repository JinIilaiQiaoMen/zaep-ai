/**
 * 类型定义统一导出
 * 
 * 从这里导入所有类型，避免分散导入
 * 
 * @example
 * import { Agent, Task, AgentWithStats } from '@/types';
 */

// 智能体类型
export type {
  Agent,
  InsertAgent,
  UpdateAgent,
  AgentApiConfig,
  AgentStatus,
  AgentLevel,
  AgentWithStats,
  AgentTreeNode,
  AgentSummary,
  AgentStats,
  AgentCapability,
  AgentChatMessage,
  AgentChatRequest,
  AgentChatResponse,
} from './agent';

// 任务类型
export type {
  Task,
  InsertTask,
  UpdateTask,
  TaskDeliverable,
  TaskStatus,
  TaskPriority,
  TaskWithDetails,
  TaskSummary,
  TaskStats,
  TaskAssignRequest,
  TaskExecutionResult,
  TaskProgressUpdate,
  SubTask,
  TaskFilter,
  TaskSort,
} from './task';

// 数据采集类型
export type {
  CrawlerConfig,
  CrawlerTask,
  CrawlerResult,
  AgentCrawlerRequest,
} from './crawler';

// 发布相关类型
export type {
  ContentStyle,
  ContentLength,
  GeneralizationLevel,
  PublishWindow,
  ChannelConfig,
  ContentAgentConfig,
} from './publish';
