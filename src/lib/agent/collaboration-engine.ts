/**
 * 多智能体协作引擎（主理人）
 *
 * 基于现有 agent-collab 的 Coordinator 模式，提供更完整的多智能体协作能力。
 * 7阶段执行流程：拆解 → 匹配 → 执行 → 评审 → 迭代 → 汇总 → 交付
 *
 * 核心特性：
 * - 集成 TaskDecomposer 做智能任务拆解
 * - 集成 Memory 做结构化上下文滚雪球
 * - 基于 DAG 的子任务调度（依赖拓扑排序）
 * - 每个子任务独立的执行-评审-迭代循环
 * - 完整的 SSE 流式事件输出
 */

import { TaskDecomposer, type DecomposedSubTask, type DecompositionResult } from './task-decomposer';
import { Memory, type StructuredContext } from '../agent-collab/Memory';
import type { LLMClient } from '../llm-client';
import type { ToolRegistry } from '../agent-collab/ToolRegistry';
import { getResultReviewer, type ReviewResult } from './result-reviewer';

// ==================== 类型定义 ====================

/**
 * SSE 流式事件类型
 */
export type CollaborationEventType =
  | 'collaboration_started'
  | 'decomposition_started'
  | 'decomposition_complete'
  | 'team_formed'
  | 'subtask_started'
  | 'subtask_progress'
  | 'subtask_completed'
  | 'review_started'
  | 'review_passed'
  | 'review_failed'
  | 'iteration_started'
  | 'summary_started'
  | 'collaboration_complete'
  | 'error';

/**
 * SSE 流式事件
 */
export interface CollaborationStreamEvent {
  /** 事件类型 */
  type: CollaborationEventType;
  /** 事件数据 */
  data?: unknown;
  /** 事件时间戳 */
  timestamp: string;
  /** 关联的任务 ID */
  taskId?: string;
  /** 关联的子任务 ID */
  subtaskId?: string;
}

/**
 * Agent 提供者函数
 * 根据角色/能力要求返回匹配的 Agent 实例
 */
export type AgentProvider = (role: string, capabilities: string[]) => Promise<AgentInstance>;

/**
 * Agent 实例接口
 */
export interface AgentInstance {
  /** Agent ID */
  id: string;
  /** Agent 名称 */
  name: string;
  /** 角色 */
  role: string;
  /** 能力列表 */
  capabilities: string[];
  /** 执行任务 */
  execute(task: SubTaskExecutionContext): Promise<SubTaskResult>;
  /** 流式执行任务 */
  executeStream?(task: SubTaskExecutionContext): AsyncGenerator<string>;
}

/**
 * 子任务执行上下文
 */
export interface SubTaskExecutionContext {
  /** 子任务 ID */
  subtaskId: string;
  /** 子任务标题 */
  title: string;
  /** 子任务描述 */
  description: string;
  /** 角色要求 */
  role: string;
  /** 能力要求 */
  capabilities: string[];
  /** 验收标准 */
  acceptanceCriteria: string[];
  /** 依赖的子任务结果 */
  dependencyResults: Record<string, SubTaskResult>;
  /** 累积上下文（滚雪球） */
  accumulatedContext: StructuredContext;
  /** 迭代轮次（第1次执行为0） */
  iteration: number;
  /** 上一轮的评审反馈（迭代时提供） */
  previousFeedback?: ReviewResult;
}

/**
 * 子任务执行结果
 */
export interface SubTaskResult {
  /** 子任务 ID */
  subtaskId: string;
  /** 执行状态 */
  status: 'success' | 'failed' | 'partial';
  /** 输出内容 */
  output: string;
  /** 元数据 */
  metadata?: {
    /** 执行耗时（毫秒） */
    executionTime?: number;
    /** 使用的工具 */
    toolsUsed?: string[];
    /** Token 消耗 */
    tokenCount?: number;
  };
  /** 错误信息 */
  error?: string;
}

/**
 * 子任务执行状态
 */
