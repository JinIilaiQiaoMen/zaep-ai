# ZAEP 数据模型设计（v5.0.0 补充版）

> 文档版本：v1.0  
> 适用代码：`apps/web/src/storage/database/shared/business-schema.ts`  
> 关联文档：[数据库设计](./schema.md)、[功能模块](../overview/modules.md)、[项目架构](../overview/architecture.md)

---

## 1. 文档说明

### 1.1 目标

本文在 ZAEP 现有数据模型基础上，补齐 landing 页面与已实现模块所承诺、但尚未落库的数据结构，形成一套可直接进入开发的结构、字段、关系、状态流转与占位数据规范。

交付物包括：

| 交付物 | 位置 | 说明 |
| --- | --- | --- |
| 数据模型设计文档 | `docs/database/data-model-design.md` | 本文 |
| 补充 schema 代码 | `apps/web/src/storage/database/shared/business-schema.ts` | Drizzle PostgreSQL 表定义、Zod 校验与 TypeScript 类型 |
| Schema 出口 | `apps/web/src/storage/database/shared/schema.ts` | 已追加 `export * from "./business-schema"` |

### 1.2 范围基准

本文只以以下两类事实为范围基准，不引入未承诺的产品能力：

1. **landing 页面描述的产品能力**：智能体引擎、企业知识库、工作流自动化、业务场景模块、多平台集成与 RPA、安全与可观测。
2. **项目中已实现的模块与数据表**：智能体控制台、外贸业务、企业管理、智能营销、数据获取、AI 能力中台、支撑系统。

### 1.3 参考边界

本文参考了公开 ERP 产品常见的业务分层方式（线索 → 商机 → 报价 → 订单 → 履约 → 财务），仅作为**通用业务模式与字段组织思路**的灵感来源。

明确不做以下事情：

- 不复制或复刻任何第三方产品的界面布局、文案、品牌元素、专有命名或商业功能组合；
- 不使用第三方产品独有的指标口径、套餐命名或内部术语；
- 所有表名、字段名、状态值均按 ZAEP 自身业务语义重新命名。

### 1.4 设计原则

| 原则 | 落地方式 |
| --- | --- |
| 先结构、后功能 | 先把实体、关系、状态定义清楚，再开发页面与接口 |
| 金额与数量可追溯 | 统一 `numeric(20, 6)`，显式保存 `currency`、`exchangeRate` |
| 状态只追加、不覆盖 | 订单、库存、审批等关键对象保留状态日志或流水 |
| 幂等优先 | 资金、库存、写工具统一使用 `idempotencyKey` 与去重表 |
| 租户可隔离 | 新增业务表默认包含 `organization_id`，查询必须带租户条件 |
| 结构可扩展 | 状态使用 `varchar` + 常量数组，JSONB 仅承载低频扩展字段 |
| 与现有代码一致 | PostgreSQL + Drizzle，snake_case 列名，varchar(36) 主键 |

---

## 2. 现状盘点

### 2.1 已实现模块

| 模块 | 入口 | 现有能力 | 主要数据表 |
| --- | --- | --- | --- |
| 智能体控制台 | `/agent-console` | 对话、智能体管理、多智能体协作、任务与交付物 | `agents`、`tasks`、`chat_sessions`、`conversation_boxes*`、`task_deliverables` |
| 外贸业务 | `/trade` | 客户、产品、订单、供应商、背调、3D 看板 | `trade_customers`、`trade_products`、`trade_orders`、`trade_suppliers`、`diligence_reports` |
| 企业管理 | `/enterprise` | 组织、招聘、考勤、请假、绩效、薪资、资产 | `departments`、`employees`、`job_positions`、`job_applications`、`attendance_records`、`leave_requests`、`performance_reviews`、`salary_records`、`assets` |
| 智能营销 | `/marketing` | 内容生成、多平台发布、发布任务 | `publish_authorizations`、`publish_tasks`、`publish_content_queue`、`publish_agent_config` |
| 数据获取 | `/data` | 智能采集、批量采集、内容提取、平台账号 | `data_sources`、`crawler_tasks`、`crawler_results`、`platform_accounts` |
| AI 能力中台 | `/ai-hub` | 模型管理、路由展示、用量与成本统计 | `ai_model_call_logs` |
| 支撑系统 | `/support` | 知识库、RBAC、审计、通知、MCP、灰度 | `knowledge_bases`、`documents`、`rag_vectors`、`roles`、`permissions`、`audit_logs`、`notifications`、`mcp_approvals`、`gray_*` |
| 交易内核（已落库） | `/trade` 及 API | 销售订单、采购、库存流水、发货、结算、利润 | `sales_orders*`、`purchase_orders*`、`inventory_*`、`shipments*`、`finance_documents`、`settlements*`、`profit_snapshots` |

### 2.2 已有数据模型清单

按域归类，现有表约 70 张：

| 域 | 已有表 |
| --- | --- |
| 身份与租户 | `users`、`organizations`、`roles`、`permissions`、`role_permissions`、`user_roles`、`accounts`、`sessions`、`verification_tokens` |
| 审计与通知 | `audit_logs`、`notifications` |
| 智能体 | `agents`、`tasks`、`task_deliverables`、`conversations`、`conversation_sessions`、`chat_sessions`、`conversation_boxes`、`conversation_box_agents`、`conversation_box_messages`、`conversation_box_agent_responses`、`agent_api_configs`、`api_execution_logs`、`openclaw_configs` |
| 知识库 | `knowledge_bases`、`documents`、`document_versions`、`document_categories`、`rag_vectors`、`rag_keyword_index` |
| 工作流 | `workflows`、`workflow_executions`、`workflow_step_executions`、`workflow_subscriptions` |
| AI 能力 | `ai_model_call_logs` |
| 企业管理 | `departments`、`employees`、`job_positions`、`job_applications`、`attendance_records`、`leave_requests`、`performance_reviews`、`salary_records`、`assets` |
| 数据分析与采集 | `data_sources`、`analysis_reports`、`crawler_tasks`、`crawler_results`、`platform_accounts` |
| 外贸台账 | `trade_customers`、`trade_products`、`trade_orders`、`trade_suppliers`、`diligence_reports` |
| 库存 | `inventory_warehouses`、`inventory_ledger`、`inventory_idempotency`、`inventory_snapshots`、`inventory_reconciliation_runs`、`inventory_reconciliation_items` |
| 销售与采购 | `sales_orders`、`sales_order_lines`、`sales_order_status_log`、`purchase_orders`、`purchase_order_lines`、`purchase_receipts`、`purchase_receipt_lines`、`purchase_order_status_log` |
| 履约 | `shipments`、`shipment_lines`、`tracking_events` |
| 财务 | `finance_documents`、`cost_allocations`、`settlements`、`settlement_allocations`、`profit_snapshots`、`trade_idempotency` |
| 营销发布 | `publish_authorizations`、`publish_tasks`、`publish_content_queue`、`publish_agent_config` |
| MCP 与灰度 | `mcp_approvals`、`mcp_idempotency`、`gray_flags`、`gray_tenant_stages`、`gray_shadow_runs`、`gray_shadow_diffs`、`gray_metric_snapshots`、`gray_rollback_events`、`gray_dead_letters`、`gray_cutovers` |
| 基础设施 | `app_state_records`、`storage_objects`、`auto_saves`、`seed_status` |

### 2.3 现有设计约定

| 项 | 约定 |
| --- | --- |
| 数据库 | PostgreSQL 15+ |
| ORM | Drizzle ORM |
| Schema 入口 | `shared/schema.ts`，末尾统一导出 `persistence-schema.ts` 与 `business-schema.ts` |
| 表名/列名 | snake_case |
| TypeScript 字段 | camelCase |
| 主键 | `varchar(36)` + `gen_random_uuid()` |
| 时间 | `timestamp with time zone`，创建时间默认 `now()` |
| 金额/数量 | `numeric(20, 6)`，默认 `"0"` |
| 扩展字段 | `jsonb`，用于低频、非检索字段 |
| 关联 | 以 `*_id` 逻辑外键表达，现有 schema 基本不建数据库级外键 |
| 状态 | `varchar(20)`，配套常量数组作为占位枚举 |
| 租户 | 部分表已有 `organization_id`，但覆盖不完整 |

### 2.4 现有模型的主要问题

