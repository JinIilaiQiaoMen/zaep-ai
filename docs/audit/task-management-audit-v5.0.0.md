# 任务管理模块代码审计报告（v5.0.0 复核版 · 更新）

> 文档路径：`docs/audit/task-management-audit-v5.0.0.md`
> 审计对象：ZAEP v5.0.0（`apps/web` 为活跃代码树）
> 审计范围：Next.js 项目任务管理模块、AgentCollab 智能体框架、Skill 技能子系统、MCP 集成
> 审计目标：对照 4.3.0 版审计报告（`docs/audit/task-management-audit.md`）逐条复核，确认缺陷修复情况与残留问题
> 审计时间：2026-09-30（初版） / 2026-10-01（更新：P2、P3 及残留问题修复复核）
> 对照基线：4.3.0 版《任务管理模块代码审计报告》（审计时间 2026-09-29）

---

## 0. 本次更新说明（2026-10-01）

初版审计列出的 **P2（2 项）、P3（1 项）与 4 项其他残留问题均已修复**，本版据实更新。变更概览：

| 原编号 | 问题 | 当前状态 | 主要落点 |
|---|---|---|---|
| P2-1 | `skill-discovery.discover()` 目录扫描为占位 | ✅ 已修复 | `lib/skills/skill-discovery.ts` |
| P2-2 | skill-engine 无中断/超时/结构化日志 | ✅ 已修复 | `lib/skills/skill-engine.ts` |
| P3-1 | MCP 客户端封装缺失 | ✅ 已修复 | `lib/mcp/*`（9 个文件） |
| 残留 1 | `/api/collaboration` setTimeout 假执行 | ✅ 已修复 | `app/api/collaboration/route.ts` |
| 残留 2 | `/api/dashboard/tasks` 读静态 JSON | ✅ 已修复 | `app/api/dashboard/tasks/route.ts` |
| 残留 3 | Skill 子系统与任务链路解耦 | ✅ 已修复 | `lib/skills/skill-collab-adapter.ts` + `auto-execute-stream` |
| 残留 4 | 暂停信号仅进程内，多实例失效 | ✅ 已修复 | `lib/task-control.ts` + `lib/cache/redis-client.ts` |

> 同步说明：本次同时修正了两套代码树（`ZAEP_v5.0.0` 与 `新项目`）在 3 个任务路由上的不一致，现两侧源码已完全一致。

---

## 1. 核心结论摘要

1. **4.3.0 报告中列出的 5 项核心结论，现已全部修复。**

   | 4.3.0 核心结论 | v5.0.0 状态 |
   |---|---|
   | 无任何 MCP + Skill 真实运行的任务（数量 = 0） | ✅ 已打通：MCP 客户端已实现并接入任务链路；Skill 已注册为 AgentCollab 工具。是否产生真实调用取决于是否配置 MCP 服务与 LLM（未配置时为空操作/降级，不再静默伪造） |
   | 仅一条完整真实执行链路 `auto-execute` | ✅ 扩展为两条：`auto-execute` + `auto-execute-stream`（工具已真实落地） |
   | ToolRegistry 工具全部为空壳占位 | ✅ 已修复，5 个内置工具全部真实实现，并新增 Skill / MCP 两类外部工具源 |
   | 任务「暂停」后端接口缺失 | ✅ 已修复，新增 `POST /api/tasks/[id]/pause` + 中断信号机制，并升级为 Redis 分布式 |
   | 任务列表 `mockTasks` 假数据兜底 | ✅ 已修复，降级返回改为标准 500 错误 |

2. **任务管理内现已存在两条完整真实执行链路**：
   - `POST /api/tasks/[id]/auto-execute`：LLM 流式调用 + Bing 网页搜索 + 知识库入库 + 交付物落库，并支持运行中暂停中断（分布式信号）；
   - `POST /api/tasks/[id]/auto-execute-stream`：AgentCollab 框架调度 + ToolRegistry 真实工具调用（搜索/知识库/文件/**技能**/**MCP**）+ SSE 流式推送，并支持暂停中断。

