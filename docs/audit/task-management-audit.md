# 任务管理模块代码审计报告

> 文档路径：`docs/audit/task-management-audit.md`
> 审计范围：Next.js 项目任务管理模块、AgentCollab 智能体框架、Skill 技能子系统、MCP 集成现状
> 审计目标：识别真实执行链路、Mock/占位代码、模块连通性缺陷，区分「真实运行」「半真实」「纯模拟」任务，核查 MCP / Skill 调用情况
> 审计时间：2026-09-29

## 1. 核心结论摘要

1. **不存在任何同时使用 MCP + Skill 并真实运行的任务（数量 = 0）**
   - MCP：项目**未做任何运行时集成**，仓库无 MCP 客户端代码、无相关依赖；代码内出现的 MCP 仅为静态岗位文案文本。
   - Skill（技能引擎）：引擎本身可正常发起 LLM 请求，但**仅在对话接口 `/api/agent/chat` 和独立技能接口 `/api/skills` 生效**；**所有 `/api/tasks/*` 任务链路完全没有引入、调用 Skill 子系统**。
2. 任务管理内仅一条完整真实执行链路：`POST /api/tasks/[id]/auto-execute`，具备 LLM + 网页搜索 + 知识库写入 + 交付物落库能力。
3. AgentCollab 框架的 ToolRegistry 工具全部是空壳占位：仅把工具描述写入提示词，不会执行真实工具调用。
4. 前端存在功能断层：任务「暂停」按钮对应的后端接口缺失，点击无任何效果。
5. 任务列表存在真假数据混淆风险：数据库读取失败时自动返回 `mockTasks` 假任务。

## 2. 任务管理接口真实性清单

| 接口路径 | 真实性等级 | 能力说明 | 是否调用Skill | 是否调用MCP |
|---|---|---|---|---|
| `POST /api/tasks/[id]/auto-execute` | ✅ 完全真实 | LLM 流式调用 + Bing网页爬虫搜索 + 知识库入库 + 交付物记录落库 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/analyze` | ✅ 完全真实 | LLM 任务拆解，生成子任务 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/generate-agents` | ✅ 完全真实 | LLM 生成智能体配置，写入数据库 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/auto-execute-stream` | ⚠️ 半真实 | AgentCollab 框架调用 LLM；ToolRegistry 注册工具全部为空壳，不会执行工具动作 | ❌ 未调用 | ❌ 未调用 |
| `GET /api/tasks` | ⚠️ 混合 | 正常场景读取数据库；数据库异常自动降级返回 `mockTasks` 假任务 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/assign` | ⚠️ 仅状态变更 | 仅更新数据库任务分配状态，无LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/start` | ⚠️ 仅状态变更 | 仅更新数据库任务状态为进行中，无LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/complete` | ⚠️ 仅状态变更 | 仅更新数据库任务状态为已完成，无LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/pause` | ❌ 接口缺失 | 前端UI存在暂停按钮，但后端无对应路由，点击静默无响应 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/collaboration` | ❌ 纯Mock模拟 | setTimeout延时直接标记任务完成，无LLM、无工具执行 | ❌ 未调用 | ❌ 未调用 |
| `GET /api/dashboard/tasks` | ⚠️ 文件读取 | 读取本地静态JSON文件，非数据库实时任务执行记录 | ❌ 未调用 | ❌ 未调用 |

## 3. 子系统现状审计

### 3.1 Skill 技能子系统

**文件位置**

- `src/lib/skills/skill-engine.ts`：核心执行引擎
- `src/lib/skills/skill-manager.ts`：内存状态管理
- `src/lib/skills/skill-tool-adapter.ts`：技能转工具适配器
- `src/lib/skills/skill-discovery.ts`：自定义技能文件扫描解析器
- `src/lib/ai/auto-skill-executor.ts`：对话意图自动调用技能

**功能现状**

1. `skill-engine.ts`：`executeSkill()` 可发起真实 HTTP 请求调用 Ollama / 远程 LLM；LLM 配置缺失或请求失败时，降级返回硬编码静态占位文本。内置 10 套技能提示词：`ideation、ceo-review、eng-review、review、debug、test、security、deploy、benchmark、architect`。
2. `skill-discovery.ts`：SKILL.md 文件解析代码已实现，但目录扫描方法 `discover()` 为占位实现，无法自动加载自定义技能文件；`discoverFromContent()` 可单独解析文本形式技能定义。
3. 调用入口：仅 `/api/skills`、`/api/agent/chat`（对话页面）；**任务管理所有链路完全不接入 Skill**。

**缺陷**

- 任务执行链路与 Skill 子系统解耦，AgentCollab 无法调用内置技能；
- 降级占位输出无特殊标记，难以区分真实LLM返回与静态假文本；
- 缺少请求超时、中断、结构化日志。

### 3.2 MCP 协议集成现状

**结论：无任何运行时代码集成，仅存在静态文案提及**

1. 包依赖：根目录与 `apps/web/package.json` 均不存在 `@modelcontextprotocol` 相关依赖；
2. 源码检索：不存在 `StdioClientTransport` / `SSEClientTransport` / `callTool` / `listTools` 等MCP客户端核心代码；
3. 命中文本位置：
   - `apps/web/src/lib/agent/ai-agent-positions.ts`：AI岗位描述文案；
   - `任晨光_简历数据_2026-07-15_终版.json`：简历静态数据；
   - `data/metrics.json`：指标ID内包含MCP字符串，仅命名。

> 说明：MCP 仅停留在产品设计文案阶段，未落地开发。

### 3.3 AgentCollab 智能体框架 & ToolRegistry

**文件位置**：`src/lib/agent-collab/`

