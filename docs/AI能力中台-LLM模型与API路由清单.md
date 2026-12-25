# AI能力中台 — LLM 模型与 API 路由清单

> 更新日期：2026-07-03
> 说明：本文档整理项目中所有 LLM 模型配置及使用 AI 模型的 API 路由地址

---

## 一、AI能力中台模型配置

### 1.1 模型列表

| 模型名称 | 提供方 | 状态 | API Key | 端点 | 认证方式 | 备注 |
|----------|--------|------|---------|------|----------|------|
| **Qwen 2.5 3B (Ollama)** | Ollama | ✅ active | 无需 | `http://localhost:11434` | none | 本地模型，默认使用 |
| DeepSeek V4 Pro | DeepSeek | ⏸ standby | 已配置 | `https://api.deepseek.com/v1/chat/completions` | bearer_token | 账户余额不足(402) |
| GPT-4o | OpenAI | ⏸ standby | 未配置 | `https://api.openai.com/v1` | bearer_token | — |

### 1.2 模型详细配置

#### Qwen 2.5 3B (Ollama)
- **模型 ID**: `model-ollama-qwen2.5-3b`
- **模型名称**: `qwen2.5:3b`
- **最大 Token**: 4096
- **上下文窗口**: 32768
- **成本**: 输入 0 元/1k，输出 0 元/1k
- **能力**: 对话、流式、函数调用、代码生成、推理、JSON 模式
- **速度**: fast

#### DeepSeek V4 Pro
- **模型 ID**: `model-deepseek-v4-pro`
- **模型名称**: `deepseek-chat`
- **最大 Token**: 8192
- **上下文窗口**: 128000
- **成本**: 输入 0.001 元/1k，输出 0.002 元/1k
- **能力**: 对话、流式、函数调用、代码生成、长上下文、推理、JSON 模式
- **速度**: fast
- **状态**: 账户余额不足（402 Payment Required）

#### GPT-4o
- **模型 ID**: `model-1781723464228`
- **模型名称**: `GPT-4o`
- **最大 Token**: 32000
- **上下文窗口**: 8192
- **成本**: 输入 0.01 元/1k，输出 0.01 元/1k
- **能力**: 对话、流式、函数调用、视觉、代码生成、长上下文、推理、JSON 模式
- **速度**: medium

### 1.3 配置获取优先级

```
1️⃣ AI能力中台活跃模型（data/ai-models.json，status=active）
2️⃣ 环境变量（.env.local 中的 LLM_API_URL / LLM_MODEL / LLM_API_KEY）
3️⃣ 硬编码默认值（http://localhost:11434 / qwen2.5:7b）
```

### 1.4 模型切换方式

在 **AI能力中台 → 模型管理** 页面，将目标模型设为 **active**，所有 AI 功能自动切换。

---

## 二、LLM 调用核心模块

### 2.1 核心文件

| 文件路径 | 作用 |
|----------|------|
| `src/lib/model-registry.ts` | 模型注册中心，统一获取活跃模型配置 |
| `src/lib/ai-model-store.ts` | 模型数据存储（读写 data/ai-models.json） |
| `src/lib/llm-client.ts` | 原生 LLM 客户端（Ollama / OpenAI 兼容） |
| `src/lib/coze-compat.ts` | Coze SDK 兼容层（Config / LLMClient / SearchClient / KnowledgeClient） |
| `src/lib/skills/skill-engine.ts` | 技能引擎中的 LLM 调用 |
| `src/lib/ai/auto-skill-executor.ts` | 自动技能执行器 |
| `src/lib/agent-tools/react-agent.ts` | React Agent 工具 |
| `src/lib/agent-tools/index.ts` | Agent 工具入口 |

### 2.2 推荐调用方式

```typescript
// 方式1：通过 createLLMClient（推荐）
import { createLLMClient } from "@/lib/llm-client";
const client = createLLMClient();

// 方式2：通过 model-registry 获取配置
import { getActiveLLMConfig } from "@/lib/model-registry";
const config = getActiveLLMConfig();

// 方式3：通过 Config 类（兼容 Coze SDK）
import { Config, LLMClient } from "@/lib/coze-compat";
const config = new Config();
const client = new LLMClient(config);
```

### 2.3 核心函数说明

#### model-registry.ts
- `getActiveLLMConfig()`: 获取当前生效的 LLM 配置（优先中台，回退环境变量）
- `getActiveModelInfo()`: 获取当前生效的模型完整元数据
- `getLLMConfigById(modelId)`: 根据 ID 获取指定模型配置
- `listAvailableModels()`: 获取所有可用模型列表
- `hasAvailableModel()`: 检查是否有可用的 AI 模型
- `modelToLLMConfig(model)`: 将 AIModel 转换为 LLMConfig

#### llm-client.ts
- `LLMClient`: 统一 LLM 客户端类
  - `chat(messages)`: 非流式对话
  - `chatStream(messages)`: 流式对话（AsyncGenerator）