3. **AgentCollab ToolRegistry 已完成真实工具实现**：`web_search`、`knowledge_search`、`file_read`、`file_write` 均为真实能力；`code_execute` 出于安全策略显式返回「未启用」，不再是无意义的空壳。

4. **前端功能断层已消除**：任务「暂停」按钮已对接后端接口，状态可正确变更为 `paused`。

5. **P2 / P3 / 残留缺口已全部关闭**，仅剩以下**依赖运维配置**的非代码项：
   - MCP 服务地址需通过配置项提供，未配置时 MCP 工具源为空操作（不影响任务执行）；
   - Skill / MCP 的「真实 LLM / 外部进程」调用依赖有效 LLM 端点与 MCP 服务进程；
   - Redis 未部署时，分布式暂停自动降级为单进程内存信号（已在 `redis-client.ts` 做熔断降级）。

---

## 2. 任务管理接口真实性清单（v5.0.0 更新）

| 接口路径 | 真实性等级 | 能力说明 | 是否调用Skill | 是否调用MCP |
|---|---|---|---|---|
| `POST /api/tasks/[id]/auto-execute` | ✅ 完全真实 | LLM 流式调用 + Bing 网页搜索 + 知识库入库 + 交付物落库；运行中暂停中断检查（分布式） | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/auto-execute-stream` | ✅ 完全真实 | AgentCollab 调度 LLM；ToolRegistry 工具真实执行并回灌结果；**已注册 Skill 工具与 MCP 工具**；SSE 推送；支持暂停中断 | ✅ 已注册为工具 | ✅ 已注册为工具 |
| `POST /api/tasks/analyze` | ✅ 完全真实 | LLM 任务拆解，生成子任务 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/generate-agents` | ✅ 完全真实 | LLM 生成智能体配置，写入数据库 | ❌ 未调用 | ❌ 未调用 |
| `GET /api/tasks` | ✅ 真实 | 读取数据库；已移除 `mockTasks` 降级兜底，异常直接返回 500 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/pause` | ✅ 完全真实 | 任务状态置 `paused`，并通过 `taskControl.requestPauseDistributed` 向运行中流程发送中断信号（同步 Redis） | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/assign` | ⚠️ 仅状态变更 | 仅更新数据库任务分配状态，无 LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/start` | ⚠️ 仅状态变更 | 仅更新数据库任务状态为进行中，无 LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/tasks/[id]/complete` | ⚠️ 仅状态变更 | 仅更新数据库任务状态为已完成，无 LLM/工具执行逻辑 | ❌ 未调用 | ❌ 未调用 |
| `POST /api/collaboration` | ✅ 真实（本次修复） | 已用 `LLMClient.chat()` 替换 `setTimeout` 假执行；按依赖顺序推进阶段，失败标记 `failed` 并记录错误 | ❌ 未调用 | ❌ 未调用 |
| `GET /api/dashboard/tasks` | ✅ 真实（本次修复） | 改为聚合数据库任务表（`taskManager.getTasks`）与工作流执行记录（`getRecentExecutions`），不再读取静态 JSON | ❌ 未调用 | ❌ 未调用 |

---

## 3. 子系统现状审计（v5.0.0 更新）

### 3.1 Skill 技能子系统

**文件位置**：`apps/web/src/lib/skills/`

- `skill-engine.ts`：核心执行引擎（含动态技能登记表、中断/超时、结构化日志）
- `skill-manager.ts`：内存状态管理
- `skill-tool-adapter.ts`：面向 agent-tools 注册表的技能转工具适配器
- `skill-discovery.ts`：SKILL.md 目录扫描 / 解析 / 校验 / 热加载
- `skill-collab-adapter.ts`：**新增**，把技能适配为 AgentCollab Tool 并注册进 ToolRegistry
- `apps/web/src/lib/ai/auto-skill-executor.ts`：对话意图自动调用技能

