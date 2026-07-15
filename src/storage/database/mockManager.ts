
import { type Agent, type KnowledgeBase, type Task } from "./shared/schema";
import { type Workflow } from "@/types/workflow";
import {
  saveAgent,
  deleteAgent as deleteAgentDb,
  saveTask,
  deleteTask as deleteTaskDb,
  saveKnowledgeBase,
  deleteKnowledgeBase as deleteKnowledgeBaseDb,
  loadAllFromDb,
} from "./mockPersistence";

export const mockData: {
  agents: Agent[];
  knowledgeBases: KnowledgeBase[];
  tasks: Task[];
  workflows: Workflow[];
  conversations: any[];
  sessions: any[];
  conversationBoxes: any[];
  documents: any[];
  assets: any[];
} = {
  agents: [],
  knowledgeBases: [],
  tasks: [],
  workflows: [],
  conversations: [],
  sessions: [],
  conversationBoxes: [],
  documents: [],
  assets: [],
};

// ============ 启动时从 SQLite 加载持久化数据 ============
// 仅对核心业务数据（agents/tasks/knowledgeBases）做持久化；
// conversations/sessions 等运行时会话数据保持纯内存（无需跨重启保留）
let _persistedLoaded = false;
function ensurePersistedLoaded() {
  if (_persistedLoaded) return;
  _persistedLoaded = true;
  try {
    const persisted = loadAllFromDb();
    if (persisted.agents.length > 0) mockData.agents = persisted.agents as any;
    if (persisted.tasks.length > 0) mockData.tasks = persisted.tasks as any;
    if (persisted.knowledgeBases.length > 0) mockData.knowledgeBases = persisted.knowledgeBases as any;
  } catch {
    // 加载失败时保持空数组，后续创建会重新写入
  }
}

// 触发首次加载
ensurePersistedLoaded();

// Mock Agent Manager
export const agentManager = {
  getAgents: async (opts?: { filters?: { isActive?: boolean }; limit?: number }) => {
    let result = [...mockData.agents];
    const filters = opts?.filters;
    if (filters && filters.isActive !== undefined) {
      result = result.filter(a => a.isActive === filters.isActive);
    }
    if (opts?.limit !== undefined) {
      result = result.slice(0, opts.limit);
    }
    return result;
  },
  getAgentById: async (id: string) => mockData.agents.find(a => a.id === id),
  createAgent: async (data: any) => {
    const newAgent: Agent = {
      id: data.id || Date.now().toString(),
      name: data.name,
      createdAt: new Date().toISOString(),
      ...data,
    };
    mockData.agents.push(newAgent);
    saveAgent(newAgent);
    return newAgent;
  },
  updateAgent: async (id: string, data: any) => {
    const index = mockData.agents.findIndex(a => a.id === id);
    if (index !== -1) {
      mockData.agents[index] = { ...mockData.agents[index], ...data, updatedAt: new Date().toISOString() };
      saveAgent(mockData.agents[index]);
      return mockData.agents[index];
    }
    return null;
  },
  deleteAgent: async (id: string) => {
    const index = mockData.agents.findIndex(a => a.id === id);
    if (index !== -1) {
      mockData.agents.splice(index, 1);
      deleteAgentDb(id);
      return true;
    }
    return false;
  },
  getAll: async (opts?: any) => {
    let result = [...mockData.agents];
    if (opts?.filters?.isActive !== undefined) {
      result = result.filter(a => a.isActive === opts.filters.isActive);
    }
    return result;
  },
  getStats: async () => ({ total: mockData.agents.length, active: mockData.agents.length }),
};

// Mock Knowledge Base Manager
export const knowledgeBaseManager = {
  getKnowledgeBases: async () => [...mockData.knowledgeBases],
  getKnowledgeBaseById: async (id: string) => mockData.knowledgeBases.find(k => k.id === id) || null,
  getCommonKnowledgeBase: async () => mockData.knowledgeBases.find(k => k.type === "common") || null,
  getKnowledgeBaseByAgentId: async (agentId: string) => mockData.knowledgeBases.find(k => k.type === "individual" && k.agentId === agentId) || null,
  createKnowledgeBase: async (data: any) => {
    const newKB: KnowledgeBase = {
      id: data.id || Date.now().toString(),
      name: data.name,
      createdAt: new Date(),
      updatedAt: null,
      type: data.type || "individual",
      description: data.description || null,
      agentId: data.agentId || null,
      isActive: true,
      documentCount: 0,
      modifiedBy: null,
      ...data,
    };
    mockData.knowledgeBases.push(newKB);
    saveKnowledgeBase(newKB);
    return newKB;
  },
  updateKnowledgeBase: async (id: string, data: any) => {
    const index = mockData.knowledgeBases.findIndex(k => k.id === id);
    if (index !== -1) {
      mockData.knowledgeBases[index] = { ...mockData.knowledgeBases[index], ...data, updatedAt: new Date() };
      saveKnowledgeBase(mockData.knowledgeBases[index]);
      return mockData.knowledgeBases[index];
    }
    return null;
  },
  deleteKnowledgeBase: async (id: string) => {
    const index = mockData.knowledgeBases.findIndex(k => k.id === id);
    if (index !== -1) {
      mockData.knowledgeBases.splice(index, 1);
      deleteKnowledgeBaseDb(id);
      return true;
    }
    return false;
  },
  updateDocumentCount: async (id: string, delta: number) => {
    const index = mockData.knowledgeBases.findIndex(k => k.id === id);
    if (index !== -1) {
      mockData.knowledgeBases[index].documentCount = Math.max(0, (mockData.knowledgeBases[index].documentCount || 0) + delta);
      mockData.knowledgeBases[index].updatedAt = new Date();
      saveKnowledgeBase(mockData.knowledgeBases[index]);
    }
  },
  getAll: async (opts?: any) => [...mockData.knowledgeBases],
};

