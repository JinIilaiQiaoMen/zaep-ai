# 模块功能交互详细设计文档

> **文档版本**: v1.0  
> **创建日期**: 2025-03-05  
> **适用范围**: 软件二次开发  
> **技术栈**: Next.js 16 + React 19 + TypeScript 5 + PostgreSQL + Drizzle ORM

---

## 目录

1. [模块概述与目标](#1-模块概述与目标)
2. [模块间接口定义](#2-模块间接口定义)
3. [数据流转流程](#3-数据流转流程)
4. [交互时序图](#4-交互时序图)
5. [异常处理机制](#5-异常处理机制)
6. [性能与安全考量](#6-性能与安全考量)
7. [兼容性要求](#7-兼容性要求)
8. [测试验证策略](#8-测试验证策略)
9. [发布任务功能实现逻辑](#9-发布任务功能实现逻辑)
10. [智能体集成方案](#10-智能体集成方案)
11. [知识库构建与管理机制](#11-知识库构建与管理机制)
12. [API详细交互规范](#12-api详细交互规范)

---

## 1. 模块概述与目标

### 1.1 系统整体架构

本系统采用分层架构设计，从上至下分为：**表现层**、**API层**、**业务逻辑层**、**数据访问层**和**外部服务层**。

```
┌─────────────────────────────────────────────────────────────────────┐
│                          表现层 (Presentation)                        │
│         Next.js Pages / React Components / UI Components             │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
┌───────────────────────────────┼─────────────────────────────────────┐
│                          API层 (API Routes)                          │
│    /api/agents  /api/tasks  /api/knowledge-bases  /api/ai/*         │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
┌───────────────────────────────┼─────────────────────────────────────┐
│                       业务逻辑层 (Business Logic)                     │
│   AgentManager │ TaskManager │ KnowledgeBaseManager │ AgentCollab   │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
┌───────────────────────────────┼─────────────────────────────────────┐
│                       数据访问层 (Data Access)                        │
│           Drizzle ORM │ PostgreSQL │ S3 Storage                      │
└───────────────────────────────┬─────────────────────────────────────┘
                                │
┌───────────────────────────────┼─────────────────────────────────────┐
│                        外部服务层 (External Services)                 │
│   豆包大模型(LLM) │ 知识库服务 │ 联网搜索 │ OpenClaw │ S3Storage      │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 核心模块职责边界

| 模块名称 | 职责范围 | 边界约束 |
|---------|---------|---------|
| **智能体管理模块** | 智能体CRUD、树形结构维护、能力配置 | 不直接处理任务执行，仅提供智能体数据服务 |
| **任务管理模块** | 任务CRUD、状态流转、分配逻辑 | 不直接调用LLM，依赖AgentCollab框架执行 |
| **多智能体协作模块** | 消息传递、任务协调、流式执行 | 不持久化数据，仅负责执行时的协调逻辑 |
| **知识库管理模块** | 知识库CRUD、文档管理、向量搜索 | 不处理对话逻辑，仅提供知识检索服务 |
| **对话系统模块** | 对话记录、会话管理、消息流式传输 | 不处理任务分配，仅负责对话交互 |
| **API配置管理模块** | API配置CRUD、执行日志记录 | 不主动执行API，由智能体按需调用 |
| **AI能力服务模块** | LLM调用、向量嵌入、搜索服务 | 不存储业务数据，仅提供AI能力接口 |

### 1.3 设计目标

#### 核心目标
1. **模块解耦**: 各模块通过明确定义的接口交互，降低耦合度
2. **可扩展性**: 支持新模块接入和现有模块功能扩展
3. **可维护性**: 清晰的职责边界，便于定位和修复问题
4. **高性能**: 支持流式输出，优化大数据量场景

#### 二次开发目标
1. 提供完整的API规范，便于功能扩展
2. 支持自定义智能体角色和能力
3. 支持自定义知识库类型和文档格式
4. 支持自定义任务执行流程

---

## 2. 模块间接口定义

### 2.1 接口设计原则

- **RESTful规范**: API遵循RESTful设计原则
- **统一响应格式**: 所有API返回统一的JSON格式
- **版本控制**: API路径包含版本号（如 /api/v1/xxx）
- **认证机制**: 敏感操作需要API Key认证

### 2.2 统一响应格式

```typescript
// 成功响应
interface SuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

// 错误响应
interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
  details?: any;
}

// 分页响应
interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: {
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}
```

### 2.3 模块间调用关系

```
┌─────────────────────────────────────────────────────────────────────┐
│                         任务发布流程调用链                            │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  [前端] ──POST /api/tasks──▶ [任务管理模块]                          │
│                                  │                                   │
│                    ┌─────────────┼─────────────┐                     │
│                    ▼             ▼             ▼                     │
│            [智能体管理模块]  [知识库管理模块]  [AI能力模块]            │
│                    │             │             │                     │
│                    └─────────────┼─────────────┘                     │
│                                  ▼                                   │
│                        [AgentCollab框架]                             │
│                                  │                                   │
│                                  ▼                                   │
│                          [外部LLM服务]                               │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.4 核心接口定义

#### 2.4.1 智能体管理接口

```typescript
// 智能体管理器接口
interface IAgentManager {
  // 创建智能体
  createAgent(data: InsertAgent): Promise<Agent>;
  
  // 获取智能体列表
  getAgents(options?: AgentQueryOptions): Promise<Agent[]>;
  
  // 获取单个智能体
  getAgentById(id: string): Promise<Agent | null>;
  
  // 更新智能体
  updateAgent(id: string, data: UpdateAgent): Promise<Agent>;
  
  // 删除智能体
  deleteAgent(id: string): Promise<void>;
  
  // 获取智能体树形结构
  getAgentTree(): Promise<Agent[]>;
  
  // 获取可用智能体（用于任务分配）
  getAvailableAgents(): Promise<Agent[]>;
}
```

#### 2.4.2 任务管理接口

```typescript
// 任务管理器接口
interface ITaskManager {
  // 创建任务
  createTask(data: InsertTask): Promise<Task>;
  
  // 获取任务列表
  getTasks(options?: TaskQueryOptions): Promise<Task[]>;
  
  // 获取单个任务
  getTaskById(id: string): Promise<Task | null>;
  
  // 更新任务
  updateTask(id: string, data: UpdateTask): Promise<Task>;
  
  // 删除任务
  deleteTask(id: string): Promise<void>;
  
  // 分配任务
  assignTask(taskId: string, agentId: string): Promise<Task>;
  
  // 获取可用智能体
  getAvailableAgents(): Promise<Agent[]>;
}
```

#### 2.4.3 AgentCollab框架接口

```typescript
// AgentCollab框架接口
interface IAgentCollabFramework {
  messageBus: IMessageBus;
  memory: IMemory;
  toolRegistry: IToolRegistry;
  coordinator: ICoordinator;
}

// 消息总线接口
interface IMessageBus {
  publish(message: AgentMessage): void;
  subscribe(agentId: string, callback: MessageCallback): void;
  unsubscribe(agentId: string): void;
  getMessages(agentId: string): AgentMessage[];
}

// 记忆模块接口
interface IMemory {
  addMemory(taskId: string, memory: MemoryItem): void;
  getMemories(taskId: string): MemoryItem[];
  searchMemories(query: string, limit?: number): MemoryItem[];
}

// 协调器接口
interface ICoordinator {
  registerAgent(agent: IAgent): void;
  unregisterAgent(agentId: string): void;
  executeTask(task: AgentTask): Promise<AgentResult>;
  executeTaskStream(task: AgentTask): AsyncGenerator<StreamEvent>;
}
```

#### 2.4.4 知识库管理接口

```typescript
// 知识库管理器接口
interface IKnowledgeBaseManager {
  // 创建知识库
  createKnowledgeBase(data: InsertKnowledgeBase): Promise<KnowledgeBase>;
  
  // 获取知识库列表
  getKnowledgeBases(options?: KBQueryOptions): Promise<KnowledgeBase[]>;
  
  // 获取单个知识库
  getKnowledgeBaseById(id: string): Promise<KnowledgeBase | null>;
  
  // 更新知识库
  updateKnowledgeBase(id: string, data: UpdateKnowledgeBase): Promise<KnowledgeBase>;
  
  // 删除知识库
  deleteKnowledgeBase(id: string): Promise<void>;
}
```

---

## 3. 数据流转流程

### 3.1 任务发布数据流

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          任务发布数据流                                   │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. 用户输入任务信息                                                      │
│     │                                                                    │
│     ▼                                                                    │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 前端表单数据                                                      │    │
│  │ {                                                                 │    │
│  │   title: "开发用户登录功能",                                       │    │
│  │   description: "实现用户登录、注册、找回密码功能...",               │    │
│  │   priority: "high",                                               │    │
│  │   createdBy: "CEO"                                                │    │
│  │ }                                                                 │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  2. POST /api/tasks           │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 任务管理模块处理                                                  │    │
│  │ - 验证输入数据                                                    │    │
│  │ - 智能匹配智能体 (分析描述关键词)                                  │    │
│  │ - 创建任务记录 (status: "assigned")                               │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  3. 任务已创建               │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ tasks 表记录                                                      │    │
│  │ {                                                                 │    │
│  │   id: "task-uuid",                                                │    │
│  │   title: "开发用户登录功能",                                       │    │
│  │   status: "assigned",                                             │    │
│  │   assignedAgentId: "agent-cto-uuid",                              │    │
│  │   priority: "high"                                                │    │
│  │ }                                                                 │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  4. 返回任务信息             │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 前端展示任务详情                                                  │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.2 任务执行数据流

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          任务执行数据流                                   │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. POST /api/tasks/[id]/auto-execute-stream                            │
│     │                                                                    │
│     ▼                                                                    │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 初始化阶段                                                        │    │
│  │ 1. 获取任务信息                                                   │    │
│  │ 2. 更新任务状态为 "in_progress"                                   │    │
│  │ 3. 初始化 LLMClient, SearchClient, KnowledgeClient               │    │
│  │ 4. 获取/生成执行智能体团队                                        │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ AgentCollab框架初始化                                             │    │
│  │ 1. 创建 MessageBus, Memory, ToolRegistry                          │    │
│  │ 2. 创建 CoordinatorAgent (负责人)                                 │    │
│  │ 3. 创建 ExecutorAgent (执行者) × N                                │    │
│  │ 4. 注册所有智能体到 Coordinator                                   │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 流式执行阶段                                                      │    │
│  │                                                                    │    │
│  │ for await (const event of coordinator.executeTaskStream(task))   │    │
│  │   ├── step_start: 步骤开始                                        │    │
│  │   ├── plan_progress: 任务分析进度                                 │    │
│  │   ├── agent_start: 智能体开始执行                                 │    │
│  │   ├── agent_progress: 智能体执行进度                              │    │
│  │   ├── agent_complete: 智能体完成                                  │    │
│  │   ├── coordination_progress: 协作消息                             │    │
│  │   ├── summary_progress: 总结生成                                  │    │
│  │   └── task_complete: 任务完成                                     │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 完成阶段                                                          │    │
│  │ 1. 获取框架统计信息                                               │    │
│  │ 2. 更新任务状态为 "completed"                                     │    │
│  │ 3. 发送 [DONE] 事件关闭流                                         │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.3 知识库文档上传数据流

```
┌──────────────────────────────────────────────────────────────────────────┐
│                       知识库文档上传数据流                                │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. 用户选择文件并上传                                                    │
│     │                                                                    │
│     ▼                                                                    │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ POST /api/knowledge-bases/upload-file                            │    │
│  │ Content-Type: multipart/form-data                                │    │
│  │                                                                    │    │
│  │ FormData:                                                         │    │
│  │   - file: File对象                                                │    │
│  │   - knowledgeBaseId: string                                       │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  2. 服务端验证               │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 验证阶段                                                          │    │
│  │ 1. 检查文件是否存在                                               │    │
│  │ 2. 验证知识库ID                                                   │    │
│  │ 3. 检查文件大小 (≤50MB)                                          │    │
│  │ 4. 检查文件类型 (txt/md/pdf/docx/xlsx/jpg/png/mp4/mp3...)        │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  3. 上传到S3               │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ S3存储上传                                                        │    │
│  │ 1. 初始化 S3Storage 客户端                                        │    │
│  │ 2. 生成唯一文件名 (uuid + extension)                              │    │
│  │ 3. 上传文件到对象存储                                             │    │
│  │ 4. 获取文件 URL                                                   │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  4. 导入知识库             │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ KnowledgeClient导入                                               │    │
│  │ 1. 构建 DataSource (类型: file/url)                               │    │
│  │ 2. 调用 knowledgeClient.addDocument()                             │    │
│  │ 3. 获取文档ID (docId)                                             │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  5. 创建文档记录           │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ documents 表记录                                                  │    │
│  │ {                                                                 │    │
│  │   id: "doc-uuid",                                                 │    │
│  │   fileName: "产品需求文档.pdf",                                    │    │
│  │   filePath: "s3://bucket/xxx.pdf",                               │    │
│  │   fileType: "pdf",                                                │    │
│  │   fileSize: 1024000,                                              │    │
│  │   status: "analyzed",                                             │    │
│  │   knowledgeBaseId: "kb-uuid",                                     │    │
│  │   metadata: { docId: "xxx" }                                      │    │
│  │ }                                                                 │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                        │
│  6. 返回结果               │                                        │
│                                 ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ 响应                                                              │    │
│  │ {                                                                 │    │
│  │   success: true,                                                  │    │
│  │   document: { ... }                                               │    │
│  │ }                                                                 │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 4. 交互时序图

### 4.1 任务发布时序图

```
┌────────┐          ┌────────┐          ┌────────┐          ┌────────┐
│  用户   │          │ 前端UI │          │ API层  │          │ 数据库 │
└───┬────┘          └───┬────┘          └───┬────┘          └───┬────┘
    │                   │                   │                   │
    │  1. 填写任务表单   │                   │                   │
    │──────────────────▶│                   │                   │
    │                   │                   │                   │
    │  2. 点击发布按钮   │                   │                   │
    │──────────────────▶│                   │                   │
    │                   │                   │                   │
    │                   │  3. POST /api/tasks                  │
    │                   │──────────────────▶│                   │
    │                   │                   │                   │
    │                   │                   │  4. 验证输入数据   │
    │                   │                   │────────┐          │
    │                   │                   │        │          │
    │                   │                   │◀───────┘          │
    │                   │                   │                   │
    │                   │                   │  5. 查询可用智能体 │
    │                   │                   │──────────────────▶│
    │                   │                   │                   │
    │                   │                   │◀──────────────────│
    │                   │                   │  [agents列表]     │
    │                   │                   │                   │
    │                   │                   │  6. 智能匹配算法   │
    │                   │                   │────────┐          │
    │                   │                   │        │          │
    │                   │                   │◀───────┘          │
    │                   │                   │                   │
    │                   │                   │  7. 创建任务记录   │
    │                   │                   │──────────────────▶│
    │                   │                   │                   │
    │                   │                   │◀──────────────────│
    │                   │                   │  [task对象]       │
    │                   │                   │                   │
    │                   │◀──────────────────│                   │
    │                   │  8. 返回任务信息   │                   │
    │                   │                   │                   │
    │◀──────────────────│                   │                   │
    │  9. 显示任务详情   │                   │                   │
    │                   │                   │                   │
```

### 4.2 任务执行时序图（流式）

```
┌────────┐    ┌────────┐    ┌────────┐    ┌─────────┐    ┌────────┐    ┌────────┐
│  用户   │    │ 前端UI │    │ API层  │    │AgentCollab│   │  LLM   │    │ 数据库 │
└───┬────┘    └───┬────┘    └───┬────┘    └────┬────┘    └───┬────┘    └───┬────┘
    │             │             │              │             │             │
    │ 1.点击执行   │             │              │             │             │
    │────────────▶│             │              │             │             │
    │             │             │              │             │             │
    │             │ 2.POST auto-execute-stream │             │             │
    │             │────────────▶│              │             │             │
    │             │             │              │             │             │
    │             │             │ 3.获取任务    │             │             │
    │             │             │────────────────────────────────────────▶│
    │             │             │              │             │             │
    │             │             │◀────────────────────────────────────────│
    │             │             │ [task]       │             │             │
    │             │             │              │             │             │
    │             │             │ 4.更新状态    │             │             │
    │             │             │────────────────────────────────────────▶│
    │             │             │              │             │             │
    │             │             │ 5.初始化框架  │             │             │
    │             │             │─────────────▶│             │             │
    │             │             │              │             │             │
    │             │◀────────────│              │             │             │
    │             │ SSE: start  │              │             │             │
    │             │             │              │             │             │
    │             │             │              │ 6.调用LLM   │             │
    │             │             │              │────────────▶│             │
    │             │             │              │             │             │
    │             │◀────────────│◀─────────────│◀────────────│             │
    │             │ SSE: plan   │  (流式响应)   │  (流式输出) │             │
    │             │             │              │             │             │
    │             │◀────────────│◀─────────────│             │             │
    │             │ SSE: agent_start          │             │             │
    │             │             │              │             │             │
    │             │             │              │ 7.调用LLM   │             │
    │             │             │              │────────────▶│             │
    │             │             │              │             │             │
    │             │◀────────────│◀─────────────│◀────────────│             │
    │             │ SSE: agent_progress       │             │             │
    │             │             │              │             │             │
    │             │◀────────────│◀─────────────│             │             │
    │             │ SSE: agent_complete       │             │             │
    │             │             │              │             │             │
    │             │◀────────────│◀─────────────│             │             │
    │             │ SSE: summary              │             │             │
    │             │             │              │             │             │
    │             │             │ 8.更新任务状态│             │             │
    │             │             │────────────────────────────────────────▶│
    │             │             │              │             │             │
    │             │◀────────────│ [DONE]       │             │             │
    │             │             │              │             │             │
    │◀────────────│             │              │             │             │
    │ 9.展示结果   │             │              │             │             │
    │             │             │              │             │             │
```

### 4.3 多智能体协作时序图

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│ Coordinator │    │ MessageBus  │    │   Agent1    │    │   Agent2    │    │   Memory    │
│   Agent     │    │             │    │  (Executor) │    │  (Reviewer) │    │             │
└──────┬──────┘    └──────┬──────┘    └──────┬──────┘    └──────┬──────┘    └──────┬──────┘
       │                  │                  │                  │                  │
       │ 1.接收任务        │                  │                  │                  │
       │────────┐         │                  │                  │                  │
       │        │         │                  │                  │                  │
       │◀───────┘         │                  │                  │                  │
       │                  │                  │                  │                  │
       │ 2.分析任务        │                  │                  │                  │
       │────────┐         │                  │                  │                  │
       │        │         │                  │                  │                  │
       │◀───────┘         │                  │                  │                  │
       │                  │                  │                  │                  │
       │ 3.发布消息(TASK_ASSIGN)              │                  │                  │
       │─────────────────▶│                  │                  │                  │
       │                  │                  │                  │                  │
       │                  │ 4.订阅通知        │                  │                  │
       │                  │─────────────────▶│                  │                  │
       │                  │─────────────────────────────────────▶│                  │
       │                  │                  │                  │                  │
       │                  │ 5.分发消息        │                  │                  │
       │                  │─────────────────▶│                  │                  │
       │                  │─────────────────────────────────────▶│                  │
       │                  │                  │                  │                  │
       │                  │                  │ 6.执行子任务      │                  │
       │                  │                  │────────┐         │                  │
       │                  │                  │        │         │                  │
       │                  │                  │◀───────┘         │                  │
       │                  │                  │                  │                  │
       │                  │                  │ 7.存储结果        │                  │
       │                  │                  │─────────────────────────────────────▶│
       │                  │                  │                  │                  │
       │                  │ 8.发送响应(RESPONSE)               │                  │
       │                  │◀─────────────────│                  │                  │
       │◀─────────────────│                  │                  │                  │
       │                  │                  │                  │                  │
       │ 9.协调汇总        │                  │                  │                  │
       │────────┐         │                  │                  │                  │
       │        │         │                  │                  │                  │
       │◀───────┘         │                  │                  │                  │
       │                  │                  │                  │                  │
       │ 10.发布汇总消息   │                  │                  │                  │
       │─────────────────▶│                  │                  │                  │
       │                  │─────────────────────────────────────▶│                  │
       │                  │                  │                  │ 11.审核结果       │
       │                  │                  │                  │────────┐         │
       │                  │                  │                  │        │         │
       │                  │                  │                  │◀───────┘         │
       │                  │                  │                  │                  │
       │                  │ 12.审核反馈      │                  │                  │
       │                  │◀─────────────────────────────────────│                  │
       │◀─────────────────│                  │                  │                  │
       │                  │                  │                  │                  │
       │ 13.生成最终结果   │                  │                  │                  │
       │────────┐         │                  │                  │                  │
       │        │         │                  │                  │                  │
       │◀───────┘         │                  │                  │                  │
       │                  │                  │                  │                  │
```

---

## 5. 异常处理机制

### 5.1 异常分类与错误码

| 错误码范围 | 分类 | 说明 |
|-----------|------|------|
| 1000-1999 | 客户端错误 | 请求参数错误、认证失败等 |
| 2000-2999 | 业务逻辑错误 | 业务规则校验失败、状态冲突等 |
| 3000-3999 | 数据访问错误 | 数据库操作失败、数据不存在等 |
| 4000-4999 | 外部服务错误 | LLM调用失败、S3上传失败等 |
| 5000-5999 | 系统内部错误 | 未预期的异常、系统故障等 |

### 5.2 详细错误码定义

```typescript
// 错误码定义
export enum ErrorCode {
  // 客户端错误 (1000-1999)
  INVALID_PARAMETERS = 1001,
  MISSING_REQUIRED_FIELD = 1002,
  INVALID_FILE_TYPE = 1003,
  FILE_TOO_LARGE = 1004,
  UNAUTHORIZED = 1005,
  FORBIDDEN = 1006,
  
  // 业务逻辑错误 (2000-2999)
  AGENT_NOT_FOUND = 2001,
  TASK_NOT_FOUND = 2002,
  KNOWLEDGE_BASE_NOT_FOUND = 2003,
  TASK_ALREADY_ASSIGNED = 2004,
  TASK_ALREADY_COMPLETED = 2005,
  AGENT_NOT_AVAILABLE = 2006,
  
  // 数据访问错误 (3000-3999)
  DATABASE_ERROR = 3001,
  RECORD_NOT_FOUND = 3002,
  DUPLICATE_RECORD = 3003,
  TRANSACTION_FAILED = 3004,
  
  // 外部服务错误 (4000-4999)
  LLM_API_ERROR = 4001,
  LLM_TIMEOUT = 4002,
  LLM_RATE_LIMIT = 4003,
  S3_UPLOAD_ERROR = 4004,
  KNOWLEDGE_IMPORT_ERROR = 4005,
  SEARCH_API_ERROR = 4006,
  
  // 系统内部错误 (5000-5999)
  INTERNAL_ERROR = 5001,
  UNKNOWN_ERROR = 5002,
}
```

### 5.3 异常处理流程

```
┌─────────────────────────────────────────────────────────────────────┐
│                         异常处理流程                                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  API请求                                                             │
│     │                                                                │
│     ▼                                                                │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │                     try-catch 包装器                          │    │
│  │                                                               │    │
│  │  try {                                                        │    │
│  │    // 1. 参数验证                                             │    │
│  │    validateInput(body);                                       │    │
│  │                                                               │    │
│  │    // 2. 认证检查                                             │    │
│  │    await authenticate(request);                               │    │
│  │                                                               │    │
│  │    // 3. 业务逻辑执行                                         │    │
│  │    const result = await executeBusinessLogic();               │    │
│  │                                                               │    │
│  │    // 4. 返回成功响应                                         │    │
│  │    return successResponse(result);                            │    │
│  │                                                               │    │
│  │  } catch (error) {                                            │    │
│  │    // 错误分类和处理                                          │    │
│  │    if (error instanceof ValidationError) {                    │    │
│  │      return errorResponse(error.code, error.message, 400);    │    │
│  │    }                                                          │    │
│  │    if (error instanceof AuthenticationError) {                │    │
│  │      return errorResponse(error.code, error.message, 401);    │    │
│  │    }                                                          │    │
│  │    if (error instanceof NotFoundError) {                      │    │
│  │      return errorResponse(error.code, error.message, 404);    │    │
│  │    }                                                          │    │
│  │    // ... 其他错误类型                                        │    │
│  │                                                               │    │
│  │    // 未知错误                                                │    │
│  │    logError(error);                                           │    │
│  │    return errorResponse(5001, "服务器内部错误", 500);          │    │
│  │  }                                                            │    │
│  └─────────────────────────────────────────────────────────────┘    │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.4 流式执行异常处理

```typescript
// 流式执行中的异常处理
async function* executeTaskStream(
  task: AgentTask
): AsyncGenerator<StreamEvent> {
  try {
    yield { type: 'start', data: { taskId: task.id } };
    
    // 执行步骤
    for (const step of steps) {
      try {
        yield { type: 'step_start', data: { step: step.name } };
        const result = await executeStep(step);
        yield { type: 'step_complete', data: { step: step.name, result } };
      } catch (stepError) {
        // 步骤级错误 - 尝试恢复或跳过
        yield { 
          type: 'step_error', 
          data: { 
            step: step.name, 
            error: stepError.message,
            recoverable: step.recoverable 
          } 
        };
        
        if (!step.recoverable) {
          throw stepError; // 向上抛出不可恢复的错误
        }
      }
    }
    
    yield { type: 'task_complete', data: { taskId: task.id } };
    
  } catch (error) {
    // 任务级错误
    yield { 
      type: 'error', 
      data: { 
        taskId: task.id,
        error: error.message,
        code: error.code || 5001 
      } 
    };
  }
}
```

---

## 6. 性能与安全考量

### 6.1 性能优化策略

#### 6.1.1 数据库优化

| 策略 | 说明 | 实现方式 |
|------|------|---------|
| **索引优化** | 为高频查询字段创建索引 | `index("agents_parent_id_idx").on(table.parentId)` |
| **分页查询** | 大数据量查询使用分页 | `limit` + `offset` 参数控制 |
| **连接池管理** | 复用数据库连接 | Drizzle ORM 内置连接池 |
| **查询优化** | 避免 N+1 查询 | 使用 `findMany` 批量查询 |

#### 6.1.2 API性能优化

| 策略 | 说明 | 实现方式 |
|------|------|---------|
| **流式响应** | 大数据量场景使用 SSE | `ReadableStream` + `TextEncoder` |
| **并行请求** | 无依赖请求并行执行 | `Promise.all()` |
| **缓存策略** | 静态数据缓存 | Next.js 自动缓存 |
| **限流控制** | 防止接口被滥用 | 速率限制中间件 |

#### 6.1.3 前端性能优化

| 策略 | 说明 | 实现方式 |
|------|------|---------|
| **组件懒加载** | 大组件延迟加载 | `React.lazy()` + `Suspense` |
| **虚拟列表** | 长列表性能优化 | `react-virtualized` |
| **状态管理** | 避免不必要渲染 | `useMemo` + `useCallback` |
| **图片优化** | 自动优化图片 | Next.js `Image` 组件 |

### 6.2 安全考量

#### 6.2.1 认证与授权

```typescript
// API Key 认证中间件
export async function authenticateRequest(request: NextRequest): Promise<boolean> {
  const apiKey = request.headers.get('X-API-Key');
  
  if (!apiKey) {
    throw new AuthenticationError('缺少 API Key', 1005);
  }
  
  const validKey = await validateApiKey(apiKey);
  if (!validKey) {
    throw new AuthenticationError('无效的 API Key', 1005);
  }
  
  return true;
}
```

#### 6.2.2 输入验证

```typescript
// Zod Schema 验证
export const createTaskSchema = z.object({
  title: z.string().min(1).max(256),
  description: z.string().min(1).max(10000),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  assignedAgentId: z.string().uuid().optional(),
  metadata: z.record(z.any()).optional(),
});

// 使用验证
const validated = createTaskSchema.parse(requestBody);
```

#### 6.2.3 文件上传安全

```typescript
// 文件上传验证
const ALLOWED_FILE_TYPES = [
  'txt', 'md', 'pdf', 'docx', 'xlsx',
  'jpg', 'jpeg', 'png', 'gif', 'webp',
  'mp4', 'mp3'
];
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

function validateFileUpload(file: File): void {
  // 检查文件大小
  if (file.size > MAX_FILE_SIZE) {
    throw new ValidationError('文件大小超过限制', 1004);
  }
  
  // 检查文件类型
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!ALLOWED_FILE_TYPES.includes(ext)) {
    throw new ValidationError('不支持的文件类型', 1003);
  }
  
  // 检查文件名（防止路径遍历攻击）
  if (file.name.includes('..') || file.name.includes('/')) {
    throw new ValidationError('无效的文件名', 1003);
  }
}
```

#### 6.2.4 敏感数据处理

```typescript
// 敏感数据脱敏
function sanitizeResponse(data: any): any {
  if (typeof data !== 'object') return data;
  
  const sanitized = { ...data };
  const sensitiveFields = ['apiKey', 'password', 'token', 'secret'];
  
  for (const field of sensitiveFields) {
    if (sanitized[field]) {
      sanitized[field] = '******';
    }
  }
  
  return sanitized;
}
```

### 6.3 限流策略

```typescript
// 速率限制配置
export const rateLimitStrategies = {
  // API 调用限流
  api: {
    windowMs: 60 * 1000,  // 1分钟窗口
    max: 100,             // 最大请求数
  },
  // 文件上传限流
  upload: {
    windowMs: 60 * 1000,
    max: 10,              // 每分钟最多10次上传
  },
  // AI调用限流
  ai: {
    windowMs: 60 * 1000,
    max: 30,              // 每分钟最多30次AI调用
  },
};
```

---

## 7. 兼容性要求

### 7.1 浏览器兼容性

| 浏览器 | 最低版本 | 说明 |
|--------|---------|------|
| Chrome | 90+ | 推荐使用 |
| Firefox | 88+ | 完全支持 |
| Safari | 14+ | 部分CSS特性需要polyfill |
| Edge | 90+ | 完全支持 |

### 7.2 API版本兼容

```typescript
// API版本控制策略
// v1: 初始版本
// v2: 新增字段向后兼容
// v3: 结构变更，需要迁移

// 版本检测
export function getApiVersion(request: NextRequest): string {
  return request.headers.get('X-API-Version') || 'v1';
}

// 版本适配
export function adaptResponse(data: any, version: string): any {
  switch (version) {
    case 'v1':
      return adaptToV1(data);
    case 'v2':
      return adaptToV2(data);
    default:
      return data;
  }
}
```

### 7.3 数据库迁移兼容

```typescript
// Drizzle Kit 迁移脚本
// 迁移文件命名: 0001_add_agents_table.sql

// 向后兼容的表变更
// 添加新列（带默认值）
ALTER TABLE agents ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT NULL;

// 不兼容的变更需要数据迁移
// 例如：重命名列需要先添加新列，迁移数据，再删除旧列
```

### 7.4 外部服务兼容

| 服务 | 版本要求 | 说明 |
|------|---------|------|
| PostgreSQL | 14+ | 推荐 15+ |
| Node.js | 18+ | 推荐 20+ |
| 豆包大模型 | coze-coding-dev-sdk ^0.7.0 | SDK版本 |
| S3兼容存储 | 任意 | 支持标准S3 API |

---

## 8. 测试验证策略

### 8.1 测试层级

```
┌─────────────────────────────────────────────────────────────────────┐
│                          测试金字塔                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│                        ┌─────────┐                                  │
│                        │  E2E   │                                  │
│                        │ Tests  │                                  │
│                        └─────────┘                                  │
│                      ┌─────────────┐                                │
│                      │ Integration │                                │
│                      │    Tests    │                                │
│                      └─────────────┘                                │
│                   ┌───────────────────┐                             │
│                   │    Unit Tests     │                             │
│                   └───────────────────┘                             │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 8.2 单元测试规范

```typescript
// 单元测试示例 - AgentManager
import { describe, it, expect, beforeEach } from 'vitest';
import { AgentManager } from './agentManager';

describe('AgentManager', () => {
  let manager: AgentManager;

  beforeEach(() => {
    manager = new AgentManager();
  });

  describe('createAgent', () => {
    it('should create an agent with valid data', async () => {
      const data = {
        name: 'Test Agent',
        role: 'developer',
        department: 'Engineering',
      };

      const agent = await manager.createAgent(data);

      expect(agent).toBeDefined();
      expect(agent.name).toBe('Test Agent');
      expect(agent.id).toBeDefined();
    });

    it('should throw error for invalid data', async () => {
      const data = {
        name: '', // 空名称
        role: 'developer',
      };

      await expect(manager.createAgent(data)).rejects.toThrow();
    });
  });
});
```

### 8.3 API集成测试

```typescript
// API集成测试示例
import { describe, it, expect } from 'vitest';

describe('Task API', () => {
  const baseUrl = 'http://localhost:5000';

  describe('POST /api/tasks', () => {
    it('should create a task successfully', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Test Task',
          description: 'This is a test task',
          priority: 'high',
          createdBy: 'CEO',
        }),
      });

      expect(response.status).toBe(201);
      const data = await response.json();
      expect(data.title).toBe('Test Task');
    });

    it('should auto-assign agent based on description', async () => {
      const response = await fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '开发新功能',
          description: '需要技术团队开发一个新功能',
          priority: 'medium',
          createdBy: 'CEO',
        }),
      });

      const data = await response.json();
      expect(data.assignedAgentId).toBeDefined();
    });
  });
});
```

### 8.4 流式接口测试

```typescript
// 流式接口测试
describe('Task Execution Stream', () => {
  it('should stream execution events', async () => {
    const taskId = 'test-task-id';
    const response = await fetch(
      `${baseUrl}/api/tasks/${taskId}/auto-execute-stream`,
      { method: 'POST' }
    );

    expect(response.headers.get('Content-Type')).toBe('text/event-stream');

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    const events: any[] = [];

    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = JSON.parse(line.slice(6));
          events.push(data);
        }
      }
    }

    expect(events.length).toBeGreaterThan(0);
    expect(events[0].type).toBe('start');
    expect(events[events.length - 1].type).toBe('complete');
  });
});
```

### 8.5 测试覆盖率要求

| 模块 | 单元测试覆盖率 | 集成测试覆盖率 |
|------|---------------|---------------|
| 智能体管理 | ≥ 80% | ≥ 70% |
| 任务管理 | ≥ 85% | ≥ 75% |
| 知识库管理 | ≥ 80% | ≥ 70% |
| AgentCollab | ≥ 90% | ≥ 80% |
| API层 | - | ≥ 90% |

---

## 9. 发布任务功能实现逻辑

### 9.1 任务发布流程详解

#### 9.1.1 流程图

```
┌─────────────────────────────────────────────────────────────────────┐
│                       任务发布完整流程                                │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─────────────────┐                                                │
│  │  1. 用户输入     │                                                │
│  │  - 任务标题      │                                                │
│  │  - 任务描述      │                                                │
│  │  - 优先级        │                                                │
│  │  - 截止日期      │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  2. 前端验证     │                                                │
│  │  - 必填字段检查  │                                                │
│  │  - 格式验证      │                                                │
│  │  - 长度限制      │                                                │
│  └────────┬────────┘                                                │
│           │ 验证通过                                                │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  3. API请求      │                                                │
│  │  POST /api/tasks │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  4. 后端验证     │                                                │
│  │  - Zod Schema   │                                                │
│  │  - 业务规则      │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────────────────────────────────────────────────┐    │
│  │  5. 智能分配逻辑                                              │    │
│  │                                                               │    │
│  │  if (已指定assignedAgentId) {                                 │    │
│  │    status = "assigned";                                       │    │
│  │  } else {                                                     │    │
│  │    // 关键词匹配算法                                          │    │
│  │    keywords = extractKeywords(description);                   │    │
│  │    candidates = getAvailableAgents();                         │    │
│  │                                                               │    │
│  │    for each agent in candidates:                              │    │
│  │      score = 0;                                               │    │
│  │      if (department匹配) score += 3;                          │    │
│  │      if (role匹配) score += 2;                                │    │
│  │      if (capabilities匹配) score += 1;                        │    │
│  │                                                               │    │
│  │    bestAgent = maxScore(agent);                               │    │
│  │    if (bestScore > 0) {                                       │    │
│  │      assignedAgentId = bestAgent.id;                          │    │
│  │      status = "assigned";                                     │    │
│  │    } else {                                                   │    │
│  │      status = "pending";  // 无匹配智能体                     │    │
│  │    }                                                          │    │
│  │  }                                                            │    │
│  └──────────────────────────┬──────────────────────────────────┘    │
│                             │                                        │
│                             ▼                                        │
│  ┌─────────────────┐                                                │
│  │  6. 数据持久化   │                                                │
│  │  INSERT INTO tasks │                                            │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  7. 返回响应     │                                                │
│  │  { task: {...} } │                                                │
│  └─────────────────┘                                                │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

#### 9.1.2 核心代码实现

```typescript
// POST /api/tasks - 创建任务
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    // 1. Schema验证
    const validated = insertTaskSchema.parse(body);
    
    // 2. 智能分配逻辑
    if (!validated.assignedAgentId) {
      const availableAgents = await taskManager.getAvailableAgents();
      
      if (availableAgents.length > 0) {
        const taskDescription = validated.description?.toLowerCase() || "";
        let bestMatch: Agent | null = null;
        let maxScore = 0;

        for (const agent of availableAgents) {
          let score = 0;
          
          // 部门匹配
          if (matchDepartment(taskDescription, agent.department)) {
            score += 3;
          }
          
          // 角色匹配
          if (matchRole(taskDescription, agent.role)) {
            score += 2;
          }
          
          // 能力匹配
          const capabilities = (agent.capabilities as string[]) || [];
          for (const cap of capabilities) {
            if (taskDescription.includes(cap.toLowerCase())) {
              score += 1;
            }
          }

          if (score > maxScore) {
            maxScore = score;
            bestMatch = agent;
          }
        }

        if (bestMatch && maxScore > 0) {
          validated.assignedAgentId = bestMatch.id;
          validated.status = "assigned";
        }
      }
    }
    
    // 3. 创建任务
    const task = await taskManager.createTask(validated);
    
    return NextResponse.json(task, { status: 201 });
    
  } catch (error) {
    console.error("Failed to create task:", error);
    return NextResponse.json(
      { error: "创建任务失败" }, 
      { status: 500 }
    );
  }
}
```

### 9.2 任务状态转换

```
┌─────────────────────────────────────────────────────────────────────┐
│                       任务状态转换图                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│                          ┌─────────┐                                │
│                          │ pending │                                │
│                          │ (待处理) │                                │
│                          └────┬────┘                                │
│                               │                                      │
│                    ┌──────────┴──────────┐                          │
│                    │                     │                          │
│                    ▼                     ▼                          │
│            ┌─────────────┐       ┌─────────────┐                    │
│            │  assigned   │       │   cancelled │                    │
│            │  (已分配)   │       │   (已取消)   │                    │
│            └──────┬──────┘       └─────────────┘                    │
│                   │                                                  │
│                   ▼                                                  │
│            ┌─────────────┐                                           │
│            │ in_progress │                                           │
│            │  (执行中)   │                                           │
│            └──────┬──────┘                                           │
│                   │                                                  │
│         ┌─────────┴─────────┐                                        │
│         │                   │                                        │
│         ▼                   ▼                                        │
│  ┌─────────────┐     ┌─────────────┐                                 │
│  │  completed  │     │   failed    │                                 │
│  │  (已完成)   │     │   (失败)    │                                 │
│  └─────────────┘     └─────────────┘                                 │
│                                                                      │
│  状态转换条件:                                                        │
│  - pending → assigned: 分配智能体成功                                 │
│  - pending → cancelled: CEO取消任务                                  │
│  - assigned → in_progress: 开始执行任务                              │
│  - in_progress → completed: 执行成功                                 │
│  - in_progress → failed: 执行失败                                    │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 9.3 任务优先级处理

```typescript
// 任务优先级处理
export enum TaskPriority {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

// 优先级权重（用于任务调度）
export const PRIORITY_WEIGHTS = {
  [TaskPriority.HIGH]: 3,
  [TaskPriority.MEDIUM]: 2,
  [TaskPriority.LOW]: 1,
};

// 获取待执行任务列表（按优先级排序）
async function getPendingTasks(): Promise<Task[]> {
  const tasks = await taskManager.getTasks({
    filters: { status: 'assigned' },
  });
  
  return tasks.sort((a, b) => {
    const weightA = PRIORITY_WEIGHTS[a.priority as TaskPriority] || 0;
    const weightB = PRIORITY_WEIGHTS[b.priority as TaskPriority] || 0;
    return weightB - weightA; // 高优先级在前
  });
}
```

---

## 10. 智能体集成方案

### 10.1 智能体创建流程

```
┌─────────────────────────────────────────────────────────────────────┐
│                       智能体创建流程                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─────────────────┐                                                │
│  │  1. 定义智能体   │                                                │
│  │  - 名称         │                                                │
│  │  - 角色         │                                                │
│  │  - 部门         │                                                │
│  │  - 上级关系      │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  2. 配置能力     │                                                │
│  │  - 能力标签      │                                                │
│  │  - 系统提示词    │                                                │
│  │  - API绑定       │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  3. 关联知识库   │                                                │
│  │  - 创建专属知识库│                                                │
│  │  - 或关联通用库  │                                                │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  4. 持久化存储   │                                                │
│  │  INSERT agents   │                                                │
│  │  INSERT knowledge_bases (if needed)                               │
│  └────────┬────────┘                                                │
│           │                                                          │
│           ▼                                                          │
│  ┌─────────────────┐                                                │
│  │  5. 激活智能体   │                                                │
│  │  isActive = true │                                                │
│  └─────────────────┘                                                │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 10.2 智能体自动生成

```typescript
// POST /api/tasks/[id]/generate-agents - 自动生成智能体团队
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: taskId } = await params;
  
  // 1. 获取任务信息
  const task = await taskManager.getTaskById(taskId);
  if (!task) {
    return NextResponse.json({ error: '任务不存在' }, { status: 404 });
  }
  
  // 2. 分析任务需求，生成团队配置
  const teamConfig = await analyzeTaskAndGenerateTeam(task);
  
  // 3. 创建智能体团队
  const createdAgents = [];
  
  for (const agentConfig of teamConfig.agents) {
    // 创建智能体
    const agent = await agentManager.createAgent({
      name: agentConfig.name,
      role: agentConfig.role,
      department: agentConfig.department,
      description: agentConfig.description,
      systemPrompt: agentConfig.systemPrompt,
      capabilities: agentConfig.capabilities,
      parentId: agentConfig.parentId,
      isActive: true,
    });
    
    // 创建专属知识库
    const knowledgeBase = await knowledgeBaseManager.createKnowledgeBase({
      name: `${agent.name}的知识库`,
      type: 'individual',
      agentId: agent.id,
      description: `为 ${agent.name} 提供专业知识支持`,
      isActive: true,
    });
    
    // 更新智能体关联知识库
    await agentManager.updateAgent(agent.id, {
      knowledgeBaseId: knowledgeBase.id,
    });
    
    createdAgents.push(agent);
  }
  
  // 4. 分配负责人
  const leader = createdAgents.find(a => a.role === teamConfig.leaderRole);
  if (leader) {
    await taskManager.updateTask(taskId, {
      assignedAgentId: leader.id,
      status: 'assigned',
    });
  }
  
  return NextResponse.json({
    success: true,
    agents: createdAgents,
    assignedLeader: leader?.name,
  });
}

// 任务分析生成团队配置
async function analyzeTaskAndGenerateTeam(task: Task): Promise<TeamConfig> {
  const description = task.description.toLowerCase();
  
  // 技术任务识别
  if (description.includes('开发') || description.includes('代码') || description.includes('技术')) {
    return {
      agents: [
        {
          name: '技术负责人',
          role: 'CTO',
          department: '研发部',
          description: '负责技术架构设计和团队协调',
          systemPrompt: '你是一位经验丰富的技术负责人...',
          capabilities: ['技术架构', '代码审查', '团队管理'],
          parentId: null,
        },
        {
          name: '前端开发工程师',
          role: 'Developer',
          department: '研发部',
          description: '负责前端功能开发',
          systemPrompt: '你是一位专业的前端开发工程师...',
          capabilities: ['React', 'TypeScript', 'UI开发'],
          parentId: 'CTO_ID', // 动态设置
        },
        {
          name: '后端开发工程师',
          role: 'Developer',
          department: '研发部',
          description: '负责后端API开发',
          systemPrompt: '你是一位专业的后端开发工程师...',
          capabilities: ['Node.js', '数据库', 'API设计'],
          parentId: 'CTO_ID',
        },
      ],
      leaderRole: 'CTO',
    };
  }
  
  // 默认团队配置
  return {
    agents: [
      {
        name: '项目负责人',
        role: 'Manager',
        department: '项目部',
        description: '负责项目整体协调',
        systemPrompt: '你是一位项目负责人...',
        capabilities: ['项目管理', '沟通协调'],
        parentId: null,
      },
    ],
    leaderRole: 'Manager',
  };
}
```

### 10.3 智能体能力扩展

```typescript
// 智能体能力扩展机制
interface AgentCapability {
  name: string;
  description: string;
  handler: (params: any) => Promise<any>;
  schema: ZodSchema; // 参数验证Schema
}

// 能力注册表
class CapabilityRegistry {
  private capabilities: Map<string, AgentCapability> = new Map();
  
  register(capability: AgentCapability): void {
    this.capabilities.set(capability.name, capability);
  }
  
  get(name: string): AgentCapability | undefined {
    return this.capabilities.get(name);
  }
  
  list(): AgentCapability[] {
    return Array.from(this.capabilities.values());
  }
}

// 内置能力
const builtInCapabilities: AgentCapability[] = [
  {
    name: 'web_search',
    description: '联网搜索获取实时信息',
    schema: z.object({ query: z.string() }),
    handler: async (params) => {
      const searchClient = new SearchClient(config);
      return await searchClient.search(params.query);
    },
  },
  {
    name: 'knowledge_search',
    description: '搜索知识库内容',
    schema: z.object({ 
      knowledgeBaseId: z.string(),
      query: z.string() 
    }),
    handler: async (params) => {
      const knowledgeClient = new KnowledgeClient(config);
      return await knowledgeClient.search(params.query, params.knowledgeBaseId);
    },
  },
  {
    name: 'api_call',
    description: '调用外部API',
    schema: z.object({
      url: z.string(),
      method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
      headers: z.record(z.string()).optional(),
      body: z.any().optional(),
    }),
    handler: async (params) => {
      return await fetch(params.url, {
        method: params.method,
        headers: params.headers,
        body: JSON.stringify(params.body),
      });
    },
  },
];
```

---

## 11. 知识库构建与管理机制

### 11.1 知识库架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                       知识库架构设计                                  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                      知识库类型                                 │  │
│  │                                                                │  │
│  │  ┌─────────────────┐        ┌─────────────────┐              │  │
│  │  │   通用知识库     │        │   独立知识库     │              │  │
│  │  │   (common)      │        │  (individual)   │              │  │
│  │  │                 │        │                 │              │  │
│  │  │  所有智能体共享   │        │  单个智能体专属   │              │  │
│  │  │  公司规章制度    │        │  专业领域知识    │              │  │
│  │  │  行业通用知识    │        │  项目相关文档    │              │  │
│  │  └─────────────────┘        └─────────────────┘              │  │
│  │                                                                │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                      文档处理流程                               │  │
│  │                                                                │  │
│  │  ┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐    │  │
│  │  │ 上传文件 │───▶│ 文件验证 │───▶│ 解析内容 │───▶│ 向量化   │    │  │
│  │  └─────────┘    └─────────┘    └─────────┘    └─────────┘    │  │
│  │                                                     │          │  │
│  │                                                     ▼          │  │
│  │                                              ┌─────────────┐   │  │
│  │                                              │ 存储到向量库 │   │  │
│  │                                              └─────────────┘   │  │
│  │                                                                │  │
│  └───────────────────────────────────────────────────────────────┘  │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

### 11.2 文档上传处理

```typescript
// POST /api/knowledge-bases/upload-file
export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get("file") as File;
  const knowledgeBaseId = formData.get("knowledgeBaseId") as string;

  // 1. 验证
  if (!file || !knowledgeBaseId) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  // 文件大小限制
  const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "文件大小不能超过50MB" }, { status: 400 });
  }

  // 文件类型验证
  const supportedExtensions = [
    "txt", "md", "pdf", "docx", "xlsx", "doc", "xls",
    "jpg", "jpeg", "png", "gif", "webp",
    "mp4", "mp3"
  ];
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (!ext || !supportedExtensions.includes(ext)) {
    return NextResponse.json({ error: "不支持的文件类型" }, { status: 400 });
  }

  // 2. 上传到S3
  const storage = new S3Storage({
    endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
    bucketName: process.env.COZE_BUCKET_NAME,
    region: "cn-beijing",
  });

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const uniqueFileName = `${uuidv4()}.${ext}`;
  
  const uploadResult = await storage.upload(buffer, uniqueFileName, file.type);
  const fileUrl = uploadResult.url;

  // 3. 导入知识库
  const knowledgeClient = new KnowledgeClient(config);
  
  const dataSource = {
    type: DataSourceType.FILE,
    file_info: {
      file_token: uploadResult.token, // S3 token
    }
  };

  const importResult = await knowledgeClient.addDocument(
    knowledgeBaseId,
    dataSource
  );

  // 4. 创建文档记录
  const document = await documentManager.createDocument({
    fileName: file.name,
    filePath: fileUrl,
    fileType: ext,
    fileSize: file.size,
    status: "analyzed",
    knowledgeBaseId: knowledgeBaseId,
    uploadedBy: "system",
    metadata: {
      docId: importResult.docId,
    },
  });

  // 5. 更新知识库文档计数
  await knowledgeBaseManager.updateKnowledgeBase(knowledgeBaseId, {
    documentCount: (await knowledgeBaseManager.getKnowledgeBaseById(knowledgeBaseId))?.documentCount + 1,
  });

  return NextResponse.json({
    success: true,
    document,
  });
}
```

### 11.3 知识库搜索

```typescript
// GET /api/knowledge-bases/search
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query");
  const knowledgeBaseId = searchParams.get("knowledgeBaseId");
  const limit = parseInt(searchParams.get("limit") || "10");

  if (!query) {
    return NextResponse.json({ error: "缺少搜索关键词" }, { status: 400 });
  }

  const knowledgeClient = new KnowledgeClient(config);

  // 执行搜索
  const results = await knowledgeClient.search({
    query,
    knowledgeBaseId, // 可选，不传则搜索所有知识库
    limit,
  });

  return NextResponse.json({
    success: true,
    results: results.map(r => ({
      docId: r.docId,
      content: r.content,
      score: r.score,
      metadata: r.metadata,
    })),
  });
}
```

### 11.4 文档匹配分析

```typescript
// POST /api/knowledge-bases/analyze-match
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { documentId, agentId } = body;

  // 获取文档和智能体信息
  const document = await documentManager.getDocumentById(documentId);
  const agent = await agentManager.getAgentById(agentId);

  if (!document || !agent) {
    return NextResponse.json({ error: "文档或智能体不存在" }, { status: 404 });
  }

  // 分析匹配度
  const analysis = await analyzeDocumentAgentMatch(document, agent);

  // 更新文档元数据
  await documentManager.updateDocument(documentId, {
    metadata: {
      ...document.metadata,
      matchScore: analysis.score,
      matchReason: analysis.reason,
      matchedAgentId: agentId,
    },
  });

  return NextResponse.json({
    success: true,
    analysis,
  });
}

