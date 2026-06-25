/**
 * 工作流引擎类型定义
 * 
 * 定义工作流步骤、执行上下文、协作协议等核心类型
 */

// ==========================================
// 工作流步骤类型
// ==========================================

/**
 * 步骤类型
 */
export type StepType = 
  | 'task'       // 普通任务
  | 'decision'   // 决策点
  | 'parallel'   // 并行执行
  | 'loop'       // 循环
  | 'wait'       // 等待
  | 'subprocess'; // 子流程

/**
 * 步骤状态
 */
export type StepStatus = 
  | 'pending'    // 待执行
  | 'running'    // 执行中
  | 'completed'  // 已完成
  | 'failed'     // 失败
  | 'skipped'    // 跳过
  | 'waiting';   // 等待中

/**
 * 工作流步骤
 */
export interface WorkflowStep {
  /** 步骤 ID */
  id: string;
  /** 步骤名称 */
  name: string;
  /** 步骤类型 */
  type: StepType;
  /** 执行智能体 */
  agent?: string;
  /** 步骤描述 */
  description?: string;
  /** 输入参数 */
  input?: Record<string, unknown>;
  /** 输出变量名 */
  outputVar?: string;
  /** 条件表达式 (用于决策步骤) */
  condition?: string;
  /** 条件分支 */
  branches?: Record<string, string>; // condition -> stepId
  /** 并行步骤 (用于 parallel 类型) */
  parallelSteps?: string[];
  /** 循环配置 (用于 loop 类型) */
  loopConfig?: {
    iterateOver?: string;
    maxIterations?: number;
    breakCondition?: string;
  };
  /** 下一步骤 ID */
  nextStep?: string;
  /** 错误处理 */
  onError?: {
    retryCount?: number;
    fallbackStep?: string;
  };
  /** 超时时间 (毫秒) */
  timeout?: number;
}

/**
 * 步骤执行结果
 */
export interface StepResult {
  stepId: string;
  status: StepStatus;
  output?: Record<string, unknown>;
  error?: string;
  startTime: string;
  endTime?: string;
  duration?: number;
}

// ==========================================
// 工作流定义
// ==========================================

/**
 * 工作流状态
 */
export type WorkflowStatus = 
  | 'draft'      // 草稿
  | 'active'     // 激活
  | 'paused'     // 暂停
  | 'completed'  // 完成
  | 'failed'     // 失败
  | 'cancelled'; // 取消

/**
 * 工作流定义
 */
export interface WorkflowDefinition {
  /** 工作流 ID */
  id: string;
  /** 工作流名称 */
  name: string;
  /** 描述 */
  description?: string;
  /** 版本 */
  version: string;
  /** 步骤列表 */
  steps: WorkflowStep[];
  /** 入口步骤 ID */
  entryStep: string;
  /** 全局变量 */
  variables?: Record<string, unknown>;
  /** 超时设置 (毫秒) */
  timeout?: number;
  /** 重试配置 */
  retryPolicy?: {
    maxRetries: number;
    backoffMs: number;
  };
  /** 创建时间 */
  createdAt?: string;
  /** 更新时间 */
  updatedAt?: string;
  /** 创建者 */
  createdBy?: string;
}

/**
 * 工作流实例
 */
export interface WorkflowInstance {
  /** 实例 ID */
  id: string;
  /** 工作流定义 ID */
  definitionId: string;
  /** 状态 */
  status: WorkflowStatus;
  /** 当前步骤 */
  currentStep?: string;
  /** 上下文数据 */
  context: WorkflowContext;
  /** 步骤执行历史 */
  history: StepResult[];
  /** 开始时间 */
  startTime: string;
  /** 结束时间 */
  endTime?: string;
  /** 触发来源 */
  triggeredBy?: string;
  /** 关联会话 ID */
  sessionId?: string;
}

/**
 * 工作流上下文
 */