// Mock Task Manager
export const taskManager = {
  getTasks: async () => [...mockData.tasks],
  getTaskById: async (id: string) => mockData.tasks.find(t => t.id === id) || null,
  createTask: async (data: any) => {
    const newTask: Task = {
      id: data.id || Date.now().toString(),
      title: data.title || data.name || "新任务",
      description: data.description || null,
      status: "pending",
      priority: data.priority || "medium",
      assignedAgentId: data.assignedAgentId || null,
      createdBy: data.createdBy || "user",
      createdAt: new Date(),
      updatedAt: null,
      completedAt: null,
      metadata: data.metadata || {},
      ...data,
    };
    mockData.tasks.push(newTask);
    saveTask(newTask);
    return newTask;
  },
  updateTask: async (id: string, data: any) => {
    const index = mockData.tasks.findIndex(t => t.id === id);
    if (index !== -1) {
      mockData.tasks[index] = { ...mockData.tasks[index], ...data, updatedAt: new Date() };
      saveTask(mockData.tasks[index]);
      return mockData.tasks[index];
    }
    return null;
  },
  deleteTask: async (id: string) => {
    const index = mockData.tasks.findIndex(t => t.id === id);
    if (index !== -1) {
      mockData.tasks.splice(index, 1);
      deleteTaskDb(id);
      return true;
    }
    return false;
  },
  startTask: async (id: string) => {
    const index = mockData.tasks.findIndex(t => t.id === id);
    if (index !== -1) {
      mockData.tasks[index] = { ...mockData.tasks[index], status: "in_progress", updatedAt: new Date() };
      saveTask(mockData.tasks[index]);
      return mockData.tasks[index];
    }
    return null;
  },
  completeTask: async (id: string) => {
    const index = mockData.tasks.findIndex(t => t.id === id);
    if (index !== -1) {
      mockData.tasks[index] = { ...mockData.tasks[index], status: "completed", completedAt: new Date(), updatedAt: new Date() };
      saveTask(mockData.tasks[index]);
      return mockData.tasks[index];
    }
    return null;
  },
  assignTask: async (taskId: string, agentId: string) => {
    const index = mockData.tasks.findIndex(t => t.id === taskId);
    if (index !== -1) {
      mockData.tasks[index] = { ...mockData.tasks[index], assignedAgentId: agentId, updatedAt: new Date() };
      saveTask(mockData.tasks[index]);
      return mockData.tasks[index];
    }
    return null;
  },
  getAvailableAgents: async () => mockData.agents.filter(a => a.isActive !== false),
  getAll: async (opts?: any) => {
    let result = [...mockData.tasks];
    if (opts?.status) result = result.filter(t => t.status === opts.status);
    return result;
  },
  cleanupStuckTasks: async (_timeoutMs?: number): Promise<number> => 0,
  getTaskStats: async (): Promise<any> => ({
    total: mockData.tasks.length,
    pending: mockData.tasks.filter(t => t.status === "pending").length,
    running: mockData.tasks.filter(t => t.status === "in_progress").length,
    completed: mockData.tasks.filter(t => t.status === "completed").length,
    failed: mockData.tasks.filter(t => t.status === "failed").length,
  }),
};

// Mock Conversation Manager
export const conversationManager = {
  getConversations: async (options: {
    skip?: number;
    limit?: number;
    filters?: Partial<{ agentId?: string; taskId?: string }>;
    orderBy?: string;
    order?: "asc" | "desc";
  } = {}) => {
    let result = [...mockData.conversations];
    const { filters, limit, skip = 0 } = options;
    
    if (filters?.agentId !== undefined) {
      result = result.filter(c => c.agentId === filters.agentId);
    }
    if (filters?.taskId !== undefined && filters.taskId !== null) {
      result = result.filter(c => c.taskId === filters.taskId);
    }
    
    if (options.orderBy === "createdAt") {
      result.sort((a, b) => {
        const aTime = new Date(a.createdAt).getTime();
        const bTime = new Date(b.createdAt).getTime();
        return options.order === "desc" ? bTime - aTime : aTime - bTime;
      });
    }
    
    return result.slice(skip, skip + (limit || result.length));
  },
  getConversationById: async (id: string) => mockData.conversations.find(c => c.id === id) || null,
  createConversation: async (data: any) => {
    const newConv = { id: Date.now().toString(), createdAt: new Date().toISOString(), ...data };
    mockData.conversations.push(newConv);
    return newConv;
  },
  updateConversation: async () => null,
  deleteConversation: async () => false,
  getAll: async () => [...mockData.conversations],
};