interface SubTaskExecutionState {
  /** 子任务信息 */
  subtask: DecomposedSubTask;
  /** 分配的 Agent */
  agent?: AgentInstance;
  /** 当前状态 */
  status: 'pending' | 'running' | 'completed' | 'failed' | 'reviewing' | 'iterating';
  /** 执行结果 */
  result?: SubTaskResult;
  /** 评审结果 */
  reviewResult?: ReviewResult;
  /** 迭代次数 */
  iterationCount: number;
  /** 开始时间 */
  startTime?: number;
  /** 结束时间 */
  endTime?: number;
}

/**
 * 协作引擎配置
 */
export interface CollaborationEngineOptions {
  /** LLM 客户端 */
  llmClient: LLMClient;
  /** 工具注册表 */
  toolRegistry: ToolRegistry;
  /** 记忆模块 */
  memory: Memory;
  /** Agent 提供者 */
  agentProvider: AgentProvider;
  /** 最大迭代次数（每个子任务） */
  maxIterations?: number;
  /** 评审通过阈值（0-100） */
  reviewPassThreshold?: number;
  /** 任务拆解器（可选，不提供则自动创建） */
  taskDecomposer?: TaskDecomposer;
}

/**
 * 协作执行选项
 */
export interface ExecuteOptions {
  /** 最大迭代次数覆盖 */
  maxIterations?: number;
  /** 评审通过阈值覆盖 */
  reviewPassThreshold?: number;
  /** 是否启用自动评审 */
  autoReview?: boolean;
  /** 是否启用自动迭代 */
  autoIterate?: boolean;
  /** 自定义上下文数据 */
  customContext?: Record<string, unknown>;
}

/**
 * 协作执行结果
 */
export interface CollaborationResult {
  /** 协作任务 ID */
  taskId: string;
  /** 原始任务描述 */
  originalTask: string;
  /** 任务拆解结果 */
  decomposition: DecompositionResult;
  /** 子任务执行结果 */
  subtaskResults: Record<string, SubTaskResult>;
  /** 子任务评审结果 */
  reviewResults: Record<string, ReviewResult>;
  /** 汇总结果 */
  summary: string;
  /** 最终交付物 */
  finalDeliverable: string;
  /** 执行状态 */
  status: 'success' | 'failed' | 'partial';
  /** 总耗时（毫秒） */
  totalDuration: number;
  /** 错误信息 */
  error?: string;
}

// ==================== CollaborationEngine 类 ====================

/**
 * 多智能体协作引擎
 *
 * 作为"主理人"协调多个智能体完成复杂任务，
 * 包含7阶段执行流程和完整的质量保障机制。
 */
export class CollaborationEngine {
  private llmClient: LLMClient;
  private toolRegistry: ToolRegistry;
  private memory: Memory;
  private agentProvider: AgentProvider;
  private taskDecomposer: TaskDecomposer;
  private maxIterations: number;
  private reviewPassThreshold: number;

  /**
   * 构造函数
   */
  constructor(options: CollaborationEngineOptions) {
    this.llmClient = options.llmClient;
    this.toolRegistry = options.toolRegistry;
    this.memory = options.memory;
    this.agentProvider = options.agentProvider;
    this.taskDecomposer = options.taskDecomposer || new TaskDecomposer();
    this.maxIterations = options.maxIterations ?? 3;
    this.reviewPassThreshold = options.reviewPassThreshold ?? 70;
  }

  // ==================== 公共方法 ====================

  /**
   * 执行完整协作流程（非流式）
   */
  async executeCollaboration(
    taskDescription: string,
    options?: ExecuteOptions
  ): Promise<CollaborationResult> {
    const taskId = this.generateTaskId();
    const startTime = Date.now();
    const effectiveOptions = this.mergeOptions(options);

    try {
      // 初始化任务上下文
      await this.memory.initTaskContext(taskId, taskDescription);

      // 阶段1：任务拆解
      const decomposition = await this.planPhase(taskId, taskDescription);

      // 阶段2：智能体匹配
      const taskStates = await this.matchPhase(taskId, decomposition.subTasks);

      // 阶段3-5：执行 + 评审 + 迭代（按 DAG 调度）
      await this.executionPhase(taskId, taskStates, effectiveOptions);

      // 阶段6：汇总
      const summary = await this.summaryPhase(taskId, taskStates);

      // 构建最终结果
      const result: CollaborationResult = {
        taskId,
        originalTask: taskDescription,
        decomposition,
        subtaskResults: {},
        reviewResults: {},
        summary,
        finalDeliverable: summary,
        status: 'success',
        totalDuration: Date.now() - startTime,
      };

      for (const state of taskStates.values()) {
        if (state.result) {
          result.subtaskResults[state.subtask.id] = state.result;
        }
        if (state.reviewResult) {
          result.reviewResults[state.subtask.id] = state.reviewResult;
        }
        if (state.status === 'failed') {
          result.status = 'partial';
        }
      }

      // 保存最终交付物
      await this.memory.setFinalDeliverable(taskId, result.finalDeliverable);

      return result;
    } catch (error) {
      return {
        taskId,
        originalTask: taskDescription,
        decomposition: {} as DecompositionResult,
        subtaskResults: {},
        reviewResults: {},
        summary: '',
        finalDeliverable: '',
        status: 'failed',
        totalDuration: Date.now() - startTime,
        error: error instanceof Error ? error.message : '未知错误',
      };
    }
  }