export interface WorkflowContext {
  /** 输入数据 */
  input: Record<string, unknown>;
  /** 输出数据 */
  output: Record<string, unknown>;
  /** 全局变量 */
  variables: Record<string, unknown>;
  /** 步骤输出 */
  stepOutputs: Record<string, Record<string, unknown>>;
  /** 元数据 */
  metadata?: Record<string, unknown>;
}

// ==========================================
// 协作协议类型
// ==========================================

/**
 * 协作消息类型
 */
export type CollaborationMessageType = 
  | 'task'        // 任务分配
  | 'query'       // 查询请求
  | 'response'    // 响应
  | 'notification'// 通知
  | 'decision'    // 决策请求
  | 'feedback';   // 反馈

/**
 * 消息优先级
 */
export type MessagePriority = 'low' | 'normal' | 'high' | 'urgent';

/**
 * 协作消息
 */
export interface CollaborationMessage {
  /** 消息 ID */
  id: string;
  /** 消息类型 */
  type: CollaborationMessageType;
  /** 发送者 */
  from: string;
  /** 接收者 */
  to: string;
  /** 内容 */
  content: string;
  /** 优先级 */
  priority: MessagePriority;
  /** 附加数据 */
  data?: Record<string, unknown>;
  /** 时间戳 */
  timestamp: string;
  /** 关联的任务 ID */
  taskId?: string;
  /** 关联的工作流 ID */
  workflowId?: string;
  /** 是否需要确认 */
  requiresAck?: boolean;
  /** 确认状态 */
  acked?: boolean;
}

/**
 * 协作会话
 */
export interface CollaborationSession {
  /** 会话 ID */
  id: string;
  /** 领导智能体 */
  leadAgent: string;
  /** 参与智能体 */
  participants: string[];
  /** 任务描述 */
  taskDescription: string;
  /** 会话状态 */
  status: 'active' | 'completed' | 'cancelled';
  /** 创建时间 */
  createdAt: string;
  /** 结束时间 */
  endedAt?: string;
  /** 消息历史 */
  messages?: CollaborationMessage[];
  /** 决策记录 */
  decisions?: Decision[];
}

/**
 * 决策记录
 */
export interface Decision {
  /** 决策 ID */
  id: string;
  /** 描述 */
  description: string;
  /** 选项 */
  options: DecisionOption[];
  /** 选中的选项 */
  selectedOption?: string;
  /** 理由 */
  rationale?: string;
  /** 审批人 */
  approvers?: string[];
  /** 时间戳 */
  timestamp: string;
}

/**
 * 决策选项
 */
export interface DecisionOption {
  /** 选项 ID */
  id: string;
  /** 选项描述 */
  description: string;
  /** 选项详情 */
  details?: Record<string, unknown>;
}

// ==========================================
// 任务分解类型
// ==========================================

/**
 * 子任务
 */
export interface SubTask {
  /** 子任务 ID */
  id: string;
  /** 描述 */
  description: string;
  /** 分配的智能体 */
  assignedAgent: string;
  /** 优先级 */
  priority: 'low' | 'medium' | 'high';
  /** 依赖的其他子任务 */
  dependencies?: string[];
  /** 预计时长 */
  estimatedDuration?: number;
  /** 输入数据 */
  input?: Record<string, unknown>;
  /** 输出数据 */
  output?: Record<string, unknown>;
  /** 状态 */
  status: StepStatus;
}

/**
 * 任务分配
 */
export interface TaskAssignment {
  /** 原始任务 */
  task: string;
  /** 协调者 */
  coordinator: string;
  /** 子任务列表 */
  subTasks: SubTask[];
  /** 分解理由 */
  rationale: string;
  /** 时间戳 */
  timestamp: string;
}

// ==========================================
// 智能体能力注册
// ==========================================

/**
 * 智能体能力注册信息
 */
export interface AgentCapabilityRegistration {
  /** 智能体名称 */
  agentName: string;
  /** 能力列表 */
  capabilities: string[];
  /** 当前负载 */
  currentLoad: number;
  /** 最大容量 */
  maxCapacity: number;
  /** 状态 */
  status: 'available' | 'busy' | 'offline';
  /** 最后心跳 */
  lastHeartbeat: string;
}