export const conversationSessionManager = {
  getSessions: async () => [...mockData.sessions],
  getSessionById: async (id: string) => mockData.sessions.find(s => s.id === id) || null,
  getConversationSessionById: async (id: string) => mockData.sessions.find(s => s.id === id) || null,
  createSession: async (data: any) => {
    const newSession = { id: Date.now().toString(), ...data };
    mockData.sessions.push(newSession);
    return newSession;
  },
  updateSession: async (id: string, data: any) => {
    const index = mockData.sessions.findIndex(s => s.id === id);
    if (index !== -1) {
      mockData.sessions[index] = { ...mockData.sessions[index], ...data };
      return mockData.sessions[index];
    }
    return null;
  },
  deleteSession: async (id: string) => {
    const index = mockData.sessions.findIndex(s => s.id === id);
    if (index !== -1) {
      mockData.sessions.splice(index, 1);
      return true;
    }
    return false;
  },
  createConversationSession: async (data: { title: string; agentId: string; taskId?: string | null; status?: string; content?: any; savedBy?: string; knowledgeBaseId?: string | null; tags?: string[] | null; metadata?: any; }) => {
    const newSession = { 
      id: Date.now().toString(),
      title: data.title,
      agentId: data.agentId,
      taskId: data.taskId || null,
      status: data.status || 'active',
      content: data.content,
      savedBy: data.savedBy,
      knowledgeBaseId: data.knowledgeBaseId || null,
      tags: data.tags || null,
      metadata: data.metadata || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mockData.sessions.push(newSession);
    return newSession;
  },
  getAll: async () => [...mockData.sessions],
  getAllConversationSessions: async () => [...mockData.sessions],
  getConversationSessionsByKnowledgeBaseId: async (knowledgeBaseId: string) => {
    return mockData.sessions.filter(s => s.knowledgeBaseId === knowledgeBaseId);
  },
  getConversationSessionsByAgentId: async (agentId: string) => {
    return mockData.sessions.filter(s => s.agentId === agentId);
  },
  getConversationSessionsByTaskId: async (taskId: string) => {
    return mockData.sessions.filter(s => s.taskId === taskId);
  },
  deleteConversationSession: async (id: string) => {
    const index = mockData.sessions.findIndex(s => s.id === id);
    if (index !== -1) {
      mockData.sessions.splice(index, 1);
      return true;
    }
    return false;
  },
};

const mockDocuments: any[] = [];

export const documentManager = {
  getDocuments: async () => [...mockDocuments],
  getDocumentById: async (id: string) => mockDocuments.find(d => d.id === id) || null,
  getDocumentsByKnowledgeBaseId: async (knowledgeBaseId: string) => mockDocuments.filter(d => d.knowledgeBaseId === knowledgeBaseId),
  getDocumentsByStatus: async (status: string) => mockDocuments.filter(d => d.status === status),
  getAllDocuments: async () => [...mockDocuments],
  createDocument: async (data: any) => {
    const newDoc = { id: Date.now().toString(), ...data };
    mockDocuments.push(newDoc);
    return newDoc;
  },
  updateDocument: async (id: string, data: any) => {
    const index = mockDocuments.findIndex(d => d.id === id);
    if (index !== -1) {
      mockDocuments[index] = { ...mockDocuments[index], ...data };
      return mockDocuments[index];
    }
    return null;
  },
  deleteDocument: async (id: string) => {
    const index = mockDocuments.findIndex(d => d.id === id);
    if (index !== -1) {
      mockDocuments.splice(index, 1);
      return true;
    }
    return false;
  },
  getAll: async (opts?: any) => {
    let result = [...mockDocuments];
    if (opts?.knowledgeBaseId) result = result.filter(d => d.knowledgeBaseId === opts.knowledgeBaseId);
    return result;
  },
};

const mockDeliverables: any[] = [];

export const taskDeliverableManager = {
  getDeliverables: async () => [...mockDeliverables],
  getDeliverableById: async (id: string) => mockDeliverables.find(d => d.id === id) || null,
  getTaskDeliverables: async (taskId: string) => mockDeliverables.filter(d => d.taskId === taskId),
  createDeliverable: async (data: any) => {
    const newDeliverable = {
      id: data.id || Date.now().toString(),
      taskId: data.taskId,
      agentId: data.agentId,
      title: data.title,
      type: data.type || "conversation",
      content: data.content,
      status: data.status || "approved",
      version: data.version || 1,
      createdAt: new Date(),
      updatedAt: null,
      metadata: data.metadata || {},
      ...data,
    };
    mockDeliverables.push(newDeliverable);
    return newDeliverable;
  },
  createTaskDeliverable: async (data: any) => {
    return taskDeliverableManager.createDeliverable(data);
  },
  updateDeliverable: async (id: string, data: any) => {
    const index = mockDeliverables.findIndex(d => d.id === id);
    if (index !== -1) {
      mockDeliverables[index] = { ...mockDeliverables[index], ...data, updatedAt: new Date() };
      return mockDeliverables[index];
    }
    return null;
  },
  updateTaskDeliverable: async (id: string, data: any) => {
    return taskDeliverableManager.updateDeliverable(id, data);
  },
  deleteDeliverable: async (id: string) => {
    const index = mockDeliverables.findIndex(d => d.id === id);
    if (index !== -1) {
      mockDeliverables.splice(index, 1);
      return true;
    }
    return false;
  },
  getAll: async () => [...mockDeliverables],
};

export const conversationBoxManager = {
  getBoxes: async () => [...mockData.conversationBoxes],
  getConversationBoxes: async (options: {
    skip?: number;
    limit?: number;
    filters?: { title?: string; taskId?: string; createdBy?: string; status?: string };
  } = {}) => {
    let result = [...mockData.conversationBoxes];
    const { filters, limit, skip = 0 } = options;
    
    if (filters?.title) {
      result = result.filter(b => b.title && b.title.includes(filters.title));
    }
    if (filters?.taskId) {
      result = result.filter(b => b.taskId === filters.taskId);
    }
    if (filters?.createdBy) {
      result = result.filter(b => b.createdBy === filters.createdBy);
    }
    if (filters?.status) {
      result = result.filter(b => b.status === filters.status);
    }
    
    return result.slice(skip, skip + (limit || result.length));
  },
  getBoxById: async (id: string) => mockData.conversationBoxes.find(b => b.id === id) || null,
  createBox: async (data: any) => {
    const newBox = { id: Date.now().toString(), ...data };
    mockData.conversationBoxes.push(newBox);
    return newBox;
  },
  createConversationBox: async (data: any) => {
    const newBox = { 
      id: Date.now().toString(), 
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...data 
    };
    mockData.conversationBoxes.push(newBox);
    return newBox;
  },
  updateBox: async (id: string, data: any) => {
    const index = mockData.conversationBoxes.findIndex(b => b.id === id);
    if (index !== -1) {
      mockData.conversationBoxes[index] = { ...mockData.conversationBoxes[index], ...data };
      return mockData.conversationBoxes[index];
    }
    return null;
  },
  updateConversationBox: async (id: string, data: any) => {
    const index = mockData.conversationBoxes.findIndex(b => b.id === id);
    if (index !== -1) {
      mockData.conversationBoxes[index] = { ...mockData.conversationBoxes[index], ...data };
      return mockData.conversationBoxes[index];
    }
    return null;
  },
  deleteBox: async (id: string) => {
    const index = mockData.conversationBoxes.findIndex(b => b.id === id);
    if (index !== -1) {
      mockData.conversationBoxes.splice(index, 1);
      return true;
    }
    return false;
  },
  deleteConversationBox: async (id: string) => {
    const index = mockData.conversationBoxes.findIndex(b => b.id === id);
    if (index !== -1) {
      mockData.conversationBoxes.splice(index, 1);
      return true;
    }
    return false;
  },
  removeAgentFromBox: async (boxId: string, agentId: string) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box) return false;
    if (!box.agentIds) box.agentIds = [];
    const agentIndex = box.agentIds.indexOf(agentId);
    if (agentIndex !== -1) {
      box.agentIds.splice(agentIndex, 1);
      return true;
    }
    return false;
  },
  getBoxAgents: async (boxId: string) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box || !box.agentIds) return [];
    return mockData.agents.filter(a => box.agentIds.includes(a.id));
  },
  addAgentToBox: async (boxId: string, agentId: string) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box) return false;
    if (!box.agentIds) box.agentIds = [];
    if (!box.agentIds.includes(agentId)) {
      box.agentIds.push(agentId);
      return true;
    }
    return false;
  },
  addAgentsToBox: async (boxId: string, agentIds: string[], role?: string) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box) return [];
    if (!box.agentIds) box.agentIds = [];
    const added: string[] = [];
    for (const agentId of agentIds) {
      if (!box.agentIds.includes(agentId)) {
        box.agentIds.push(agentId);
        added.push(agentId);
      }
    }
    return added;
  },
  getConversationBoxDetail: async (boxId: string) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box) return null;
    const agents = box.agentIds ? mockData.agents.filter(a => box.agentIds.includes(a.id)) : [];
    return {
      ...box,
      agents,
    };
  },
  getConversationContext: async (boxId: string, limit: number) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box || !box.messages) return [];
    return [...box.messages].slice(-limit);
  },
  sendMessageToBox: async (data: { boxId: string; content: any; senderType: string; senderAgentId?: string; replyToId?: string; metadata?: any }) => {
    const box = mockData.conversationBoxes.find(b => b.id === data.boxId);
    if (!box) return null;
    if (!box.messages) box.messages = [];
    const newMessage = {
      id: Date.now().toString(),
      content: data.content,
      senderType: data.senderType,
      senderAgentId: data.senderAgentId,
      replyToId: data.replyToId,
      metadata: data.metadata,
      createdAt: new Date().toISOString(),
    };
    box.messages.push(newMessage);
    return newMessage;
  },
  addAgentResponse: async (data: { messageId: string; agentId: string; content: any; isHidden?: boolean }) => {
    const box = mockData.conversationBoxes.find((b: any) => 
      b.messages && b.messages.some((m: any) => m.id === data.messageId)
    );
    if (!box) return null;
    const newResponse = {
      id: Date.now().toString(),
      messageId: data.messageId,
      agentId: data.agentId,
      content: data.content,
      isHidden: data.isHidden || false,
      createdAt: new Date().toISOString(),
    };
    if (!box.responses) box.responses = [];
    box.responses.push(newResponse);
    return newResponse;
  },
  getBoxMessages: async (boxId: string, limit: number) => {
    const box = mockData.conversationBoxes.find(b => b.id === boxId);
    if (!box || !box.messages) return [];
    return [...box.messages].slice(-limit);
  },
  getAll: async () => [...mockData.conversationBoxes],
};