// 匹配分析逻辑
async function analyzeDocumentAgentMatch(
  document: Document,
  agent: Agent
): Promise<MatchAnalysis> {
  const content = document.content || "";
  const capabilities = (agent.capabilities as string[]) || [];
  
  let score = 0;
  const matchedKeywords: string[] = [];

  // 能力关键词匹配
  for (const cap of capabilities) {
    if (content.toLowerCase().includes(cap.toLowerCase())) {
      score += 20;
      matchedKeywords.push(cap);
    }
  }

  // 部门关键词匹配
  if (agent.department) {
    if (content.includes(agent.department)) {
      score += 15;
      matchedKeywords.push(agent.department);
    }
  }

  // 角色关键词匹配
  if (agent.role) {
    if (content.includes(agent.role)) {
      score += 10;
      matchedKeywords.push(agent.role);
    }
  }

  // 归一化分数 (0-100)
  const normalizedScore = Math.min(100, score);

  return {
    score: normalizedScore,
    reason: matchedKeywords.length > 0 
      ? `匹配到关键词: ${matchedKeywords.join(", ")}`
      : "未找到匹配关键词",
    matchedKeywords,
    recommendation: normalizedScore >= 60 
      ? "推荐关联此智能体" 
      : "匹配度较低，建议人工审核",
  };
}
```

---

## 12. API详细交互规范

### 12.1 API端点总览

| 模块 | 端点 | 方法 | 说明 |
|------|------|------|------|
| **智能体管理** | `/api/agents` | GET | 获取智能体列表 |
| | `/api/agents` | POST | 创建智能体 |
| | `/api/agents/[id]` | GET | 获取智能体详情 |
| | `/api/agents/[id]` | PUT | 更新智能体 |
| | `/api/agents/[id]` | DELETE | 删除智能体 |
| | `/api/agents/[id]/learn` | POST | 智能体学习 |
| | `/api/agents/[id]/execute-apis` | POST | 执行API |
| **任务管理** | `/api/tasks` | GET | 获取任务列表 |
| | `/api/tasks` | POST | 创建任务 |
| | `/api/tasks/[id]` | GET | 获取任务详情 |
| | `/api/tasks/[id]` | PUT | 更新任务 |
| | `/api/tasks/[id]` | DELETE | 删除任务 |
| | `/api/tasks/[id]/assign` | POST | 分配任务 |
| | `/api/tasks/[id]/start` | POST | 开始执行 |
| | `/api/tasks/[id]/complete` | POST | 完成任务 |
| | `/api/tasks/[id]/generate-agents` | POST | 生成智能体团队 |
| | `/api/tasks/[id]/auto-execute` | POST | 自动执行 |
| | `/api/tasks/[id]/auto-execute-stream` | POST | 流式执行 |
| **知识库管理** | `/api/knowledge-bases` | GET | 获取知识库列表 |
| | `/api/knowledge-bases` | POST | 创建知识库 |
| | `/api/knowledge-bases/[id]` | GET | 获取知识库详情 |
| | `/api/knowledge-bases/[id]` | PUT | 更新知识库 |
| | `/api/knowledge-bases/[id]` | DELETE | 删除知识库 |
| | `/api/knowledge-bases/upload-file` | POST | 上传文件 |
| | `/api/knowledge-bases/add-document` | POST | 添加文档 |
| | `/api/knowledge-bases/search` | GET | 搜索文档 |
| | `/api/knowledge-bases/analyze-match` | POST | 分析匹配度 |
| **AI能力** | `/api/ai/chat` | POST | AI聊天 |
| | `/api/ai/completion` | POST | 文本补全 |
| | `/api/ai/embeddings` | POST | 向量嵌入 |
| | `/api/ai/image-understand` | POST | 图像理解 |
| | `/api/ai/search` | POST | 联网搜索 |
| **对话系统** | `/api/conversation-boxes` | GET | 获取对话盒子列表 |
| | `/api/conversation-boxes` | POST | 创建对话盒子 |
| | `/api/conversation-boxes/[id]/chat` | POST | 发送消息(流式) |
| **OpenClaw** | `/api/openclaw/config` | GET/POST | 配置管理 |
| | `/api/openclaw/test` | POST | 测试连接 |
| | `/api/openclaw/trigger-task` | POST | 触发任务 |
| | `/api/openclaw/execute` | POST | 执行指令 |

### 12.2 请求/响应格式规范

#### 12.2.1 智能体API

**POST /api/agents - 创建智能体**

```typescript
// 请求
{
  "name": "技术负责人",
  "role": "CTO",
  "department": "研发部",
  "parentId": null,  // 可选，顶级智能体
  "description": "负责技术架构设计和团队协调",
  "systemPrompt": "你是一位经验丰富的技术负责人...",
  "capabilities": ["技术架构", "代码审查", "团队管理"],
  "knowledgeBaseId": "kb-uuid",  // 可选
  "isActive": true
}