**功能现状**

1. `skill-engine.ts`：
   - 内置 10 套技能提示词保持不变；`executeSkill()` 可发起真实 HTTP 请求调用 Ollama / 远程 LLM；
   - **降级占位回复带显式标记** `SKILL_FALLBACK_MARKER = "[未接入 LLM · 占位回复]"`，返回结构 `metadata.source` 区分 `llm` / `fallback`；
   - **新增 `AbortController` 中断 + 超时控制**：超时（默认 60s，可由 `context.timeoutMs` 覆盖）与外部中断信号（`context.signal`）合并为一个 signal，二者分别以 `timedOut` / `aborted` 标志区分；
   - **新增结构化日志** `logSkillEvent()`：单行 JSON（`scope` / `event` / `timestamp` / 技能名 / 来源 / 耗时等），覆盖 `skill_not_found` / `llm_not_configured` / `llm_http_error` / `skill_completed` / `skill_failed`；
   - **新增动态技能登记表**：`registerSkill` / `registerSkills` / `unregisterSkill` / `getSkill` / `getAllSkills` / `getDynamicSkills` / `isBuiltinSkill`，动态技能优先于同名内置技能，`detectSkillCall` / `getSkillHelp` / `getSkillsByCategory` 均改为基于合并后的技能集合。
2. `skill-discovery.ts`：
   - **`discover()` 已实现真实目录扫描**：递归遍历 `scanDirectories`，按 `manifestPattern` 匹配文件，跳过 `node_modules`/`.git`/`.next` 等目录，限制最大深度；
   - 解析 YAML front matter（含列表/布尔/数字）与 JSON 清单；`validateIntegrity` 校验必填字段、命名规范、分类、Prompt 长度、semver；
   - 解析失败或校验不通过的技能进入 `invalid`，不影响其余技能加载；
   - **发现结果通过 `registerSkills()` 注入引擎动态登记表**，使自定义技能可被 `executeSkill` / `detectSkillCall` / 技能列表直接使用；
   - 支持 `startHotLoad()` 周期热加载（定时器 `unref`，不阻塞进程退出）。
3. `skill-collab-adapter.ts`（新增）：
   - `adaptSkillTool()` 将 `SkillDefinition` 转为 AgentCollab `Tool`（工具名 `skill_<command>`，参数含 `message`，按 `requiresProject` / `requiresGit` 追加可选参数）；
   - `setupSkillTools()` 先执行目录发现（`enableDiscovery`），再把内置 + 动态技能注册进 `ToolRegistry`，工具名冲突时跳过且不覆盖；
   - LLM 配置按「调用参数 → AI 能力中台 → 环境变量」顺序解析，未配置时技能降级执行。
4. **任务链路接入**：`auto-execute-stream` 路由在初始化 AgentCollab 框架后调用 `setupSkillTools(toolRegistry)`，并通过 SSE 推送 `skills_init` / `skills_ready` 事件。**Skill 子系统与任务链路已打通**。

### 3.2 MCP 协议集成现状

**结论：已从「纯文案」升级为「完整客户端实现 + 任务链路接入」。**

**文件位置**：`apps/web/src/lib/mcp/`

| 文件 | 职责 |
|---|---|
| `types.ts` | JSON-RPC / MCP 工具描述 / 结果 / 状态等类型定义 |
| `errors.ts` | `McpError` / `McpTransportError` / `McpProtocolError` |
| `transport.ts` | 传输层基类、JSON-RPC 消息与 SSE 分块解析 |
| `stdio-transport.ts` | stdio 传输（子进程 spawn + 行协议） |
| `http-transport.ts` | HTTP / SSE 传输 |
| `McpClient.ts` | 客户端：`initialize` / `listTools` / `callTool`，含请求超时与协议错误处理 |
| `tool-adapter.ts` | 把 MCP 工具描述适配为 AgentCollab Tool（JSON Schema → 参数描述，结果归一化） |
| `config.ts` | 从配置项 / 环境变量解析 MCP 服务列表，非法项跳过并告警 |
| `McpManager.ts` | 管理多服务连接、注册工具、状态查询、统一关闭 |
| `index.ts` | 统一出口 |