- `Coordinator.ts`：调度器，仅绑定工具描述到Agent，**全程不调用 `toolRegistry.call()`**
- `BaseAgent.ts`：基础智能体，仅将工具描述写入LLM提示词
- `ToolRegistry.ts`：工具注册中心

**工具列表（全部为空壳占位）**

1. `web_search`：返回空数组
2. `code_execute`：返回空内容
3. `file_read`：返回空字符串
4. `file_write`：仅返回成功标识，无真实文件写入
5. `knowledge_search`：返回空数组

> 重要区分：`auto-execute` 链路内的Bing搜索、知识库写入，是独立实现的工具逻辑，**不属于 AgentCollab 的 ToolRegistry**。

## 4. 关键业务逻辑说明

1. **真实搜索能力**：`/api/web-search` 直接抓取 `cn.bing.com` HTML页面并解析搜索结果，属于真实外部网络调用。
2. **知识库存储**：`/api/knowledge-bases/add-document` 通过Drizzle ORM写入数据库，文档持久化保存。
3. **任务持久化**：`taskManager.ts` 使用Drizzle ORM，任务、交付物写入SQL数据库；`openclawTaskManager` 为内存Map存储，未接入真实数据库。
4. **前端兜底逻辑**：任务列表请求失败时，页面自动渲染 `mockTasks` 假任务，容易造成「任务存在但数据库无记录」的混淆。

## 5. 缺陷清单 & 迭代优先级

### P0（阻塞级，优先修复）

> 影响功能可用性，必须优先处理

1. 新增后端接口：`POST /api/tasks/[id]/pause`，增加任务运行状态标记，支持中断 `auto-execute` / `auto-execute-stream` 执行流程；
2. 补齐 AgentCollab ToolRegistry 工具实现：复用 `auto-execute` 已验证的搜索、知识库逻辑，在 Coordinator 增加 `toolRegistry.call()` 执行分支，让流式任务可以真实调用工具。

### P1（严重缺陷，次优先）

> 消除真假数据混淆、提升可观测性

1. 删除任务列表 `mockTasks` 降级兜底；数据库读取失败直接返回标准错误，不再返回假任务；
2. 给 skill-engine 的 fallback 静态回复增加特殊标记，便于日志区分真实LLM输出和占位文本。

### P2（功能增强，中期迭代）

1. 实现 `skill-discovery.ts` 的 `discover()` 目录扫描，支持自动加载外部 SKILL.md 自定义技能；
2. 为 skill-engine 增加 `AbortController` 中断、超时控制、结构化日志输出。

### P3（长期可选，按需规划）

1. MCP 客户端封装开发，作为 ToolRegistry 的外部工具源，接入 AgentCollab 调度层，实现MCP服务调用。

## 6. 验证测试用例

> 用于回归验证修复效果

1. ✅ `auto-execute` 任务：执行后查看后端日志，确认LLM请求、Bing搜索请求、知识库文档、交付物记录成功入库；
2. ✅ `auto-execute-stream` 流式任务：LLM输出工具调用指令，后端执行搜索并将结果回传给Agent继续对话；
3. ✅ 任务暂停：任务运行中点击暂停，任务状态变更为 `paused`，终止LLM与工具调用；
4. ✅ Skill面板调用：配置正确LLM端点返回真实LLM结果；清空LLM配置返回带标识的fallback文本；
5. ✅ 任务列表异常：数据库不可用时，前端展示报错，不再渲染mock假任务。

## 7. 附录：审计检索范围

- 检索目录：`apps/web/src`
- 排除目录：`node_modules`、`_old_node_modules`、`.next`、构建产物
- 检索关键词：`MCP`、`skill-engine`、`executeSkill`、`toolRegistry.call`、`mockTasks`

---

## 附录 A：关键证据索引（复核补充）

> 本节为落盘时补充的关键代码定位，便于复核与后续修复定位。

| 结论 | 证据位置 |
|---|---|
| `auto-execute` 真实 LLM 调用 | `src/app/api/tasks/[id]/auto-execute/route.ts:115` / `:161` / `:257` |
| `auto-execute` 真实联网搜索 | 同上 `:182` `searchClient.webSearch(...)` |
| `auto-execute` 知识库写入 | 同上 `:195` `knowledgeClient.addDocuments(...)` |
| `auto-execute` 交付物落库 | 同上 `:273` `taskDeliverableManager.createTaskDeliverable(...)` |
| 搜索为真实 Bing 抓取 | `src/app/api/web-search/route.ts:17-29` |
| `ToolRegistry` 五个工具空壳 | `src/lib/agent-collab/ToolRegistry.ts:111-117 / :138-143 / :159-164 / :184-189 / :215-221` |
| Coordinator 只绑定不调用工具 | `src/lib/agent-collab/Coordinator.ts:44` |
| Agent 仅在提示词中"提及"工具 | `src/lib/agent-collab/BaseAgent.ts:186-197` |
| 前端暂停按钮指向缺失接口 | `src/app/agent-console/tasks/page.tsx:635`（`api/tasks/` 下无 `pause` 路由） |
| 任务列表 mock 兜底 | `src/app/agent-console/tasks/page.tsx:172`（定义）、`:427`（降级使用） |
| `collaboration` 为 setTimeout 假执行 | `src/app/api/collaboration/route.ts:273-276` |
| 任务真实持久化（Drizzle） | `src/storage/database/taskManager.ts:19` |
| `openclawTaskManager` 内存 Map | `src/storage/database/openclawTaskManager.ts:28` |
| Skill 引擎真实调用入口 | `src/app/api/skills/route.ts:121-135`、`src/app/api/agent/chat/route.ts:2429` |
| 对话页真实建任务落库 | `src/app/api/agent/chat/route.ts:465-477` |
| 内置 10 个技能定义 | `src/lib/skills/skill-engine.ts:57-482`（`command:` 字段 10 处） |