  /**
   * 流式执行协作流程（SSE 事件）
   */
  async *executeCollaborationStream(
    taskDescription: string,
    options?: ExecuteOptions
  ): AsyncGenerator<CollaborationStreamEvent> {
    const taskId = this.generateTaskId();
    const startTime = Date.now();
    const effectiveOptions = this.mergeOptions(options);

    try {
      // 协作开始
      yield this.createStreamEvent('collaboration_started', {
        taskId,
        taskDescription,
      }, taskId);

      // 初始化任务上下文
      await this.memory.initTaskContext(taskId, taskDescription);

      // 阶段1：任务拆解
      yield this.createStreamEvent('decomposition_started', {}, taskId);
      const decomposition = await this.planPhase(taskId, taskDescription);
      yield this.createStreamEvent('decomposition_complete', {
        decomposition,
      }, taskId);

      // 阶段2：智能体匹配
      const taskStates = await this.matchPhase(taskId, decomposition.subTasks);
      const teamInfo = Array.from(taskStates.values()).map(state => ({
        subtaskId: state.subtask.id,
        subtaskTitle: state.subtask.title,
        agentId: state.agent?.id,
        agentName: state.agent?.name,
        role: state.subtask.role,
      }));
      yield this.createStreamEvent('team_formed', { team: teamInfo }, taskId);

      // 阶段3-5：执行 + 评审 + 迭代（按 DAG 调度 - 流式）
      yield* this.executionPhaseStream(taskId, taskStates, effectiveOptions);

      // 阶段6：汇总
      yield this.createStreamEvent('summary_started', {}, taskId);
      const summary = await this.summaryPhase(taskId, taskStates);

      // 构建最终结果
      const result: CollaborationResult = {
        taskId,
        originalTask: taskDescription,
        decomposition,
        subtaskResults: {},
        reviewResults: {},
        summary,
        finalDeliverable: summary,
        status: 'success',
        totalDuration: Date.now() - startTime,
      };

      for (const state of taskStates.values()) {
        if (state.result) {
          result.subtaskResults[state.subtask.id] = state.result;
        }
        if (state.reviewResult) {
          result.reviewResults[state.subtask.id] = state.reviewResult;
        }
        if (state.status === 'failed') {
          result.status = 'partial';
        }
      }

      // 保存最终交付物
      await this.memory.setFinalDeliverable(taskId, result.finalDeliverable);

      yield this.createStreamEvent('collaboration_complete', { result }, taskId);
    } catch (error) {
      yield this.createStreamEvent('error', {
        message: error instanceof Error ? error.message : '未知错误',
      }, taskId);
    }
  }

  // ==================== 阶段实现 ====================

  /**
   * 阶段1：任务拆解阶段
   * 将复杂任务拆解为可执行的子任务列表
   */
  async planPhase(
    taskId: string,
    taskDescription: string
  ): Promise<DecompositionResult> {
    const decomposition = await this.taskDecomposer.decompose(taskDescription);

    // 保存拆解结果到记忆
    await this.memory.setDecomposition(taskId, decomposition);

    return decomposition;
  }