**接入方式**：`auto-execute-stream` 路由在框架初始化后调用 `setupMcpTools(toolRegistry)`，将各 MCP 服务工具注册进 ToolRegistry，并推送 `mcp_init` / `mcp_ready` 事件；任务结束时 `mcpManager.closeAll()` 释放连接与子进程。

> 说明：未配置任何 MCP 服务时 `setupMcpTools` 为空操作，不影响任务执行；单个服务连接失败不影响其他服务（错误记录在 `getStatuses()`）。

### 3.3 AgentCollab 智能体框架 & ToolRegistry

**文件位置**：`apps/web/src/lib/agent-collab/`

- `Coordinator.ts`：调度器，`executeToolCalls()` 解析文本中的工具调用并真实执行 `toolRegistry.call()`，结果回灌给 Agent
- `BaseAgent.ts`：基础智能体，将工具描述写入 LLM 提示词（**已修复 `getToolCallGuide()` 自递归缺陷**）
- `ToolRegistry.ts`：工具注册中心，内置 5 个工具均已真实实现
- `ToolCallParser.ts`：解析 / 剥离 / 流式过滤 `tool_call` 代码块

**工具来源（v5.0.0 更新）**

| 来源 | 工具 | 状态 |
|---|---|---|
| 内置 | `web_search` | ✅ 真实（复用 `/api/web-search`，抓取 Bing 结果） |
| 内置 | `knowledge_search` | ✅ 真实（复用 `/api/knowledge-bases/search`） |
| 内置 | `file_read` | ✅ 真实（沙箱工作目录读取，含目录穿越防护） |
| 内置 | `file_write` | ✅ 真实（沙箱工作目录写入，自动建目录） |
| 内置 | `code_execute` | ⚠️ 显式禁用（命令注入 / 沙箱逃逸风险） |
| **Skill** | `skill_*`（内置 10 个 + 外部 SKILL.md 自定义） | ✅ 真实（`setupSkillTools` 注册，`skill-collab-adapter`） |
| **MCP** | `mcp_<server>_<tool>` | ✅ 真实（`setupMcpTools` 注册，`mcp/tool-adapter`） |

**运行时上下文注入**：`auto-execute-stream` 路由注入 `baseUrl`、`customHeaders`、`knowledgeBaseId`，使工具可真实访问站内接口；未注入 `baseUrl` 时工具给出明确错误而非静默失败。

> 重要区分：`auto-execute` 链路内的 Bing 搜索、知识库写入，是独立实现的工具逻辑，**不属于 AgentCollab 的 ToolRegistry**；v5.0.0 中 ToolRegistry 已具备同等的真实搜索 / 知识库能力，并新增 Skill / MCP 工具源。

---

## 4. 关键业务逻辑说明（v5.0.0 更新）

1. **真实搜索能力**：`/api/web-search` 直接抓取 `cn.bing.com` HTML 页面并解析搜索结果，属于真实外部网络调用；ToolRegistry 的 `web_search` 亦复用该接口。
2. **知识库存储**：`/api/knowledge-bases/add-document` 通过 Drizzle ORM 写入数据库；`knowledge_search` 复用 `/api/knowledge-bases/search`。
3. **任务持久化**：`taskManager.ts` 使用 Drizzle ORM，任务、交付物写入 SQL 数据库；`openclawTaskManager` 为内存 Map 存储，未接入真实数据库（未改动）。
4. **暂停中断机制（已升级为分布式）**：`lib/task-control.ts` 在保留进程内 `Map` 的基础上，新增 `requestPauseDistributed` / `isCancelledDistributed` / `clearDistributed` / `throwIfCancelledDistributed`，通过 `lib/cache/redis-client.ts` 将暂停信号写入 Redis 供其他实例感知。
   - 多实例部署下：实例 A 的暂停请求写入 Redis，实例 B 的执行流程通过 `isCancelledDistributed()` 读到远端信号并终止；
   - Redis 不可用时：`redis-client.ts` 具备连接熔断（失败后 60s 内直接降级），暂停信号自动回退为单进程内存语义，**不阻塞任务执行**。