// 成功响应 (201)
{
  "id": "agent-uuid",
  "name": "技术负责人",
  "role": "CTO",
  "department": "研发部",
  "parentId": null,
  "description": "负责技术架构设计和团队协调",
  "systemPrompt": "你是一位经验丰富的技术负责人...",
  "capabilities": ["技术架构", "代码审查", "团队管理"],
  "knowledgeBaseId": "kb-uuid",
  "isActive": true,
  "createdAt": "2025-03-05T10:00:00Z",
  "updatedAt": null
}

// 错误响应 (400)
{
  "success": false,
  "error": "名称不能为空",
  "code": 1002
}
```

**GET /api/agents - 获取智能体列表**

```typescript
// 请求参数
GET /api/agents?department=研发部&isActive=true&limit=50&offset=0

// 响应
[
  {
    "id": "agent-uuid-1",
    "name": "技术负责人",
    "role": "CTO",
    "department": "研发部",
    // ... 其他字段
  },
  {
    "id": "agent-uuid-2",
    "name": "前端工程师",
    "role": "Developer",
    "department": "研发部",
    // ... 其他字段
  }
]
```

#### 12.2.2 任务API

**POST /api/tasks - 创建任务**

```typescript
// 请求
{
  "title": "开发用户登录功能",
  "description": "实现用户登录、注册、找回密码功能。需要支持多种登录方式：账号密码、手机验证码、第三方登录（微信、QQ）。",
  "priority": "high",
  "createdBy": "CEO",
  "assignedAgentId": "agent-uuid",  // 可选，不传则自动分配
  "metadata": {
    "deadline": "2025-03-15",
    "tags": ["用户系统", "安全"]
  }
}

