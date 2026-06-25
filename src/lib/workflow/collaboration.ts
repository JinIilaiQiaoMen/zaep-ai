/**
 * 多智能体协作模块
 * 
 * 提供消息总线、协作管理和任务分解功能
 */

import type {
  CollaborationMessage,
  CollaborationSession,
  Decision,
  TaskAssignment,
  SubTask,
  AgentCapabilityRegistration,
  MessagePriority,
} from './types';

// ==========================================
// 消息总线
// ==========================================

/**
 * 消息存储
 */
const messageStore: CollaborationMessage[] = [];
const agentQueues = new Map<string, CollaborationMessage[]>();

/**
 * 获取消息总线实例
 */
export function getMessageBus() {
  return {
    /**
     * 发送消息
     */
    async send(message: Omit<CollaborationMessage, 'id' | 'timestamp'>): Promise<CollaborationMessage> {
      const fullMessage: CollaborationMessage = {
        ...message,
        id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
      };
      
      // 存储消息
      messageStore.push(fullMessage);
      
      // 添加到接收者的队列
      if (!agentQueues.has(message.to)) {
        agentQueues.set(message.to, []);
      }
      agentQueues.get(message.to)!.push(fullMessage);
      
      return fullMessage;
    },
    
    /**
     * 获取智能体的消息
     */
    getMessages(agentName: string, limit: number = 50): CollaborationMessage[] {
      const queue = agentQueues.get(agentName) || [];
      return queue.slice(-limit);
    },
    
    /**
     * 获取消息历史
     */
    getHistory(limit: number = 100): CollaborationMessage[] {
      return messageStore.slice(-limit);
    },
    
    /**
     * 确认消息
     */
    ackMessage(messageId: string): boolean {
      const message = messageStore.find(m => m.id === messageId);
      if (message) {
        message.acked = true;
        return true;
      }
      return false;
    },
    
    /**
     * 清理消息
     */
    clearMessages(beforeTime?: string): number {
      const cutoff = beforeTime ? new Date(beforeTime).getTime() : Date.now() - 3600000;
      const initialLength = messageStore.length;
      
      // 过滤消息
      const validMessages = messageStore.filter(
        m => new Date(m.timestamp).getTime() > cutoff
      );
      
      messageStore.length = 0;
      messageStore.push(...validMessages);
      
      return initialLength - messageStore.length;
    },
  };
}

// ==========================================
// 协作管理器
// ==========================================

/**
 * 会话存储
 */
const sessions = new Map<string, CollaborationSession>();
const agentCapabilities = new Map<string, AgentCapabilityRegistration>();

/**
 * 获取协作管理器实例
 */