export const aiModelCallLogManager = {
  getLogs: async () => [],
  getLogById: async () => null,
  createLog: async (data: any) => ({ id: Date.now().toString(), createdAt: new Date().toISOString(), ...data }),
  createLogs: async (data: any[]) => data.map((d, i) => ({ id: `log_${Date.now()}_${i}`, createdAt: new Date().toISOString(), ...d })),
  updateLog: async () => null,
  deleteLog: async () => false,
  getAll: async () => [],
  getUsageSummary: async (opts?: any) => ({
    totalRequests: 1250,
    successRequests: 1200,
    failedRequests: 50,
    totalInputTokens: 560000,
    totalOutputTokens: 890000,
    totalTokens: 1450000,
    totalCost: 1250.50,
    totalCostSaved: 320.25,
    avgLatency: 1.2,
    cacheHitRate: 0.85,
  }),
  getDailyUsageStats: async (opts?: any) => {
    const days = 7;
    return Array.from({ length: days }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (days - 1 - i));
      return {
        date: date.toISOString().split("T")[0],
        requestCount: Math.floor(150 + Math.random() * 100),
        inputTokens: Math.floor(60000 + Math.random() * 20000),
        outputTokens: Math.floor(90000 + Math.random() * 30000),
        totalTokens: Math.floor(150000 + Math.random() * 50000),
        cost: Math.floor(120 + Math.random() * 80),
        avgLatency: 1 + Math.random() * 0.5,
      };
    });
  },
  getModelUsageStats: async (opts?: any) => [
    { modelId: "model-doubao-pro", modelName: "豆包 Pro", provider: "doubao", requestCount: 650, inputTokens: 320000, outputTokens: 480000, totalTokens: 800000, cost: 650, percentage: 52, avgLatency: 1.1 },
    { modelId: "model-deepseek", modelName: "DeepSeek Chat", provider: "deepseek", requestCount: 400, inputTokens: 160000, outputTokens: 280000, totalTokens: 440000, cost: 400, percentage: 32, avgLatency: 1.3 },
    { modelId: "model-other", modelName: "其他模型", provider: "other", requestCount: 200, inputTokens: 80000, outputTokens: 130000, totalTokens: 210000, cost: 200, percentage: 16, avgLatency: 1.5 },
  ],
  getHourlyUsageStats: async (opts?: any) => {
    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: i.toString().padStart(2, "0"),
      requestCount: Math.floor(20 + Math.random() * 80),
    }));
    return hours;
  },
  getMonthlyCostTrend: async (opts?: any) => {
    const months = 12;
    return Array.from({ length: months }, (_, i) => {
      const date = new Date();
      date.setMonth(date.getMonth() - (months - 1 - i));
      const month = date.toISOString().slice(0, 7);
      return {
        month,
        cost: Math.floor(800 + Math.random() * 600),
        requests: Math.floor(8000 + Math.random() * 4000),
        tokens: Math.floor(1500000 + Math.random() * 1000000),
      };
    });
  },
};