  /**
   * 阶段2：智能体匹配阶段
   * 为每个子任务分配合适的智能体
   */
  async matchPhase(
    taskId: string,
    subTasks: DecomposedSubTask[]
  ): Promise<Map<string, SubTaskExecutionState>> {
    const taskStates = new Map<string, SubTaskExecutionState>();

    for (const subtask of subTasks) {
      // 创建执行状态
      const state: SubTaskExecutionState = {
        subtask,
        status: 'pending',
        iterationCount: 0,
      };

      try {
        // 通过 agentProvider 获取匹配的 Agent
        const agent = await this.agentProvider(subtask.role, subtask.capabilities);
        state.agent = agent;
      } catch (error) {
        console.warn(`Agent matching failed for subtask ${subtask.id}:`, error);
      }

      taskStates.set(subtask.id, state);
    }

    return taskStates;
  }

  /**
   * 阶段3：执行阶段（按 DAG 拓扑顺序调度）
   *
   * 调度规则：
   * - 无依赖的子任务并行执行
   * - 有依赖的子任务等待所有依赖完成后执行
   * - 每个子任务执行后立即进入评审
   */
  async executionPhase(
    taskId: string,
    taskStates: Map<string, SubTaskExecutionState>,
    options: ExecuteOptions
  ): Promise<void> {
    const completed = new Set<string>();
    const failed = new Set<string>();

    // 构建 DAG 并执行拓扑排序调度
    while (completed.size + failed.size < taskStates.size) {
      // 找出所有可执行的子任务（依赖已完成且自身未执行）
      const readyTasks = this.getReadyTasks(taskStates, completed, failed);

      if (readyTasks.length === 0) {
        // 检查是否死锁（所有剩余任务都有未完成的依赖）
        const remaining = Array.from(taskStates.values()).filter(
          s => !completed.has(s.subtask.id) && !failed.has(s.subtask.id)
        );
        if (remaining.length > 0) {
          throw new Error(
            `Task execution deadlock: ${remaining.length} tasks remaining but none can proceed`
          );
        }
        break;
      }

      // 并行执行所有就绪任务
      const executionPromises = readyTasks.map(async state => {
        await this.executeSubTaskWithReview(taskId, state, taskStates, options);
      });

      await Promise.all(executionPromises);

      // 更新完成和失败状态
      for (const state of taskStates.values()) {
        if (state.status === 'completed' && !completed.has(state.subtask.id)) {
          completed.add(state.subtask.id);
        }
        if (state.status === 'failed' && !failed.has(state.subtask.id)) {
          failed.add(state.subtask.id);
        }
      }
    }
  }

  /**
   * 阶段3：执行阶段（流式版本）
   */
  async *executionPhaseStream(
    taskId: string,
    taskStates: Map<string, SubTaskExecutionState>,
    options: ExecuteOptions
  ): AsyncGenerator<CollaborationStreamEvent> {
    const completed = new Set<string>();
    const failed = new Set<string>();

    while (completed.size + failed.size < taskStates.size) {
      const readyTasks = this.getReadyTasks(taskStates, completed, failed);

      if (readyTasks.length === 0) {
        const remaining = Array.from(taskStates.values()).filter(
          s => !completed.has(s.subtask.id) && !failed.has(s.subtask.id)
        );
        if (remaining.length > 0) {
          yield this.createStreamEvent('error', {
            message: `Task execution deadlock: ${remaining.length} tasks remaining but none can proceed`,
          }, taskId);
          return;
        }
        break;
      }

      // 逐个执行就绪任务（流式下串行以便输出事件）
      for (const state of readyTasks) {
        yield* this.executeSubTaskWithReviewStream(taskId, state, taskStates, options);

        if (state.status === 'completed') {
          completed.add(state.subtask.id);
        } else if (state.status === 'failed') {
          failed.add(state.subtask.id);
        }
      }
    }
  }

  /**
   * 执行单个子任务并进行评审（含迭代）
   */
  private async executeSubTaskWithReview(
    taskId: string,
    state: SubTaskExecutionState,
    taskStates: Map<string, SubTaskExecutionState>,
    options: ExecuteOptions
  ): Promise<void> {
    state.status = 'running';
    state.startTime = Date.now();
    await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'processing');

    const maxIterations = options.maxIterations ?? this.maxIterations;

