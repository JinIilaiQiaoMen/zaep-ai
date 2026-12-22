/**
 * 任务分配器
 *
 * 提供多种任务分配策略、状态流转和失败重试机制
 */

import type { AgentCapabilityRegistration } from '../workflow/types';

// ==================== 类型定义 ====================

/**
 * 任务分配策略
 */
export type AllocationStrategy = 'by-role' | 'by-capability' | 'by-load' | 'by-performance';

/**
 * 任务状态
 */
export type TaskState = 'pending' | 'assigned' | 'running' | 'review' | 'completed' | 'failed';

/**
 * 可分配任务
 */
export interface AllocatableTask {
  /** 任务 ID */
  id: string;
  /** 任务描述 */
  description: string;
  /** 要求的角色 */
  requiredRole?: string;
  /** 要求的能力 */
  requiredCapabilities?: string[];
  /** 优先级 */
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** 预估时长（分钟） */
  estimatedDuration?: number;
  /** 输入数据 */
  input?: Record<string, unknown>;
  /** 当前状态 */
  state: TaskState;
  /** 分配的智能体 */
  assignedAgent?: string;
  /** 分配时间 */
  assignedAt?: string;
  /** 开始时间 */
  startedAt?: string;
  /** 完成时间 */
  completedAt?: string;
  /** 重试次数 */
  retryCount: number;
  /** 最大重试次数 */
  maxRetries: number;
  /** 输出数据 */
  output?: Record<string, unknown>;
  /** 失败原因 */
  failureReason?: string;
  /** 父任务 ID */
  parentTaskId?: string;
}

/**
 * 智能体绩效记录
 */
export interface AgentPerformance {
  /** 智能体名称 */
  agentName: string;
  /** 完成任务数 */
  completedTasks: number;
  /** 失败任务数 */
  failedTasks: number;
  /** 平均完成时长（分钟） */
  averageDuration: number;
  /** 成功率 */
  successRate: number;
  /** 平均质量评分 */
  averageQualityScore: number;
  /** 最近一次任务时间 */
  lastTaskTime?: string;
}

/**
 * 分配结果
 */
export interface AllocationResult {
  /** 任务 ID */
  taskId: string;
  /** 分配的智能体 */
  agentName: string;
  /** 分配策略 */
  strategy: AllocationStrategy;
  /** 分配理由 */
  rationale: string;
  /** 分配时间 */
  timestamp: string;
}

// ==================== 任务分配器 ====================

/**
 * 任务存储
 */
const taskStore: Map<string, AllocatableTask> = new Map();
const performanceStore: Map<string, AgentPerformance> = new Map();
const allocationHistory: AllocationResult[] = [];

/**
 * 获取任务分配器实例
 */