export const chatSessionManager = {
  getChatSessions: async () => [],
  getChatSessionById: async () => null,
  createChatSession: async (data: any) => ({ id: Date.now().toString(), createdAt: new Date(), ...data }),
  updateChatSession: async () => null,
  deleteChatSession: async () => false,
  getAll: async () => [],
  getSessions: async (opts?: any) => {
    const now = new Date();
    return [
      { id: "session_1", title: "关于产品咨询的对话", agentId: "ceo", agentName: "CEO Agent", lastMessage: "您好，有什么可以帮助您的？", createdAt: now, messageCount: 5, messages: [] },
      { id: "session_2", title: "技术问题讨论", agentId: "cto", agentName: "CTO Agent", lastMessage: "让我帮您分析一下这个问题", createdAt: new Date(now.getTime() - 3600000), messageCount: 8, messages: [] },
      { id: "session_3", title: "销售报价咨询", agentId: "sales", agentName: "销售总监", lastMessage: "好的，我来为您准备报价方案", createdAt: new Date(now.getTime() - 86400000), messageCount: 12, messages: [] },
    ];
  },
  createSession: async (data: any) => ({ id: `session_${Date.now()}`, createdAt: new Date(), messageCount: 0, messages: [], ...data }),
  updateSession: async (id: string, data: any) => ({ id, ...data }),
  deleteSession: async (id: string) => true,
};

// Enterprise Management Mock Managers with realistic data
const mockDepartments = [
  { id: "dept_1", name: "技术部", description: "负责公司技术研发", status: "active", employeeCount: 25, createdAt: new Date().toISOString() },
  { id: "dept_2", name: "产品部", description: "负责产品规划与设计", status: "active", employeeCount: 12, createdAt: new Date().toISOString() },
  { id: "dept_3", name: "销售部", description: "负责产品销售与客户关系", status: "active", employeeCount: 30, createdAt: new Date().toISOString() },
  { id: "dept_4", name: "市场部", description: "负责市场推广与品牌建设", status: "active", employeeCount: 15, createdAt: new Date().toISOString() },
  { id: "dept_5", name: "人事部", description: "负责人力资源管理", status: "active", employeeCount: 8, createdAt: new Date().toISOString() },
  { id: "dept_6", name: "财务部", description: "负责财务管理", status: "active", employeeCount: 10, createdAt: new Date().toISOString() },
  { id: "dept_7", name: "客服部", description: "负责客户服务", status: "active", employeeCount: 20, createdAt: new Date().toISOString() },
];

// 模拟员工数据（使用虚构占位符，避免真实PII）
const mockEmployees = [
  { id: "emp_1", name: "员工A", employeeNo: "E001", departmentId: "dept_1", position: "技术总监", email: "emp1@example.local", phone: "13800000001", status: "active", joinDate: "2020-01-15", salary: 50000, avatar: null },
  { id: "emp_2", name: "员工B", employeeNo: "E002", departmentId: "dept_1", position: "高级工程师", email: "emp2@example.local", phone: "13800000002", status: "active", joinDate: "2021-03-20", salary: 35000, avatar: null },
  { id: "emp_3", name: "员工C", employeeNo: "E003", departmentId: "dept_2", position: "产品经理", email: "emp3@example.local", phone: "13800000003", status: "active", joinDate: "2020-06-10", salary: 40000, avatar: null },
  { id: "emp_4", name: "员工D", employeeNo: "E004", departmentId: "dept_3", position: "销售总监", email: "emp4@example.local", phone: "13800000004", status: "active", joinDate: "2019-09-01", salary: 45000, avatar: null },
  { id: "emp_5", name: "员工E", employeeNo: "E005", departmentId: "dept_3", position: "销售经理", email: "emp5@example.local", phone: "13800000005", status: "active", joinDate: "2021-01-05", salary: 25000, avatar: null },
  { id: "emp_6", name: "员工F", employeeNo: "E006", departmentId: "dept_4", position: "市场总监", email: "emp6@example.local", phone: "13800000006", status: "active", joinDate: "2020-02-28", salary: 42000, avatar: null },
  { id: "emp_7", name: "员工G", employeeNo: "E007", departmentId: "dept_5", position: "人事经理", email: "emp7@example.local", phone: "13800000007", status: "active", joinDate: "2020-11-15", salary: 28000, avatar: null },
  { id: "emp_8", name: "员工H", employeeNo: "E008", departmentId: "dept_6", position: "财务经理", email: "emp8@example.local", phone: "13800000008", status: "active", joinDate: "2020-04-22", salary: 32000, avatar: null },
  { id: "emp_9", name: "员工I", employeeNo: "E009", departmentId: "dept_7", position: "客服主管", email: "emp9@example.local", phone: "13800000009", status: "active", joinDate: "2021-07-08", salary: 22000, avatar: null },
  { id: "emp_10", name: "员工J", employeeNo: "E010", departmentId: "dept_1", position: "工程师", email: "emp10@example.local", phone: "13800000010", status: "on_leave", joinDate: "2022-01-10", salary: 20000, avatar: null },
];