// 成功响应 (201)
{
  "id": "task-uuid",
  "title": "开发用户登录功能",
  "description": "实现用户登录、注册、找回密码功能...",
  "status": "assigned",  // 或 "pending"
  "priority": "high",
  "assignedAgentId": "agent-uuid",
  "createdBy": "CEO",
  "metadata": {
    "deadline": "2025-03-15",
    "tags": ["用户系统", "安全"]
  },
  "createdAt": "2025-03-05T10:00:00Z",
  "completedAt": null
}
```

**POST /api/tasks/[id]/auto-execute-stream - 流式执行任务**

```typescript
// 请求
POST /api/tasks/task-uuid/auto-execute-stream
Content-Type: application/json

{
  "enableSearch": true,
  "enableKnowledge": true
}

// 响应 (SSE流式)
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive

data: {"type":"start","data":{"taskId":"task-uuid","message":"开始执行任务"},"timestamp":1709635200000}

data: {"type":"task_info","data":{"title":"开发用户登录功能","description":"..."},"timestamp":1709635200100}

data: {"type":"status_update","data":{"status":"in_progress","message":"任务状态已更新"},"timestamp":1709635200200}

data: {"type":"framework_init","data":{"message":"初始化AgentCollab框架"},"timestamp":1709635200300}