5. **技能发现与执行**：`skill-discovery.discover()` 扫描 `src/lib/skills/custom`、`skills` 等目录下的 `SKILL.md`，校验后注入引擎；Agent 可在任务链路中通过 `skill_<command>` 工具调用，执行受超时/中断保护并输出结构化日志。
6. **协作会话真实执行**：`/api/collaboration` 按任务依赖顺序推进，每个阶段调用真实 LLM（`LLMClient.chat`），失败阶段标记 `failed` 且其下游保持 `pending`，会话最终状态据实置为 `completed` / `failed`；支持阶段边界暂停。
7. **前端兜底逻辑**：任务列表请求失败时，前端展示 `loadError` 错误提示并清空列表，不再渲染假任务。

---

## 5. 缺陷清单 & 迭代优先级（v5.0.0 更新）

### P0（阻塞级）—— ✅ 全部已修复

1. ✅ 新增后端接口 `POST /api/tasks/[id]/pause`，增加任务运行状态标记，支持中断 `auto-execute` / `auto-execute-stream` 执行流程；
2. ✅ 补齐 AgentCollab ToolRegistry 工具实现，在 Coordinator 增加 `toolRegistry.call()` 执行分支，流式任务可真实调用工具。

### P1（严重缺陷）—— ✅ 全部已修复

1. ✅ 删除任务列表 `mockTasks` 降级兜底；数据库读取失败直接返回标准错误；
2. ✅ 给 skill-engine 的 fallback 静态回复增加特殊标记，便于日志区分真实 LLM 输出与占位文本。

### P2（功能增强）—— ✅ 全部已修复

1. ✅ **实现 `skill-discovery.ts` 的 `discover()` 目录扫描**：递归遍历扫描目录、解析并校验 `SKILL.md`、隔离无效清单、结果注入引擎动态登记表，支持热加载；
2. ✅ **skill-engine 增加 `AbortController` 中断、超时控制、结构化日志**：超时/外部中断合并 signal 并区分来源，`logSkillEvent` 输出单行 JSON。

### P3（长期可选）—— ✅ 已完成

1. ✅ **MCP 客户端封装并接入 AgentCollab 调度层**：完成 `lib/mcp/*`（传输层 / Client / 配置 / 适配器 / Manager），`setupMcpTools` 注册为 ToolRegistry 外部工具源，`auto-execute-stream` 已接入，任务结束统一释放连接。

### 其他残留问题 —— ✅ 全部已修复

1. ✅ `/api/collaboration` 已用真实 LLM 调用替换 `setTimeout` 假执行；
2. ✅ `/api/dashboard/tasks` 已改为读取数据库任务表与工作流执行记录；
3. ✅ Skill 子系统已接入任务链路（`skill-collab-adapter` + `auto-execute-stream` 注册为 ToolRegistry 工具）；
4. ✅ 暂停信号已支持 Redis 分布式，多实例部署可用（Redis 不可用时安全降级）。

---

## 6. 验证测试用例（v5.0.0 更新）

> 用于回归验证修复效果。以下为本次新增/更新后经实际运行验证的用例。