export const departmentManager = {
  getDepartments: async () => [...mockDepartments],
  getDepartmentById: async (id: string) => mockDepartments.find(d => d.id === id) || null,
  getById: async (id: string) => mockDepartments.find(d => d.id === id) || null,
  createDepartment: async (data: any) => {
    const newDept: any = { id: `dept_${Date.now()}`, name: data.name, description: data.description || "", status: "active", employeeCount: 0, createdAt: new Date().toISOString() };
    mockDepartments.push(newDept);
    return newDept;
  },
  create: async (data: any) => departmentManager.createDepartment(data),
  updateDepartment: async (id: string, data: any) => {
    const index = mockDepartments.findIndex(d => d.id === id);
    if (index !== -1) {
      mockDepartments[index] = { ...mockDepartments[index], ...data, updatedAt: new Date().toISOString() };
      return mockDepartments[index];
    }
    return null;
  },
  update: async (id: string, data: any) => departmentManager.updateDepartment(id, data),
  deleteDepartment: async (id: string) => {
    const index = mockDepartments.findIndex(d => d.id === id);
    if (index !== -1) { mockDepartments.splice(index, 1); return true; }
    return false;
  },
  delete: async (id: string) => departmentManager.deleteDepartment(id),
  getAll: async (opts?: any) => {
    if (opts?.status) return mockDepartments.filter(d => d.status === opts.status);
    return [...mockDepartments];
  },
};

export const employeeManager = {
  getEmployees: async () => [...mockEmployees],
  getEmployeeById: async (id: string) => mockEmployees.find(e => e.id === id) || null,
  getById: async (id: string) => mockEmployees.find(e => e.id === id) || null,
  createEmployee: async (data: any) => {
    const newEmp: any = { id: `emp_${Date.now()}`, employeeNo: `E${Date.now()}`, status: "active", joinDate: new Date().toISOString().split("T")[0], ...data };
    mockEmployees.push(newEmp);
    return newEmp;
  },
  create: async (data: any) => employeeManager.createEmployee(data),
  updateEmployee: async (id: string, data: any) => {
    const index = mockEmployees.findIndex(e => e.id === id);
    if (index !== -1) {
      mockEmployees[index] = { ...mockEmployees[index], ...data, updatedAt: new Date().toISOString() };
      return mockEmployees[index];
    }
    return null;
  },
  update: async (id: string, data: any) => employeeManager.updateEmployee(id, data),
  deleteEmployee: async (id: string) => {
    const index = mockEmployees.findIndex(e => e.id === id);
    if (index !== -1) { mockEmployees.splice(index, 1); return true; }
    return false;
  },
  delete: async (id: string) => employeeManager.deleteEmployee(id),
  getAll: async (opts?: any) => {
    let result = [...mockEmployees];
    if (opts?.departmentId) result = result.filter(e => e.departmentId === opts.departmentId);
    if (opts?.status) result = result.filter(e => e.status === opts.status);
    return result;
  },
  getStats: async () => ({
    total: mockEmployees.length,
    active: mockEmployees.filter(e => e.status === "active").length,
    onLeave: mockEmployees.filter(e => e.status === "on_leave").length,
    inactive: mockEmployees.filter(e => e.status === "inactive").length,
  }),
};

const mockJobPositions = [
  { id: "pos_1", title: "高级前端工程师", departmentId: "dept_1", status: "open", salaryRange: "25k-40k", applicants: 12, createdAt: new Date().toISOString() },
  { id: "pos_2", title: "产品经理", departmentId: "dept_2", status: "filled", salaryRange: "30k-45k", applicants: 8, createdAt: new Date().toISOString() },
  { id: "pos_3", title: "销售代表", departmentId: "dept_3", status: "open", salaryRange: "15k-25k", applicants: 20, createdAt: new Date().toISOString() },
  { id: "pos_4", title: "市场专员", departmentId: "dept_4", status: "closed", salaryRange: "12k-20k", applicants: 5, createdAt: new Date().toISOString() },
];

export const jobPositionManager = {
  getJobPositions: async () => [...mockJobPositions],
  getJobPositionById: async (id: string) => mockJobPositions.find(p => p.id === id) || null,
  getById: async (id: string) => mockJobPositions.find(p => p.id === id) || null,
  createJobPosition: async (data: any) => {
    const newPos = { id: `pos_${Date.now()}`, status: "open", applicants: 0, createdAt: new Date().toISOString(), ...data };
    mockJobPositions.push(newPos);
    return newPos;
  },
  create: async (data: any) => jobPositionManager.createJobPosition(data),
  updateJobPosition: async (id: string, data: any) => {
    const index = mockJobPositions.findIndex(p => p.id === id);
    if (index !== -1) {
      mockJobPositions[index] = { ...mockJobPositions[index], ...data, updatedAt: new Date().toISOString() };
      return mockJobPositions[index];
    }
    return null;
  },
  update: async (id: string, data: any) => jobPositionManager.updateJobPosition(id, data),
  deleteJobPosition: async (id: string) => {
    const index = mockJobPositions.findIndex(p => p.id === id);
    if (index !== -1) {
      mockJobPositions.splice(index, 1);
      return true;
    }
    return false;
  },
  delete: async (id: string) => jobPositionManager.deleteJobPosition(id),
  getAll: async (opts?: any) => {
    let result = [...mockJobPositions];
    if (opts?.status) result = result.filter(p => p.status === opts.status);
    return result;
  },
  getStats: async () => ({ total: mockJobPositions.length, open: mockJobPositions.filter(p => p.status === "open").length, filled: mockJobPositions.filter(p => p.status === "filled").length, closed: mockJobPositions.filter(p => p.status === "closed").length }),
};

