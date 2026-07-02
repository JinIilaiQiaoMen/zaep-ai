# AI能力中台模型统一管理修复报告

> 修复日期：2026-07-02
> 修复目标：所有 AI 模型调用统一通过 AI 能力中台获取配置，消除直接读取环境变量的旁路

---

## 一、问题背景

### 1.1 问题描述

项目中所有使用 AI 模型的功能，必须通过 AI 能力中台的模型配置管理使用。但实际存在以下问题：

1. **`model-registry.ts` 不支持无 apiKey 的模型**：`getActiveLLMConfig()` 判断条件为 `if (model && model.apiKey)`，导致本地 Ollama 模型（authType=none，无需 apiKey）永远走不通中台，只能回退到环境变量
2. **6 个文件绕过中台直接读环境变量**：`getLLMConfigFromEnv()`、`/api/chat`、`/api/proxy/llm`、`/api/skills`、`auto-skill-executor.ts`、`skill-engine.ts`
3. **AI能力中台无 Ollama 模型**：`data/ai-models.json` 中只有 DeepSeek（active 但无 apiKey）和 GPT-4o（standby），没有本地 Ollama 模型
4. **`LLMConfig.authType` 类型不完整**：只支持 `bearer_token | api_key`，不支持 `none`（无认证）

### 1.2 影响范围

- 智能体控制台对话
- AI 背调报告生成
- 技能执行引擎
- LLM 代理接口
- 邮件分析、任务分析等所有 AI 功能

---

## 二、修复内容

### 2.1 核心文件修改

#### 1. `src/lib/model-registry.ts` — 模型注册中心

**修改点**：`getActiveLLMConfig()` 支持 `authType=none`

**修改前**：
```typescript
export function getActiveLLMConfig(): LLMConfig {
  const model = getActiveModel();
  if (model && model.apiKey) {  // ← 本地 Ollama 无 apiKey，永远 false
    return modelToLLMConfig(model);
  }
  // 回退到环境变量
  return { ... };
}
```

**修改后**：
```typescript
export function getActiveLLMConfig(): LLMConfig {
  const model = getActiveModel();
  // 活跃模型有效条件：status=active 且（有 apiKey 或 authType=none）
  if (model && model.status === 'active') {
    const isNoAuth = model.authType === 'none' || !model.authType;
    if (model.apiKey || isNoAuth) {
      return modelToLLMConfig(model);
    }
  }
  // 回退到环境变量
  return { ... };
}
```

**同步修改**：`hasAvailableModel()` 同样支持 `authType=none`；`modelToLLMConfig()` 的 `authType` 类型扩展

---

#### 2. `src/lib/llm-client.ts` — 统一 LLM 客户端

**修改点 A**：`LLMConfig` 接口扩展

```typescript
// 修改前
authType?: "bearer_token" | "api_key";

// 修改后
authType?: "bearer_token" | "api_key" | "none";
```

**修改点 B**：`getLLMConfigFromEnv()` 改为优先走中台

```typescript
// 修改前：直接读环境变量
export function getLLMConfigFromEnv(): LLMConfig {
  return {
    endpoint: process.env.LLM_API_URL || "http://localhost:11434",
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || "qwen2.5:7b",
    authType: "bearer_token",
  };
}

// 修改后：优先从 AI 能力中台获取
export function getLLMConfigFromEnv(): LLMConfig {
  try {
    const { getActiveLLMConfig } = require('./model-registry');
    const registryConfig = getActiveLLMConfig();
    if (registryConfig) return registryConfig;
  } catch { /* 中台不可用时回退 */ }

  return {
    endpoint: process.env.LLM_API_URL || "http://localhost:11434",
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL || "qwen2.5:7b",
    authType: "none",
  };
}
```

**修改点 C**：`createLLMClient()` 支持无 apiKey 模型

```typescript
// 修改前：判断 registryConfig.apiKey || endpoint.includes('localhost:11434')
// 修改后：判断 registryConfig 是否存在（中台有活跃模型就使用）
```

---

#### 3. `src/lib/coze-compat.ts` — Coze SDK 兼容层

**修改点**：`CozeLLMClient` 构造函数默认 `authType` 从 `bearer_token` 改为 `none`

