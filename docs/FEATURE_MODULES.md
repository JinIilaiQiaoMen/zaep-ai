[规划中]

# 公司智能体管理系统 - 功能模块详细表单

> **文档版本**: v1.0  
> **更新日期**: 2025-03-05  
> **技术栈**: Next.js 16 + React 19 + TypeScript 5 + PostgreSQL + Drizzle ORM

---

## 目录

1. [智能体管理模块](#1-智能体管理模块)
2. [任务管理模块](#2-任务管理模块)
3. [多智能体协作模块](#3-多智能体协作模块)
4. [知识库管理模块](#4-知识库管理模块)
5. [对话系统模块](#5-对话系统模块)
6. [API配置管理模块](#6-api配置管理模块)
7. [AI能力服务模块](#7-ai能力服务模块)
8. [任务成果管理模块](#8-任务成果管理模块)
9. [文档管理模块](#9-文档管理模块)
10. [OpenClaw集成模块](#10-openclaw集成模块)
11. [OpenClaw主管助手模块](#11-openclaw主管助手模块)

---

## 1. 智能体管理模块

### 📌 模块名称
**智能体管理 (Agent Management)**

### 🎯 核心功能描述
智能体管理模块是系统的核心基础模块，负责维护公司架构中的各个智能体实体。支持树形组织结构，实现智能体的创建、编辑、删除、查询等全生命周期管理，并通过知识库关联、能力配置、API绑定等特性，赋予智能体专业技能和执行能力。

### 📐 设计说明

#### 设计目标
- 构建符合真实公司架构的智能体树形层级体系
- 支持智能体的专业化能力配置和知识库关联
- 提供灵活的智能体状态管理和生命周期控制

#### 关键特性

| 特性 | 说明 |
|------|------|
| **树形架构** | 通过 `parentId` 实现层级关系，支持 CEO → 部门主管 → 执行者的多层结构 |
| **角色系统** | 内置角色类型：CEO、CTO、产品经理、开发工程师、设计师等 |
| **能力标签** | 通过 `capabilities` JSON 字段存储技能列表，如 `["技术决策", "代码审查"]` |
| **知识库绑定** | 每个智能体可关联独立知识库，提供专业知识支撑 |
| **系统提示词** | 通过 `systemPrompt` 定制智能体的行为模式和响应风格 |
| **状态控制** | `isActive` 字段支持智能体的启用/禁用切换 |

#### 实现方式

**数据模型**:
```typescript
// agents 表核心字段
{
  id: string;              // UUID 主键
  name: string;            // 智能体名称
  role: string;            // 角色类型
  department: string;      // 所属部门
  parentId: string;        // 上级智能体ID (树形结构)
  description: string;     // 描述信息
  systemPrompt: string;    // 系统提示词
  capabilities: string[];  // 能力列表
  knowledgeBaseId: string; // 关联知识库ID
  isActive: boolean;       // 启用状态
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/agents` | 获取所有智能体列表 |
| GET | `/api/agents/[id]` | 获取单个智能体详情 |
| POST | `/api/agents` | 创建新智能体 |
| PUT | `/api/agents/[id]` | 更新智能体信息 |
| DELETE | `/api/agents/[id]` | 删除智能体 |
| POST | `/api/agents/[id]/learn` | 智能体学习新知识 |
| POST | `/api/agents/[id]/execute-apis` | 执行智能体绑定的 API |

---

## 2. 任务管理模块

### 📌 模块名称
**任务管理 (Task Management)**

### 🎯 核心功能描述
任务管理模块实现 CEO 发布工作任务到系统，支持任务的创建、分配、执行、跟踪和完成的完整生命周期管理。提供智能分配建议、自动生成执行智能体、多智能体协作执行、流式输出等高级功能。

### 📐 设计说明

#### 设计目标
- 实现 CEO → 智能体的任务下发和分配流程
- 支持任务执行的自动化和智能化
- 提供任务状态的可视化追踪和成果管理

#### 关键特性

| 特性 | 说明 |
|------|------|
| **优先级管理** | 支持 high/medium/low 三级优先级，影响执行顺序 |
| **状态流转** | pending → assigned → in_progress → completed 完整状态机 |
| **智能分配** | 根据任务描述和智能体能力自动推荐合适的执行者 |
| **自动生成智能体** | 当没有合适智能体时，自动创建专业智能体执行任务 |
| **多智能体协作** | 复杂任务自动分解，多个智能体协同完成 |
| **流式输出** | 通过 SSE 实时推送任务执行进度和结果 |
| **元数据扩展** | 通过 `metadata` 字段存储标签、截止日期等扩展信息 |

#### 实现方式

**数据模型**:
```typescript
// tasks 表核心字段
{
  id: string;               // UUID 主键
  title: string;            // 任务标题
  description: string;      // 任务详细描述
  assignedAgentId: string;  // 分配的智能体ID
  status: string;           // 状态：pending/assigned/in_progress/completed
  priority: string;         // 优先级：high/medium/low
  createdBy: string;        // 创建者（CEO）
  metadata: object;         // 扩展元数据
  completedAt: Date;        // 完成时间
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/tasks` | 获取任务列表 |
| GET | `/api/tasks/[id]` | 获取任务详情 |
| POST | `/api/tasks` | 创建新任务 |
| PUT | `/api/tasks/[id]` | 更新任务信息 |
| POST | `/api/tasks/[id]/assign` | 分配任务给智能体 |
| POST | `/api/tasks/[id]/start` | 开始执行任务 |
| POST | `/api/tasks/[id]/complete` | 标记任务完成 |
| POST | `/api/tasks/[id]/generate-agents` | 自动生成执行智能体 |
| POST | `/api/tasks/[id]/auto-execute` | 自动执行任务 |
| POST | `/api/tasks/[id]/auto-execute-stream` | 流式自动执行 |
| POST | `/api/tasks/analyze` | 分析任务内容 |

---

## 3. 多智能体协作模块

### 📌 模块名称
**多智能体协作 (AgentCollab Framework)**

### 🎯 核心功能描述
AgentCollab 是一套完整的多智能体协作框架，实现智能体间的消息传递、共享记忆、工具调用和任务协调。通过消息总线、协调器和执行者的组合，支持复杂任务的分解和协同完成。

### 📐 设计说明

#### 设计目标
- 构建灵活的多智能体通信机制
- 支持任务的智能分解和协调分配
- 实现智能体间的知识共享和协作执行

#### 关键特性

| 组件 | 功能说明 |
|------|----------|
| **MessageBus** | 消息总线，实现智能体间的异步消息传递，支持发布/订阅模式 |
| **Memory** | 共享记忆模块，存储对话历史和上下文信息，支持记忆检索 |
| **ToolRegistry** | 工具注册表，管理智能体可调用的外部工具和 API |
| **Coordinator** | 任务协调器，负责任务分解、分配和执行监控 |
| **BaseAgent** | 智能体基类，定义智能体的基本行为和接口规范 |
| **CoordinatorAgent** | 协调者智能体，负责分析任务、分解子任务、协调执行 |
| **ExecutorAgent** | 执行者智能体，负责具体任务的执行和结果汇报 |

#### 实现方式

**框架架构**:
```
┌─────────────────────────────────────────────┐
│              Coordinator                      │
│  ┌─────────────────────────────────────┐    │
│  │  分析任务 → 分解子任务 → 分配执行者    │    │
│  └─────────────────────────────────────┘    │
└──────────────────┬──────────────────────────┘
                   │
          ┌────────┴────────┐
          │   MessageBus    │
          │  (消息总线)      │
          └────────┬────────┘
                   │
    ┌──────────────┼──────────────┐
    │              │              │
┌───┴───┐    ┌───┴───┐    ┌───┴───┐
│Agent1 │    │Agent2 │    │Agent3 │
│执行者  │    │执行者  │    │执行者  │
└───────┘    └───────┘    └───────┘
    │              │              │
    └──────────────┼──────────────┘
                   │
          ┌────────┴────────┐
          │     Memory      │
          │   (共享记忆)     │
          └─────────────────┘
```

**对话盒子数据模型**:
```typescript
// conversation_boxes 表 - 协作对话容器
{
  id: string;
  title: string;
  description: string;
  taskId: string;        // 关联的任务ID
  status: string;        // active/archived
}

// conversation_box_agents 表 - 智能体参与关系
{
  boxId: string;
  agentId: string;
  role: string;          // owner/participant
}

// conversation_box_messages 表 - 消息记录
{
  boxId: string;
  content: string;
  senderType: string;    // user/agent
  senderAgentId: string;
  replyToId: string;     // 回复的消息ID
}

// conversation_box_agent_responses 表 - 智能体响应
{
  messageId: string;
  agentId: string;
  content: string;
  isHidden: boolean;     // 内部对话标记
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/conversation-boxes` | 获取对话盒子列表 |
| POST | `/api/conversation-boxes` | 创建对话盒子 |
| GET | `/api/conversation-boxes/[id]` | 获取对话盒子详情 |
| POST | `/api/conversation-boxes/[id]/agents` | 添加智能体到盒子 |
| POST | `/api/conversation-boxes/[id]/chat` | 发送消息（流式响应） |
| GET | `/api/conversation-boxes/[id]/messages` | 获取消息历史 |

---

## 4. 知识库管理模块

### 📌 模块名称
**知识库管理 (Knowledge Base Management)**

### 🎯 核心功能描述
知识库管理模块为智能体提供专业知识存储和检索能力。支持通用知识库和独立知识库两种模式，提供文档上传、解析、向量化、语义搜索等功能，并通过匹配度分析为智能体推荐相关知识资源。

### 📐 设计说明

#### 设计目标
- 构建智能体的专业知识库体系
- 支持多格式文档的解析和向量化存储
- 实现高效的语义搜索和知识匹配

#### 关键特性

| 特性 | 说明 |
|------|------|
| **双模式设计** | `common` 通用知识库供所有智能体共享；`individual` 独立知识库为专属智能体服务 |
| **多格式支持** | 支持 PDF、Word(docx)、Excel(xlsx)、TXT、Markdown、CSV、JSON 等格式 |
| **文档解析** | 集成 pdf-parse、mammoth、xlsx 等库，实现文档内容提取 |
| **向量存储** | 通过 KnowledgeClient 实现文档向量化存储，支持语义检索 |
| **S3 存储** | 使用 S3Storage 存储原始文件，确保文件安全和持久化 |
| **匹配度分析** | 分析文档与智能体的匹配程度，提供智能推荐 |

#### 实现方式

**数据模型**:
```typescript
// knowledge_bases 表
{
  id: string;
  name: string;
  type: string;          // common/individual
  agentId: string;       // 独立知识库关联的智能体
  description: string;
  documentCount: number;
  isActive: boolean;
}

// documents 表
{
  id: string;
  fileName: string;
  filePath: string;      // S3 存储路径
  fileType: string;      // pdf/docx/xlsx/txt/md
  fileSize: number;
  content: string;       // 解析后的文本
  status: string;        // pending/parsing/analyzed/failed
  knowledgeBaseId: string;
  metadata: {
    docId?: string;      // 向量化文档ID
    matchScore?: number; // 匹配分数
    analysis?: string;   // 分析结果
  };
}

// document_categories 表
{
  id: string;
  name: string;
  color: string;
  icon: string;
  knowledgeBaseId: string;
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/knowledge-bases` | 获取知识库列表 |
| POST | `/api/knowledge-bases` | 创建知识库 |
| POST | `/api/knowledge-bases/upload-file` | 上传文件到 S3 |
| POST | `/api/knowledge-bases/add-document` | 添加文档到知识库 |
| GET | `/api/knowledge-bases/[id]/documents` | 获取知识库文档列表 |
| GET | `/api/knowledge-bases/search` | 语义搜索文档 |
| POST | `/api/knowledge-bases/analyze-match` | 分析文档与智能体匹配度 |

---

## 5. 对话系统模块

### 📌 模块名称
**对话系统 (Conversation System)**

### 🎯 核心功能描述
对话系统模块提供人机交互界面，支持用户与单个智能体的对话，以及多智能体协作对话。实现对话历史保存、会话管理、流式响应等功能，并支持将对话内容保存为知识库资源。

### 📐 设计说明

#### 设计目标
- 提供流畅的人机对话体验
- 支持单智能体和多智能体两种对话模式
- 实现对话历史的管理和知识化

#### 关键特性

| 特性 | 说明 |
|------|------|
| **单智能体对话** | 用户与指定智能体进行一对一交流，获取专业建议 |
| **多智能体对话** | 在对话盒子中，多个智能体协作响应用户请求 |
| **流式响应** | 通过 SSE 实现 AI 响应的实时流式输出 |
| **会话保存** | 支持将完整对话保存为会话记录，便于后续查阅 |
| **知识化导出** | 对话内容可导出为知识库文档，沉淀知识资产 |
| **任务关联** | 对话可关联特定任务，形成任务执行过程记录 |

#### 实现方式

**数据模型**:
```typescript
// conversations 表 - 单智能体对话记录
{
  id: string;
  agentId: string;       // 对话的智能体
  taskId: string;        // 关联的任务
  userMessage: string;   // 用户消息
  agentResponse: string; // 智能体响应
  modelUsed: string;     // 使用的模型
  metadata: object;      // tokens数、耗时等
}

// conversation_sessions 表 - 对话会话
{
  id: string;
  title: string;         // 会话标题
  agentId: string;
  taskId: string;
  content: string;       // 完整对话内容
  savedBy: string;       // 保存人
  knowledgeBaseId: string; // 导出的知识库
  tags: string[];
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/conversations` | 获取对话记录列表 |
| POST | `/api/conversations` | 创建对话记录 |
| GET | `/api/conversation-sessions` | 获取会话列表 |
| POST | `/api/conversation-sessions` | 保存对话会话 |
| POST | `/api/chat` | 发送聊天消息（流式响应） |

---

## 6. API配置管理模块

### 📌 模块名称
**API配置管理 (API Configuration Management)**

### 🎯 核心功能描述
API配置管理模块为智能体提供外部 API 调用能力。支持 REST、GraphQL、WebSocket 三种 API 类型，提供多种认证方式、请求模板配置、自动重试机制和执行日志记录，让智能体能够与外部系统交互。

### 📐 设计说明

#### 设计目标
- 赋予智能体调用外部 API 的能力
- 提供灵活的 API 配置和认证支持
- 实现 API 调用的监控和日志记录

#### 关键特性

| 特性 | 说明 |
|------|------|
| **多协议支持** | REST API、GraphQL、WebSocket 三种类型 |
| **认证方式** | 支持 None、API Key、Bearer Token、OAuth2、Basic Auth 五种认证 |
| **请求模板** | 通过 `bodyTemplate` 支持变量替换，动态生成请求体 |
| **超时控制** | 可配置超时时间，默认 30 秒 |
| **自动重试** | 支持 API 调用失败时的自动重试机制 |
| **速率限制** | 可配置每分钟最大请求数，防止过载 |
| **执行日志** | 完整记录请求/响应信息，便于调试和审计 |

#### 实现方式

**数据模型**:
```typescript
// agent_api_configs 表
{
  id: string;
  agentId: string;
  name: string;
  type: string;          // REST/GraphQL/WebSocket
  url: string;
  method: string;        // GET/POST/PUT/DELETE/PATCH
  headers: object;
  queryParams: object;
  bodyTemplate: string;  // 支持变量替换
  authType: string;      // none/api_key/bearer/oauth2/basic
  authConfig: {
    apiKey?: string;
    token?: string;
    username?: string;
    password?: string;
    // OAuth2 配置...
  };
  timeout: number;       // 超时时间(毫秒)
  retryCount: number;    // 重试次数
  rateLimit: number;     // 每分钟请求限制
}

// api_execution_logs 表
{
  id: string;
  apiConfigId: string;
  taskId: string;
  agentId: string;
  requestUrl: string;
  requestMethod: string;
  requestHeaders: object;
  requestBody: string;
  responseStatus: number;
  responseHeaders: object;
  responseBody: string;
  status: string;        // success/failed/timeout/error
  errorMessage: string;
  executionTime: number; // 执行耗时(毫秒)
  retries: number;       // 实际重试次数
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/agent-api-configs` | 获取 API 配置列表 |
| POST | `/api/agent-api-configs` | 创建 API 配置 |
| GET | `/api/agent-api-configs/[id]` | 获取配置详情 |
| PUT | `/api/agent-api-configs/[id]` | 更新配置 |
| DELETE | `/api/agent-api-configs/[id]` | 删除配置 |
| POST | `/api/agent-api-configs/[id]/test` | 测试 API 连接 |
| GET | `/api/agent-api-configs/agent/[agentId]` | 获取智能体的 API 配置 |
| GET | `/api/api-execution-logs` | 获取执行日志 |

---

## 7. AI能力服务模块

### 📌 模块名称
**AI能力服务 (AI Capabilities Service)**

### 🎯 核心功能描述
AI能力服务模块提供大语言模型的核心能力接口，包括聊天对话、文本补全、向量嵌入、图像理解、联网搜索五大能力。通过 `coze-coding-dev-sdk` 集成豆包大模型，对外提供统一的 AI 服务接口。

### 📐 设计说明

#### 设计目标
- 提供标准化的 AI 能力接口
- 支持多种 AI 模型能力的统一调用
- 实现对外部应用的 AI 服务开放

#### 关键特性

| 能力 | 说明 |
|------|------|
| **聊天对话 (Chat)** | 多轮对话能力，支持上下文记忆，实现智能问答 |
| **文本补全 (Completion)** | 文本生成和补全，支持代码生成、内容创作 |
| **向量嵌入 (Embeddings)** | 文本向量化，支持语义相似度计算和向量检索 |
| **图像理解 (Image Understand)** | 图像内容识别和理解，支持图文问答 |
| **联网搜索 (Web Search)** | 实时网络搜索，获取最新信息 |

#### 实现方式

**SDK 集成**:
```typescript
import { ChatClient, EmbeddingClient, SearchClient } from 'coze-coding-dev-sdk';

// 聊天客户端
const chatClient = new ChatClient({
  apiKey: process.env.DOUBAO_API_KEY,
  model: 'doubao-pro-32k',
});

// 嵌入客户端
const embeddingClient = new EmbeddingClient({
  apiKey: process.env.DOUBAO_API_KEY,
});

// 搜索客户端
const searchClient = new SearchClient({
  apiKey: process.env.DOUBAO_API_KEY,
});
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/ai/chat` | AI 聊天对话 |
| POST | `/api/ai/completion` | 文本补全 |
| POST | `/api/ai/embeddings` | 向量嵌入 |
| POST | `/api/ai/image-understand` | 图像理解 |
| POST | `/api/ai/search` | 联网搜索 |
| GET | `/api/ai` | 获取 AI 服务信息 |

---

## 8. 任务成果管理模块

### 📌 模块名称
**任务成果管理 (Task Deliverables Management)**

### 🎯 核心功能描述
任务成果管理模块用于存储和管理智能体执行任务产生的各类成果物。支持对话记录、代码文件、文档报告等多种类型的成果存储，提供版本管理和状态审核功能。

### 📐 设计说明

#### 设计目标
- 完整记录任务执行产生的各类成果
- 支持成果的版本迭代和状态管理
- 提供成果的分类存储和检索

#### 关键特性

| 特性 | 说明 |
|------|------|
| **多类型支持** | conversation(对话)、code(代码)、document(文档)、file(文件)、report(报告)、design(设计稿) |
| **版本管理** | 通过 `version` 字段实现成果的版本迭代 |
| **状态流转** | draft(草稿) → reviewing(审核中) → approved(已批准) / rejected(已拒绝) |
| **文件存储** | 支持 S3 存储大文件，记录文件路径和元数据 |
| **内容存储** | 文本类成果直接存储内容，便于检索 |

#### 实现方式

**数据模型**:
```typescript
// task_deliverables 表
{
  id: string;
  taskId: string;        // 关联的任务
  agentId: string;       // 创建者
  title: string;         // 成果标题
  type: string;          // 成果类型
  content: string;       // 文本内容
  filePath: string;      // 文件路径(S3)
  fileName: string;
  fileSize: number;
  fileType: string;      // 文件格式(js/ts/py/md/pdf)
  status: string;        // draft/reviewing/approved/rejected
  version: number;       // 版本号
  metadata: object;      // 扩展元数据
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/tasks/[id]/deliverables` | 获取任务成果列表 |
| POST | `/api/tasks/[id]/deliverables` | 创建任务成果 |
| POST | `/api/classify-deliverable` | 分类成果类型 |

---

## 9. 文档管理模块

### 📌 模块名称
**文档管理 (Document Management)**

### 🎯 核心功能描述
文档管理模块负责系统中各类文档的上传、解析、分类和存储。与知识库模块协同工作，为智能体提供专业知识资源。支持多格式文档处理和文档与智能体的智能匹配。

### 📐 设计说明

#### 设计目标
- 提供统一的文档上传和管理入口
- 支持多格式文档的自动解析
- 实现文档与智能体的智能匹配

#### 关键特性

| 特性 | 说明 |
|------|------|
| **多格式支持** | PDF、Word、Excel、TXT、Markdown、CSV、JSON |
| **自动解析** | 上传后自动解析文档内容，提取文本信息 |
| **分类管理** | 支持自定义文档分类，便于组织管理 |
| **匹配分析** | 分析文档内容与智能体能力的匹配度 |
| **状态追踪** | pending → parsing → analyzed → ready 完整流程 |

#### 实现方式

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/documents/upload` | 上传文档 |
| GET | `/api/knowledge-bases/[id]/documents` | 获取知识库文档 |
| DELETE | `/api/knowledge-bases/documents/[id]` | 删除文档 |

---

## 10. OpenClaw集成模块

### 📌 模块名称
**OpenClaw集成 (OpenClaw Integration)**

### 🎯 核心功能描述
OpenClaw集成模块实现系统与外部 OpenClaw 平台的对接。提供 Webhook 配置、任务触发、状态查询和通知回调等功能，支持将系统任务与外部自动化流程打通。

### 📐 设计说明

#### 设计目标
- 实现与 OpenClaw 平台的双向通信
- 支持任务的外部触发和状态同步
- 提供配置管理和诊断工具

#### 关键特性

| 特性 | 说明 |
|------|------|
| **Webhook 配置** | 配置 OpenClaw 平台的 Webhook URL，实现双向通知 |
| **API Key 认证** | 通过 API Key 确保通信安全 |
| **任务触发** | 支持从系统内部触发 OpenClaw 任务 |
| **状态查询** | 查询 OpenClaw 平台的任务执行状态 |
| **自动通知** | 任务开始、完成、错误时自动通知 OpenClaw |
| **诊断工具** | 提供配置检测和问题诊断功能 |

#### 实现方式

**数据模型**:
```typescript
// openclaw_configs 表
{
  id: string;
  webhookUrl: string;    // Webhook URL
  apiKey: string;        // API Key
  autoTrigger: boolean;  // 自动触发开关
  notifyOnStart: boolean;   // 任务开始通知
  notifyOnComplete: boolean; // 任务完成通知
  notifyOnError: boolean;   // 错误通知
  description: string;
}
```

**API 端点**:
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | `/api/openclaw/config` | 获取配置列表 |
| POST | `/api/openclaw/config` | 创建配置 |
| PUT | `/api/openclaw/config/[id]` | 更新配置 |
| POST | `/api/openclaw/test` | 测试连接 |
| POST | `/api/openclaw/trigger-task` | 触发任务 |
| GET | `/api/openclaw/task-status/[taskId]` | 查询状态 |
| POST | `/api/openclaw/diagnose` | 诊断配置 |

**前端页面**:
| 路径 | 功能 |
|------|------|
| `/openclaw-integration` | OpenClaw 配置管理页面 |
| `/openclaw-diagnose` | OpenClaw 诊断工具页面 |

---

## 11. OpenClaw主管助手模块

### 📌 模块名称
**OpenClaw主管助手 (OpenClaw Supervisor Assistant)**

### 🎯 核心功能描述
OpenClaw主管助手模块实现 OpenClaw 作为项目主管助手，通过自然语言对话接管项目的开发、维护和优化工作。支持代码生成、文件操作、命令执行、API调用和测试验证等完整的项目管理能力。

### 📐 设计说明

#### 设计目标
- 实现自然语言驱动的项目管理
- 支持代码生成、文件操作、命令执行等核心能力
- 提供可视化的操作面板和反馈机制

#### 关键特性

| 特性 | 说明 |
|------|------|
| **自然语言交互** | 通过对话方式理解用户意图，转换为具体操作指令 |
| **指令执行器** | 支持 8 种核心指令类型的执行 |
| **项目状态监控** | 实时展示智能体数量、任务数量、构建状态 |
| **操作历史** | 记录所有执行过的指令和结果 |
| **安全控制** | 文件操作限制在项目目录内，API Key 验证 |

#### 支持的指令类型

| 指令类型 | 说明 | 参数示例 |
|---------|------|---------|
| `READ_FILE` | 读取文件内容 | `{ path: "src/app/page.tsx", startLine: 1, endLine: 100 }` |
| `CREATE_FILE` | 创建或追加文件 | `{ path: "src/utils/helper.ts", content: "...", append: false }` |
| `EDIT_FILE` | 修改文件内容 | `{ path: "src/app/page.tsx", oldContent: "...", newContent: "...", limit: 1 }` |
| `DELETE_FILE` | 删除文件 | `{ path: "src/old-file.ts" }` |
| `EXECUTE` | 执行 Shell 命令 | `{ command: "pnpm install lodash", background: false }` |
| `API_CALL` | 调用项目 API | `{ method: "POST", endpoint: "/api/agents", body: {...} }` |
| `QUERY` | 查询项目数据 | `{ type: "agents", params: { department: "tech" } }` |
| `GLOB_FILE` | 查找文件 | `{ pattern: "**/*.tsx", basePath: "src" }` |

#### 实现方式

**指令执行 API**:
```typescript
// POST /api/openclaw/execute
{
  apiKey: string;
  commands: [
    {
      type: "READ_FILE",
      params: { path: "package.json" }
    },
    {
      type: "CREATE_FILE",
      params: { path: "src/test.ts", content: "console.log('hello');" }
    }
  ]
}

// 响应
{
  success: true;
  results: [
    {
      command: { type: "READ_FILE", params: {...} },
      success: true,
      data: "文件内容...",
      message: "已读取文件: package.json"
    }
  ];
  summary: {
    total: 2,
    success: 2,
    failed: 0
  }
}
```

**前端页面**:
| 路径 | 功能 |
|------|------|
| `/openclaw-supervisor` | OpenClaw 主管助手操作面板 |

**面板功能**:
- 项目状态卡片：显示智能体数、任务数、构建状态
- 快速操作按钮：代码生成、文件操作、命令执行、测试验证
- 对话区域：自然语言交互界面
- 指令说明：支持的指令类型和参数说明

---

## 附录：数据库表汇总

| 序号 | 表名 | 说明 | 记录数量级 |
|------|------|------|-----------|
| 1 | `agents` | 智能体表 | 中等 |
| 2 | `knowledge_bases` | 知识库表 | 少量 |
| 3 | `tasks` | 任务表 | 大量 |
| 4 | `conversations` | 对话记录表 | 大量 |
| 5 | `conversation_sessions` | 对话会话表 | 中等 |
| 6 | `conversation_boxes` | 对话盒子表 | 中等 |
| 7 | `conversation_box_agents` | 盒子智能体关联表 | 中等 |
| 8 | `conversation_box_messages` | 盒子消息表 | 大量 |
| 9 | `conversation_box_agent_responses` | 智能体响应表 | 大量 |
| 10 | `documents` | 文档表 | 中等 |
| 11 | `document_categories` | 文档分类表 | 少量 |
| 12 | `task_deliverables` | 任务成果表 | 中等 |
| 13 | `agent_api_configs` | API配置表 | 中等 |
| 14 | `api_execution_logs` | API执行日志表 | 大量 |
| 15 | `openclaw_configs` | OpenClaw配置表 | 少量 |

---

## 附录：技术架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                        前端层 (Next.js 16)                        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │智能体管理│ │任务管理 │ │知识库   │ │对话界面 │ │OpenClaw │   │
│  └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘ └────┬────┘   │
└───────┼──────────┼──────────┼──────────┼──────────┼─────────────┘
        │          │          │          │          │
        └──────────┴──────────┼──────────┴──────────┘
                              │
┌─────────────────────────────┼───────────────────────────────────┐
│                     API 层 (Next.js API Routes)                  │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ /api/agents    /api/tasks    /api/knowledge-bases        │   │
│  │ /api/chat      /api/ai/*     /api/openclaw/*             │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────┘
                              │
┌─────────────────────────────┼───────────────────────────────────┐
│                        业务逻辑层                                 │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│  │AgentManager│ │TaskManager │ │KnowledgeMgr│ │AgentCollab │   │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘   │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│  │ MessageBus │ │  Memory    │ │Coordinator │ │ToolRegistry│   │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘   │
└─────────────────────────────┬───────────────────────────────────┘
                              │
┌─────────────────────────────┼───────────────────────────────────┐
│                        数据层                                     │
│  ┌────────────────────┐  ┌────────────────────┐                │
│  │   PostgreSQL       │  │   S3 Storage       │                │
│  │  (Drizzle ORM)     │  │   (文件存储)        │                │
│  └────────────────────┘  └────────────────────┘                │
└─────────────────────────────┬───────────────────────────────────┘
                              │
┌─────────────────────────────┼───────────────────────────────────┐
│                      外部服务层                                   │
│  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│  │ 豆包大模型  │ │ 知识库服务  │ │ 联网搜索   │ │  OpenClaw  │   │
│  │ (coze-sdk) │ │(Knowledge) │ │ (Search)   │ │  (Webhook) │   │
│  └────────────┘ └────────────┘ └────────────┘ └────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

> **文档生成时间**: 2025-03-05  
> **项目版本**: 0.1.0