const mockJobApplications = [
  { id: "app_1", positionId: "pos_1", applicantName: "张小明", email: "zhang@example.com", status: "applied", createdAt: new Date().toISOString() },
  { id: "app_2", positionId: "pos_1", applicantName: "李华", email: "lihua@example.com", status: "interviewing", createdAt: new Date().toISOString() },
  { id: "app_3", positionId: "pos_3", applicantName: "王芳", email: "wangfang@example.com", status: "offered", createdAt: new Date().toISOString() },
  { id: "app_4", positionId: "pos_2", applicantName: "刘强", email: "liuqiang@example.com", status: "hired", createdAt: new Date().toISOString() },
];

export const jobApplicationManager = {
  getJobApplications: async () => [...mockJobApplications],
  getJobApplicationById: async (id: string) => mockJobApplications.find(a => a.id === id) || null,
  createJobApplication: async (data: any) => ({ id: `app_${Date.now()}`, status: "applied", createdAt: new Date().toISOString(), ...data }),
  updateJobApplication: async () => null,
  deleteJobApplication: async () => false,
  getAll: async (opts?: any) => {
    let result = [...mockJobApplications];
    if (opts?.positionId) result = result.filter(a => a.positionId === opts.positionId);
    if (opts?.status) result = result.filter(a => a.status === opts.status);
    return result;
  },
  getStats: async () => ({ total: 45, applied: 20, interviewing: 10, offered: 5, hired: 8, rejected: 2 }),
};

const mockAttendanceRecords: any[] = [];

export const attendanceManager = {
  getAttendanceRecords: async () => [...mockAttendanceRecords],
  getAttendanceRecordById: async (id: string) => mockAttendanceRecords.find(r => r.id === id) || null,
  getById: async (id: string) => mockAttendanceRecords.find(r => r.id === id) || null,
  createAttendanceRecord: async (data: any) => {
    const newRecord = { id: `att_${Date.now()}`, date: new Date().toISOString().split("T")[0], status: "normal", ...data };
    mockAttendanceRecords.push(newRecord);
    return newRecord;
  },
  create: async (data: any) => {
    return attendanceManager.createAttendanceRecord(data);
  },
  updateAttendanceRecord: async (id: string, data: any) => {
    const index = mockAttendanceRecords.findIndex(r => r.id === id);
    if (index !== -1) {
      mockAttendanceRecords[index] = { ...mockAttendanceRecords[index], ...data };
      return mockAttendanceRecords[index];
    }
    return null;
  },
  update: async (id: string, data: any) => {
    return attendanceManager.updateAttendanceRecord(id, data);
  },
  deleteAttendanceRecord: async (id: string) => {
    const index = mockAttendanceRecords.findIndex(r => r.id === id);
    if (index !== -1) {
      mockAttendanceRecords.splice(index, 1);
      return true;
    }
    return false;
  },
  getAll: async (opts?: any) => {
    let result = [...mockAttendanceRecords];
    if (opts?.employeeId) result = result.filter(r => r.employeeId === opts.employeeId);
    if (opts?.date) result = result.filter(r => r.date === opts.date);
    return result;
  },
  getStats: async (employeeId?: string, startDate?: string, endDate?: string) => {
    let records = [...mockAttendanceRecords];
    if (employeeId) records = records.filter(r => r.employeeId === employeeId);
    if (startDate) records = records.filter(r => r.date >= startDate);
    if (endDate) records = records.filter(r => r.date <= endDate);
    
    const present = records.filter(r => r.status === "present").length;
    const late = records.filter(r => r.status === "late").length;
    const absent = records.filter(r => r.status === "absent").length;
    const leave = records.filter(r => r.status === "leave").length;
    
    return { totalRecords: records.length, present, late, absent, leave };
  },
  getTodayStats: async () => ({ present: 8, late: 1, absent: 1, leave: 0 }),
};

const mockLeaveRequests = [
  { id: "leave_1", employeeId: "emp_10", employeeName: "陈二", leaveType: "年假", startDate: "2024-01-15", endDate: "2024-01-20", status: "approved", reason: "回家探亲", createdAt: new Date().toISOString() },
  { id: "leave_2", employeeId: "emp_5", employeeName: "钱七", leaveType: "病假", startDate: "2024-01-18", endDate: "2024-01-18", status: "pending", reason: "身体不适", createdAt: new Date().toISOString() },
];