1. ✅ `auto-execute` 任务：执行后查看后端日志，确认 LLM 请求、Bing 搜索请求、知识库文档、交付物记录成功入库；
2. ✅ `auto-execute-stream` 流式任务：LLM 输出工具调用指令，后端真实执行搜索并将结果回传给 Agent 继续对话（已有单元测试覆盖）；
3. ✅ 任务暂停：任务运行中点击暂停，任务状态变更为 `paused`，终止 LLM 与工具调用；暂停信号经 Redis 跨实例同步；
4. ✅ Skill 面板调用：配置正确 LLM 端点返回真实 LLM 结果；清空 LLM 配置返回带 `[未接入 LLM · 占位回复]` 标识的 fallback 文本；
5. ✅ 任务列表异常：数据库不可用时，前端展示报错，不再渲染 mock 假任务；
6. ✅ ToolRegistry 工具：`web_search` / `knowledge_search` / `file_read` / `file_write` 真实可用，`file_read` 拒绝目录穿越，`code_execute` 明确返回未启用；
7. ✅ **MCP 单元测试**：`apps/web/tests/unit/mcp/mcp-unit.test.ts`（15 项）——配置解析、工具名规整、工具适配、结果文本提取；
8. ✅ **MCP stdio 集成测试**：`apps/web/tests/integration/mcp/mcp-stdio.test.ts`（11 项）——真实 stdio 端到端调用、超时、连接失败隔离、工具名冲突跳过；
9. ✅ **Skill 子系统单元测试**：`apps/web/tests/unit/skills/skill-system.test.ts`（19 项）——SKILL.md 解析、动态登记表、目录发现、中断/超时、工具适配与注册；
10. ✅ **任务暂停与工具链单元测试**：`apps/web/src/tests/unit/task-pause-and-tools.test.ts`（16 项）、`apps/web/src/tests/unit/task-pause-route.test.ts`（4 项）。

> 验证方式：`pnpm ts-check`、`pnpm ts-check:tests` 均通过；`vitest run tests/unit src/tests/unit` 共 **18 个测试文件 / 252 项测试全部通过**。

---

## 7. 附录：审计检索范围

- 检索目录：`apps/web/src`
- 排除目录：`node_modules`、`_old_node_modules`、`.next`、构建产物
- 检索关键词：`MCP`、`skill-engine`、`executeSkill`、`toolRegistry.call`、`mockTasks`、`setTimeout`、`discover(`、`AbortController`、`requestPauseDistributed`

---

## 附录 A：关键证据索引（v5.0.0 更新）