- `createLLMClient()`: 创建 LLM 客户端（优先从中台获取配置）
- `getLLMConfigFromEnv()`: 从环境变量获取配置（内部优先走中台）

---

## 三、使用 LLM 的 API 路由清单（31 个）

### 3.1 AI 能力中台核心路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/ai/chat` | POST | AI 对话（中台统一入口） | `new Config() + new LLMClient()` |
| `/api/ai/completion` | POST | 文本补全 | `new Config() + new LLMClient()` |
| `/api/ai/search` | POST | AI 搜索 | `new Config()` → SearchClient |
| `/api/ai-hub/active-model` | GET/PUT | 活跃模型管理 | `getActiveModelInfo()` |
| `/api/ai-hub/models` | GET/POST/PUT/DELETE | 模型 CRUD | `aiModelStore` |
| `/api/ai-hub/cost` | GET | 成本统计 | `aiUsageLogger` |
| `/api/ai-hub/usage` | GET | 用量统计 | `aiUsageLogger` |
| `/api/ai-hub/routing` | GET/PUT | 路由配置 | — |

### 3.2 智能体 / Agent 路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/agent/chat` | POST | Agent 对话（流式） | `getActiveLLMConfig()` + 直接 fetch |
| `/api/agent/chat-with-tools` | POST | Agent 工具调用对话 | `new Config() + new LLMClient()` |
| `/api/agents/[id]/learn` | POST | Agent 学习能力 | `new Config()` |
| `/api/agents/[id]/execute-apis` | POST | 执行外部 API | 无 LLM 直接调用 |
| `/api/agents/generate` | POST | 生成 Agent | 无 LLM 直接调用 |
| `/api/chat` | POST | 通用对话接口 | `createLLMClient()` |
| `/api/proxy/llm` | POST/GET | LLM 代理转发 | `getActiveLLMConfig()` |

### 3.3 任务 / 工作流路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/tasks/analyze` | POST | 任务分析 | `new Config() + new LLMClient()` |
| `/api/tasks/[id]/auto-execute` | POST | 任务自动执行 | `new Config() + new LLMClient()` |
| `/api/tasks/[id]/auto-execute-stream` | POST | 任务流式执行 | `new Config() + new LLMClient()` |
| `/api/tasks/[id]/generate-agents` | POST | 生成任务 Agent | `new Config() + new LLMClient()` |
| `/api/generate-task-description` | POST | 生成任务描述 | `new Config() + new LLMClient()` |
| `/api/workflows/[id]/execute` | POST | 工作流执行 | 间接调用 `/api/ai/chat` |

### 3.4 业务功能路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/due-diligence` | POST | AI 企业背调 | `new Config() + new LLMClient()` |
| `/api/trade/analysis` | POST | 外贸数据分析 | `new Config() + new LLMClient()` |
| `/api/marketing/cross-border` | POST | 跨境营销分析 | `new Config() + new LLMClient()` |
| `/api/marketing/cross-border/video` | POST | 视频生成上下文 | `new Config()` |
| `/api/marketing/supply-chain` | POST | 供应链分析 | `new Config() + new LLMClient()` |
| `/api/classify-deliverable` | POST | 交付物分类 | `new Config() + new LLMClient()` |
| `/api/data-sources/analyze` | POST | 数据源分析 | `new Config() + new LLMClient()` |
| `/api/crawler/agent` | POST | 爬虫 Agent | `new Config() + new LLMClient()` |
| `/api/web-search` | POST | 网络搜索 | `new Config()` → SearchClient |
| `/api/skills` | POST | 技能执行 | `getActiveLLMConfig()` |
| `/api/publish/generate` | POST | 发布内容生成 | `new Config() + new LLMClient()` |

### 3.5 邮件 / 沟通路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/emails/generate-replies` | POST | 生成邮件回复 | `new Config() + new LLMClient()` |
| `/api/emails/analyze-intent` | POST | 邮件意图分析 | `new Config() + new LLMClient()` |
| `/api/conversation-boxes/[id]/chat` | POST | 对话盒聊天 | `new Config() + new LLMClient()` |
| `/api/conversation-boxes/[id]/agents` | POST | 对话盒 Agent | 无 LLM 直接调用 |

### 3.6 知识库 / Embedding 路由

| 路由路径 | 方法 | 功能 | 调用方式 |
|----------|------|------|----------|
| `/api/knowledge` | POST | 知识库向量查询 | 直接读 `EMBEDDING_API_URL` |
| `/api/knowledge/upload` | POST | 上传文件向量化 | 直接读 `EMBEDDING_API_URL` |
| `/api/knowledge/upload/stream` | POST | 流式上传向量化 | 直接读 `EMBEDDING_API_URL` |
| `/api/knowledge/documents/[id]/vectorized` | POST | 文档向量化 | `new Config()` → KnowledgeClient |
| `/api/knowledge-bases/add-document` | POST | 添加文档 | `new Config()` → KnowledgeClient |
| `/api/knowledge-bases/upload-file` | POST | 上传文件 | `new Config()` → KnowledgeClient |
| `/api/knowledge-bases/analyze-match` | POST | 分析匹配 | `new Config() + new LLMClient()` |