export const leaveRequestManager = {
  getLeaveRequests: async () => [...mockLeaveRequests],
  getLeaveRequestById: async (id: string) => mockLeaveRequests.find(l => l.id === id) || null,
  getById: async (id: string) => mockLeaveRequests.find(l => l.id === id) || null,
  createLeaveRequest: async (data: any) => {
    const newRequest = { id: `leave_${Date.now()}`, status: "pending", createdAt: new Date().toISOString(), ...data };
    mockLeaveRequests.push(newRequest);
    return newRequest;
  },
  create: async (data: any) => leaveRequestManager.createLeaveRequest(data),
  updateLeaveRequest: async (id: string, data: any) => {
    const index = mockLeaveRequests.findIndex(l => l.id === id);
    if (index !== -1) {
      mockLeaveRequests[index] = { ...mockLeaveRequests[index], ...data };
      return mockLeaveRequests[index];
    }
    return null;
  },
  update: async (id: string, data: any) => leaveRequestManager.updateLeaveRequest(id, data),
  deleteLeaveRequest: async (id: string) => {
    const index = mockLeaveRequests.findIndex(l => l.id === id);
    if (index !== -1) {
      mockLeaveRequests.splice(index, 1);
      return true;
    }
    return false;
  },
  delete: async (id: string) => leaveRequestManager.deleteLeaveRequest(id),
  getAll: async (opts?: any) => {
    let result = [...mockLeaveRequests];
    if (opts?.employeeId) result = result.filter(l => l.employeeId === opts.employeeId);
    if (opts?.status) result = result.filter(l => l.status === opts.status);
    return result;
  },
  getPending: async () => mockLeaveRequests.filter(l => l.status === "pending"),
};

export const performanceReviewManager = {
  getPerformanceReviews: async () => [],
  getPerformanceReviewById: async () => null,
  createPerformanceReview: async (data: any) => ({ id: `review_${Date.now()}`, period: "2024Q1", status: "completed", createdAt: new Date().toISOString(), ...data }),
  updatePerformanceReview: async () => null,
  deletePerformanceReview: async () => false,
  getAll: async () => [],
};

export const salaryRecordManager = {
  getSalaryRecords: async () => [],
  getSalaryRecordById: async () => null,
  createSalaryRecord: async (data: any) => ({ id: `salary_${Date.now()}`, month: new Date().toISOString().slice(0, 7), status: "paid", createdAt: new Date().toISOString(), ...data }),
  updateSalaryRecord: async () => null,
  deleteSalaryRecord: async () => false,
  getAll: async () => [],
  getMonthStats: async () => ({ totalEmployees: 10, totalAmount: 320000, paidCount: 10, pendingCount: 0 }),
};

const mockAssets: Array<{ id: string; assetNo: string; name: string; category: string; status: string; assignedTo: string | null; purchaseDate: string; purchasePrice: number; metadata?: Record<string, unknown> }> = [
  { id: "asset_1", assetNo: "AST-2023-001", name: "MacBook Pro 16寸", category: "办公设备", status: "in_use", assignedTo: "张三", purchaseDate: "2023-06-15", purchasePrice: 24999, metadata: {} },
  { id: "asset_2", assetNo: "AST-2023-002", name: "Dell显示器 27寸", category: "办公设备", status: "available", assignedTo: null, purchaseDate: "2023-03-10", purchasePrice: 3999, metadata: {} },
  { id: "asset_3", assetNo: "AST-2023-003", name: "iPhone 15 Pro", category: "通讯设备", status: "in_use", assignedTo: "李四", purchaseDate: "2023-09-20", purchasePrice: 9999, metadata: {} },
  { id: "asset_4", assetNo: "AST-2022-001", name: "办公桌椅套装", category: "家具", status: "in_use", assignedTo: "王五", purchaseDate: "2022-11-05", purchasePrice: 2800, metadata: {} },
  { id: "asset_5", assetNo: "AST-2021-001", name: "投影仪", category: "办公设备", status: "maintenance", assignedTo: null, purchaseDate: "2021-05-12", purchasePrice: 5999, metadata: {} },
];

export const assetManager = {
  getAssets: async () => [...mockAssets],
  getById: async (id: string) => mockAssets.find(a => a.id === id) || null,
  getAssetById: async (id: string) => mockAssets.find(a => a.id === id) || null,
  createAsset: async (data: any) => {
    const newAsset = { id: `asset_${Date.now()}`, status: "available", createdAt: new Date().toISOString(), ...data };
    mockAssets.push(newAsset);
    return newAsset;
  },
  create: async (data: any) => {
    const newAsset = { id: `asset_${Date.now()}`, status: "available", createdAt: new Date().toISOString(), ...data };
    mockAssets.push(newAsset);
    return newAsset;
  },
  updateAsset: async (id: string, data: any) => {
    const index = mockAssets.findIndex(a => a.id === id);
    if (index !== -1) {
      mockAssets[index] = { ...mockAssets[index], ...data };
      return mockAssets[index];
    }
    return null;
  },
  update: async (id: string, data: any) => {
    const index = mockAssets.findIndex(a => a.id === id);
    if (index !== -1) {
      mockAssets[index] = { ...mockAssets[index], ...data };
      return mockAssets[index];
    }
    return null;
  },
  deleteAsset: async (id: string) => {
    const index = mockAssets.findIndex(a => a.id === id);
    if (index !== -1) {
      mockAssets.splice(index, 1);
      return true;
    }
    return false;
  },
  delete: async (id: string) => {
    const index = mockAssets.findIndex(a => a.id === id);
    if (index !== -1) {
      mockAssets.splice(index, 1);
      return true;
    }
    return false;
  },
  getAll: async (filters?: { status?: string; category?: string }) => {
    let result = [...mockAssets];
    if (filters?.status) {
      result = result.filter(a => a.status === filters.status);
    }
    if (filters?.category) {
      result = result.filter(a => a.category === filters.category);
    }
    return result;
  },
  getStats: async () => ({ total: mockAssets.length, available: mockAssets.filter(a => a.status === "available").length, inUse: mockAssets.filter(a => a.status === "in_use").length, maintenance: mockAssets.filter(a => a.status === "maintenance").length, totalValue: mockAssets.reduce((sum, a) => sum + a.purchasePrice, 0) }),
};