data: {"type":"agents_info","data":{"leader":"技术负责人","specialists":["前端工程师","后端工程师"],"count":2},"timestamp":1709635200500}

data: {"type":"step","data":{"step":1,"name":"任务分析","message":"正在分析任务需求"},"timestamp":1709635200600}

data: {"type":"analysis_progress","data":{"agentName":"技术负责人","content":"这是一个用户认证系统开发任务..."},"timestamp":1709635201000}

data: {"type":"agent_start","data":{"agentId":"agent-2","agentName":"前端工程师","message":"开始执行前端开发"},"timestamp":1709635210000}

data: {"type":"agent_progress","data":{"agentId":"agent-2","content":"正在设计登录页面..."},"timestamp":1709635211000}

data: {"type":"agent_complete","data":{"agentId":"agent-2","message":"前端开发完成"},"timestamp":1709635250000}

data: {"type":"summary_progress","data":{"content":"任务执行总结：\n1. 前端开发了登录页面...\n2. 后端实现了API接口..."},"timestamp":1709635300000}

data: {"type":"complete","data":{"message":"任务执行完成"},"timestamp":1709635350000}

data: [DONE]
```

#### 12.2.3 知识库API

**POST /api/knowledge-bases/upload-file - 上传文件**

```typescript
// 请求 (multipart/form-data)
POST /api/knowledge-bases/upload-file
Content-Type: multipart/form-data; boundary=----WebKitFormBoundary