| 问题 | 具体表现 | 影响 |
| --- | --- | --- |
| 能力有页面、无持久化 | AI 模型与路由、知识库权限、工作流触发器、套餐订阅 | 页面只能读静态配置或内存数据，无法多租户运营 |
| 业务链路断点 | 缺线索、跟进、邮件、报价、店铺、渠道商品映射 | 外贸链路只能从“客户/订单”开始，前端线索页无处落库 |
| 履约单据不全 | 只有发货，没有调拨单、盘点单、销售退货 | 库存流水缺少业务单据来源，账实追溯不完整 |
| 财务只到结算 | 没有应收应付、收付款、核销 | 无法形成“订单 → 应收 → 回款 → 利润”闭环 |
| 营销只有发布 | 没有评论/私信互动与发布指标 | 自动回复与效果分析无数据结构 |
| 集成配置散落 | 飞书/邮件等连接缺少统一连接器与同步日志 | 集成状态、失败重试不可观测 |
| 工作流定义不可版本化 | `workflows.nodes/edges` 为可变 JSON | 无法回滚、审计、灰度发布 |
| 多租户与计费缺失 | 组织成员、邀请、套餐、订阅、配额未落库 | SaaS 化缺少基础数据结构 |
| AI 成本不可治理 | 只有调用日志，没有模型、路由、配额 | 无法按租户/模型配置预算与降级策略 |

---

## 3. 缺口清单

| 编号 | 能力域 | landing / 模块承诺 | 现有支撑 | 缺口 | 影响 | 优先级 |
| --- | --- | --- | --- | --- | --- | --- |
| G1 | 智能体引擎 | 多模型接入、多模型路由 | 仅 `ai_model_call_logs` | 供应商、模型、路由、路由目标 | 无法配置路由策略与模型主数据 | P0 |
| G2 | AI 可观测 | 用量与成本分析 | 调用日志 | 用量配额、超限动作 | 无法做租户预算与降级 | P1 |
| G3 | 知识沉淀 | 提示词持续沉淀 | 无 | 提示词模板与版本 | 提示词散落在代码/页面 | P1 |
| G4 | 企业知识库 | 按组织范围控制访问权限 | `knowledge_bases` | 知识库成员/角色/部门授权 | 无法实现细粒度权限 | P0 |
| G5 | 企业知识库 | 文档解析、OCR、向量化 | `documents.status` | 文档处理流水（解析/OCR/切片/向量） | 处理过程不可观测、失败不可重试 | P0 |
| G6 | 企业知识库 | 回答带引用溯源 | `rag_vectors` | 对话消息与引用片段关联 | 无法展示“答案出自哪一段” | P0 |
| G7 | 工作流自动化 | 拖拽画布、条件/并行/循环 | `workflows.nodes/edges` | 工作流版本快照 | 无法回滚、审计、灰度 | P1 |
| G8 | 工作流自动化 | 定时与事件触发 | `trigger_config` JSON | 触发器实体、下次执行时间 | 调度器无稳定数据源 | P0 |
| G9 | 外贸业务 | 线索管理 | 无 | 线索、跟进记录 | 线索页无落库结构 | P0 |
| G10 | 外贸业务 | 邮件触达 | 无 | 邮件实体、线程、意图、状态 | 邮件中心无法持久化 | P0 |
| G11 | 外贸业务 | 订单跟进 | `trade_orders`、`sales_orders` | 报价单与报价行 | 报价 → 订单链路缺失 | P1 |
| G12 | 多平台集成 | 多平台店铺与商品 | `sales_orders.shopId` 字符串 | 店铺主数据、渠道商品映射 | 多平台订单/商品无法归一 | P0 |
| G13 | 库存 | 多仓、调拨、盘点 | 库存流水/快照 | 调拨单、盘点单 | 流水缺少业务单据来源 | P1 |
| G14 | 订单 | 退款/退货 | 无 | 销售退货单与退货行 | 售后退款无结构 | P1 |
| G15 | 财务 | 回款核销、应收应付 | `settlements`、`finance_documents` | 发票、收付款、核销 | 无法形成回款闭环 | P0 |
| G16 | 营销 | 自动处理评论与私信 | `publish_tasks` | 互动消息与回复 | 评论/私信无落库 | P1 |
| G17 | 营销 | 发布效果分析 | 无 | 发布指标快照 | 无法按内容统计效果 | P1 |
| G18 | 多平台集成 | 飞书、邮件等集成 | `data_sources`、`platform_accounts` | 统一连接器与同步日志 | 集成状态不可观测 | P1 |
| G19 | 自动化 | 事件驱动、Webhook | `workflow_subscriptions` | Webhook 端点与投递记录 | 事件无法重试与追踪 | P1 |
| G20 | 安全与租户 | 多租户隔离 | `organizations` | 组织成员、邀请 | 多组织协作缺失 | P0 |
| G21 | 商业化 | 定价与套餐 | `organizations.plan` 字符串 | 套餐、订阅、周期 | 无法承载 landing 定价页 | P1 |

---

## 4. 总体设计

### 4.1 分层结构

