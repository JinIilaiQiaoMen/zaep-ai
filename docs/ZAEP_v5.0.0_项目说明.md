# ZAEP v5.0.0 项目说明（代码整理版）

> 生成时间：2026-12-25
> 整理基线：本地 HEAD `d9f0adf`（2026-12-23，`main`），上游提交 `0005616`
> 远端仓库：`JinIilaiQiaoMen/zaep-ai`，分支 `v5-monorepo`
> 整理方式：以工作区实际代码为准逐层核对（目录、路由、Schema、配置文件），**未修改任何代码**
> 说明：仓库 git 历史仅 2 个提交（见 §11），因此"相对此前"的对比以提交说明 + `docs/` 内 v4.2/v4.3/v5.0 版本文档为参照

---

## 目录

1. [项目是什么](#1-项目是什么)
2. [规模与版本标识](#2-规模与版本标识)
3. [技术栈](#3-技术栈)
4. [仓库与目录结构](#4-仓库与目录结构)
5. [关键文件清单及作用](#5-关键文件清单及作用)
6. [页面与业务模块](#6-页面与业务模块)
7. [API 清单](#7-api-清单)
8. [智能体与 AI 能力](#8-智能体与-ai-能力)
9. [数据库表结构要点](#9-数据库表结构要点)
10. [docs 文档清单](#10-docs-文档清单)
11. [这一版相对此前的关键改动](#11-这一版相对此前的关键改动)
12. [整理中发现的待确认项](#12-整理中发现的待确认项)

---

## 1. 项目是什么

**智元企业 AI 中台（ZAEP, Zhiyuan AI Enterprise Platform）** 是一套企业级 AI 智能化管理平台，以"智能体 + 知识库 + 工作流 + 业务系统"为核心，把 AI 能力落到具体业务动作上，而不是只做对话入口。

代码形态：**pnpm workspace + Turborepo 单仓（monorepo）**，唯一活跃应用是 `apps/web`（Next.js 16 App Router，前后端同仓同进程）。根 `package.json` 名称 `zaep-monorepo`，工作区应用 `@zaep/web`。

平台覆盖 8 个能力域：

| 能力域 | 代表能力 |
|---|---|
| 智能体与任务 | 智能体管理、对话、任务拆解/分配/自动执行、多智能体协作、暂停中断 |
| 知识库与 RAG | 知识库、文档上传/解析/分块、向量化、混合检索（向量 + 关键词降级）、引用 |
| 工作流 | 可视化编排（React Flow）、模板、触发器、执行记录与步骤级日志 |
| 外贸 / 供应链 | 线索、客户背调、产品报价、销售/采购订单、发货跟踪、库存台账、结算与成本 |
| 企业管理 | 组织架构、招聘、考勤、绩效、薪资、资产 |
| 营销发布 | 小红书运营与自动回复、邮件意图分析/回复生成、跨境内容、RPA 全渠道发布 |
| AI 能力中台 | 供应商/模型/路由/配额管理、调用日志、用量与成本统计 |
| 支撑与治理 | 账号与权限、监控告警、灰度发布、合规、自治检查（self-check）、MCP 与 Skill |

许可：**AGPL-3.0 + 商业授权双许可**（`LICENSE`、`COMMERCIAL-LICENSE.md`）。

运行入口：开发 `pnpm dev` → `http://localhost:5002`；生产走 Docker（`zaep-app:5.0.0`）或平台部署契约（根 `build.sh` + `run.sh`）。

---

## 2. 规模与版本标识

| 指标 | 实测值 |
|---|---|
| `apps/web/src` 下 `.ts/.tsx` 文件 | **844 个**，约 **24.2 万行** |
| 页面（`page.tsx`） | **77 个**（另有 2 个 `layout.tsx`） |
| API 路由（`api/**/route.ts`） | **239 个** |
| React 组件 | `components/` 共约 158 个（13 个子目录 135 + 根级 23；其中 `ui/` 59、`chat/` 22、`workflow-editor/` 20） |
| 数据库表 | 迁移建表 **96 张**（7 个 SQL 文件：5 建表 + 2 字段/归属补充）；另有 **37 张**仅在 ORM Schema 声明、迁移中无 DDL（见 §9.2.1） |
| 文档 | `docs/` 117 个文件，其中 Markdown 103 篇 |
| 版本号 | 根包 / `@zaep/web` / Docker 镜像均为 `5.0.0`；最近提交信息自称 **v5.1** |

> README 写"Node.js 24+"、"60+ API 端点"，与实测不一致：`engines` 为 `>=20 <23`、Dockerfile 基于 Node 20、API 实际 239 个。

---

## 3. 技术栈

### 前端

| 技术 | 版本 | 用途 |
|---|---|---|
| Next.js | 16.1.1（App Router，`output: standalone`） | 全栈框架 |
| React | 19.2.3 | UI |
| TypeScript | 5.9.3 | 类型（构建不忽略类型错误） |
| Tailwind CSS | 4 | 样式 |
| shadcn/ui + Radix UI | 59 个 `components/ui/*` | 组件库 |
| @xyflow/react | 12.11.1 | 工作流可视化编排 |
| Three.js | 0.184.0 | 全球业务 3D 看板 |
| Recharts | 2.15.4 | 图表 |
| Zustand | 5.0.14 | 状态管理 |
| next-themes / sonner / react-markdown / embla / cmdk | — | 主题、提示、Markdown、轮播、命令面板 |

### 后端与运行时

| 技术 | 版本 | 用途 |
|---|---|---|
| Next.js Route Handlers | 16.1.1 | REST API（239 路由） |
| PostgreSQL | 16（compose）/ 15+ | 主数据库 |
| Drizzle ORM | 0.45.1 + drizzle-kit 0.31.8 | Schema/迁移/查询 |
| pg | 8.16.3 | 连接池（`lib/db/connection.ts`） |
| better-sqlite3 | 12.9.0 | 本地/遗留 SQLite 与向量库（`zaep.db`、`vector-store.db`） |
| Redis | ioredis 6.1.0 客户端 | 分布式暂停信号、缓存（未部署时自动降级） |
| MinIO / S3 | @aws-sdk/client-s3 3.958 | 对象存储（附件、文档） |
| jose 6.2.3 + next-auth 4.24.14 + bcryptjs | — | JWT / 会话 / 口令 |
| Sentry (@sentry/nextjs) 10.53.1 | — | 错误与性能监控 |
| ws 8.20 | — | WebSocket（`/api/ws`） |
| Playwright 1.58 | — | 浏览器自动化（RPA / 爬虫） |
| xlsx / mammoth / pdf-parse / docx / marked | — | 文档解析与导出 |

### AI

- 多供应商模型接入（DeepSeek / OpenAI / Claude / Ollama / 兼容 OpenAI 协议的端点），模型、供应商、路由、配额均落库（`ai_providers` / `ai_models` / `ai_model_routes` …）。
- RAG：`lib/rag`（文档解析 → 分块 → 嵌入 → 向量存储/关键词索引 → 检索 → 重排）。
- Agent 框架：自研 **AgentCollab**（Coordinator/MessageBus/Memory/ToolRegistry）+ ReAct 执行器 + 任务拆解/分配/评审。
- 工具与外部能力：MCP 客户端（stdio/HTTP+SSE）、Skill 技能子系统、OpenClaw 执行引擎、RPA。

### 工程与部署

| 项 | 说明 |
|---|---|
| 包管理 | pnpm 9.15.9（`packageManager`），`pnpm-workspace.yaml` 含 `apps/*`、`packages/*` |
| 任务编排 | Turborepo 2.3（`turbo.json`：dev/build/lint/test/ts-check） |
| 容器 | `docker-compose.yml`：zaep-app、zaep-app-browser、postgres、migrate、minio、createbuckets、redis、nginx |
| 反向代理 | `nginx/nginx.conf` |
| 部署契约 | 根 `build.sh`（构建到 `dist/`）+ 根 `run.sh`（委托 `dist/run.sh`） |
| 其他部署 | `vercel.json`、`netlify.toml`、`scripts/ops/deploy*.{sh,bat}` |
| 测试 | Vitest（单元/集成）+ Playwright（E2E）+ k6（性能）+ 安全扫描脚本 |
| CI | `.github/workflows/`：ci、complete-testing、deploy-docker、deploy-staging、deploy-vercel |

---

## 4. 仓库与目录结构

### 4.1 仓库根

```
ZAEP_v5.0.0/
├── apps/web/                 # 唯一应用：Next.js 16 全栈（页面 + API + 数据层）
├── docs/                     # 项目文档（117 个文件）
├── scripts/ops/              # 运维脚本（备份、部署、GitHub、截图巡检）
├── data/                     # 8 个高管岗位提示词 md（ceo/cfo/cto/hr/lawyer/... ）
├── nginx/nginx.conf          # 反向代理配置
├── skills/                   # 18 个可挂载技能包（agent-browser、content-ops、github…）
├── .agents/skills/           # 20 个内置 Agent 技能（implement、qa、handoff…）
├── zaep-app/                 # 设计原型/静态页面产物（pages/partials/assets/*.design）
├── shouji/                   # 移动端/手机版原型产物（pages/api.js）
├── zaep-ui-design/           # UI 设计生成产物（含 generation-tree.json）
├── zaep-demo-screenshots/    # 演示截图
├── build.sh                  # 权威构建脚本（源根 = 仓库根）
├── run.sh                    # 权威启动脚本（委托 dist/）
├── docker-compose.yml        # 本地完整栈
├── docker-compose 相关      # .dockerignore、ecosystem.config.js、keep-alive.js
├── turbo.json / pnpm-workspace.yaml / package.json / pnpm-lock.yaml
├── skills-lock.json          # 技能来源与哈希锁定（skills.sh 生态）
├── vercel.json / netlify.toml
├── LICENSE / COMMERCIAL-LICENSE.md
└── 根级历史报告             # ZAEP_v4.3.0_升级计划书.md、ZAEP_错误修复报告.md、
                             # ZAEP优化改进方案建议书.md、启动指南.md、初赛帖子内容.md 等
```

### 4.2 `apps/web`（应用根）

```
apps/web/
├── src/                      # 源码（见 4.3）
├── drizzle/                  # 7 个 SQL 迁移 + 2 个 snapshot + journal
├── data/                     # 本地运行数据（JSON 快照 + SQLite：zaep.db、vector-store.db）
├── public/                   # 静态资源（含 api-test.html 独立测试页）
├── scripts/                  # 应用内脚本（dev/start/build 辅助、迁移、测试、截图）
├── skills/data-insight/      # 应用级技能
├── tests/                    # 单元/集成/E2E/功能/性能/安全测试
├── docs/import-cli.md
├── next.config.ts            # standalone + tracing root 固定到 monorepo 根
├── src/middleware.ts         # 入口鉴权：JWT/API Key + RBAC + 租户头注入
├── drizzle.config.ts
├── Dockerfile                # target: runner / runner-browser
├── instrumentation*.ts       # Sentry 客户端/服务端/Edge 初始化
├── sentry*.config.ts、vitest.config.ts、playwright.config.ts
└── .env.example / .env.docker.example / .env.production.example（仅示例入库）
```

### 4.3 `apps/web/src` 分层

| 目录 | 内容 |
|---|---|
| `app/` | App Router：77 个页面 + 239 个 API 路由 + 全局 layout/error/loading、`robots.ts`、`sitemap.ts` |
| `components/` | 约 158 个组件：`ui/`(59)、`chat/`(22)、`workflow-editor/`(20)、`knowledge/`(9)、`layout/`(6)、`trade/`(5)、`common/`(5)、`workflow/`(3)，以及根级 23 个业务组件 |
| `lib/` | 业务与基础设施库（75 个根级文件 + 34 个子模块，见 §5.3） |
| `storage/` | 数据访问层：`database/`（40 个根级文件，含约 35 个域 Manager 与 Schema）+ `shared/`（3 个 Schema + relations）、`migrations/index.ts` |
| `infrastructure/` | `cache/`、`monitoring/`、`security/` |
| `hooks/` `stores/` `types/` `utils/` `constants/` `config/` | 前端 hooks、Zustand store、类型、工具、岗位常量、平台配置 |
| `middleware/` | 中间件辅助（与 `src/middleware.ts` 配合） |
| `test/` `tests/` `__tests__/` | 源码侧测试（`tests/unit` 等） |
| `examples/` | 示例代码 |

---

## 5. 关键文件清单及作用

### 5.1 仓库根

| 文件 | 作用 |
|---|---|
| `build.sh` | 权威构建脚本：固定 `WEB_DIR=./apps/web`，强制注入 `DATABASE_URL`、`JWT_SECRET`、`ENCRYPTION_KEY`、`API_SECRET_KEY`、`SESSION_SECRET_KEY`、`PASSWORD_SALT`，`pnpm install --frozen-lockfile` → `next build` → 产出 `dist/` |
| `run.sh` | 权威启动脚本：优先 `exec sh dist/run.sh`，否则直接 `node dist/server.js`，缺失即报错退出 |
| `keep-alive.js` | LocalTunnel 保活：每 5 分钟 HEAD 一次，24 小时后自停 |
| `ecosystem.config.js` | PM2 兜底守护（`NODE_ENV` + `PORT=5002`，1G 内存重启阈值） |
| `turbo.json` | 任务依赖与产物缓存（`.next/**`、`dist/**`） |
| `pnpm-workspace.yaml` | workspace 定义 + `onlyBuiltDependencies`（better-sqlite3、esbuild） |
| `docker-compose.yml` | 本地全栈：Web（8000→宿主 5000）、一次性 migrate、Postgres 16、MinIO、可选 redis/nginx、`--profile browser` 的 Chromium 容器 |
| `skills-lock.json` | 18 个外部技能来源、路径与内容哈希锁定 |
| `nginx/nginx.conf` | 反代/静态/超时/上传体积等 |
| `.github/workflows/*.yml` | CI 与三条部署流水线（Docker / Staging / Vercel） |

### 5.2 `apps/web` 配置

| 文件 | 作用 |
|---|---|
| `next.config.ts` | `output: 'standalone'`；`outputFileTracingRoot` 固定到 monorepo 根（避免平台部署时产物嵌套错位）；图片域名白名单；`optimizePackageImports`；`ignoreBuildErrors: false` |
| `src/middleware.ts` | 请求入口：解析 JWT/API Key → 校验 → `PERMISSION_MAP` 做 RBAC（organization/enterprise/marketing/data/agents/monitoring 等模块）；白名单路径（`/api/health`、`/login`、`/landing`…）；强制覆盖 `x-tenant-id`（防伪造切租户） |
| `drizzle.config.ts` | Drizzle 迁移/推送配置 |
| `Dockerfile` | 多 target：`runner`（Node 20 standalone）、`runner-browser`（含 Playwright/Chromium，供 RPA） |
| `instrumentation.ts` / `instrumentation-client.ts` | 服务端/客户端观测初始化 |
| `sentry.*.config.ts` | Sentry 三端配置 |
| `vitest.config.ts` / `playwright.config.ts` | 单元与 E2E 配置 |
| `package.json` | 脚本矩阵：`dev`(5002)、`build`、`ts-check`、`lint`、`test`、`test:e2e`、`test:api`、`migrate:db`、`migrate:api`、`validate:env`、`test:automation`、`test:performance`、`test:security`、`test:all` |

### 5.3 核心 `lib` 模块（按职责）

| 模块/文件 | 作用 |
|---|---|
| `lib/auth.ts`、`lib/rbac.ts`、`lib/auth-permissions.ts`、`lib/tenant.ts` | 登录态、权限模型、租户隔离 |
| `lib/db/connection.ts`、`lib/db/init.ts`、`lib/db/postgres-migrations.ts` | 连接池、事务、初始化、PostgreSQL 迁移执行 |
| `lib/chat-core.ts`（26KB）、`lib/protected-chat.ts`、`lib/llm-client.ts`、`lib/llm-utils.ts` | 对话主链路、受保护调用、LLM 客户端 |
| `lib/model-registry.ts`（+`model-templates.ts` 65KB）、`lib/ai-model-store.ts`、`lib/ai-usage-logger.ts` | 模型注册表、模板、用量记录 |
| `lib/rag/*`（16 文件） | `engine-v2.ts` 检索主引擎（向量失败降级关键词）、`advanced-chunker`、`embedding-*`、`reranker`、`query-enhancer`、`vector-store`、`document-parser` |
| `lib/agent/*`（20 文件） | `ai-agent-positions.ts`（99 个岗位提示词库，207KB）、`orchestrator-agent`、`task-decomposer`、`task-allocator`、`result-reviewer`、`react-executor`、`dynamic-agent-factory`、`agent-generator`、`collaboration-engine/manager/templates`、`layered-memory`、`function-calling` |
| `lib/agent-collab/*`（8 文件） | AgentCollab 框架：`BaseAgent`、`Coordinator`、`MessageBus`、`Memory`、`ToolRegistry`、`ToolCallParser` |
| `lib/agent-tools/*` | 内置工具实现（搜索、知识库、文件读写、数据工具） |
| `lib/ai/*` | 意图引擎、分层意图路由、对话内自动调用技能 |
| `lib/mcp/*`（19 文件） | MCP 客户端与管理：`McpClient`、`McpManager`、`gateway`、`invoke`、`tool-adapter`、`tool-policy`、`approval-store`、`idempotency`、`reliability`、stdio/HTTP 传输 |
| `lib/skills/*`（5 文件） | 技能引擎（中断/超时/结构化日志）、技能管理、SKILL.md 目录发现与热加载、技能转工具/转 AgentCollab 工具 |
| `lib/router/*` | 混合路由：`keyword-router`、`semantic-router`、`hybrid-router`、`parser` |
| `lib/workflow/*`（7 文件） | 执行器、增强执行器、持久化引擎、模板、协作、事件总线 |
| `lib/rpa/*`（7 文件） | `executor`、`browser`、`recorder`、`data-collector`、`email-handler`、`xiaohongshu`、`credential-store`（凭据加密与本地化存储） |
| `lib/openclaw-tools.ts` | OpenClaw 执行引擎接入与结果校验（防"假成功"） |
| `lib/task-control.ts`、`lib/task-queue.ts`、`lib/cache/redis-client.ts` | 任务暂停/中断信号（Redis 分布式，未配置降级内存） |
| `lib/self-check-engine.ts`、`lib/repair-loop/*` | 自治检查与修复闭环 |
| `lib/gray/*`、`storage/database/grayReleaseDataManager.ts`（41KB） | 灰度发布：flags/阶段/阴影比对/回滚/指标 |
| `lib/licensing`、`lib/security`、`lib/resilience`、`lib/monitoring`、`lib/telemetry` | 许可、安全、韧性、监控、遥测 |
| `lib/enterprise-data`、`lib/inventory`、`lib/trade`、`lib/trade-data*` | 企业域、库存、外贸数据服务 |
| `lib/publish`、`lib/xiaohongshu-*.ts`（3 文件，最大 51KB） | 发布编排、小红书抓取/自动回复 |
| `lib/persistence.ts`、`lib/auto-save-*.ts` | 持久化与前端自动保存 |
| `lib/api-utils.ts`、`lib/api-response.ts`、`lib/request-validator.ts`、`lib/rate-limit.ts`、`lib/xss-sanitizer.ts`、`lib/api-security*.ts` | API 基础设施：统一响应、校验、限流、脱敏/防注入 |

### 5.4 数据访问层 `src/storage/database`

- Schema：`shared/schema.ts`（96KB，聚合导出）、`shared/business-schema.ts`（67KB，业务表）、`shared/persistence-schema.ts`（40KB，持久化/Auth/灰度/MCP/发布表）、`shared/relations.ts`、`schema.ts`（SQLite 版 users/sessions）、`auth-schema.ts`（PG 版 users/sessions）。
- Manager（按域）：`taskManager`、`userManager`、`organizationManager`、`enterpriseManager`（30KB）+`enterpriseQuery`（23KB）、`knowledgeBaseManager`、`documentManager`、`workflowManager`（23KB）、`tradeDataManager`（44KB）、`purchaseOrderDataManager`（31KB）、`salesOrderDataManager`、`shipmentDataManager`、`inventoryDataManager`、`financeDataManager`、`customerDataManager`、`productDataManager`、`orderDataManager`、`reportManager`、`diligenceReportManager`、`openclaw*Manager`（4 个）、`conversationBoxManager`、`chatSessionManager`、`aiModelCallLogManager`、`grayReleaseDataManager`、`ledger-writer`、`tradeIdempotency`、`mockPersistence`。
- `migrations/index.ts`（48KB）：迁移编排与校验。

---

## 6. 页面与业务模块

侧边栏（`components/layout/Sidebar.tsx`）定义的 8 大模块 + 平台页，共 77 个页面。

### 6.1 智能体控制台 `/agent-console`

| 路由 | 页面 |
|---|---|
| `/agent-console` | 控制台总览 |
| `/agent-console/chat` | 对话面板（流式对话、任务识别） |
| `/agent-console/agents` | Agent 管理（树/部门/拓扑视图） |
| `/agent-console/tasks` | 任务管理（拆解、分配、自动执行、暂停） |
| `/agent-console/collaboration` | 多智能体协作 |
| `/agent-console/knowledge` | 知识库列表 |
| `/agent-console/knowledge/[id]` | 知识库详情 |
| `/agent-console/knowledge/[id]/documents` | 文档列表 |
| `/agent-console/knowledge/[id]/upload` | 文档上传 |
| `/agent-console/knowledge/[id]/retrieval` | 检索测试 |
| `/agent-console/knowledge/[id]/settings` | 知识库设置 |
| `/agent-console/workflow-studio` | 工作流创作（可视化编排） |
| `/agent-console/workflows` | 工作流监控 |
| `/agent-console/workflows/editor` | 工作流编辑器 |

### 6.2 外贸 `/trade`

`dashboard`（数据分析）、`global-dashboard`（全球 3D 看板）、`customers`（客户看板）、`products`（产品报价）、`orders`（订单管理）、`suppliers`（供应商）、`supply-chain`（供应链智能）、`due-diligence`（智能背调）、`batch-search`（批量客户搜索）、`leads`（线索）、`companies`（企业库）。

### 6.3 企业管理 `/enterprise`

`organization`（组织架构）、`recruitment`（智能招聘）、`attendance`（考勤）、`performance`（绩效）、`salary`（薪资）、`assets`（资产）。

### 6.4 营销 `/marketing`

`emails`（消息中心/邮件 AI）、`supply-chain`、`cross-border`（跨境内容）、`publish`（全渠道发布）、`analytics`（数据分析）。

### 6.5 数据 `/data`

`crawler`（采集中心）、`batch`（批量采集）、`extract`（数据提取）。

### 6.6 AI 能力中台 `/ai-hub`

`models`（模型管理）、`datasources`（数据源配置）、`routing`（路由配置）、`usage`（用量统计）、`cost`（成本分析）。

### 6.7 支撑与治理 `/support`

`knowledge`（知识库管理）、`accounts`（账号链接）、`monitoring`（系统监控）、`governance`（数据治理）、`compliance`（合规审核）、`pricing`（套餐）、`subscription`（订阅）。

### 6.8 平台与系统页

| 路由 | 页面 |
|---|---|
| `/` | 首页仪表盘（`_components/DashboardContent`） |
| `/dashboard` | 仪表盘 |
| `/admin` | 管理后台 |
| `/monitoring`、`/system-monitor` | 监控面板 |
| `/api-monitor`、`/api-configs`、`/api-test` | API 监控 / 配置 / 测试台 |
| `/status`、`/self-check` | 运行状态、自治检查 |
| `/landing`、`/onboarding`、`/help` | 落地页、引导、帮助 |
| `/login`、`/register`、`/auth/signin` | 登录/注册 |
| `/privacy`、`/terms` | 隐私与条款 |
| `/openclaw-controller` | 工具中心（OpenClaw 控制器） |
| `/openclaw-integration`、`/openclaw-integration/help` | OpenClaw 集成与帮助 |
| `/openclaw-diagnose`、`/openclaw-supervisor` | OpenClaw 诊断与值守面板 |
| `/router-test`、`/repair-loop-test`、`/auto-save-test` | 路由/修复闭环/自动保存的自测页（面向开发调试） |

---

## 7. API 清单

共 **239 个** `route.ts`。顶层模块与数量：

| 模块 | 数量 | 说明 |
|---|---|---|
| `trade` | 23 | 销售/采购订单、发货、跟踪、结算、对账、供应商、供应链 |
| `enterprise` | 19 | 组织、部门、员工、考勤、请假、招聘、岗位、资产、记录、详情、搜索 |
| `trade-data` | 12 | 国别/区域/客户/产品/订单/月度营收/洞察/推荐/查询 |
| `tasks` | 11 | 列表、详情、分配、开始、暂停、完成、交付物、自动执行、流式自动执行、拆解、生成智能体 |
| `knowledge-bases` | 10 | 知识库 CRUD、文档增删/向量化、检索、上传、匹配分析 |
| `publish` | 9 | 授权、配置、内容、生成、RPA 登录（含回调）、RPA 发布（含回调）、二维码 |
| `knowledge` | 9 | 知识条目、文档、OCR、上传（含流式）、版本 |
| `openclaw` | 8 | 配置、控制器、诊断、执行、任务状态、测试、触发任务 |
| `agents` | 8 | CRUD、API 配置、API 执行、学习、生成、岗位、状态 |
| `ai-hub` | 7 | 当前模型、成本、数据源、模型、供应商、路由、用量 |
| `gray` | 6 | 切流、开关、指标、回滚、阴影、阶段 |
| `conversation-boxes` | 6 | 会话盒 CRUD、成员、对话、消息 |
| `ai` | 6 | 对话、补全、嵌入、图像理解、检索 |
| `workflows` / `workflow-executions` | 5 + 2 | 工作流 CRUD、执行、导入、执行记录 |
| `inventory` | 5 | 余额、流水、对账、快照、仓库 |
| `marketing` | 4 | 分析、跨境（含视频）、供应链 |
| `xiaohongshu` | 4 | 自动回复（含定时）、评论、调试 |
| 其他（各 1–4） | — | `auth`(+nextauth)、`accounts`、`admin`、`audit-logs`、`api-execution-logs`、`agent-api-configs`、`collaboration`、`conversations`、`customers`、`orders`、`products`、`reports`、`dashboard`、`data-sources`、`crawler`、`extract`、`documents/upload`、`due-diligence`、`emails`、`feishu`、`mcp`、`metrics`、`monitoring`、`notifications`、`bills`、`invoices`、`subscriptions`、`tenants`、`organizations`、`skills`、`scheduler`、`rpa`、`router`、`proxy`、`web-search`、`music`、`messages`、`ws`、`health`、`ready`、`status`、`telemetry`、`auto-check`、`auto-save`、`generate-task-description`、`classify-deliverable`、`logs`、`support/tickets`、`subscription-status` |

配套：

- `public/api-test.html`（零依赖独立测试台）与 `/api-test` 页面（同构测试台）。
- `middleware.ts` 的 `PERMISSION_MAP` 对上述部分前缀做了模块级 RBAC（`organization`、`enterprise`、`marketing`、`data`、`agents`、`monitoring`）。
- `scripts/test-api-routes.mjs`（`pnpm test:api`）用于路由级冒烟。

---

## 8. 智能体与 AI 能力

### 8.1 智能体资产

| 资产 | 位置 | 说明 |
|---|---|---|
| 岗位提示词库 | `lib/agent/ai-agent-positions.ts` | **99 个岗位**（id `pos_1`…），含名称、分类、描述、能力标签、完整 systemPrompt |
| 企业岗位常量 | `constants/positions.ts` | 公司职级岗位（decision/executive/core/support/special） |
| 高管提示词 | 根 `data/*.md`、`apps/web/data/agent_skills/*.md` | CEO/CFO/CTO/HR/法务/市场/运营/销售 8 个 |
| 动态生成 | `lib/agent/agent-generator.ts`、`dynamic-agent-factory.ts` + `POST /api/agents/generate`、`POST /api/tasks/[id]/generate-agents` | 由 LLM 生成智能体配置并落库 |

### 8.2 执行框架

- **AgentCollab**（`lib/agent-collab`）：角色分工（Coordinator / Planner / Executor / Reviewer / Specialist）+ MessageBus 异步消息 + 共享 Memory + ToolRegistry 工具注册。
- **编排链路**（`lib/agent`）：`task-decomposer` 拆解 → `intelligent-matcher`/`task-allocator` 匹配与分配 → `specialist-agent-executor`/`react-executor` 执行（ReAct + Function Calling）→ `result-reviewer` 评审 → `output-formatting` 输出。
- **两条真实任务链路**（据 `docs/audit/task-management-audit-v5.0.0.md` 复核）：
  - `POST /api/tasks/[id]/auto-execute`：LLM 流式 + Bing 搜索 + 知识库入库 + 交付物落库，支持分布式暂停。
  - `POST /api/tasks/[id]/auto-execute-stream`：AgentCollab 调度 + ToolRegistry 真实工具（web_search / knowledge_search / file_read / file_write / skill_* / mcp_*）+ SSE 推送 + 暂停中断。
- 工具：`lib/agent-tools`（内置）、Skill 适配（`lib/skills/skill-collab-adapter.ts`）、MCP 适配（`lib/mcp/tool-adapter.ts`，受 `tool-policy` 与审批约束）。

### 8.3 知识与检索

`lib/rag` 提供解析 → 分块（`text-chunker` / `advanced-chunker`）→ 嵌入（`embedding-client/service`）→ 存储（`vector-store`，PostgreSQL `rag_vectors` + `rag_keyword_index`）→ 检索（`engine-v2` 混合检索；**嵌入服务不可用时自动降级为关键词检索**）→ 重排（`reranker`）→ 引用（`chat_message_citations`）。上传/OCR 入口：`/api/knowledge/*`、`/api/knowledge-bases/*`。

### 8.4 MCP / Skill / OpenClaw / RPA

| 子系统 | 入口 | 说明 |
|---|---|---|
| MCP | `lib/mcp/*`、`/api/mcp/{tools,call,approvals}` | stdio 与 HTTP/SSE 传输、工具发现与策略、审批流、幂等（`mcp_approvals`、`mcp_idempotency`） |
| Skill | `lib/skills/*`、`/api/skills`、根 `skills/`、`.agents/skills/` | SKILL.md 发现/校验/热加载、动态登记、转工具；`skills-lock.json` 锁来源与哈希 |
| OpenClaw | `lib/openclaw-tools.ts`、`/api/openclaw/*`、4 个 `openclaw-*` 页面 | 配置、执行、任务状态、诊断、值守；**对执行结果做真实性校验，防止"假成功"** |
| RPA | `lib/rpa/*`、`/api/rpa/browser`、`/api/publish/rpa/*` | Playwright 浏览器、录制、采集、邮件、小红书；登录/发布走二维码本地化 + 凭据加密存储（`rpa_credentials`） |

---

## 9. 数据库表结构要点

### 9.1 双库形态

| 层 | 实现 |
|---|---|
| 生产/主库 | PostgreSQL 16，Drizzle ORM，连接池 `lib/db/connection.ts`（`PGPOOL_*` 可调），迁移由一次性 `migrate` 容器执行（`scripts/migrate-postgres.mjs`），Web 启动不执行 DDL |
| 迁移文件 | `apps/web/drizzle/0000_authoritative_schema.sql`（43 表）、`0001_external_persistence.sql`（46 表）、`0002_mcp_persistence.sql`（2）、`0003_publish_persistence.sql`（4）、`0004_rpa_credentials.sql`（1）；`0005`/`0006` 为字段/归属补充 |
| 本地/遗留 | `apps/web/data/zaep.db`（SQLite 3.3MB）、`vector-store.db`（2.4MB）、以及 20+ JSON 快照（`knowledge_vectors.json` 488KB、`metrics.json` 241KB、`audit-logs.json` 51KB…）。**只有 `data/agent_skills/*.md` 入库，运行数据均未入库** |

### 9.2 迁移已建表（96 张，按域）

| 域 | 表 |
|---|---|
| 身份与权限（10） | `users`、`sessions`、`accounts`、`verification_tokens`、`roles`、`permissions`、`role_permissions`、`user_roles`、`organizations`、`audit_logs` |
| 智能体与任务（13） | `agents`、`agent_api_configs`、`api_execution_logs`、`tasks`、`task_deliverables`、`chat_sessions`、`conversations`、`conversation_sessions`、`conversation_boxes`、`conversation_box_agents`、`conversation_box_messages`、`conversation_box_agent_responses`、`notifications` |
| 知识库与数据（12） | `knowledge_bases`、`documents`、`document_versions`、`document_categories`、`data_sources`、`crawler_tasks`、`crawler_results`、`analysis_reports`、`diligence_reports`、`rag_vectors`、`rag_keyword_index`、`storage_objects` |
| 工作流（4） | `workflows`、`workflow_executions`、`workflow_step_executions`、`workflow_subscriptions` |
| 外贸/供应链（27） | `trade_customers`、`trade_products`、`trade_orders`、`trade_suppliers`、`trade_idempotency`、`sales_orders`(+`_lines`/`_status_log`)、`purchase_orders`(+`_lines`/`_status_log`)、`purchase_receipts`(+`_lines`)、`shipments`(+`_lines`/`tracking_events`)、`inventory_warehouses`、`inventory_ledger`、`inventory_snapshots`、`inventory_idempotency`、`inventory_reconciliation_runs`(+`_items`)、`finance_documents`、`cost_allocations`、`profit_snapshots`、`settlements`、`settlement_allocations` |
| 企业管理（9） | `employees`、`departments`、`attendance_records`、`leave_requests`、`job_positions`、`job_applications`、`performance_reviews`、`salary_records`、`assets` |
| AI 中台（1） | `ai_model_call_logs` |
| 营销与发布（6） | `platform_accounts`、`publish_tasks`、`publish_content_queue`、`publish_authorizations`、`publish_agent_config`、`rpa_credentials` |
| 灰度发布（8） | `gray_flags`、`gray_tenant_stages`、`gray_cutovers`、`gray_rollback_events`、`gray_shadow_runs`、`gray_shadow_diffs`、`gray_metric_snapshots`、`gray_dead_letters` |
| MCP（2） | `mcp_approvals`、`mcp_idempotency` |
| OpenClaw（1） | `openclaw_configs` |
| 平台（3） | `app_state_records`、`auto_saves`、`seed_status` |

另有 `storage/migrations/index.ts` 的基线迁移（71 条 `CREATE TABLE IF NOT EXISTS`，覆盖 agents/tasks/workflows/企业域等核心表，幂等执行）作为第二套入口。

### 9.2.1 仅在 ORM Schema 中声明、未纳入迁移的 37 张表（重要）

`shared/business-schema.ts` 中定义了 37 张业务表，并被 `shared/schema.ts` 再导出、挂到 `drizzle(pool, { schema })`，但 **`drizzle/0000–0006` 与 `storage/migrations` 中均无对应 DDL**：

| 分组 | 表 |
|---|---|
| AI 中台（6） | `ai_providers`、`ai_models`、`ai_model_routes`、`ai_model_route_targets`、`ai_usage_quotas`、`prompt_templates` |
| 知识库（3） | `knowledge_base_members`、`document_process_jobs`、`chat_message_citations` |
| 工作流（2） | `workflow_versions`、`workflow_triggers` |
| 外贸/供应链（15） | `trade_leads`、`trade_follow_ups`、`trade_emails`、`trade_quotations`、`trade_quotation_lines`、`product_channel_mappings`、`inventory_transfers`(+`_lines`)、`inventory_counts`(+`_lines`)、`sales_returns`(+`_lines`)、`invoices`、`payments`、`payment_allocations` |
| 营销（2） | `publish_interactions`、`publish_metrics` |
| 集成（4） | `integration_connections`、`integration_sync_logs`、`webhook_endpoints`、`webhook_deliveries` |
| 组织与计费（4） | `organization_members`、`organization_invitations`、`plans`、`subscriptions` |
| 店铺（1） | `shops` |

含义：若目标库仅执行已提交迁移，涉及这些表的接口会在运行时报"表不存在"；若线上库实际可用，说明这些表由迁移之外的途径创建。**需确认后再制定补齐方案**（见 §12 第 11 条）。

### 9.3 核心表字段要点

```text
users          id(varchar36 PK) email(name) password avatar role organization_id is_active last_login_at created_at updated_at
agents         id name role department parent_id description system_prompt capabilities(jsonb) knowledge_base_id is_active
tasks          id title description assigned_agent_id status(默认 pending) priority(默认 medium) created_by metadata(jsonb) completed_at
workflows      id name description type status(默认 draft) trigger_config nodes(jsonb) edges(jsonb) variables timeout retry_count
               retry_interval created_by last_run_at run_count success_count fail_count is_template
knowledge_bases id name type agent_id description document_count is_active modified_by
documents      id file_name file_path file_type file_size content status knowledge_base_id uploaded_by uploaded_at metadata(jsonb)
```

全局约定：

- 主键统一 `varchar(36)` + `gen_random_uuid()`，跨 SQLite/PG 兼容。
- 结构化字段用 `jsonb`（能力、节点、边、元数据、配置）。
- 时间戳 `timestamp with time zone`，`created_at` 默认 `now()`。
- 状态用短字符串（`pending/running/completed/failed/paused`、`draft/active` 等），不用 DB 枚举。
- 幂等与审计成对设计：`trade_idempotency`、`inventory_idempotency`、`mcp_idempotency`、`*_status_log`、`audit_logs`、`api_model_call_logs`。

> `docs/database/schema.md` 首行标注"[文档有误]"，其类型声明（如 `VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()`）与迁移文件一致，但示例字段与最新 Schema 存在偏差，**以 `drizzle/*.sql` 与 `shared/*schema.ts` 为准**。

---

## 10. docs 文档清单

`docs/` 共 **117 个文件**（103 篇 md、10 张截图 png、2 个 HTML、1 个 txt、1 个 json）。**5 篇首行标 `[文档有误]`、19 篇标 `[部分实现]`**，阅读时需以代码校验。

### 10.1 根级（约 68 篇）

- **总览/介绍**：`PROJECT_OVERVIEW.md`、`PACKAGE_README.md`、`项目文档.md`、`INTERNSHIP_SUMMARY.md`、`WEEKLY_REPORT.md`、`开发进度总结.md`
- **架构/设计**：`AGENTCOLLAB_FRAMEWORK.md`、`AGENT_SKILL_SPEC.md`、`AI_AGENT_INTEGRATION.md`、`MODULE_INTERACTION_DESIGN.md`、`MULTI_AGENT_COLLABORATION.md`、`多智能体架构设计与数据流转机制.md`、`多Agent集群内容规划方案…md`、`TASK_ROUTING_DESIGN.md`、`SMART_CONTENT_PUBLISH_DESIGN.md`、`CONVERSATION_BOX_GUIDE.md`、`通用智能对话Agent系统设计方案.md`、`UI设计方案.md`、`企业背调报告生成系统 Prompt 优化设计方案 V3.0.md`、`地图公司搜索系统 前端开发文档（无后端纯前端版）.md`
- **版本与升级**：`RELEASE_NOTES_v4.2.md`、`ZAEP_v4.3.0_升级完成摘要.md`、`ZAEP_v4.3.0_模块化架构重构说明.md`、`ZAEP_v4.3.0_项目详情介绍文档.md`、`ZAEP-Agent-v4.0-设计方案.md`、`ZAEP-Agent-v4.0-详细升级路线图.md`、`FEATURE_UPGRADES.md`、`M2-M5执行报告.md`、`升级实施报告.md`、`第二阶段升级实施报告.md`、`智元企业AI中台升级规划方案.md`、`智元企业AI中台项目发展路线规划及执行计划.md`、`完整开发路线图.md`、`IMPLEMENTATION_PLAN.md`、`项目规划指南.md`、`详细实施指南.md`
- **模块/功能**：`FEATURE_MODULES.md`、`AI能力中台-LLM模型与API路由清单.md`、`AI能力中台模型统一管理修复报告.md`、`API_CONFIG_MODULE.md`、`API_RESPONSE_GUIDE.md`、`TASK_AUTO_EXECUTE_GUIDE.md`、`OPENCLAW_INTEGRATION.md`、`COMFYUI_INTEGRATION.md`、`INTEGRATION_GUIDE.md`、`CONFIGURATION_FILES.md`、`ENVIRONMENT_VARIABLES.md`
- **审计/质量**：`ZAEP-全栈架构审查报告-2026-09-14.md`、`ZAEP-全栈整改报告-2026-09-14.md`、`全站数据持久化审计报告.md`、`LOGIC_CHECK_REPORT.md`、`BUG_REPORT.md`、`SELF_CHECK_GUIDE.md`、`SELF_CHECK_AND_FIX_PROCESS.md`、`PROGRESS_AND_ERROR_FEATURE.md`、`performance-optimization.md`、`页面加载体验改造技术文档.md`、`历史对话界面调试报告.md`、`NETWORK_LIMITATION.md`、`FEASIBILITY_ANALYSIS.md`、`对面面板功能性测试计划.md`、`项目测试计划指南.md`、`cleanup-plan.md`、`cleanup-result.md`
- **部署/开源**：`DEPLOYMENT.md`、`DEPLOYMENT_GUIDE.md`、`OPEN_SOURCE_GUIDE.md`、`DIRECTORY_STRUCTURE.md`

### 10.2 子目录

| 目录 | 文件 |
|---|---|
| `api/` | `README.md`、`AI_API_DOCUMENTATION.md`、`crawler.md` |
| `audit/` | `task-management-audit-v5.0.0.md`（v5.0 复核，**当前最可靠的任务链路真实性清单**）、`task-management-audit.md`（v4.3 基线） |
| `compliance/` | `DATA_PROCESSING_AGREEMENT.md`、`PRIVACY_IMPACT_ASSESSMENT.md`、`DATA_BREACH_RESPONSE_PLAN.md` |
| `database/` | `schema.md`（标"[文档有误]"）、`data-model-design.md` |
| `deployment/` | `DEPLOYMENT.md` |
| `developer/` | `AGENTS.md` |
| `development/` | `guide.md`、`LAYOUT_IMPROVEMENT.md` |
| `fixes/` | `fix-log.md`、`fix-plan.md` |
| `overview/` | `README.md`、`architecture.md`、`modules.md`、`PROJECT_INTRODUCTION.md`、`PROJECT_INTRODUCTION_v3.0.md`、`PROJECT_INTRODUCTION_v3.0_DETAILED.md` |
| `screenshots/` | 10 张界面截图（dashboard/chat/agents/tasks/workflow/trade/ai_hub + 3 张 agents 视图） |
| `superpowers/` | `plans/2026-07-11-functional-testing.md`、`specs/2026-07-11-functional-testing-design.md` |
| `testing/` | `README.md`、`defect-report.md`、`fix-plan.md`、`functional-relationship.md`、`test-cases/batch-1.md`、`runtime-smoke-result.json`、`appendix-ts-errors.txt` |
| `zaep-erp-implementation-plan/` | `zaep-erp-implementation-plan.html` |
| `zaep-vs-lingxing-erp/` | `zaep-vs-lingxing-erp.html` |
| `关键信息文档/` | `行业模板复刻指南.md` |
| `开发文档/` | `全球3D业务看板详细设计与实施全规划.md` |
| `报错修复/` | `error-fixes.md`、`项目报错汇总文档.md`、`ReactThreeDrei编译错误修复.md` |
| `设计/` | `通用自动化任务系统设计文档.md` |

---

## 11. 这一版相对此前的关键改动

> 前置事实：仓库 git 历史**只有 2 个提交**，无更早的逐行 diff 可比。因此本节分三层：① 最新提交 `d9f0adf` 的精确 diff；② `0005616`（v5.1 功能提交）声明的六项；③ 与 `docs/` 中 v4.2/v4.3/v5.0 文档对照可确认的架构演进。

### 11.1 `d9f0adf`（收敛为单一工程路径，14 文件，+40/−143）

| 改动 | 细节 |
|---|---|
| 构建脚本上移 | `apps/web/scripts/build-root.sh` 重命名上移到仓库根 `build.sh`（8 行适配），同时删除 `apps/web/scripts/build.sh`(138 行)，结束两份构建脚本并存的局面；`WEB_DIR` 显式写死 `./apps/web`，不再用 `dirname/..` 上跳；失败日志强制走 stdout（避免平台只报 `BUILD_OUTPUT_INVALID`） |
| 新增根 `run.sh` | 部署契约 `start=run.sh`：优先 `exec sh dist/run.sh`，退化到 `node dist/server.js`，都缺失则列目录并退出 1 |
| 运维脚本归位 | `backup.sh`、`deploy.sh`、`deploy.bat`、`deploy-docker.sh`、`deploy-vercel.sh`、`push-to-github.sh`、`screenshot-patrol.sh`、`setup-github.sh` 从 `apps/web/scripts/` 移到 `scripts/ops/`（纯移动，内容未改） |
| 凭据出库 | 删除 `apps/web/tests/e2e/.auth/cookies.json`（登录态 Cookie 不再进版本库）；`.gitignore` 补 3 行、`.gitattributes` 补 2 行 |

结果：**仓库根 = 部署源根**，构建/启动/运维三条路径不再分叉。

### 11.2 `0005616`（v5.1 功能提交，1373 个文件入库）

提交信息声明的六项，对应落点：

| 改动项 | 代码落点 |
|---|---|
| RAG 关键词降级 | `lib/rag/engine-v2.ts`：嵌入服务失败时改用 `vectorStore.keywordSearch`，并给出明确降级日志；对应表 `rag_keyword_index` |
| RPA 二维码本地化 | `lib/rpa/credential-store.ts`（凭据加密/本地存储）+ `api/publish/rpa/qrcode`、`api/publish/rpa/login(/callback)`、`api/publish/rpa/publish(/callback)`；表 `rpa_credentials` |
| OpenClaw 防假成功 | `lib/openclaw-tools.ts` + `api/openclaw/{execute,controller,diagnose,task-status,test,trigger-task}` + 4 个 `openclaw-*` 页面，对执行结果做真实性校验而非直接置成功 |
| MCP 工具路由 | `lib/mcp/*`（19 文件：客户端、网关、传输、策略、审批、幂等）+ `api/mcp/{tools,call,approvals}` + 表 `mcp_approvals`、`mcp_idempotency` |
| runner-browser 容器 | `docker-compose.yml` 新增 `zaep-app-browser`（`Dockerfile` target `runner-browser`，含 Chromium，默认端口 5001，`--profile browser` 启用） |
| 密钥环境变量化脱敏 | 根 `build.sh` 从环境变量强校验注入 `DATABASE_URL/JWT_SECRET/ENCRYPTION_KEY/API_SECRET_KEY/SESSION_SECRET_KEY/PASSWORD_SALT`，脚本内不硬编码；仅 5 个 `.env.example` 入库 |

### 11.3 相对 v4.x 的架构演进（据 v4.3/v5.0 文档与代码结构）

| 维度 | v4.x 状态（文档记载） | 当前 v5.0.0/v5.1 |
|---|---|---|
| 工程结构 | 单应用 `src/`，脚本散落、双代码树并存 | pnpm monorepo（`apps/web`）+ Turbo；脚本收敛到 `scripts/ops`；部署契约单一化 |
| 数据持久化 | SQLite + JSON 文件为主，多处"内存态" | PostgreSQL + Drizzle（迁移 96 表）；JSON/SQLite 保留为本地遗留；新增 `app_state_records`、`storage_objects`、幂等表、审计表 |
| 任务执行 | 仅一条 `auto-execute`；ToolRegistry 为空壳；`/api/collaboration` 用 `setTimeout` 假执行；任务列表有 `mockTasks` 兜底 | 两条真实链路（`auto-execute`、`auto-execute-stream`）；5 个内置工具真实实现 + Skill/MCP 工具源；假执行与 mock 兜底移除（异常返回 500） |
| 暂停/中断 | 后端无暂停接口，仅进程内信号 | 新增 `POST /api/tasks/[id]/pause`，`lib/task-control.ts` + Redis 分布式信号，未部署 Redis 自动降级 |
| Skill / MCP | Skill 与任务链路解耦、MCP 仅文案 | Skill 发现/热加载/转工具并与 AgentCollab 打通；MCP 客户端完整实现（stdio + HTTP/SSE）并接入任务链路 |
| 检索 | 单一向量检索 | RAG v2：混合检索 + 关键词降级 + 重排 + 引用表 |
| 发布/可观测 | 基础日志 | Sentry 三端、`lib/telemetry`、`lib/monitoring`、灰度发布 8 张表（切流/阴影比对/回滚/死信）、`self-check` 自治检查 |
| 业务域 | 外贸线索/客户为主 | 完整供应链闭环：销售订单→采购订单→收货→发货跟踪→库存台账/盘点/调拨→结算/成本/利润 |
| 许可 | 未明确 | AGPL-3.0 + 商业授权，且 `lib/licensing` 有运行时校验 |

---

## 12. 整理中发现的待确认项

以下均为"事实记录"，未做任何修改，供后续确认：

1. **git 历史被压缩**：仅 `0005616`、`d9f0adf` 两个提交（1373 个文件一次性入库）。任何"上一版"逐行 diff 都不可得，只能用文档对照。
2. **版本号不一致**：`package.json`/镜像为 `5.0.0`，提交信息称 `v5.1`，目录名 `ZAEP_v5.0.0`。发布口径需统一。
3. **Node 版本口径冲突**：`engines: >=20 <23`、Dockerfile Node 20，README 写 "Node.js 24+"。
4. **README 与实测不符**：称"60+ API 端点"，实际 239 个路由；技术栈表未提 PostgreSQL/Redis/MinIO。
5. **文档时效**：5 篇标 `[文档有误]`、19 篇标 `[部分实现]`；`docs/overview/architecture.md` 仍写 "coze-coding-dev-sdk"、"豆包大模型"、"文件存储 `data/agent_configs.json`"，与现网 PG 架构不符。
6. **运行数据仍在工作区**：`apps/web/data/` 下 `zaep.db`(3.3MB)、`vector-store.db`(2.4MB)、`knowledge_vectors.json`(488KB)、`metrics.json`(241KB) 等未入库但真实存在；`api/auto-save`、`api/accounts`、`lib/account-service`、`lib/agent-tools/tools/data-tools` 仍直接使用 better-sqlite3，需确认是否为有意的降级路径。
7. **调试页混在生产路由**：`/api-test`、`/auto-save-test`、`/repair-loop-test`、`/router-test`、`/self-check` 均在 App Router 内，未做环境隔离。
8. **根目录未归档文档**：`ZAEP_v4.3.0_升级计划书.md`、`ZAEP_错误修复报告.md`、`ZAEP优化改进方案建议书.md`、`ZAEP项目总结报告_第三方检测.docx`、`任晨光_简历数据_2026-07-15_终版.json`、`初赛帖子内容.md` 等直接堆在仓库根，建议迁入 `docs/` 或移出仓库。
9. **设计产物目录**：`zaep-app/`、`shouji/`、`zaep-ui-design/`、`zaep-demo-screenshots/` 为原型/截图产物，与运行代码无关，体积与归属待确认。
10. **`docs/database/schema.md`** 与迁移文件存在字段偏差，建议以 `drizzle/*.sql` 重新生成一次 Schema 文档。
11. **37 张业务表无迁移 DDL**：`shared/business-schema.ts` 声明的 `ai_providers`、`ai_models`、`invoices`、`sales_returns`、`plans`、`shops`、`integration_*`、`webhook_*` 等表既不在 `drizzle/0000–0006`，也不在 `storage/migrations/index.ts`。若线上库可用，说明存在迁移之外的建表途径；否则相关接口（AI 中台、开票/退货、集成、订阅等）会在运行时报错。建议补一条权威迁移。

---

> 本文档仅做代码与文档的整理归档，未改动任何源码、配置或数据。