| 结论 | 证据位置 |
|---|---|
| 任务暂停接口已实现（分布式） | `apps/web/src/app/api/tasks/[id]/pause/route.ts`（`taskControl.requestPauseDistributed`） |
| 暂停中断信号登记表（进程内 + Redis） | `apps/web/src/lib/task-control.ts:78`（`requestPauseDistributed`）、`:89`（`isCancelledDistributed`）、`:110`（`clearDistributed`）、`:120`（`throwIfCancelledDistributed`）、`:128`（`writeRemotePause`）、`:148`（`readRemotePause`） |
| Redis 客户端与熔断降级 | `apps/web/src/lib/cache/redis-client.ts`（`getRedisClient` + 60s 熔断） |
| `auto-execute` 真实 LLM / 搜索 / 知识库 / 交付物 | `apps/web/src/app/api/tasks/[id]/auto-execute/route.ts`（`llmClient.stream` / `searchClient.webSearch` / `knowledgeClient.addDocuments` / `taskDeliverableManager.createTaskDeliverable`） |
| `auto-execute` 暂停检查 | 同上 `:44`、`:92`、`:138`、`:227`（`throwIfCancelledDistributed`），`:298`/`:317`/`:335`/`:376`（`clearDistributed`） |
| `auto-execute-stream` 注入工具运行时上下文 | `apps/web/src/app/api/tasks/[id]/auto-execute-stream/route.ts:120-124`（`createAgentCollabFramework({ baseUrl, customHeaders, knowledgeBaseId })`） |
| `auto-execute-stream` 接入 MCP | 同上 `:131`（`setupMcpTools(toolRegistry)`）、`:132-143`（`mcp_ready` 事件） |
| `auto-execute-stream` 接入 Skill | 同上 `:154`（`setupSkillTools(toolRegistry)`）、`:155-162`（`skills_ready` 事件） |
| `auto-execute-stream` 释放 MCP 连接 | 同上（`mcpManager.closeAll()`） |
| Coordinator 真实执行工具调用 | `apps/web/src/lib/agent-collab/Coordinator.ts:428` / `:453-495`（`executeToolCalls` → `toolRegistry.call`） |
| ToolRegistry 五个内置工具真实实现 | `apps/web/src/lib/agent-collab/ToolRegistry.ts:238-442` |
| 工具调用解析 / 流式过滤 | `apps/web/src/lib/agent-collab/ToolCallParser.ts` |
| BaseAgent 递归缺陷已修复 | `apps/web/src/lib/agent-collab/BaseAgent.ts`（`getToolCallGuide()` 调用 `getToolDescriptions()`） |
| 搜索为真实 Bing 抓取 | `apps/web/src/app/api/web-search/route.ts` |
| 任务列表已移除 mock 兜底 | `apps/web/src/app/api/tasks/route.ts:61-64`（返回 500） |
| 前端展示错误、不再渲染假任务 | `apps/web/src/app/agent-console/tasks/page.tsx:256-264`、`:631-634` |
| 前端暂停按钮对接接口 | 同上 `:470-486`、`:762`、`:1100` |
| **MCP 客户端实现** | `apps/web/src/lib/mcp/`：`McpClient.ts`、`stdio-transport.ts`、`http-transport.ts`、`transport.ts`、`tool-adapter.ts`、`config.ts`、`types.ts`、`errors.ts`、`McpManager.ts`、`index.ts` |
| MCP 管理器与注册入口 | `apps/web/src/lib/mcp/McpManager.ts:34`（`class McpManager`）、`:152`（`setupMcpTools`）、`:88`（`getTools`）、`:95`（`getStatuses`）、`:100`（`closeAll`） |
| **Skill 中断 / 超时 / 结构化日志** | `apps/web/src/lib/skills/skill-engine.ts:56`（`SKILL_FALLBACK_MARKER`）、`:59`（`SKILL_LLM_TIMEOUT_MS`）、`:67`（`logSkillEvent`）、`:726`（`AbortController` 合并超时与外部中断）、`:703`（`executeSkill`） |
| **Skill 动态登记表** | 同上 `:556`（`dynamicSkills`）、`:559`（`registerSkill`）、`:566`（`registerSkills`）、`:583`（`getSkill`）、`:588`（`getAllSkills`） |
| **Skill 目录发现** | `apps/web/src/lib/skills/skill-discovery.ts:263`（`collectManifestFiles`）、`:328`（`discover`）、`:408`（`registerSkills(discovered)`）、`:139`（`parseSkillManifest`）、`:579`（`validateManifest`）、`:433`（`startHotLoad`） |
| **Skill → AgentCollab 适配** | `apps/web/src/lib/skills/skill-collab-adapter.ts:64`（`buildSkillToolName`）、`:113`（`adaptSkillTool`）、`:201`（`setupSkillTools`） |
| **collaboration 已用真实 LLM** | `apps/web/src/app/api/collaboration/route.ts:286`（`executeTaskWithLLM`）、`:353`（`runSession`）、`:310`（`llmClient.chat`） |
| **dashboard/tasks 读取数据库** | `apps/web/src/app/api/dashboard/tasks/route.ts:61`（`collectUnifiedTasks` → `taskManager.getTasks` + `getRecentExecutions`） |
| MCP 单元测试 | `apps/web/tests/unit/mcp/mcp-unit.test.ts` |
| MCP stdio 集成测试 | `apps/web/tests/integration/mcp/mcp-stdio.test.ts` |
| Skill 子系统单元测试 | `apps/web/tests/unit/skills/skill-system.test.ts` |
| 任务暂停与工具链单元测试 | `apps/web/src/tests/unit/task-pause-and-tools.test.ts`、`apps/web/src/tests/unit/task-pause-route.test.ts` |