------WebKitFormBoundary
Content-Disposition: form-data; name="file"; filename="产品需求文档.pdf"
Content-Type: application/pdf

[二进制文件数据]
------WebKitFormBoundary
Content-Disposition: form-data; name="knowledgeBaseId"

kb-uuid-123
------WebKitFormBoundary--

// 成功响应 (200)
{
  "success": true,
  "document": {
    "id": "doc-uuid",
    "fileName": "产品需求文档.pdf",
    "filePath": "https://s3.example.com/bucket/uuid.pdf",
    "fileType": "pdf",
    "fileSize": 1024000,
    "status": "analyzed",
    "knowledgeBaseId": "kb-uuid-123",
    "metadata": {
      "docId": "external-doc-id"
    },
    "uploadedAt": "2025-03-05T10:00:00Z"
  }
}

// 错误响应 (400)
{
  "success": false,
  "error": "文件大小不能超过50MB",
  "code": 1004
}
```

**GET /api/knowledge-bases/search - 搜索文档**

```typescript
// 请求
GET /api/knowledge-bases/search?query=登录功能&knowledgeBaseId=kb-uuid&limit=10

// 响应
{
  "success": true,
  "results": [
    {
      "docId": "doc-1",
      "content": "用户登录功能需要支持多种登录方式...",
      "score": 0.95,
      "metadata": {
        "fileName": "产品需求文档.pdf",
        "pageNumber": 5
      }
    },
    {
      "docId": "doc-2",
      "content": "登录安全要求：密码必须包含大小写字母...",
      "score": 0.87,
      "metadata": {
        "fileName": "安全规范.docx",
        "section": "认证安全"
      }
    }
  ]
}
```

#### 12.2.4 AI能力API

**POST /api/ai/chat - AI聊天**

```typescript
// 请求
{
  "messages": [
    {"role": "user", "content": "请帮我分析这个任务的技术难点"}
  ],
  "model": "doubao-pro-32k",
  "temperature": 0.7,
  "maxTokens": 2000,
  "stream": false
}

