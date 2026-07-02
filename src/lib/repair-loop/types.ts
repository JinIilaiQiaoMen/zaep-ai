/**
 * 修复闭环 - 类型定义
 */

// 错误类型枚举
export enum ErrorType {
  TEMPORARY_FAILURE = 'temporary_failure',     // 临时故障（网络抖动、API限流）
  PARAMETER_ERROR = 'parameter_error',         // 参数错误
  TOOL_UNAVAILABLE = 'tool_unavailable',       // 工具不可用
  INSUFFICIENT_INFO = 'insufficient_info',     // 信息不足
  MISUNDERSTANDING = 'misunderstanding',       // 理解偏差
  CAPABILITY_LIMIT = 'capability_limit',       // 能力边界
  SYSTEM_ERROR = 'system_error',               // 系统错误
  OUTPUT_FORMAT_ERROR = 'output_format_error', // 输出格式错误
  INFINITE_LOOP = 'infinite_loop',             // 死循环
  CONTEXT_OVERFLOW = 'context_overflow',       // 上下文溢出
  QUALITY_LOW = 'quality_low',                 // 结果质量低
  UNKNOWN = 'unknown',                         // 未知错误
}

// 错误严重程度
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

// 修复策略类型
export enum RepairStrategyType {
  RETRY = 'retry',                   // 自动重试
  FIX_PARAMS = 'fix_params',         // 修正参数
  SWITCH_TOOL = 'switch_tool',       // 切换工具
  SUPPLEMENT_INFO = 'supplement_info', // 补充信息
  REPLAN = 'replan',                 // 重新规划
  DOWNGRADE = 'downgrade',           // 降级处理
  HUMAN_INTERVENTION = 'human_intervention', // 人工介入
}

// 修复策略状态
export enum StrategyStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  SUCCESS = 'success',
  FAILED = 'failed',
  SKIPPED = 'skipped',
}

// 闭环各层状态
export enum LoopLayerStatus {
  NOT_STARTED = 'not_started',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

// 闭环层枚举
export enum LoopLayer {
  DETECTION = 'detection',       // 错误检测层
  DIAGNOSIS = 'diagnosis',       // 错误诊断层
  STRATEGY = 'strategy',         // 修复策略层
  EXECUTION = 'execution',       // 修复执行层
  VERIFICATION = 'verification', // 结果验证层
  LEARNING = 'learning',         // 经验学习层
}

// 错误信息
export interface ErrorInfo {
  id: string;
  type: ErrorType;
  severity: ErrorSeverity;
  message: string;
  stack?: string;
  errorCode?: string;
  context?: Record<string, any>;
  timestamp: number;
  source: string; // 错误来源（工具名、步骤名等）
}

// 诊断结果
export interface DiagnosisResult {
  errorType: ErrorType;
  severity: ErrorSeverity;
  rootCause: string;
  confidence: number; // 诊断置信度 0-1
  suggestedStrategies: RepairStrategyType[]; // 建议的修复策略（按优先级排序）
  context?: Record<string, any>;
}

// 修复策略
export interface RepairStrategy {
  type: RepairStrategyType;
  name: string;
  description: string;
  priority: number;
  status: StrategyStatus;
  result?: any;
  error?: string;
  startedAt?: number;
  completedAt?: number;
}

// 验证结果
export interface VerificationResult {
  passed: boolean;
  score: number; // 验证得分 0-100
  checks: VerificationCheck[];
  details?: string;
}

// 单项验证检查
export interface VerificationCheck {
  name: string;
  passed: boolean;
  score: number;
  details?: string;
}

// 经验记录
export interface ExperienceRecord {
  id: string;
  errorType: ErrorType;
  errorMessage: string;
  strategyUsed: RepairStrategyType;
  success: boolean;
  repairTime: number; // 修复耗时（毫秒）
  attempts: number; // 尝试次数
  timestamp: number;
  context?: Record<string, any>;
}

// 闭环执行状态
export interface RepairLoopState {
  overallStatus: 'idle' | 'running' | 'success' | 'failed';
  layers: Record<LoopLayer, LoopLayerStatus>;
  currentError?: ErrorInfo;
  diagnosis?: DiagnosisResult;
  strategies: RepairStrategy[];
  currentStrategyIndex: number;
  verification?: VerificationResult;
  experience?: ExperienceRecord;
  logs: LoopLogEntry[];
  startedAt?: number;
  completedAt?: number;
  totalAttempts: number;
}

// 闭环日志条目
export interface LoopLogEntry {
  timestamp: number;
  layer: LoopLayer;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  details?: any;
}

// 测试场景定义
export interface TestScenario {
  id: string;
  name: string;
  category: string;
  description: string;
  errorType: ErrorType;
  severity: ErrorSeverity;
  errorMessage: string;
  expectedStrategy: RepairStrategyType;
  expectedSuccess: boolean;
  difficulty: 'easy' | 'medium' | 'hard';
  config?: Record<string, any>;
}