export function getCollaborationManager() {
  return {
    /**
     * 注册智能体能力
     */
    registerAgentCapability(capability: AgentCapabilityRegistration): void {
      agentCapabilities.set(capability.agentName, capability);
    },
    
    /**
     * 获取可用智能体
     */
    getAvailableAgents(): AgentCapabilityRegistration[] {
      return Array.from(agentCapabilities.values()).filter(
        cap => cap.status === 'available' && cap.currentLoad < cap.maxCapacity
      );
    },
    
    /**
     * 创建协作会话
     */
    async createSession(
      leadAgent: string,
      participants: string[],
      taskDescription: string
    ): Promise<CollaborationSession> {
      const session: CollaborationSession = {
        id: `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        leadAgent,
        participants,
        taskDescription,
        status: 'active',
        createdAt: new Date().toISOString(),
        messages: [],
        decisions: [],
      };
      
      sessions.set(session.id, session);
      
      // 发送初始化消息
      const messageBus = getMessageBus();
      for (const participant of participants) {
        if (participant !== leadAgent) {
          await messageBus.send({
            type: 'notification',
            from: leadAgent,
            to: participant,
            content: `邀请加入协作会话: ${taskDescription}`,
            priority: 'normal',
            data: { sessionId: session.id },
          });
        }
      }
      
      return session;
    },
    
    /**
     * 获取会话
     */
    getSession(sessionId: string): CollaborationSession | undefined {
      return sessions.get(sessionId);
    },
    
    /**
     * 获取活动会话
     */
    getActiveSessions(): CollaborationSession[] {
      return Array.from(sessions.values()).filter(s => s.status === 'active');
    },
    
    /**
     * 提出决策
     */
    async proposeDecision(
      sessionId: string,
      proposer: string,
      description: string,
      options: { id: string; description: string }[]
    ): Promise<Decision> {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }
      
      const decision: Decision = {
        id: `decision-${Date.now()}`,
        description,
        options,
        timestamp: new Date().toISOString(),
      };
      
      session.decisions = session.decisions || [];
      session.decisions.push(decision);
      
      // 发送决策请求给参与者
      const messageBus = getMessageBus();
      for (const participant of session.participants) {
        if (participant !== proposer) {
          await messageBus.send({
            type: 'decision',
            from: proposer,
            to: participant,
            content: `需要决策: ${description}`,
            priority: 'high',
            data: { sessionId, decisionId: decision.id, options },
            requiresAck: true,
          });
        }
      }
      
      return decision;
    },
    
    /**
     * 完成决策
     */
    async completeDecision(
      sessionId: string,
      decisionId: string,
      selectedOption: string,
      rationale: string,
      approvers?: string[]
    ): Promise<void> {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }
      
      const decision = session.decisions?.find(d => d.id === decisionId);
      if (!decision) {
        throw new Error('Decision not found');
      }
      
      decision.selectedOption = selectedOption;
      decision.rationale = rationale;
      decision.approvers = approvers;
      
      // 通知所有参与者
      const messageBus = getMessageBus();
      for (const participant of session.participants) {
        await messageBus.send({
          type: 'notification',
          from: 'system',
          to: participant,
          content: `决策已确定: ${decision.description} -> ${selectedOption}`,
          priority: 'normal',
          data: { sessionId, decisionId, selectedOption },
        });
      }
    },
    
    /**
     * 结束会话
     */
    async endSession(sessionId: string, status: 'completed' | 'cancelled' = 'completed'): Promise<void> {
      const session = sessions.get(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }
      
      session.status = status;
      session.endedAt = new Date().toISOString();
      
      // 通知参与者
      const messageBus = getMessageBus();
      for (const participant of session.participants) {
        await messageBus.send({
          type: 'notification',
          from: 'system',
          to: participant,
          content: `协作会话已${status === 'completed' ? '完成' : '取消'}`,
          priority: 'normal',
          data: { sessionId },
        });
      }
    },
  };
}

// ==========================================
// 任务分解器
// ==========================================

/**
 * 获取任务分解器实例
 */
export function getTaskDecomposer() {
  return {
    /**
     * 分解任务
     */
    async decomposeTask(task: string, coordinator: string): Promise<TaskAssignment> {
      const subTasks = await analyzeAndDecompose(task);
      
      return {
        task,
        coordinator,
        subTasks,
        rationale: `基于任务特征，分解为 ${subTasks.length} 个子任务`,
        timestamp: new Date().toISOString(),
      };
    },
  };
}

/**
 * 分析并分解任务
 */
async function analyzeAndDecompose(task: string): Promise<SubTask[]> {
  const subTasks: SubTask[] = [];
  
  // 简单的任务分解逻辑
  // 根据任务关键词识别需要的智能体
  const taskKeywords: Record<string, string[]> = {
    cto: ['技术', '开发', '代码', '架构', '系统', 'API'],
    cmo: ['营销', '推广', '品牌', '市场', '广告'],
    cfo: ['财务', '预算', '成本', '投资', '风险'],
    coo: ['运营', '流程', '质量', '供应链', '效率'],
    hr: ['招聘', '培训', '绩效', '员工', '人事'],
  };
  
  const lowerTask = task.toLowerCase();
  let taskIndex = 0;
  
  for (const [agent, keywords] of Object.entries(taskKeywords)) {
    const matchedKeywords = keywords.filter(kw => lowerTask.includes(kw));
    
    if (matchedKeywords.length > 0) {
      taskIndex++;
      subTasks.push({
        id: `subtask-${taskIndex}`,
        description: `${agent} 相关任务: ${matchedKeywords.join(', ')}`,
        assignedAgent: agent,
        priority: matchedKeywords.length > 1 ? 'high' : 'medium',
        status: 'pending',
      });
    }
  }
  
  // 如果没有匹配到任何智能体，分配给 CEO
  if (subTasks.length === 0) {
    subTasks.push({
      id: 'subtask-1',
      description: task,
      assignedAgent: 'ceo',
      priority: 'medium',
      status: 'pending',
    });
  }
  
  return subTasks;
}

// 初始化时预注册一些智能体能力
export function initializeDefaultCapabilities(): void {
  const manager = getCollaborationManager();
  
  const defaultCapabilities: AgentCapabilityRegistration[] = [
    {
      agentName: 'ceo',
      capabilities: ['战略规划', '决策制定', '资源协调'],
      currentLoad: 0,
      maxCapacity: 10,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
    {
      agentName: 'cto',
      capabilities: ['技术架构', '代码审查', '开发指导'],
      currentLoad: 0,
      maxCapacity: 5,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
    {
      agentName: 'cmo',
      capabilities: ['营销策略', '品牌推广', '市场分析'],
      currentLoad: 0,
      maxCapacity: 5,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
    {
      agentName: 'cfo',
      capabilities: ['财务规划', '预算管理', '成本控制'],
      currentLoad: 0,
      maxCapacity: 5,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
    {
      agentName: 'coo',
      capabilities: ['运营管理', '流程优化', '质量控制'],
      currentLoad: 0,
      maxCapacity: 5,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
    {
      agentName: 'hr',
      capabilities: ['招聘管理', '培训发展', '绩效评估'],
      currentLoad: 0,
      maxCapacity: 5,
      status: 'available',
      lastHeartbeat: new Date().toISOString(),
    },
  ];
  
  for (const cap of defaultCapabilities) {
    manager.registerAgentCapability(cap);
  }
}

// 自动初始化
initializeDefaultCapabilities();