// 响应
{
  "success": true,
  "data": {
    "content": "根据任务描述，主要技术难点包括：\n1. 多登录方式集成...",
    "model": "doubao-pro-32k",
    "usage": {
      "promptTokens": 150,
      "completionTokens": 300,
      "totalTokens": 450
    }
  }
}
```

### 12.3 认证方式

```typescript
// API Key认证
// 在请求头中添加 X-API-Key
fetch('/api/tasks', {
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-api-key-here'
  }
});

// Bearer Token认证
fetch('/api/tasks', {
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer your-token-here'
  }
});
```

### 12.4 错误码定义

| 错误码 | HTTP状态码 | 说明 | 解决方案 |
|--------|-----------|------|---------|
| 1001 | 400 | 参数验证失败 | 检查请求参数格式 |
| 1002 | 400 | 缺少必填字段 | 补充必填参数 |
| 1003 | 400 | 文件类型不支持 | 使用支持的文件格式 |
| 1004 | 400 | 文件大小超限 | 压缩文件或分批上传 |
| 1005 | 401 | 认证失败 | 检查API Key是否正确 |
| 2001 | 404 | 智能体不存在 | 检查智能体ID |
| 2002 | 404 | 任务不存在 | 检查任务ID |
| 2003 | 404 | 知识库不存在 | 检查知识库ID |
| 2004 | 409 | 任务已分配 | 任务已被其他智能体处理 |
| 2005 | 409 | 任务已完成 | 无法修改已完成的任务 |
| 3001 | 500 | 数据库错误 | 联系管理员 |
| 4001 | 502 | LLM服务错误 | 稍后重试 |
| 4002 | 504 | LLM超时 | 减少请求内容长度 |
| 4003 | 429 | 请求频率限制 | 降低请求频率 |
| 5001 | 500 | 内部服务器错误 | 联系管理员 |

### 12.5 API调用示例

```typescript
// 完整的API调用示例