export function getTaskAllocator() {
  return {
    // ==================== 任务管理 ====================

    /**
     * 创建任务
     */
    createTask(task: Omit<AllocatableTask, 'state' | 'retryCount'>): AllocatableTask {
      const fullTask: AllocatableTask = {
        ...task,
        state: 'pending',
        retryCount: 0,
        maxRetries: task.maxRetries ?? 3,
      };
      taskStore.set(fullTask.id, fullTask);
      return fullTask;
    },

    /**
     * 获取任务
     */
    getTask(taskId: string): AllocatableTask | undefined {
      return taskStore.get(taskId);
    },

    /**
     * 获取所有任务
     */
    getAllTasks(): AllocatableTask[] {
      return Array.from(taskStore.values());
    },

    /**
     * 获取特定状态的任务
     */
    getTasksByState(state: TaskState): AllocatableTask[] {
      return Array.from(taskStore.values()).filter(t => t.state === state);
    },

    // ==================== 分配策略 ====================

    /**
     * 分配任务（根据指定策略）
     */
    allocateTask(
      taskId: string,
      strategy: AllocationStrategy,
      availableAgents: AgentCapabilityRegistration[]
    ): AllocationResult | null {
      const task = taskStore.get(taskId);
      if (!task) {
        throw new Error(`Task "${taskId}" not found`);
      }

      if (task.state !== 'pending') {
        throw new Error(`Task "${taskId}" is not in pending state, current state: ${task.state}`);
      }

      if (availableAgents.length === 0) {
        return null;
      }

      let selectedAgent: AgentCapabilityRegistration | null = null;
      let rationale = '';

      switch (strategy) {
        case 'by-role':
          selectedAgent = this.allocateByRole(task, availableAgents);
          rationale = `按角色匹配：任务要求角色 "${task.requiredRole}"，匹配智能体 "${selectedAgent?.agentName}"`;
          break;

        case 'by-capability':
          selectedAgent = this.allocateByCapability(task, availableAgents);
          rationale = `按能力匹配：任务要求能力 "${task.requiredCapabilities?.join(', ')}"，匹配智能体 "${selectedAgent?.agentName}"`;
          break;

        case 'by-load':
          selectedAgent = this.allocateByLoad(task, availableAgents);
          rationale = `按负载均衡：选择当前负载最低的智能体 "${selectedAgent?.agentName}"`;
          break;

        case 'by-performance':
          selectedAgent = this.allocateByPerformance(task, availableAgents);
          rationale = `按绩效选择：选择历史表现最佳的智能体 "${selectedAgent?.agentName}"`;
          break;
      }

      if (!selectedAgent) {
        return null;
      }

      // 更新任务状态
      task.state = 'assigned';
      task.assignedAgent = selectedAgent.agentName;
      task.assignedAt = new Date().toISOString();

      const result: AllocationResult = {
        taskId,
        agentName: selectedAgent.agentName,
        strategy,
        rationale,
        timestamp: new Date().toISOString(),
      };

      allocationHistory.push(result);
      return result;
    },

    /**
     * 批量分配待处理任务
     */
    allocatePendingTasks(
      strategy: AllocationStrategy,
      availableAgents: AgentCapabilityRegistration[]
    ): AllocationResult[] {
      const pendingTasks = this.getTasksByState('pending');
      const results: AllocationResult[] = [];

      for (const task of pendingTasks) {
        const result = this.allocateTask(task.id, strategy, availableAgents);
        if (result) {
          results.push(result);
        }
      }

      return results;
    },

    // ==================== 状态流转 ====================

    /**
     * 开始执行任务
     */
    startTask(taskId: string): boolean {
      const task = taskStore.get(taskId);
      if (!task || task.state !== 'assigned') {
        return false;
      }

      task.state = 'running';
      task.startedAt = new Date().toISOString();
      return true;
    },

    /**
     * 提交任务待评审
     */
    submitForReview(taskId: string, output?: Record<string, unknown>): boolean {
      const task = taskStore.get(taskId);
      if (!task || task.state !== 'running') {
        return false;
      }

      task.state = 'review';
      task.output = output;
      return true;
    },

    /**
     * 完成任务
     */
    completeTask(taskId: string, output?: Record<string, unknown>): boolean {
      const task = taskStore.get(taskId);
      if (!task) {
        return false;
      }

      task.state = 'completed';
      task.completedAt = new Date().toISOString();
      task.output = output ?? task.output;

      // 更新智能体绩效
      if (task.assignedAgent) {
        this.updatePerformance(task.assignedAgent, true, task);
      }

      return true;
    },

    /**
     * 标记任务失败
     */
    failTask(taskId: string, reason: string): boolean {
      const task = taskStore.get(taskId);
      if (!task) {
        return false;
      }

      task.state = 'failed';
      task.failureReason = reason;
      task.completedAt = new Date().toISOString();

      // 更新智能体绩效
      if (task.assignedAgent) {
        this.updatePerformance(task.assignedAgent, false, task);
      }

      return true;
    },

    // ==================== 重试和重新分配 ====================

    /**
     * 重试失败任务
     */
    retryTask(taskId: string, availableAgents?: AgentCapabilityRegistration[]): AllocatableTask | null {
      const task = taskStore.get(taskId);
      if (!task || task.state !== 'failed') {
        return null;
      }

      if (task.retryCount >= task.maxRetries) {
        // 已达到最大重试次数
        return null;
      }

      task.retryCount++;
      task.state = 'pending';
      task.assignedAgent = undefined;
      task.assignedAt = undefined;
      task.startedAt = undefined;
      task.completedAt = undefined;
      task.failureReason = undefined;
      task.output = undefined;

      // 如果提供了可用智能体，立即重新分配
      if (availableAgents && availableAgents.length > 0) {
        // 优先使用与上次不同的智能体
        const previousAgent = allocationHistory
          .filter(a => a.taskId === taskId)
          .pop()?.agentName;

        const filteredAgents = previousAgent
          ? availableAgents.filter(a => a.agentName !== previousAgent)
          : availableAgents;

        const agentsToUse = filteredAgents.length > 0 ? filteredAgents : availableAgents;

        this.allocateTask(taskId, 'by-load', agentsToUse);
      }

      return task;
    },

    /**
     * 重新分配任务（手动指定新智能体）
     */
    reassignTask(taskId: string, newAgentName: string): boolean {
      const task = taskStore.get(taskId);
      if (!task) {
        return false;
      }

      // 只有已分配或失败的任务可以重新分配
      if (task.state !== 'assigned' && task.state !== 'failed') {
        return false;
      }

      const previousAgent = task.assignedAgent;

      task.assignedAgent = newAgentName;
      task.assignedAt = new Date().toISOString();
      task.state = 'assigned';
      task.startedAt = undefined;
      task.completedAt = undefined;
      task.failureReason = undefined;

      const result: AllocationResult = {
        taskId,
        agentName: newAgentName,
        strategy: 'by-role',
        rationale: `手动重新分配：从 "${previousAgent}" 重新分配到 "${newAgentName}"`,
        timestamp: new Date().toISOString(),
      };

      allocationHistory.push(result);
      return true;
    },

    // ==================== 分配策略实现 ====================

    /**
     * 按角色分配
     */
    allocateByRole(
      task: AllocatableTask,
      agents: AgentCapabilityRegistration[]
    ): AgentCapabilityRegistration | null {
      if (!task.requiredRole) {
        // 如果没有指定角色，退回到负载均衡
        return this.allocateByLoad(task, agents);
      }

      // 查找角色匹配的智能体
      const roleMatches = agents.filter(a =>
        a.capabilities.some(cap =>
          cap.toLowerCase().includes(task.requiredRole!.toLowerCase()) ||
          task.requiredRole!.toLowerCase().includes(cap.toLowerCase())
        )
      );

      if (roleMatches.length === 0) {
        // 没有角色匹配，退回到负载均衡
        return this.allocateByLoad(task, agents);
      }

      // 从匹配中选择负载最低的
      return roleMatches.sort((a, b) => a.currentLoad - b.currentLoad)[0];
    },

    /**
     * 按能力分配
     */
    allocateByCapability(
      task: AllocatableTask,
      agents: AgentCapabilityRegistration[]
    ): AgentCapabilityRegistration | null {
      if (!task.requiredCapabilities || task.requiredCapabilities.length === 0) {
        return this.allocateByLoad(task, agents);
      }

      // 计算每个智能体的能力匹配分数
      const scoredAgents = agents.map(agent => {
        const matchedCapabilities = task.requiredCapabilities!.filter(reqCap =>
          agent.capabilities.some(cap =>
            cap.toLowerCase().includes(reqCap.toLowerCase()) ||
            reqCap.toLowerCase().includes(cap.toLowerCase())
          )
        );
        return {
          agent,
          score: matchedCapabilities.length / task.requiredCapabilities!.length,
          matchedCount: matchedCapabilities.length,
        };
      });

      // 按匹配分数排序，相同分数按负载排序
      scoredAgents.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.agent.currentLoad - b.agent.currentLoad;
      });

      const best = scoredAgents[0];
      if (best && best.score > 0) {
        return best.agent;
      }

      return agents.sort((a, b) => a.currentLoad - b.currentLoad)[0] || null;
    },

    /**
     * 按负载分配
     */
    allocateByLoad(
      task: AllocatableTask,
      agents: AgentCapabilityRegistration[]
    ): AgentCapabilityRegistration | null {
      // 过滤出可用智能体
      const availableAgents = agents.filter(a => a.status === 'available');

      if (availableAgents.length === 0) {
        return agents[0] || null;
      }

      // 按当前负载排序（负载最低优先）
      availableAgents.sort((a, b) => {
        const loadRatioA = a.currentLoad / a.maxCapacity;
        const loadRatioB = b.currentLoad / b.maxCapacity;
        return loadRatioA - loadRatioB;
      });

      return availableAgents[0];
    },

    /**
     * 按绩效分配
     */
    allocateByPerformance(
      task: AllocatableTask,
      agents: AgentCapabilityRegistration[]
    ): AgentCapabilityRegistration | null {
      // 过滤出可用智能体
      const availableAgents = agents.filter(a => a.status === 'available');

      if (availableAgents.length === 0) {
        return agents[0] || null;
      }

      // 按绩效排序
      availableAgents.sort((a, b) => {
        const perfA = performanceStore.get(a.agentName);
        const perfB = performanceStore.get(b.agentName);

        // 无绩效记录的智能体排在后面
        if (!perfA && !perfB) return a.currentLoad - b.currentLoad;
        if (!perfA) return 1;
        if (!perfB) return -1;

        // 综合绩效分数：成功率 * 0.5 + 质量评分 * 0.3 - 负载比率 * 0.2
        const scoreA = perfA.successRate * 0.5 + perfA.averageQualityScore * 0.3 - (a.currentLoad / a.maxCapacity) * 0.2;
        const scoreB = perfB.successRate * 0.5 + perfB.averageQualityScore * 0.3 - (b.currentLoad / b.maxCapacity) * 0.2;
        return scoreB - scoreA;
      });

      return availableAgents[0];
    },

    // ==================== 绩效管理 ====================

    /**
     * 获取智能体绩效
     */
    getPerformance(agentName: string): AgentPerformance | undefined {
      return performanceStore.get(agentName);
    },

    /**
     * 获取所有绩效记录
     */
    getAllPerformance(): AgentPerformance[] {
      return Array.from(performanceStore.values());
    },

    /**
     * 更新智能体绩效
     */
    updatePerformance(agentName: string, success: boolean, task: AllocatableTask): void {
      const perf = performanceStore.get(agentName) || {
        agentName,
        completedTasks: 0,
        failedTasks: 0,
        averageDuration: 0,
        successRate: 0,
        averageQualityScore: 0,
      };

      if (success) {
        perf.completedTasks++;
      } else {
        perf.failedTasks++;
      }

      const totalTasks = perf.completedTasks + perf.failedTasks;
      perf.successRate = totalTasks > 0 ? perf.completedTasks / totalTasks : 0;

      // 更新平均时长
      if (task.startedAt && task.completedAt) {
        const durationMs = new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime();
        const durationMin = durationMs / 60000;
        const prevAvg = perf.averageDuration;
        perf.averageDuration = (prevAvg * (perf.completedTasks - 1) + durationMin) / perf.completedTasks;
      }

      perf.lastTaskTime = task.completedAt;
      performanceStore.set(agentName, perf);
    },

    // ==================== 历史记录 ====================

    /**
     * 获取分配历史
     */
    getAllocationHistory(taskId?: string): AllocationResult[] {
      if (taskId) {
        return allocationHistory.filter(a => a.taskId === taskId);
      }
      return allocationHistory;
    },

    /**
     * 获取统计信息
     */
    getStatistics(): {
      totalTasks: number;
      pendingTasks: number;
      assignedTasks: number;
      runningTasks: number;
      reviewTasks: number;
      completedTasks: number;
      failedTasks: number;
      averageRetryCount: number;
    } {
      const tasks = Array.from(taskStore.values());
      return {
        totalTasks: tasks.length,
        pendingTasks: tasks.filter(t => t.state === 'pending').length,
        assignedTasks: tasks.filter(t => t.state === 'assigned').length,
        runningTasks: tasks.filter(t => t.state === 'running').length,
        reviewTasks: tasks.filter(t => t.state === 'review').length,
        completedTasks: tasks.filter(t => t.state === 'completed').length,
        failedTasks: tasks.filter(t => t.state === 'failed').length,
        averageRetryCount: tasks.reduce((sum, t) => sum + t.retryCount, 0) / (tasks.length || 1),
      };
    },
  };
}

export default {
  getTaskAllocator,
};