> ⚠️ **注意**：知识库 embedding 相关路由（前 3 个）当前直接读环境变量 `EMBEDDING_API_URL`，尚未统一走 AI能力中台。

---

## 四、Embedding 模型配置

### 4.1 当前配置

| 配置项 | 值 | 来源 |
|--------|-----|------|
| Embedding 提供方 | Ollama（默认） | `src/lib/zaep-core.ts` |
| Embedding API URL | `http://localhost:11434` | 环境变量 `EMBEDDING_API_URL` |
| Embedding 模型 | nomic-embed-text（默认） | — |

### 4.2 相关文件

| 文件路径 | 作用 |
|----------|------|
| `src/lib/rag/embedding-client.ts` | Embedding 客户端（OpenAI / Ollama / Coze / Custom） |
| `src/lib/zaep-core.ts` | 核心配置（embeddingProvider 默认 ollama） |

---

## 五、AI 能力中台前端页面

| 页面路径 | 功能 |
|----------|------|
| `/ai-hub/models` | 模型管理（列表、新增、编辑、删除、设置活跃） |
| `/ai-hub/cost` | 成本统计 |
| `/ai-hub/usage` | 用量统计 |
| `/ai-hub/routing` | 路由配置 |

---

## 六、配置文件位置

| 文件 | 作用 |
|------|------|
| `data/ai-models.json` | AI能力中台模型数据（持久化存储） |
| `.env.local` | 环境变量（兜底配置） |
| `src/lib/model-templates.ts` | 模型模板（新建模型时的预设） |

---

## 七、环境变量说明（兜底用）

| 变量名 | 默认值 | 说明 |
|--------|--------|------|
| `LLM_API_URL` | `http://localhost:11434` | LLM API 地址 |
| `LLM_MODEL` | `qwen2.5:7b` | 默认模型名 |
| `LLM_API_KEY` | 空 | API Key |
| `LLM_AUTH_TYPE` | `none` | 认证方式 |
| `EMBEDDING_API_URL` | `http://localhost:11434` | Embedding API 地址 |
| `DATABASE_PATH` | `data/zaep.db` | 数据库路径 |

> ℹ️ **说明**：环境变量仅在 AI能力中台不可用时作为兜底。正常情况下优先使用中台的活跃模型配置。

---

## 八、企业数据核验模块（背调防幻觉）

### 8.1 核心文件

| 文件路径 | 作用 |
|----------|------|
| `src/lib/enterprise-data/types.ts` | 类型定义（DataSource、VerifiedDataField、EnterpriseBaseInfo 等） |
| `src/lib/enterprise-data/index.ts` | 企业数据服务入口（EnterpriseDataService） |
| `src/lib/enterprise-data/validator.ts` | 数据验证与合并工具（mergeEnterpriseData、calculateVerificationStatus） |
| `src/lib/enterprise-data/adapters/base.ts` | 数据源适配器基类（BaseAdapter） |
| `src/lib/enterprise-data/adapters/amap.ts` | 高德地图适配器 |
| `src/lib/enterprise-data/adapters/aiqicha.ts` | 爱企查适配器 |

### 8.2 数据源适配器

| 适配器 | 数据源 | 状态 | 功能 |
|--------|--------|------|------|
| AmapAdapter | 高德地图 | ✅ 可用 | POI 搜索、地址、电话、区域 |
| AiqichaAdapter | 爱企查 | ⚠️ 需配置 API | 企业工商信息、信用代码、法人等 |

### 8.3 核验状态定义

| 状态 | 说明 |
|------|------|
| `full` | 80% 以上核心字段已核验通过 |
| `partial` | 50% 以上核心字段有数据 |
| `none` | 无核验数据 |

---

## 九、统计汇总

| 分类 | 数量 |
|------|------|
| AI能力中台模型总数 | 3 个（1 active + 2 standby） |
| 使用 LLM 的 API 路由 | 31 个 |
| 核心 LLM 模块 | 8 个 |
| AI 能力中台页面 | 4 个 |
| 已统一走中台 | ✅ 全部 LLM 路由 |
| 待统一（embedding） | ⚠️ 3 个知识库 embedding 路由 |
| 企业数据源适配器 | 2 个（高德地图 + 爱企查） |

---

## 十、DeepSeek API Key 验证结果

- **API Key**: `sk-504c5b0661e24d2b9a611dc30cc882e8`
- **配置状态**: ✅ 已配置到 AI 能力中台
- **可用状态**: ❌ 账户余额不足（402 Payment Required）
- **说明**: Key 格式正确，但账户余额不足，无法正常调用。充值后可在 AI 能力中台将其设为 active 使用。