    while (state.iterationCount <= maxIterations) {
      try {
        // 执行子任务
        const result = await this.executeSingleSubTask(taskId, state, taskStates);
        state.result = result;

        if (result.status === 'failed') {
          state.status = 'failed';
          state.endTime = Date.now();
          await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'failed');
          await this.memory.addSubtaskResult(taskId, state.subtask.id, result);
          return;
        }

        // 保存执行结果
        await this.memory.addSubtaskResult(taskId, state.subtask.id, result);

        // 执行评审
        if (options.autoReview !== false) {
          state.status = 'reviewing';
          const reviewResult = await this.reviewPhase(state, taskStates);
          state.reviewResult = reviewResult;

          // 保存评审反馈
          await this.memory.addReviewFeedback(taskId, {
            reviewerId: 'auto-reviewer',
            feedback: reviewResult.overallComments,
            score: reviewResult.overallScore,
            issues: reviewResult.dimensions.flatMap(d => d.issues || []),
            suggestions: reviewResult.dimensions.flatMap(d => d.suggestions || []),
          });

          if (reviewResult.passed || !options.autoIterate) {
            state.status = 'completed';
            state.endTime = Date.now();
            await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');
            return;
          }

          // 需要迭代
          if (state.iterationCount < maxIterations) {
            state.status = 'iterating';
            state.iterationCount++;
            // 继续循环，执行下一轮迭代
          } else {
            // 达到最大迭代次数，标记为完成（即使未完全通过）
            state.status = 'completed';
            state.endTime = Date.now();
            await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');
            return;
          }
        } else {
          state.status = 'completed';
          state.endTime = Date.now();
          await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');
          return;
        }
      } catch (error) {
        state.status = 'failed';
        state.endTime = Date.now();
        state.result = {
          subtaskId: state.subtask.id,
          status: 'failed',
          output: '',
          error: error instanceof Error ? error.message : '执行失败',
        };
        await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'failed');
        return;
      }
    }
  }

  /**
   * 执行单个子任务并进行评审（流式版本）
   */
  private async *executeSubTaskWithReviewStream(
    taskId: string,
    state: SubTaskExecutionState,
    taskStates: Map<string, SubTaskExecutionState>,
    options: ExecuteOptions
  ): AsyncGenerator<CollaborationStreamEvent> {
    state.status = 'running';
    state.startTime = Date.now();
    await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'processing');

    yield this.createStreamEvent('subtask_started', {
      subtaskId: state.subtask.id,
      subtaskTitle: state.subtask.title,
      agentId: state.agent?.id,
      agentName: state.agent?.name,
    }, taskId, state.subtask.id);

    const maxIterations = options.maxIterations ?? this.maxIterations;

    while (state.iterationCount <= maxIterations) {
      try {
        // 流式执行子任务
        let output = '';
        const stream = state.agent?.executeStream?.(
          this.buildExecutionContext(taskId, state, taskStates)
        );

        if (stream) {
          for await (const chunk of stream) {
            output += chunk;
            yield this.createStreamEvent('subtask_progress', {
              subtaskId: state.subtask.id,
              content: chunk,
              iteration: state.iterationCount,
            }, taskId, state.subtask.id);
          }
        } else {
          const result = await this.executeSingleSubTask(taskId, state, taskStates);
          output = result.output;
        }

        state.result = {
          subtaskId: state.subtask.id,
          status: 'success',
          output,
        };

        if (state.result.status === 'failed') {
          state.status = 'failed';
          state.endTime = Date.now();
          await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'failed');
          await this.memory.addSubtaskResult(taskId, state.subtask.id, state.result);
          return;
        }

        await this.memory.addSubtaskResult(taskId, state.subtask.id, state.result);

        // 评审阶段
        if (options.autoReview !== false) {
          yield this.createStreamEvent('review_started', {
            subtaskId: state.subtask.id,
            iteration: state.iterationCount,
          }, taskId, state.subtask.id);

          state.status = 'reviewing';
          const reviewResult = await this.reviewPhase(state, taskStates);
          state.reviewResult = reviewResult;

          await this.memory.addReviewFeedback(taskId, {
            reviewerId: 'auto-reviewer',
            feedback: reviewResult.overallComments,
            score: reviewResult.overallScore,
            issues: reviewResult.dimensions.flatMap(d => d.issues || []),
            suggestions: reviewResult.dimensions.flatMap(d => d.suggestions || []),
          });

          if (reviewResult.passed) {
            yield this.createStreamEvent('review_passed', {
              subtaskId: state.subtask.id,
              score: reviewResult.overallScore,
              reviewResult,
            }, taskId, state.subtask.id);

            state.status = 'completed';
            state.endTime = Date.now();
            await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');

            yield this.createStreamEvent('subtask_completed', {
              subtaskId: state.subtask.id,
              result: state.result,
              reviewResult,
              iterations: state.iterationCount,
            }, taskId, state.subtask.id);
            return;
          } else {
            yield this.createStreamEvent('review_failed', {
              subtaskId: state.subtask.id,
              score: reviewResult.overallScore,
              reviewResult,
              iteration: state.iterationCount,
            }, taskId, state.subtask.id);

            if (state.iterationCount < maxIterations && options.autoIterate !== false) {
              yield this.createStreamEvent('iteration_started', {
                subtaskId: state.subtask.id,
                iteration: state.iterationCount + 1,
                feedback: reviewResult.overallComments,
              }, taskId, state.subtask.id);

              state.status = 'iterating';
              state.iterationCount++;
            } else {
              state.status = 'completed';
              state.endTime = Date.now();
              await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');

              yield this.createStreamEvent('subtask_completed', {
                subtaskId: state.subtask.id,
                result: state.result,
                reviewResult,
                iterations: state.iterationCount,
                note: '达到最大迭代次数',
              }, taskId, state.subtask.id);
              return;
            }
          }
        } else {
          state.status = 'completed';
          state.endTime = Date.now();
          await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'completed');

          yield this.createStreamEvent('subtask_completed', {
            subtaskId: state.subtask.id,
            result: state.result,
          }, taskId, state.subtask.id);
          return;
        }
      } catch (error) {
        state.status = 'failed';
        state.endTime = Date.now();
        state.result = {
          subtaskId: state.subtask.id,
          status: 'failed',
          output: '',
          error: error instanceof Error ? error.message : '执行失败',
        };
        await this.memory.updateSubtaskStatus(taskId, state.subtask.id, 'failed');

        yield this.createStreamEvent('error', {
          subtaskId: state.subtask.id,
          message: error instanceof Error ? error.message : '执行失败',
        }, taskId, state.subtask.id);
        return;
      }
    }
  }

  /**
   * 执行单个子任务
   */
  private async executeSingleSubTask(
    taskId: string,
    state: SubTaskExecutionState,
    taskStates: Map<string, SubTaskExecutionState>
  ): Promise<SubTaskResult> {
    if (!state.agent) {
      throw new Error(`No agent assigned to subtask ${state.subtask.id}`);
    }

    const context = this.buildExecutionContext(taskId, state, taskStates);
    return await state.agent.execute(context);
  }

  /**
   * 构建子任务执行上下文
   */
  private buildExecutionContext(
    taskId: string,
    state: SubTaskExecutionState,
    taskStates: Map<string, SubTaskExecutionState>
  ): SubTaskExecutionContext {
    // 收集依赖任务的结果
    const dependencyResults: Record<string, SubTaskResult> = {};
    for (const depId of state.subtask.depends_on) {
      const depState = taskStates.get(depId);
      if (depState?.result) {
        dependencyResults[depId] = depState.result;
      }
    }

    // 获取累积上下文
    const accumulatedContext = this.memory.getAccumulatedContext(taskId);

    return {
      subtaskId: state.subtask.id,
      title: state.subtask.title,
      description: state.subtask.description,
      role: state.subtask.role,
      capabilities: [...state.subtask.capabilities],
      acceptanceCriteria: [...state.subtask.acceptanceCriteria],
      dependencyResults,
      accumulatedContext,
      iteration: state.iterationCount,
      previousFeedback: state.reviewResult,
    };
  }

  /**
   * 阶段4：评审阶段（单任务评审）
   * 对单个子任务的执行结果进行多维度评审
   */
  async reviewPhase(
    state: SubTaskExecutionState,
    taskStates: Map<string, SubTaskExecutionState>
  ): Promise<ReviewResult> {
    const reviewer = getResultReviewer({
      passThreshold: this.reviewPassThreshold,
    });

    const reviewResult = await reviewer.review({
      taskId: state.subtask.id,
      taskDescription: state.subtask.description,
      content: state.result?.output || '',
      expectedFormat: state.subtask.outputType,
      criteria: state.subtask.acceptanceCriteria,
      context: {
        role: state.subtask.role,
        capabilities: state.subtask.capabilities,
        iteration: state.iterationCount,
      },
    });

    return reviewResult;
  }

  /**
   * 阶段5：迭代阶段
   * 根据评审反馈重新执行子任务
   *
   * 注意：迭代逻辑已整合在 executeSubTaskWithReview 中，
   * 此方法作为独立调用入口供外部使用
   */
  async iterationPhase(
    taskId: string,
    subtaskId: string,
    feedback: ReviewResult,
    taskStates: Map<string, SubTaskExecutionState>
  ): Promise<SubTaskResult> {
    const state = taskStates.get(subtaskId);
    if (!state) {
      throw new Error(`Subtask ${subtaskId} not found`);
    }

    state.reviewResult = feedback;
    state.iterationCount++;
    state.status = 'iterating';

    const result = await this.executeSingleSubTask(taskId, state, taskStates);
    state.result = result;

    await this.memory.addSubtaskResult(taskId, subtaskId, result);

    return result;
  }

  /**
   * 阶段6：汇总阶段
   * 汇总所有子任务的结果，生成最终交付物
   */
  async summaryPhase(
    taskId: string,
    taskStates: Map<string, SubTaskExecutionState>
  ): Promise<string> {
    const context = this.memory.getAccumulatedContext(taskId);

    // 收集所有完成的子任务结果
    const completedSubtasks = Array.from(taskStates.values())
      .filter(s => s.status === 'completed' && s.result)
      .sort((a, b) => {
        // 按依赖顺序排序（简单的拓扑排序）
        const aDeps = a.subtask.depends_on.length;
        const bDeps = b.subtask.depends_on.length;
        return aDeps - bDeps;
      });

    // 构建汇总内容
    const summaryParts: string[] = [];

    summaryParts.push('# 最终交付物');
    summaryParts.push('');
    summaryParts.push(`> 原始任务：${context.originalRequirement}`);
    summaryParts.push('');

    // 各子任务成果汇总
    summaryParts.push('## 各子任务成果');
    summaryParts.push('');

    for (const state of completedSubtasks) {
      summaryParts.push(`### ${state.subtask.title}`);
      summaryParts.push('');
      summaryParts.push(`- **角色**：${state.subtask.role}`);
      summaryParts.push(`- **迭代次数**：${state.iterationCount}`);
      if (state.reviewResult) {
        summaryParts.push(`- **评审评分**：${state.reviewResult.overallScore}/100`);
        summaryParts.push(`- **评审结论**：${state.reviewResult.passed ? '通过' : '未完全通过'}`);
      }
      summaryParts.push('');
      summaryParts.push('#### 输出内容');
      summaryParts.push('');
      summaryParts.push(state.result?.output || '（无输出）');
      summaryParts.push('');
    }

    // 生成总结性文字（使用 LLM）
    const overallSummary = await this.generateOverallSummary(taskId, completedSubtasks);

    summaryParts.push('## 整体总结');
    summaryParts.push('');
    summaryParts.push(overallSummary);

    const finalSummary = summaryParts.join('\n');

    return finalSummary;
  }

  // ==================== DAG 调度辅助方法 ====================

  /**
   * 获取所有就绪的子任务（依赖都已完成或失败）
   */
  private getReadyTasks(
    taskStates: Map<string, SubTaskExecutionState>,
    completed: Set<string>,
    failed: Set<string>
  ): SubTaskExecutionState[] {
    const readyTasks: SubTaskExecutionState[] = [];

    for (const state of taskStates.values()) {
      if (state.status !== 'pending') continue;

      // 检查所有依赖是否已完成或失败
      const allDependenciesResolved = state.subtask.depends_on.every(
        depId => completed.has(depId) || failed.has(depId)
      );

      if (allDependenciesResolved) {
        // 检查是否有必需的依赖失败了
        const hasFailedRequiredDep = state.subtask.depends_on.some(depId => {
          const depState = taskStates.get(depId);
          return depState?.status === 'failed';
        });

        // 如果有依赖失败，标记当前任务也失败
        if (hasFailedRequiredDep) {
          state.status = 'failed';
          state.result = {
            subtaskId: state.subtask.id,
            status: 'failed',
            output: '',
            error: '依赖任务执行失败',
          };
          continue;
        }

        readyTasks.push(state);
      }
    }

    // 按优先级排序（高优先级先执行）
    const priorityOrder: Record<string, number> = {
      urgent: 0,
      high: 1,
      medium: 2,
      low: 3,
    };

    return readyTasks.sort((a, b) => {
      const aPriority = priorityOrder[a.subtask.priority] ?? 2;
      const bPriority = priorityOrder[b.subtask.priority] ?? 2;
      return aPriority - bPriority;
    });
  }

  // ==================== LLM 辅助方法 ====================

  /**
   * 生成整体总结（LLM 调用预留接口）
   */
  private async generateOverallSummary(
    taskId: string,
    completedSubtasks: SubTaskExecutionState[]
  ): Promise<string> {
    const context = this.memory.getAccumulatedContext(taskId);

    const subtaskSummaries = completedSubtasks.map(s => ({
      title: s.subtask.title,
      role: s.subtask.role,
      output: s.result?.output?.substring(0, 500) || '',
      score: s.reviewResult?.overallScore,
    }));

    const prompt = `你是一个项目总结专家。请根据以下子任务的执行结果，生成一份整体总结。

原始任务：${context.originalRequirement}

子任务成果：
${JSON.stringify(subtaskSummaries, null, 2)}

请生成一份简洁的整体总结，包括：
1. 任务完成情况概述
2. 主要成果亮点
3. 整体质量评估
4. 后续建议（如有）

请以 Markdown 格式输出。`;

    try {
      // 调用 LLM 生成总结
      const response = await this.llmClient.chat([
        {
          role: 'system',
          content: '你是一个专业的项目总结专家，善于整合多方信息生成高质量的总结报告。',
        },
        {
          role: 'user',
          content: prompt,
        },
      ]);

      return response.content || '（总结生成失败）';
    } catch (error) {
      console.warn('LLM summary generation failed, using fallback:', error);
      // 降级方案：简单拼接
      return `本次协作共完成 ${completedSubtasks.length} 个子任务，整体执行完成。
      
各子任务按计划完成了各自的工作，最终交付物已整合完成。
      
建议：可根据实际需要对各部分内容进行进一步优化和调整。`;
    }
  }

  // ==================== 辅助方法 ====================

  /**
   * 生成任务 ID
   */
  private generateTaskId(): string {
    return `collab-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
  }

  /**
   * 创建流式事件
   */
  private createStreamEvent(
    type: CollaborationEventType,
    data?: unknown,
    taskId?: string,
    subtaskId?: string
  ): CollaborationStreamEvent {
    return {
      type,
      data,
      timestamp: new Date().toISOString(),
      taskId,
      subtaskId,
    };
  }

  /**
   * 合并执行选项
   */
  private mergeOptions(options?: ExecuteOptions): ExecuteOptions {
    return {
      maxIterations: options?.maxIterations ?? this.maxIterations,
      reviewPassThreshold: options?.reviewPassThreshold ?? this.reviewPassThreshold,
      autoReview: options?.autoReview ?? true,
      autoIterate: options?.autoIterate ?? true,
      customContext: options?.customContext,
    };
  }

  // ==================== 工具方法 ====================

  /**
   * 获取协作引擎统计信息
   */
  getStats() {
    return {
      maxIterations: this.maxIterations,
      reviewPassThreshold: this.reviewPassThreshold,
      memoryStats: this.memory.getStats(),
    };
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<CollaborationEngineOptions>) {
    if (config.maxIterations !== undefined) {
      this.maxIterations = config.maxIterations;
    }
    if (config.reviewPassThreshold !== undefined) {
      this.reviewPassThreshold = config.reviewPassThreshold;
    }
  }
}

// ==================== 便捷函数 ====================

/**
 * 创建协作引擎实例
 */
export function createCollaborationEngine(
  options: CollaborationEngineOptions
): CollaborationEngine {
  return new CollaborationEngine(options);
}

export default CollaborationEngine;