```typescript
// 修改前
authType: "bearer_token" as const,

// 修改后
authType: "none" as const,
```

---

### 2.2 绕过中台的文件修复

#### 4. `src/app/api/chat/route.ts` — 智能体对话

**修改前**：
```typescript
import { LLMClient, getLLMConfigFromEnv } from "@/lib/llm-client";
const llmConfig = getLLMConfigFromEnv();
const llmClient = new LLMClient(llmConfig);
```

**修改后**：
```typescript
import { LLMClient, createLLMClient } from "@/lib/llm-client";
const llmClient = createLLMClient();  // 通过 AI 能力中台获取配置
```

---

#### 5. `src/app/api/proxy/llm/route.ts` — LLM 代理

**修改前**：
```typescript
import { getLLMConfigFromEnv } from "@/lib/llm-client";
const config = getLLMConfigFromEnv();  // 出现 2 处
```

**修改后**：
```typescript
import { getActiveLLMConfig } from "@/lib/model-registry";
const config = getActiveLLMConfig();  // 通过 AI 能力中台获取
```

---

#### 6. `src/app/api/skills/route.ts` — 技能执行

**修改前**：
```typescript
const context: SkillContext = {
  ...
  llmEndpoint: llmEndpoint || process.env.LLM_API_URL,
  llmApiKey: llmApiKey || process.env.LLM_API_KEY,
  llmModel: llmModel || process.env.LLM_MODEL,
};
```

**修改后**：
```typescript
const { getActiveLLMConfig } = await import("@/lib/model-registry");
const activeConfig = getActiveLLMConfig();

const context: SkillContext = {
  ...
  llmEndpoint: llmEndpoint || activeConfig.endpoint,
  llmApiKey: llmApiKey || activeConfig.apiKey,
  llmModel: llmModel || activeConfig.model,
};
```

---

#### 7. `src/lib/ai/auto-skill-executor.ts` — 自动技能执行器

**修改前**：
```typescript
const enrichedContext: SkillContext = {
  ...context,
  llmEndpoint: context.llmEndpoint || process.env.LLM_API_URL,
  llmApiKey: context.llmApiKey || process.env.LLM_API_KEY,
  llmModel: context.llmModel || process.env.LLM_MODEL,
};
```

**修改后**：
```typescript
// 优先从 AI 能力中台获取配置
if (!fallbackEndpoint || !fallbackModel) {
  try {
    const { getActiveLLMConfig } = require('../model-registry');
    const activeConfig = getActiveLLMConfig();
    fallbackEndpoint = fallbackEndpoint || activeConfig.endpoint;
    fallbackApiKey = fallbackApiKey || activeConfig.apiKey;
    fallbackModel = fallbackModel || activeConfig.model;
  } catch {
    fallbackEndpoint = fallbackEndpoint || process.env.LLM_API_URL;
    fallbackApiKey = fallbackApiKey || process.env.LLM_API_KEY;
    fallbackModel = fallbackModel || process.env.LLM_MODEL;
  }
}
```

---

#### 8. `src/lib/skills/skill-engine.ts` — 技能引擎

**修改前**：
```typescript
if (context.llmEndpoint && context.llmApiKey && context.llmModel) {
  // 需要 apiKey 才能执行
}

if (!isOllama) {
  headers["Authorization"] = `Bearer ${context.llmApiKey}`;
}
```

**修改后**：
```typescript
if (context.llmEndpoint && context.llmModel) {
  // Ollama 等本地模型无需 apiKey 也能执行
}

// Ollama 等本地模型无需认证；其他模型需要 apiKey
if (!isOllama && context.llmApiKey) {
  headers["Authorization"] = `Bearer ${context.llmApiKey}`;
}
```

---

### 2.3 AI能力中台模型配置更新

#### 9. `data/ai-models.json` — 模型数据

**变更内容**：
- 新增 `Qwen 2.5 3B (Ollama)` 模型，status=active，authType=none
- `DeepSeek V4 Pro` 从 active 改为 standby
- `GPT-4o` 保持 standby