// 1. 创建智能体
async function createAgent() {
  const response = await fetch('/api/agents', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.API_KEY,
    },
    body: JSON.stringify({
      name: '技术负责人',
      role: 'CTO',
      department: '研发部',
      capabilities: ['技术架构', '代码审查'],
      isActive: true,
    }),
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }
  
  return response.json();
}

// 2. 创建并执行任务
async function createAndExecuteTask() {
  // 创建任务
  const task = await fetch('/api/tasks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.API_KEY,
    },
    body: JSON.stringify({
      title: '开发新功能',
      description: '需要技术团队开发一个用户管理模块',
      priority: 'high',
      createdBy: 'CEO',
    }),
  }).then(r => r.json());
  
  // 流式执行
  const response = await fetch(`/api/tasks/${task.id}/auto-execute-stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': process.env.API_KEY,
    },
  });
  
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n\n');
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = JSON.parse(line.slice(6));
        console.log(`[${data.type}]`, data.data);
      }
    }
  }
}

// 3. 上传文档到知识库
async function uploadDocument(file: File, knowledgeBaseId: string) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('knowledgeBaseId', knowledgeBaseId);
  
  const response = await fetch('/api/knowledge-bases/upload-file', {
    method: 'POST',
    headers: {
      'X-API-Key': process.env.API_KEY,
    },
    body: formData,
  });
  
  return response.json();
}
```

---

## 附录

### A. 环境变量配置

```bash
# .env.local

# 数据库配置
DATABASE_URL=postgresql://user:password@localhost:5432/agent_system

# 豆包大模型配置
DOUBAO_API_KEY=your-doubao-api-key
DOUBAO_MODEL=doubao-pro-32k

# S3存储配置
COZE_BUCKET_ENDPOINT_URL=https://s3.example.com
COZE_BUCKET_NAME=your-bucket-name
AWS_ACCESS_KEY_ID=your-access-key
AWS_SECRET_ACCESS_KEY=your-secret-key

# OpenClaw配置
OPENCLAW_WEBHOOK_URL=https://openclaw.example.com/webhook
OPENCLAW_API_KEY=your-openclaw-api-key

# 应用配置
NEXT_PUBLIC_API_URL=http://localhost:5000
NODE_ENV=development
```

### B. 项目目录结构

```
/workspace/projects/
├── src/
│   ├── app/                          # Next.js App Router
│   │   ├── api/                      # API路由
│   │   │   ├── agents/               # 智能体API
│   │   │   ├── tasks/                # 任务API
│   │   │   ├── knowledge-bases/      # 知识库API
│   │   │   ├── ai/                   # AI能力API
│   │   │   ├── conversation-boxes/   # 对话盒子API
│   │   │   └── openclaw/             # OpenClaw API
│   │   ├── agents/                   # 智能体管理页面
│   │   ├── tasks/                    # 任务管理页面
│   │   ├── knowledge/                # 知识库管理页面
│   │   └── openclaw-supervisor/      # OpenClaw主管助手页面
│   ├── components/                   # React组件
│   │   └── ui/                       # shadcn/ui组件
│   ├── lib/                          # 核心库
│   │   ├── agent-collab/             # AgentCollab框架
│   │   ├── api.ts                    # API封装
│   │   ├── api-response.ts           # 响应格式化
│   │   └── rate-limit.ts             # 限流中间件
│   └── storage/
│       └── database/                 # 数据库管理
│           ├── shared/
│           │   └── schema.ts         # 数据库Schema
│           ├── agentManager.ts       # 智能体管理器
│           ├── taskManager.ts        # 任务管理器
│           └── knowledgeBaseManager.ts
├── public/                           # 静态资源
├── .env.local                        # 环境变量
├── package.json                      # 依赖配置
├── drizzle.config.ts                 # Drizzle配置
└── tsconfig.json                     # TypeScript配置
```

### C. 快速开始指南

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量
cp .env.example .env.local
# 编辑 .env.local 填入实际配置

# 3. 初始化数据库
pnpm run db:migrate

# 4. 启动开发服务器
pnpm run dev

# 5. 访问应用
open http://localhost:5000
```

---

> **文档维护**: 本文档随系统迭代持续更新  
> **技术支持**: 如有问题请联系开发团队  
> **版本历史**: v1.0 (2025-03-05) - 初始版本