```text
┌──────────────────────────────────────────────────────────────┐
│ 商业化层：plans / subscriptions / ai_usage_quotas            │
├──────────────────────────────────────────────────────────────┤
│ 租户与身份层：organizations / organization_members / roles   │
├──────────────────────────────────────────────────────────────┤
│ AI 编排层：ai_providers / ai_models / ai_model_routes /      │
│            prompt_templates / agents / workflows             │
├──────────────────────────────────────────────────────────────┤
│ 知识与内容层：knowledge_bases / documents / rag_vectors /    │
│               chat_message_citations / publish_*             │
├──────────────────────────────────────────────────────────────┤
│ 业务交易层：trade_leads / quotations / sales_orders /        │
│            purchase_orders / inventory_* / shipments /       │
│            sales_returns / invoices / payments               │
├──────────────────────────────────────────────────────────────┤
│ 集成与事件层：integration_connections / webhook_endpoints /  │
│               workflow_triggers / workflow_versions          │
├──────────────────────────────────────────────────────────────┤
│ 基础设施层：audit_logs / notifications / storage_objects /   │
│            idempotency / gray_*                              │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 跨模块关系总览

```mermaid
erDiagram
  organizations ||--o{ organization_members : has
  organizations ||--o{ subscriptions : subscribes
  plans ||--o{ subscriptions : defines
  organizations ||--o{ ai_providers : owns
  ai_providers ||--o{ ai_models : provides
  ai_model_routes ||--o{ ai_model_route_targets : contains
  ai_models ||--o{ ai_model_route_targets : targeted
  knowledge_bases ||--o{ knowledge_base_members : grants
  knowledge_bases ||--o{ documents : contains
  documents ||--o{ document_process_jobs : processes
  chat_sessions ||--o{ chat_message_citations : cites
  documents ||--o{ chat_message_citations : referenced

  workflows ||--o{ workflow_versions : versions
  workflows ||--o{ workflow_triggers : triggers

  shops ||--o{ product_channel_mappings : maps
  trade_products ||--o{ product_channel_mappings : sells
  trade_leads ||--o{ trade_follow_ups : follows
  trade_leads ||--o{ trade_quotations : quotes
  trade_customers ||--o{ trade_quotations : receives
  trade_quotations ||--o{ trade_quotation_lines : contains
  trade_customers ||--o{ trade_emails : communicates

  sales_orders ||--o{ sales_returns : refunds
  sales_returns ||--o{ sales_return_lines : contains
  inventory_warehouses ||--o{ inventory_transfers : from_to
  inventory_transfers ||--o{ inventory_transfer_lines : contains
  inventory_counts ||--o{ inventory_count_lines : contains

  sales_orders ||--o{ invoices : receivable
  purchase_orders ||--o{ invoices : payable
  invoices ||--o{ payment_allocations : allocated
  payments ||--o{ payment_allocations : allocates

  publish_tasks ||--o{ publish_interactions : receives
  publish_tasks ||--o{ publish_metrics : measures

  integration_connections ||--o{ integration_sync_logs : logs
  webhook_endpoints ||--o{ webhook_deliveries : delivers
```

### 4.3 通用字段规范

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | varchar(36) | 主键，UUID |
| `organization_id` | varchar(36) | 租户隔离键；新增业务表默认包含 |
| `*_number` | varchar(64) | 业务单号，唯一索引，生成规则由服务端统一 |
| `status` | varchar(20) | 状态值，取值见各模块常量数组 |
| `currency` | varchar(8) | ISO 4217，默认 CNY 或业务币种 |
| `exchange_rate` | numeric(20,6) | 对本位币汇率，默认 1 |
| `amount` / `quantity` | numeric(20,6) | 金额与数量统一精度 |
| `created_by` | varchar(128) | 创建人，兼容用户 ID 与系统标识 |
| `created_at` / `updated_at` | timestamptz | 创建/更新时间 |
| `idempotency_key` | varchar(128) | 幂等键，资金/库存/写操作必备 |
| `metadata` | jsonb | 低频扩展字段，不参与核心检索 |

### 4.4 状态与枚举规范

- 状态列统一使用 `varchar`，不建 PostgreSQL ENUM，避免迁移时锁表与扩展困难。
- 每个状态域在 schema 文件中导出常量数组，例如 `TRADE_LEAD_STATUSES`，前端下拉、后端校验、文档共用同一份定义。
- 状态迁移必须由服务层校验，禁止接口直接改状态；关键对象保留状态日志（已有 `sales_order_status_log`、`purchase_order_status_log`）。
- 状态命名使用小写蛇形，语义单一，例如 `pending_review`、`in_transit`、`past_due`。

### 4.5 租户隔离规则

1. 所有新增业务表包含 `organization_id`；知识库、AI 供应商、店铺、线索、单据等均按租户隔离。
2. 查询必须同时带 `organization_id` 与业务主键，禁止只按 `id` 查询。
3. 唯一索引优先使用 `(organization_id, 业务键)` 组合，避免跨租户冲突。
4. 平台级共享数据（如系统套餐 `plans`）不强制租户字段，由平台管理员维护。
5. 已有表若暂未包含 `organization_id`，在迁移阶段按业务优先级逐步补齐，不阻塞新表落地。

### 4.6 幂等、金额与库存规则

| 规则 | 说明 |
| --- | --- |
| 幂等键 | 订单、采购、发货、退货、调拨、收付款写入前先查 `*_idempotency` 或业务表唯一键 |
| 状态机约束 | 非法迁移直接拒绝，例如已取消订单不能再次发货 |
| 库存真相 | `inventory_ledger` 为唯一真相，`inventory_snapshots` 为对账加速；调拨/盘点必须生成流水 |
| 金额口径 | 应收 = 发票金额；已收 = 核销金额；余额 = 应收 − 已收 |
| 汇率 | 单据保存发生日汇率；报表按统一汇率口径折算 |
| 删除 | 业务单据不做物理删除，使用 `cancelled` / `void` / `archived` 状态 |

---

## 5. 模块设计

> 以下字段表列出核心字段；完整字段、索引与 Zod Schema 以 `business-schema.ts` 为准。所有新表均使用 `varchar(36)` 主键与 `timestamptz` 时间字段。

### 5.1 AI 能力层

#### 5.1.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `ai_providers` | 模型供应商与连接配置 | 1:N `ai_models` |
| `ai_models` | 模型主数据、能力与价格 | N:1 `ai_providers`；N:M 路由目标 |
| `ai_model_routes` | 路由策略（按用途） | 1:N `ai_model_route_targets` |
| `ai_model_route_targets` | 路由目标模型、权重、降级顺序 | N:1 `ai_model_routes`、`ai_models` |
| `ai_usage_quotas` | 租户/用户/智能体用量配额 | N:1 `organizations` |
| `prompt_templates` | 提示词模板与版本 | N:1 `organizations` |

#### 5.1.2 核心字段

`ai_providers`

| 字段 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `name` | varchar(128) | 是 | - | 供应商显示名，租户内唯一 |
| `provider_type` | varchar(32) | 是 | - | openai / anthropic / doubao / deepseek / azure_openai / ollama / custom |
| `base_url` | text | 否 | - | 兼容网关地址 |
| `api_key_encrypted` | text | 否 | - | 密钥密文或密钥引用，禁止明文 |
| `priority` / `weight` | integer | 是 | 100 / 1 | 路由排序与权重 |
| `status` | varchar(20) | 是 | active | active / disabled / degraded |
| `health_status` | varchar(20) | 是 | unknown | healthy / degraded / unhealthy / unknown |
| `rate_limit_per_min` | integer | 否 | - | 供应商级限流 |
| `timeout_ms` | integer | 是 | 30000 | 请求超时 |

`ai_models`

| 字段 | 类型 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `provider_id` | varchar(36) | 是 | - | 所属供应商 |
| `model_key` | varchar(128) | 是 | - | 供应商模型标识 |
| `display_name` | varchar(128) | 是 | - | 展示名 |
| `model_type` | varchar(20) | 是 | chat | chat / embedding / rerank / image / vision / audio |
| `capabilities` | jsonb | 否 | [] | tool_calling、json_mode、vision、streaming、reasoning |
| `context_window` / `max_output_tokens` | integer | 否 | - | 上下文与输出上限 |
| `input_price_per_1k` / `output_price_per_1k` | numeric(20,6) | 是 | 0 | 每 1K token 价格 |
| `is_default` | boolean | 是 | false | 同类型默认模型 |

`ai_model_routes` / `ai_model_route_targets`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `purpose` | varchar(32) | chat / embedding / vision / image / summarize / classify / agent |
| `strategy` | varchar(20) | priority / weighted / round_robin / least_latency / cost_first |
| `config` | jsonb | 重试、超时、预算保护、失败降级开关 |
| `route_id` / `model_id` | varchar(36) | 路由与目标模型 |
| `priority` / `weight` / `fallback_order` | integer | 选择顺序、权重、降级顺序 |
| `conditions` | jsonb | token 阈值、标签、租户、业务场景等条件 |

`ai_usage_quotas`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `scope` / `scope_id` | varchar | organization / user / agent / api_key |
| `metric` | varchar(32) | tokens / requests / cost / conversations / storage |
| `period` | varchar(20) | daily / monthly / rolling_30d / total |
| `limit_value` / `used_value` | numeric(20,6) | 限额与已用量 |
| `alert_threshold` | integer | 告警阈值百分比，默认 80 |
| `action_on_exceed` | varchar(20) | notify / degrade / block |

#### 5.1.3 状态流转

```mermaid
stateDiagram-v2
  [*] --> active: 创建供应商
  active --> degraded: 健康检查失败/错误率升高
  degraded --> active: 健康恢复
  active --> disabled: 管理员停用
  degraded --> disabled: 持续不可用
  disabled --> active: 重新启用

  [*] --> normal: 配额周期开始
  normal --> warning: used >= alertThreshold
  warning --> exceeded: used >= limit
  exceeded --> normal: 新周期重置
```

路由请求建议流程：

1. 业务传入 `purpose` 与租户。
2. 查 `ai_model_routes` 选中启用路由。
3. 按 `strategy` 从 `ai_model_route_targets` 选取目标。
4. 调用失败时按 `fallback_order` 降级。
5. 调用结果写 `ai_model_call_logs`，并累加 `ai_usage_quotas.used_value`。
6. 超限按 `action_on_exceed` 执行通知、降级或阻断。

#### 5.1.4 占位数据

```json
{
  "provider": {
    "name": "primary-openai-compatible",
    "providerType": "openai",
    "baseUrl": "https://api.example.com/v1",
    "priority": 100,
    "weight": 1,
    "status": "active",
    "timeoutMs": 30000
  },
  "models": [
    { "modelKey": "chat-large", "displayName": "Chat Large", "modelType": "chat", "capabilities": ["tool_calling", "streaming"], "contextWindow": 128000 },
    { "modelKey": "embedding-small", "displayName": "Embedding Small", "modelType": "embedding", "contextWindow": 8192 }
  ],
  "route": {
    "name": "default-chat",
    "purpose": "chat",
    "strategy": "priority",
    "isDefault": true,
    "config": { "maxRetries": 2, "timeoutMs": 30000, "fallbackOnError": true }
  },
  "quota": {
    "scope": "organization",
    "metric": "cost",
    "period": "monthly",
    "limitValue": 1000,
    "unit": "CNY",
    "alertThreshold": 80,
    "actionOnExceed": "degrade"
  }
}
```

---

### 5.2 知识库增强

#### 5.2.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `knowledge_base_members` | 知识库成员与权限 | N:1 `knowledge_bases` |
| `document_process_jobs` | 文档解析/OCR/切片/向量化流水 | N:1 `documents` |
| `chat_message_citations` | 回答引用溯源 | N:1 `chat_sessions`、`documents`、`rag_vectors` |

#### 5.2.2 核心字段

`knowledge_base_members`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `knowledge_base_id` | varchar(36) | 知识库 ID |
| `member_type` | varchar(20) | user / role / department / organization |
| `member_id` | varchar(36) | 成员 ID |
| `permission` | varchar(20) | read / write / admin |
| `granted_by` | varchar(36) | 授权人 |

唯一键：`(knowledge_base_id, member_type, member_id)`。

`document_process_jobs`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `document_id` | varchar(36) | 文档 ID |
| `stage` | varchar(20) | parse / ocr / chunk / embed / index |
| `status` | varchar(20) | pending / running / succeeded / failed / skipped |
| `engine` | varchar(64) | 解析器、OCR 引擎、Embedding 模型标识 |
| `attempts` | integer | 重试次数 |
| `output` | jsonb | 页数、切片数、token 数、向量维度等 |
| `error_message` | text | 失败原因 |

`chat_message_citations`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `session_id` | varchar(36) | 会话 ID（`chat_sessions.id`） |
| `message_id` | varchar(64) | 消息 ID（消息 JSON 内的稳定标识） |
| `document_id` / `chunk_id` | varchar | 文档与切片 |
| `document_name` | varchar(256) | 文档名快照 |
| `snippet` | text | 引用片段 |
| `score` | numeric(10,6) | 检索得分 |
| `rank` | integer | 引用排序 |

#### 5.2.3 状态流转

```mermaid
stateDiagram-v2
  [*] --> pending: 上传文档
  pending --> running: 调度解析
  running --> succeeded: 阶段完成
  running --> failed: 解析/OCR/向量化失败
  failed --> running: 重试
  succeeded --> [*]: 进入下一阶段或完成
```

一个文档会依次产生 `parse → ocr（可选）→ chunk → embed → index` 多条 job；前端按 `stage` 展示处理进度。

权限判断顺序建议：

1. 组织管理员 / 知识库 `admin` 直接通过；
2. 用户级授权优先于角色级、部门级；
3. 未命中任何授权时拒绝；
4. 检索结果只返回当前用户有权访问的文档切片。

#### 5.2.4 占位数据

```json
{
  "member": {
    "memberType": "department",
    "memberId": "dept-sales",
    "permission": "read"
  },
  "processJobs": [
    { "stage": "parse", "status": "succeeded", "engine": "pdf-parser" },
    { "stage": "ocr", "status": "skipped", "engine": "" },
    { "stage": "chunk", "status": "succeeded", "engine": "semantic-chunker" },
    { "stage": "embed", "status": "succeeded", "engine": "embedding-small" },
    { "stage": "index", "status": "succeeded", "engine": "pgvector" }
  ],
  "citation": {
    "documentName": "产品手册.pdf",
    "snippet": "……支持多语言与批量导入……",
    "score": 0.8731,
    "rank": 1
  }
}
```

---

### 5.3 工作流增强

#### 5.3.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `workflow_versions` | 工作流定义快照与发布版本 | N:1 `workflows` |
| `workflow_triggers` | 定时、事件、Webhook 触发器 | N:1 `workflows` |

#### 5.3.2 核心字段

`workflow_versions`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `workflow_id` | varchar(36) | 工作流 ID |
| `version` | integer | 版本号，从 1 递增 |
| `status` | varchar(20) | draft / published / archived |
| `nodes` / `edges` | jsonb | 画布节点与连线快照 |
| `trigger_config` | jsonb | 触发器配置快照 |
| `variables` | jsonb | 变量定义快照 |
| `change_summary` | text | 变更说明 |
| `published_at` | timestamptz | 发布时间 |

唯一键：`(workflow_id, version)`。

`workflow_triggers`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `workflow_id` | varchar(36) | 工作流 ID |
| `type` | varchar(20) | cron / interval / webhook / event / manual |
| `config` | jsonb | cron、时区、事件类型、Webhook 密钥、过滤条件 |
| `is_active` | boolean | 是否启用 |
| `next_run_at` | timestamptz | 下次执行时间，供调度器扫描 |
| `last_status` | varchar(20) | 最近一次触发结果 |
| `failure_count` | integer | 连续失败次数 |

#### 5.3.3 状态流转

```mermaid
stateDiagram-v2
  [*] --> draft: 创建/编辑
  draft --> published: 发布版本
  published --> archived: 归档
  published --> draft: 基于已发布版本继续编辑
  archived --> draft: 恢复为新版本
```

触发器状态：

```text
is_active=true  → 调度器可扫描 next_run_at
is_active=false → 暂停，不再产生执行记录
failure_count 超过阈值 → 自动暂停并通知
```

执行记录沿用现有 `workflow_executions`、`workflow_step_executions`：
`pending → running → completed / failed / cancelled / paused`。

#### 5.3.4 占位数据

```json
{
  "version": {
    "version": 1,
    "status": "published",
    "changeSummary": "初始化版本",
    "nodes": [
      { "id": "start", "type": "trigger", "name": "开始", "position": { "x": 0, "y": 0 }, "config": {}, "inputs": [], "outputs": ["n1"] },
      { "id": "n1", "type": "llm", "name": "生成摘要", "position": { "x": 240, "y": 0 }, "config": { "route": "default-chat" }, "inputs": ["start"], "outputs": ["end"] }
    ],
    "edges": [{ "id": "e1", "source": "start", "target": "n1" }]
  },
  "trigger": {
    "type": "cron",
    "name": "每日 9 点汇总",
    "config": { "cron": "0 9 * * *", "timezone": "Asia/Shanghai" },
    "isActive": true
  }
}
```

---

### 5.4 外贸业务

#### 5.4.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `shops` | 多平台店铺主数据 | N:1 `organizations`；1:N 渠道商品映射 |
| `trade_leads` | 销售线索 | 可转 `trade_customers` |
| `trade_follow_ups` | 线索/客户跟进记录 | N:1 `trade_leads` / `trade_customers` |
| `trade_emails` | 商务邮件与线程 | N:1 `trade_leads` / `trade_customers` |
| `trade_quotations` | 报价单 | N:1 线索/客户；1:N 报价行 |
| `trade_quotation_lines` | 报价明细 | N:1 `trade_quotations` |
| `product_channel_mappings` | 商品与渠道 SKU 映射 | N:1 `trade_products`、`shops` |

#### 5.4.2 核心字段

`shops`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `platform` | varchar(32) | amazon / tiktok_shop / temu / shein / shopify / xiaohongshu / douyin / independent |
| `name` / `code` | varchar | 店铺名称与内部编码 |
| `seller_id` | varchar(128) | 平台卖家 ID |
| `currency` / `timezone` | varchar | 店铺结算币种与时区 |
| `warehouse_id` | varchar(36) | 默认发货仓 |
| `auth_id` | varchar(36) | 关联平台账号或发布授权 |
| `status` | varchar(20) | active / paused / closed |

`trade_leads`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` / `company` | varchar | 联系人与公司 |
| `country` / `industry` | varchar | 国家与行业 |
| `email` / `phone` / `website` | varchar | 联系方式 |
| `source` | varchar(32) | website / referral / exhibition / linkedin / crawler / import / manual |
| `status` | varchar(20) | new / contacted / qualified / proposal / negotiation / converted / lost / invalid |
| `score` | integer | 线索评分 0–100 |
| `owner_id` | varchar(36) | 负责人 |
| `converted_customer_id` | varchar(36) | 转化后的客户 ID |
| `last_contact_at` / `next_follow_up_at` | timestamptz | 最近联系与下次跟进 |

`trade_follow_ups`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `lead_id` / `customer_id` | varchar(36) | 至少一个非空 |
| `type` | varchar(20) | email / call / meeting / whatsapp / wechat / note / task |
| `subject` / `content` | varchar/text | 主题与内容 |
| `outcome` | varchar(32) | 结果，如 no_answer、interested、quoted |
| `next_action` / `next_follow_up_at` | varchar/timestamptz | 下一步动作与时间 |

`trade_emails`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `direction` | varchar(10) | inbound / outbound |
| `thread_id` / `message_id` | varchar | 线程与邮件标识，用于去重 |
| `from_address` / `to_address` / `cc_address` / `bcc_address` | varchar/text | 收发件人 |
| `subject` / `body_text` / `body_html` | varchar/text | 邮件内容 |
| `intent` | varchar(32) | inquiry / quotation / order / followup / complaint / unsubscribe / other |
| `status` | varchar(20) | draft / queued / sent / delivered / opened / replied / bounced / failed |
| `sent_at` / `received_at` | timestamptz | 发送与接收时间 |

`trade_quotations` / `trade_quotation_lines`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `quote_number` | varchar(64) | 报价单号，唯一 |
| `lead_id` / `customer_id` | varchar(36) | 报价对象 |
| `currency` / `exchange_rate` | varchar/numeric | 报价币种与汇率 |
| `valid_until` | date | 有效期 |
| `total_amount` | numeric(20,6) | 报价总额 |
| `status` | varchar(20) | draft / sent / accepted / rejected / expired / converted |
| `quantity` / `unit_price` / `discount_rate` / `amount` | numeric | 行级数量、单价、折扣与金额 |

#### 5.4.3 状态流转

线索：

```mermaid
stateDiagram-v2
  [*] --> new: 录入/采集
  new --> contacted: 首次触达
  contacted --> qualified: 确认需求与预算
  qualified --> proposal: 发送方案/报价
  proposal --> negotiation: 商务谈判
  negotiation --> converted: 转为客户
  new --> invalid: 无效线索
  contacted --> lost: 明确放弃
  qualified --> lost: 长期无响应
  proposal --> lost: 报价未接受
  negotiation --> lost: 谈判失败
```

报价单：

```text
draft → sent → accepted → converted
             ↘ rejected
             ↘ expired
```

邮件：

```text
draft → queued → sent → delivered → opened → replied
                         ↘ bounced
                         ↘ failed
```

转化规则：
- 线索状态改为 `converted` 时，创建或关联 `trade_customers`，写入 `converted_customer_id`。
- 报价单 `accepted` 后可一键生成 `sales_orders`，报价行映射为订单行。
- 邮件 `replied` 自动生成一条 `trade_follow_ups`。

#### 5.4.4 占位数据

```json
{
  "shop": {
    "platform": "amazon",
    "name": "US Store",
    "code": "US-01",
    "country": "US",
    "currency": "USD",
    "timezone": "America/Los_Angeles",
    "status": "active"
  },
  "lead": {
    "name": "Alex Chen",
    "company": "Example Trading LLC",
    "country": "US",
    "industry": "Home & Kitchen",
    "source": "exhibition",
    "status": "qualified",
    "score": 82,
    "tags": ["high-intent", "bulk-order"]
  },
  "followUp": {
    "type": "email",
    "subject": "Quotation for sample order",
    "outcome": "interested",
    "nextAction": "确认样品数量",
    "nextFollowUpAt": "2026-12-08T09:00:00+08:00"
  },
  "quotation": {
    "quoteNumber": "QT-2026-0001",
    "currency": "USD",
    "status": "sent",
    "lines": [
      { "sku": "SKU-001", "quantity": 500, "unitPrice": 12.5, "amount": 6250 }
    ]
  }
}
```

---

### 5.5 履约补充：调拨、盘点、销售退货

#### 5.5.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `inventory_transfers` | 仓库间调拨单 | N:1 源仓/目标仓 |
| `inventory_transfer_lines` | 调拨明细 | N:1 `inventory_transfers` |
| `inventory_counts` | 盘点单 | N:1 仓库 |
| `inventory_count_lines` | 盘点明细与差异 | N:1 `inventory_counts` |
| `sales_returns` | 销售退货/退款单 | N:1 `sales_orders` |
| `sales_return_lines` | 退货明细 | N:1 `sales_returns` |

#### 5.5.2 核心字段

`inventory_transfers`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `transfer_number` | varchar(64) | 调拨单号，唯一 |
| `from_warehouse_id` / `to_warehouse_id` | varchar(36) | 源仓与目标仓 |
| `status` | varchar(20) | draft / pending / approved / in_transit / received / cancelled |
| `requested_by` / `approved_by` | varchar(128) | 申请人/审批人 |
| `shipped_at` / `received_at` | timestamptz | 发出与到仓时间 |
| `idempotency_key` | varchar(128) | 幂等键 |

`inventory_transfer_lines`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `sku` | varchar(128) | SKU |
| `quantity` / `shipped_quantity` / `received_quantity` | numeric(20,6) | 计划、发出、实收数量 |
| `batch_no` | varchar(64) | 批次 |
| `unit_cost` | numeric(20,6) | 成本，供调拨成本结转 |

`inventory_counts` / `inventory_count_lines`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `count_number` | varchar(64) | 盘点单号 |
| `warehouse_id` | varchar(36) | 盘点仓库 |
| `type` | varchar(20) | full / cycle / spot |
| `status` | varchar(20) | draft / counting / pending_review / adjusted / cancelled |
| `system_quantity` / `counted_quantity` / `variance` | numeric(20,6) | 系统数、实盘数、差异 |
| `adjustment_ledger_id` | varchar(36) | 差异调整生成的库存流水 |

`sales_returns` / `sales_return_lines`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `return_number` | varchar(64) | 退货单号 |
| `order_id` / `order_number` | varchar | 原销售订单 |
| `return_type` | varchar(20) | refund / return / return_refund / exchange |
| `status` | varchar(20) | requested / approved / rejected / received / refunded / completed / cancelled |
| `quantity` / `unit_price` / `amount` | numeric | 退货行金额 |
| `restock` | boolean | 是否回库 |
| `condition` | varchar(32) | 良品/残次等 |

#### 5.5.3 状态流转

调拨：

```text
draft → pending → approved → in_transit → received
   ↘ cancelled（任意未发出状态）
```

- `approved` 时锁定源仓库存；
- `in_transit` 时生成源仓出库流水与在途库存；
- `received` 时生成目标仓入库流水，释放或结转在途。

盘点：

```text
draft → counting → pending_review → adjusted
   ↘ cancelled
```

- `pending_review` 前允许修改实盘数；
- `adjusted` 时按差异生成 `inventory_ledger`，并写回 `adjustment_ledger_id`；
- 差异超过阈值时进入审批或告警。

销售退货：

```text
requested → approved → received → refunded → completed
      ↘ rejected
      ↘ cancelled
```

- `approved` 后可生成退货入库或残次入库；
- `refunded` 时生成付款/退款记录（与财务模块联动）；
- `completed` 后关闭售后单。

#### 5.5.4 占位数据

```json
{
  "transfer": {
    "transferNumber": "TR-2026-0001",
    "status": "in_transit",
    "lines": [
      { "sku": "SKU-001", "quantity": 100, "shippedQuantity": 100, "receivedQuantity": 0, "batchNo": "B20261201" }
    ]
  },
  "count": {
    "countNumber": "CT-2026-0001",
    "type": "cycle",
    "status": "counting",
    "lines": [
      { "sku": "SKU-001", "systemQuantity": 100, "countedQuantity": 98, "variance": -2 }
    ]
  },
  "salesReturn": {
    "returnNumber": "RT-2026-0001",
    "returnType": "return_refund",
    "status": "requested",
    "lines": [
      { "sku": "SKU-001", "quantity": 2, "unitPrice": 12.5, "amount": 25, "restock": true }
    ]
  }
}
```

---

### 5.6 财务补充：应收应付、收付款、核销

#### 5.6.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `invoices` | 应收/应付发票 | N:1 订单/采购单/结算单 |
| `payments` | 收款/付款单 | N:1 客户/供应商/平台 |
| `payment_allocations` | 收付款与发票核销 | N:1 `payments`、`invoices` |

#### 5.6.2 核心字段

`invoices`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `invoice_number` | varchar(64) | 发票号，唯一 |
| `direction` | varchar(20) | receivable / payable |
| `ref_type` / `ref_id` / `ref_number` | varchar | 来源单据类型、ID、单号 |
| `partner_type` / `partner_id` / `partner_name` | varchar | 客户/供应商/平台 |
| `currency` / `exchange_rate` | varchar/numeric | 币种与汇率 |
| `amount` / `paid_amount` / `balance_amount` | numeric(20,6) | 应收、已收、余额 |
| `issue_date` / `due_date` | date | 开票日与到期日 |
| `status` | varchar(20) | draft / open / partial / paid / overdue / void |

`payments`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `payment_number` | varchar(64) | 收付款单号 |
| `direction` | varchar(20) | receipt（收款）/ payment（付款） |
| `method` | varchar(32) | bank_transfer / alipay / wechat / paypal / stripe / cash / other |
| `currency` / `exchange_rate` / `amount` | varchar/numeric | 币种、汇率、金额 |
| `paid_at` | timestamptz | 实际收付时间 |
| `status` | varchar(20) | pending / confirmed / failed / cancelled |
| `reference_no` / `voucher_url` | varchar/text | 银行流水号与凭证 |

`payment_allocations`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `payment_id` / `invoice_id` | varchar(36) | 收付款单与发票 |
| `amount` | numeric(20,6) | 本次核销金额 |
| `diff` | numeric(20,6) | 核销差异 |

唯一键：`(payment_id, invoice_id)`。

#### 5.6.3 状态流转

发票：

```text
draft → open → partial → paid
          ↘ overdue（到期未清）
          ↘ void（作废）
```

收付款：

```text
pending → confirmed
    ↘ failed
    ↘ cancelled
```

核销规则：

1. 收款 `confirmed` 后，按发票到期日与金额生成核销建议；
2. 单张收款可核销多张发票，单张发票也可多次核销；
3. 每次核销更新发票 `paid_amount`、`balance_amount` 与状态；
4. 差异写入 `diff`，按“时间差 / 金额差 / 缺失”分类处理；
5. 已核销金额不得超过发票余额。

#### 5.6.4 占位数据

```json
{
  "invoice": {
    "invoiceNumber": "INV-AR-2026-0001",
    "direction": "receivable",
    "refType": "sales_order",
    "currency": "USD",
    "amount": 6250,
    "paidAmount": 0,
    "balanceAmount": 6250,
    "status": "open",
    "dueDate": "2027-01-05"
  },
  "payment": {
    "paymentNumber": "PAY-IN-2026-0001",
    "direction": "receipt",
    "method": "bank_transfer",
    "currency": "USD",
    "amount": 6250,
    "status": "confirmed"
  },
  "allocation": { "amount": 6250, "diff": 0 }
}
```

---

### 5.7 营销发布补充

#### 5.7.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `publish_interactions` | 评论、私信、提及、评价与回复 | N:1 `publish_tasks` |
| `publish_metrics` | 发布内容效果指标快照 | N:1 `publish_tasks` |

#### 5.7.2 核心字段

`publish_interactions`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `platform` / `publish_task_id` | varchar | 平台与发布任务 |
| `type` | varchar(20) | comment / dm / mention / review |
| `external_id` | varchar(128) | 平台侧互动 ID，`(platform, external_id)` 唯一 |
| `parent_external_id` | varchar(128) | 父评论/会话 ID |
| `author_name` / `author_id` | varchar | 互动用户 |
| `content` | text | 互动内容 |
| `sentiment` | varchar(20) | positive / neutral / negative / unknown |
| `intent` | varchar(32) | 咨询、投诉、购买意向等 |
| `status` | varchar(20) | pending / replied / ignored / failed |
| `reply_content` / `replied_at` | text/timestamptz | 回复内容与时间 |
| `assigned_agent_id` | varchar(36) | 负责回复的智能体 |

`publish_metrics`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `publish_task_id` / `platform` / `content_id` | varchar | 发布任务、平台、内容 |
| `views` / `likes` / `comments` / `shares` / `collects` | integer | 互动指标 |
| `followers_gained` / `conversions` | integer | 涨粉与转化 |
| `spend` / `revenue` | numeric(20,6) | 投放花费与收入 |
| `captured_at` | timestamptz | 指标采集时间，`(publish_task_id, captured_at)` 唯一 |

#### 5.7.3 状态流转

```text
pending → replied
      ↘ ignored
      ↘ failed → pending（重试）
```

- 新互动进入 `pending`；
- 智能体生成回复并经审核后写 `reply_content`，状态置 `replied`；
- 低价值或广告互动可置 `ignored`；
- 平台接口失败置 `failed`，由重试任务回退 `pending`。

#### 5.7.4 占位数据

```json
{
  "interaction": {
    "platform": "xiaohongshu",
    "type": "comment",
    "externalId": "comment_0001",
    "authorName": "示例用户",
    "content": "请问支持批量采购吗？",
    "sentiment": "neutral",
    "intent": "purchase_inquiry",
    "status": "pending"
  },
  "metrics": {
    "views": 1200,
    "likes": 86,
    "comments": 12,
    "shares": 5,
    "collects": 20,
    "followersGained": 8,
    "conversions": 3
  }
}
```

---

### 5.8 集成与事件

#### 5.8.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `integration_connections` | 飞书/邮件/自定义系统连接器 | N:1 `organizations` |
| `integration_sync_logs` | 连接器同步日志 | N:1 `integration_connections` |
| `webhook_endpoints` | 出站 Webhook 端点 | N:1 `organizations` |
| `webhook_deliveries` | Webhook 投递与重试 | N:1 `webhook_endpoints` |

#### 5.8.2 核心字段

`integration_connections`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `provider` | varchar(32) | feishu / wecom / dingtalk / email / smtp / slack / custom |
| `category` | varchar(32) | im / email / storage / crm / rpa / webhook |
| `auth_type` | varchar(20) | oauth2 / api_key / webhook / cookie / smtp |
| `config` | jsonb | 配置结构与密钥引用，禁止明文 |
| `status` | varchar(20) | active / expired / error / disabled |
| `last_sync_at` / `last_error` | timestamptz/text | 最近同步与错误 |

`integration_sync_logs`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `connection_id` | varchar(36) | 连接器 |
| `direction` | varchar(10) | pull / push |
| `resource_type` | varchar(64) | 同步资源类型 |
| `status` | varchar(20) | running / succeeded / failed / partial |
| `item_count` / `success_count` / `fail_count` | integer | 同步计数 |
| `cursor` | varchar(256) | 增量游标 |

`webhook_endpoints` / `webhook_deliveries`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `url` / `secret` | text/varchar | 回调地址与签名密钥 |
| `events` | jsonb | 订阅事件类型列表 |
| `event_type` / `payload` | varchar/jsonb | 投递事件与载荷 |
| `status` | varchar(20) | pending / succeeded / failed / retrying |
| `attempts` | integer | 重试次数 |
| `next_retry_at` | timestamptz | 下次重试时间 |

#### 5.8.3 状态流转

连接器：

```text
active → expired → active（重新授权）
active → error → disabled（人工停用）
```

同步日志：`running → succeeded / failed / partial`。

Webhook 投递：

```text
pending → succeeded
      ↘ failed → retrying → succeeded / failed（超过上限）
```

#### 5.8.4 占位数据

```json
{
  "connection": {
    "provider": "feishu",
    "category": "im",
    "authType": "oauth2",
    "status": "active",
    "config": { "tenantKey": "demo", "appId": "cli_demo" }
  },
  "webhook": {
    "name": "订单事件回调",
    "url": "https://example.com/hooks/zaep",
    "events": ["order.created", "order.shipped", "payment.confirmed"],
    "isActive": true
  }
}
```

---

### 5.9 多租户与商业化

#### 5.9.1 表清单

| 表 | 作用 | 关键关系 |
| --- | --- | --- |
| `organization_members` | 组织成员与角色 | N:1 `organizations`、`users` |
| `organization_invitations` | 成员邀请 | N:1 `organizations` |
| `plans` | 套餐定义 | 1:N `subscriptions` |
| `subscriptions` | 组织订阅与周期 | N:1 `organizations`、`plans` |

#### 5.9.2 核心字段

`organization_members`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `organization_id` / `user_id` | varchar(36) | 组织与用户，唯一组合 |
| `role` | varchar(20) | owner / admin / member / guest |
| `status` | varchar(20) | invited / active / suspended / removed |
| `invited_by` / `joined_at` | varchar/timestamptz | 邀请人与加入时间 |

`organization_invitations`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `email` | varchar(255) | 被邀请邮箱 |
| `role` | varchar(20) | 预分配角色 |
| `token` | varchar(128) | 邀请令牌，唯一 |
| `status` | varchar(20) | pending / accepted / expired / revoked |
| `expires_at` / `accepted_at` | timestamptz | 过期与接受时间 |

`plans`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | varchar(32) | 套餐编码，唯一 |
| `name` / `description` | varchar/text | 套餐名称与说明 |
| `price_monthly` / `price_yearly` | numeric(20,2) | 月付/年付价格 |
| `limits` | jsonb | maxUsers / maxAgents / maxKnowledgeBases / monthlyConversations / storageMb |
| `features` | jsonb | 功能开关列表 |
| `is_active` / `sort_order` | boolean/integer | 是否在售与排序 |

`subscriptions`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `organization_id` / `plan_id` | varchar(36) | 组织与套餐 |
| `status` | varchar(20) | trialing / active / past_due / canceled / expired |
| `billing_cycle` | varchar(20) | monthly / yearly |
| `seats` | integer | 席位数 |
| `current_period_start` / `current_period_end` | timestamptz | 当前计费周期 |
| `trial_ends_at` / `canceled_at` | timestamptz | 试用结束与取消时间 |

#### 5.9.3 状态流转

邀请：

```text
pending → accepted
      ↘ expired
      ↘ revoked
```

订阅：

```text
trialing → active → past_due → canceled
                 ↘ expired
active → canceled（主动取消，周期末生效）
```

套餐变更规则：

1. 升级立即生效，按剩余周期折算差价；
2. 降级在周期末生效，避免立即收回资源；
3. `limits` 变更后同步刷新 `ai_usage_quotas` 与组织配额；
4. `past_due` 超过宽限期自动降级为只读或暂停写入。

#### 5.9.4 占位数据（对应 landing 定价页）

```json
{
  "plans": [
    {
      "code": "free",
      "name": "免费版",
      "priceMonthly": 0,
      "priceYearly": 0,
      "limits": { "maxUsers": 3, "maxAgents": 2, "maxKnowledgeBases": 1, "monthlyConversations": 1500, "storageMb": 512 },
      "features": ["基础智能体", "基础知识库", "社区支持"],
      "sortOrder": 10
    },
    {
      "code": "basic",
      "name": "基础版",
      "priceMonthly": 299,
      "priceYearly": 2990,
      "limits": { "maxUsers": 20, "maxAgents": 10, "maxKnowledgeBases": 5, "monthlyConversations": 15000, "storageMb": 10240 },
      "features": ["OCR 图片识别", "邮件支持", "基础工作流"],
      "sortOrder": 20
    },
    {
      "code": "pro",
      "name": "专业版",
      "priceMonthly": 999,
      "priceYearly": 9990,
      "limits": { "maxUsers": 100, "maxAgents": 50, "maxKnowledgeBases": 20, "monthlyConversations": 150000, "storageMb": 102400 },
      "features": ["多租户管理", "高级工作流", "优先技术支持"],
      "sortOrder": 30
    },
    {
      "code": "enterprise",
      "name": "企业版",
      "priceMonthly": 0,
      "priceYearly": 0,
      "limits": { "maxUsers": -1, "maxAgents": -1, "maxKnowledgeBases": -1, "monthlyConversations": -1, "storageMb": -1 },
      "features": ["私有化部署", "SLA 保障", "专属客户经理"],
      "sortOrder": 40
    }
  ]
}
```

> `limits` 中 `-1` 表示不限制；企业版价格由商务报价，表内仅存占位 0。

---

## 6. 跨域主流程

### 6.1 外贸：线索 → 报价 → 订单 → 履约 → 回款

```mermaid
flowchart LR
  A[trade_leads 线索] -->|跟进| B[trade_follow_ups]
  A -->|触达| C[trade_emails]
  A -->|报价| D[trade_quotations]
  D --> E[trade_quotation_lines]
  D -->|接受| F[sales_orders]
  F --> G[sales_order_lines]
  F -->|预占| H[inventory_ledger reserved]
  F --> I[shipments]
  I --> J[tracking_events]
  F --> K[invoices receivable]
  K --> L[payments receipt]
  L --> M[payment_allocations]
  F --> N[profit_snapshots]
```

关键规则：

- 线索转客户时，保留 `trade_leads.converted_customer_id` 便于溯源；
- 报价转订单时，报价单状态置 `converted`，订单行保存报价行来源；
- 订单确认后按仓库预占库存，发货后从 `reserved` 转为出库；
- 订单完成生成应收发票，回款到账后核销，利润快照按 SKU 归集。

### 6.2 采购 → 到货 → 入库 → 成本

```mermaid
flowchart LR
  A[purchase_orders] --> B[purchase_order_lines]
  B --> C[purchase_receipts]
  C --> D[purchase_receipt_lines]
  D --> E[inventory_ledger inbound]
  B --> F[cost_allocations]
  F --> G[profit_snapshots]
```

- 采购行保存货价、头程、关税、重量、体积；
- 到货入库按批次登记，为 FIFO 成本结转提供依据；
- 成本分摊按重量、体积或数量写入 `cost_allocations`。

### 6.3 知识入库 → 问答引用

```mermaid
flowchart LR
  A[documents 上传] --> B[document_process_jobs]
  B --> C[parse]
  C --> D[ocr]
  D --> E[chunk]
  E --> F[embed]
  F --> G[rag_vectors]
  G --> H[retrieval]
  H --> I[chat_message_citations]
  I --> J[回答展示引用]
```

- 每个阶段独立记录状态与错误，可单独重试；
- 检索结果受 `knowledge_base_members` 权限过滤；
- 引用保存 `document_name` 与 `snippet` 快照，文档更新后历史引用仍可读。

### 6.4 模型路由 → 调用日志 → 配额

```mermaid
flowchart LR
  A[业务请求] --> B[ai_model_routes]
  B --> C[ai_model_route_targets]
  C --> D[ai_providers / ai_models]
  D --> E[ai_model_call_logs]
  E --> F[ai_usage_quotas]
  F -->|超限| G[notify / degrade / block]
```

### 6.5 发布 → 互动 → 指标

```mermaid
flowchart LR
  A[publish_content_queue] --> B[publish_tasks]
  B --> C[publish_interactions]
  B --> D[publish_metrics]
  C --> E[自动回复/人工处理]
  D --> F[营销分析报表]
```

---

## 7. 状态机汇总

| 实体 | 状态集合 | 关键迁移 | 副作用 |
| --- | --- | --- | --- |
| AI 供应商 | active / degraded / disabled | active↔degraded，active↔disabled | 健康检查、路由剔除 |
| 文档处理 | pending / running / succeeded / failed / skipped | pending→running→succeeded/failed | 生成切片与向量、更新文档状态 |
| 工作流版本 | draft / published / archived | draft→published→archived | 发布后调度器读取新版本 |
| 工作流触发器 | 启用/暂停（is_active） | 失败阈值触发暂停 | 调度器扫描 `next_run_at` |
| 线索 | new / contacted / qualified / proposal / negotiation / converted / lost / invalid | 逐级推进或终止 | 转化时创建客户、写跟进 |
| 报价单 | draft / sent / accepted / rejected / expired / converted | sent→accepted→converted | 生成销售订单 |
| 邮件 | draft / queued / sent / delivered / opened / replied / bounced / failed | 发送与回执链路 | 回复生成跟进记录 |
| 调拨单 | draft / pending / approved / in_transit / received / cancelled | approved→in_transit→received | 锁定源仓、在途库存、目标仓入库 |
| 盘点单 | draft / counting / pending_review / adjusted / cancelled | counting→pending_review→adjusted | 差异生成库存流水 |
| 销售退货 | requested / approved / rejected / received / refunded / completed / cancelled | approved→received→refunded→completed | 退货入库、退款、应收冲减 |
| 发票 | draft / open / partial / paid / overdue / void | open→partial→paid；open→overdue | 更新应收余额、逾期提醒 |
| 收付款 | pending / confirmed / failed / cancelled | pending→confirmed | 生成核销建议、更新发票 |
| 互动 | pending / replied / ignored / failed | pending→replied/ignored/failed | 自动回复、人工接管 |
| 邀请 | pending / accepted / expired / revoked | pending→accepted | 创建组织成员 |
| 订阅 | trialing / active / past_due / canceled / expired | trialing→active→past_due→canceled | 刷新配额、降级读写 |

---

## 8. 索引、约束与数据质量

### 8.1 唯一键

| 表 | 唯一键 | 目的 |
| --- | --- | --- |
| `ai_providers` | `(organization_id, name)` | 租户内供应商不重名 |
| `ai_models` | `(provider_id, model_key)` | 同一供应商模型唯一 |
| `shops` | `(organization_id, platform, code)` | 店铺编码唯一 |
| `trade_quotations` | `quote_number` | 报价单号唯一 |
| `sales_returns` | `return_number` | 退货单号唯一 |
| `inventory_transfers` | `transfer_number` | 调拨单号唯一 |
| `inventory_counts` | `count_number` | 盘点单号唯一 |
| `invoices` | `invoice_number` | 发票号唯一 |
| `payments` | `payment_number` | 收付款单号唯一 |
| `payment_allocations` | `(payment_id, invoice_id)` | 防止重复核销 |
| `publish_interactions` | `(platform, external_id)` | 平台互动去重 |
| `publish_metrics` | `(publish_task_id, captured_at)` | 指标快照去重 |
| `organization_members` | `(organization_id, user_id)` | 成员唯一 |
| `plans` | `code` | 套餐编码唯一 |

### 8.2 建议复合索引

```sql
-- 线索跟进
CREATE INDEX trade_leads_org_status_next_idx
  ON trade_leads (organization_id, status, next_follow_up_at);

-- 订单应收
CREATE INDEX invoices_org_status_due_idx
  ON invoices (organization_id, status, due_date);

-- 库存调拨
CREATE INDEX inv_transfers_org_status_idx
  ON inventory_transfers (organization_id, status, created_at);

-- 发布指标
CREATE INDEX publish_metrics_task_captured_idx
  ON publish_metrics (publish_task_id, captured_at DESC);

-- 工作流调度
CREATE INDEX wf_triggers_active_next_idx
  ON workflow_triggers (is_active, next_run_at);
```

### 8.3 数据质量规则

| 规则 | 校验点 |
| --- | --- |
| 金额非负 | 数量、金额默认 0，写接口校验不得为负（退货、冲减除外） |
| 币种与汇率 | 非本位币必须提供汇率；缺失时拒绝或取系统汇率 |
| 单号生成 | 服务端统一生成，客户端不得直接指定 |
| 状态迁移 | 服务层白名单校验，非法迁移返回 409 |
| 幂等 | 写操作先查幂等表，重复请求返回首次结果 |
| 租户 | 所有查询必须带 `organization_id`，跨租户 ID 视为不存在 |
| 引用快照 | 引用、单据行保存名称/价格快照，避免主数据变更影响历史 |

---

## 9. 迁移与落地计划

### 9.1 落地阶段

| 阶段 | 范围 | 目标 | 验收 |
| --- | --- | --- | --- |
| M0 Schema | 新增 37 张表 | `drizzle-kit generate` 生成迁移，类型检查通过 | 迁移可在空库与现有库执行 |
| M1 AI 与知识 | `ai_*`、`knowledge_base_members`、`chat_message_citations`、`document_process_jobs` | 模型路由与知识权限可配置 | ai-hub 路由页、知识库权限页可读写 |
| M2 工作流 | `workflow_versions`、`workflow_triggers` | 版本发布与定时触发可用 | 调度器能扫描并产生执行记录 |
| M3 外贸 | `shops`、`trade_leads`、`trade_follow_ups`、`trade_emails`、`trade_quotations*`、`product_channel_mappings` | 线索到报价链路贯通 | 线索页、邮件页、报价页可完成主流程 |
| M4 履约与财务 | 调拨、盘点、退货、发票、收付款、核销 | 库存单据与回款闭环 | 库存差异可追溯、发票可核销 |
| M5 营销与集成 | `publish_interactions`、`publish_metrics`、`integration_*`、`webhook_*` | 互动回复与集成可观测 | 评论可回复、同步日志可查 |
| M6 商业化 | 成员、邀请、套餐、订阅 | landing 定价可落库 | 套餐展示、订阅状态与配额联动 |

### 9.2 迁移命令

项目使用版本化 SQL 迁移，建议流程：

```bash
# 1. 生成迁移（只对比 schema，不连接数据库执行）
pnpm --filter @zaep/web exec drizzle-kit generate

# 2. 审查 apps/web/drizzle 下新生成的 SQL
# 3. 按项目现有方式执行迁移（migrate-postgres 脚本或部署流程）
```

> 新增表均为独立表，不修改现有表结构，可与现有数据共存；重复执行前先确认迁移记录。

### 9.3 兼容与回填

| 场景 | 策略 |
| --- | --- |
| 现有 `workflows` | 保留 `nodes/edges` 作为当前编辑态；首次发布会生成 `workflow_versions` v1 |
| 现有 `workflow_subscriptions` | 保留作为旧事件订阅；新事件统一走 `workflow_triggers` + `webhook_endpoints` |
| 现有 `organizations.plan` | 保留字符串兼容；订阅生效后以 `subscriptions.plan_id` 为准 |
| 现有 `sales_orders.shop_id` | 新增 `shops` 后按 `platform + code` 回填映射，未匹配的保留原字符串 |
| 现有 `trade_customers` | 线索转化时写入 `converted_customer_id`，不迁移历史客户 |
| 现有 `documents.status` | 与 `document_process_jobs` 并行；新上传文档以 job 状态为准 |

---

## 10. 占位数据与验收

### 10.1 种子数据

| 数据 | 来源 | 说明 |
| --- | --- | --- |
| 套餐 | 本文 5.9.4 | 与 landing 定价页四档对应，价格为占位 |
| AI 供应商与模型 | 本文 5.1.4 | 用于本地开发与路由页演示 |
| 知识库成员 | 本文 5.2.4 | 演示部门只读授权 |
| 工作流版本与触发器 | 本文 5.3.4 | 演示每日 9 点汇总 |
| 店铺、线索、报价、邮件 | 本文 5.4.4 | 演示外贸主链路 |
| 调拨、盘点、退货 | 本文 5.5.4 | 演示库存单据 |
| 发票、收款、核销 | 本文 5.6.4 | 演示回款闭环 |
| 互动与指标 | 本文 5.7.4 | 演示评论回复与效果分析 |
| 集成与 Webhook | 本文 5.8.4 | 演示飞书连接与订单事件 |

### 10.2 验收清单

- [ ] `pnpm --filter @zaep/web ts-check` 通过。
- [ ] `drizzle-kit generate` 能生成仅包含新增表的迁移。
- [ ] 所有新表包含 `id`、`created_at`，业务表包含 `organization_id`。
- [ ] 所有状态字段取值来自导出的常量数组。
- [ ] 金额与数量字段为 `numeric(20,6)`，并带币种/汇率。
- [ ] 单号、互动外部 ID、核销组合具备唯一约束。
- [ ] 关键写操作表包含 `idempotency_key`。
- [ ] landing 六大能力均能映射到至少一张新表或已有表。
- [ ] 文档中的状态流转与 schema 常量一致。

---

## 11. 扩展指南

新增一个业务模块时，按以下顺序执行：

1. **定义领域与状态**：明确实体、状态集合、允许迁移与副作用。
2. **建表**：在 `business-schema.ts` 追加 `pgTable`，遵循通用字段规范。
3. **加约束**：业务单号唯一、租户内名称唯一、幂等键、核销组合唯一。
4. **定义 Zod**：导出 `insert*Schema` / `update*Schema`，复用 `createCoercedInsertSchema`。
5. **导出类型**：`X`、`InsertX`、`UpdateX`，供 Manager 与 API 使用。
6. **接入出口**：`shared/schema.ts` 已统一导出，无需重复注册。
7. **补文档**：在本文第 5 章增加表清单、核心字段、状态流转与占位数据。
8. **生成迁移**：`drizzle-kit generate`，审查 SQL 后按部署流程执行。
9. **补索引**：按查询模式增加复合索引，避免只建单列索引。
10. **补权限**：确认查询带 `organization_id`，敏感表接入 RBAC 与审计日志。

命名约定：

| 类型 | 约定 | 示例 |
| --- | --- | --- |
| 表名 | 小写蛇形、复数 | `trade_leads` |
| 主键 | `id` | `id` |
| 外键 | `<实体>_id` | `lead_id` |
| 单号 | `<实体>_number` | `quote_number` |
| 状态 | `status` | `status` |
| 时间 | `<动作>_at` | `published_at` |
| 金额 | `amount` / `total_amount` / `balance_amount` | `balance_amount` |
| 数量 | `quantity` / `*_quantity` | `received_quantity` |

---

## 附录 A：状态常量索引

| 常量 | 取值 |
| --- | --- |
| `AI_PROVIDER_STATUSES` | active / disabled / degraded |
| `AI_PROVIDER_HEALTH_STATUSES` | healthy / degraded / unhealthy / unknown |
| `AI_MODEL_TYPES` | chat / embedding / rerank / image / vision / audio |
| `AI_ROUTE_STRATEGIES` | priority / weighted / round_robin / least_latency / cost_first |
| `AI_USAGE_METRICS` | tokens / requests / cost / conversations / storage |
| `KNOWLEDGE_PERMISSIONS` | read / write / admin |
| `DOCUMENT_PROCESS_STAGES` | parse / ocr / chunk / embed / index |
| `WORKFLOW_TRIGGER_TYPES` | cron / interval / webhook / event / manual |
| `TRADE_LEAD_STATUSES` | new / contacted / qualified / proposal / negotiation / converted / lost / invalid |
| `TRADE_FOLLOW_UP_TYPES` | email / call / meeting / whatsapp / wechat / note / task |
| `TRADE_EMAIL_STATUSES` | draft / queued / sent / delivered / opened / replied / bounced / failed |
| `TRADE_QUOTATION_STATUSES` | draft / sent / accepted / rejected / expired / converted |
| `INVENTORY_TRANSFER_STATUSES` | draft / pending / approved / in_transit / received / cancelled |
| `INVENTORY_COUNT_STATUSES` | draft / counting / pending_review / adjusted / cancelled |
| `SALES_RETURN_STATUSES` | requested / approved / rejected / received / refunded / completed / cancelled |
| `INVOICE_DIRECTIONS` | receivable / payable |
| `INVOICE_STATUSES` | draft / open / partial / paid / overdue / void |
| `PAYMENT_STATUSES` | pending / confirmed / failed / cancelled |
| `PUBLISH_INTERACTION_STATUSES` | pending / replied / ignored / failed |
| `ORGANIZATION_ROLES` | owner / admin / member / guest |
| `SUBSCRIPTION_STATUSES` | trialing / active / past_due / canceled / expired |

## 附录 B：与 landing 能力的映射

| landing 能力 | 现有表 | 补充表 |
| --- | --- | --- |
| 智能体引擎：多模型路由、工具调用、多智能体协作 | `agents`、`agent_api_configs`、`conversation_boxes*` | `ai_providers`、`ai_models`、`ai_model_routes`、`ai_model_route_targets`、`prompt_templates` |
| 企业知识库：解析、OCR、语义检索、引用、权限 | `knowledge_bases`、`documents`、`rag_vectors` | `knowledge_base_members`、`document_process_jobs`、`chat_message_citations` |
| 工作流自动化：画布、分支、定时/事件触发 | `workflows`、`workflow_executions` | `workflow_versions`、`workflow_triggers` |
| 业务场景：外贸、HR、营销 | `trade_*`、`departments/employees*`、`publish_*` | `shops`、`trade_leads`、`trade_follow_ups`、`trade_emails`、`trade_quotations*`、`product_channel_mappings`、`publish_interactions`、`publish_metrics` |
| 多平台集成与 RPA：飞书、邮件、采集、发布 | `platform_accounts`、`crawler_*`、`publish_*` | `integration_connections`、`integration_sync_logs`、`webhook_endpoints`、`webhook_deliveries` |
| 安全与可观测：RBAC、多租户、审计、用量 | `roles`、`permissions`、`audit_logs`、`ai_model_call_logs` | `organization_members`、`organization_invitations`、`plans`、`subscriptions`、`ai_usage_quotas` |
| 交易闭环（已落库能力） | `sales_orders*`、`purchase_orders*`、`inventory_*`、`shipments*`、`settlements*`、`profit_snapshots` | `inventory_transfers*`、`inventory_counts*`、`sales_returns*`、`invoices`、`payments`、`payment_allocations` |