**新增模型配置**：
```json
{
  "id": "model-ollama-qwen2.5-3b",
  "name": "Qwen 2.5 3B (Ollama)",
  "provider": "ollama",
  "providerName": "Ollama",
  "type": "chat",
  "modelName": "qwen2.5:3b",
  "speed": "fast",
  "costPer1kInput": 0,
  "costPer1kOutput": 0,
  "maxTokens": 4096,
  "contextWindow": 32768,
  "status": "active",
  "capabilities": {
    "chat": true, "streaming": true, "functionCalling": true,
    "vision": false, "codeGeneration": true,
    "longContext": false, "reasoning": true, "jsonMode": true
  },
  "endpoint": "http://localhost:11434",
  "authType": "none",
  "authHeader": "",
  "apiKey": "",
  "templateId": "ollama-qwen2.5-3b"
}
```

---

## 三、配置获取优先级（修复后）

```
任何 AI 功能调用
      │
      ▼
┌─ 第1层：AI能力中台活跃模型       ──→ ✅ 优先使用
│         (data/ai-models.json)
│         条件：status=active 且
│         (有 apiKey 或 authType=none)
│
├─ 第2层：环境变量回退             ──→ 仅中台不可用时
│         (.env.local)
│         LLM_API_URL / LLM_MODEL / LLM_API_KEY
│
└─ 第3层：硬编码默认值             ──→ 仅以上都不可用时
          http://localhost:11434 / qwen2.5:7b
```

---

## 四、验证结果

| 验证项 | 结果 |
|--------|------|
| AI能力中台活跃模型 | ✅ Ollama Qwen 2.5 3B (active) |
| `hasAvailableModel` | ✅ true（修复前为 false） |
| `/api/ai-hub/active-model` | ✅ 返回 Ollama 模型信息 |
| `/api/ai-hub/models` | ✅ 3 个模型（1 active + 2 standby） |
| 服务器编译 | ✅ 无错误 |
| `/api/chat` 路由 | ✅ 编译通过，使用 `createLLMClient()` |
| `/api/proxy/llm` 路由 | ✅ 使用 `getActiveLLMConfig()` |

---

## 五、已通过中台的调用点（27+ 个 API 路由）

以下路由均通过 `new Config()` → `getActiveLLMConfig()` 链路走中台：

- `src/app/api/agent/chat/route.ts`（显式 `getActiveLLMConfig`）
- `src/app/api/agent/chat-with-tools/route.ts`
- `src/app/api/ai/chat/route.ts`
- `src/app/api/ai/completion/route.ts`
- `src/app/api/ai/search/route.ts`
- `src/app/api/due-diligence/route.ts`
- `src/app/api/classify-deliverable/route.ts`
- `src/app/api/marketing/supply-chain/route.ts`
- `src/app/api/marketing/cross-border/route.ts`
- `src/app/api/data-sources/analyze/route.ts`
- `src/app/api/crawler/agent/route.ts`
- `src/app/api/conversation-boxes/[id]/chat/route.ts`
- `src/app/api/generate-task-description/route.ts`
- `src/app/api/emails/generate-replies/route.ts`
- `src/app/api/emails/analyze-intent/route.ts`
- `src/app/api/knowledge-bases/analyze-match/route.ts`
- `src/app/api/trade/analysis/route.ts`
- `src/app/api/publish/generate/route.ts`
- `src/app/api/tasks/analyze/route.ts`
- `src/app/api/tasks/[id]/auto-execute/route.ts`
- `src/app/api/tasks/[id]/auto-execute-stream/route.ts`
- `src/app/api/tasks/[id]/generate-agents/route.ts`
- `src/app/api/web-search/route.ts`
- 以及修复后通过 `createLLMClient()` / `getActiveLLMConfig()` 的路由

---

## 六、注意事项

1. **切换模型**：在 AI能力中台页面将模型设为 active 后，所有 AI 功能自动切换（无需改代码）
2. **本地模型无需 apiKey**：Ollama 等本地模型 `authType=none`，无需配置 apiKey
3. **外部 API 模型需 apiKey**：DeepSeek、OpenAI 等 `authType=bearer_token`，需要在 AI能力中台配置 apiKey
4. **环境变量仅作回退**：`.env.local` 中的 LLM 配置仅在中台不可用时使用
