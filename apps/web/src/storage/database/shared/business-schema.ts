/**
 * 业务补充数据模型（v5.0.0 增量）
 *
 * 本文件仅补充现有 schema.ts / persistence-schema.ts 中尚未落库的能力，
 * 用于支撑 landing 页面与已实现模块所承诺的产品能力：
 * - 多模型接入与路由、提示词沉淀、AI 用量配额
 * - 知识库成员权限、文档处理流水、问答引用溯源
 * - 工作流版本与触发器
 * - 外贸线索、跟进、邮件、报价、店铺与渠道商品映射
 * - 调拨、盘点、销售退货
 * - 应收应付、收付款与核销
 * - 营销互动与发布指标
 * - 飞书/邮件等集成连接、Webhook 事件
 * - 多租户成员、邀请、套餐与订阅
 *
 * 设计约定与现有代码保持一致：
 * - PostgreSQL + Drizzle ORM，表名/列名 snake_case，TypeScript 字段 camelCase
 * - 主键 varchar(36) + gen_random_uuid()
 * - 金额与数量统一 numeric(20, 6)，并显式保存 currency / exchangeRate
 * - 状态统一使用 varchar 保存，配套导出的常量数组作为“占位枚举”，便于扩展
 * - 跨表关联以逻辑外键（*_id）表达，不建立数据库级外键，避免与现有 schema 循环依赖
 */

import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { createSchemaFactory } from "drizzle-zod";
import { z } from "zod";

const { createInsertSchema: createCoercedInsertSchema } = createSchemaFactory({
  coerce: { date: true },
});

const idColumn = () =>
  varchar("id", { length: 36 })
    .primaryKey()
    .default(sql`gen_random_uuid()`);

const createdAtColumn = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

const updatedAtColumn = () =>
  timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

// ==========================================
// 一、AI 能力层：供应商、模型、路由、配额、提示词
// ==========================================

/** AI 供应商状态占位枚举 */
export const AI_PROVIDER_STATUSES = [
  "active",
  "disabled",
  "degraded",
] as const;
/** AI 供应商健康状态占位枚举 */
export const AI_PROVIDER_HEALTH_STATUSES = [
  "healthy",
  "degraded",
  "unhealthy",
  "unknown",
] as const;
/** 模型类型占位枚举 */
export const AI_MODEL_TYPES = [
  "chat",
  "embedding",
  "rerank",
  "image",
  "vision",
  "audio",
] as const;
/** 路由策略占位枚举 */
export const AI_ROUTE_STRATEGIES = [
  "priority",
  "weighted",
  "round_robin",
  "least_latency",
  "cost_first",
] as const;
/** 用量指标占位枚举 */
export const AI_USAGE_METRICS = [
  "tokens",
  "requests",
  "cost",
  "conversations",
  "storage",
] as const;

export const aiProviders = pgTable(
  "ai_providers",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    // openai / anthropic / doubao / deepseek / azure_openai / ollama / custom
    providerType: varchar("provider_type", { length: 32 }).notNull(),
    baseUrl: text("base_url"),
    // 仅存密文或密钥引用，禁止明文落库
    apiKeyEncrypted: text("api_key_encrypted"),
    apiVersion: varchar("api_version", { length: 32 }),
    priority: integer("priority").notNull().default(100),
    weight: integer("weight").notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    healthStatus: varchar("health_status", { length: 20 })
      .notNull()
      .default("unknown"),
    lastHealthCheckAt: timestamp("last_health_check_at", { withTimezone: true }),
    rateLimitPerMin: integer("rate_limit_per_min"),
    timeoutMs: integer("timeout_ms").notNull().default(30000),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("ai_providers_org_idx").on(table.organizationId),
    typeIdx: index("ai_providers_type_idx").on(table.providerType),
    statusIdx: index("ai_providers_status_idx").on(table.status),
    orgNameIdx: uniqueIndex("ai_providers_org_name_idx").on(
      table.organizationId,
      table.name
    ),
  })
);

export const aiModels = pgTable(
  "ai_models",
  {
    id: idColumn(),
    providerId: varchar("provider_id", { length: 36 }).notNull(),
    // 供应商侧的模型标识，例如 gpt-4o、doubao-seed-1.6
    modelKey: varchar("model_key", { length: 128 }).notNull(),
    displayName: varchar("display_name", { length: 128 }).notNull(),
    modelType: varchar("model_type", { length: 20 }).notNull().default("chat"),
    // tool_calling / json_mode / vision / streaming / reasoning
    capabilities: jsonb("capabilities").$type<string[]>().default([]),
    contextWindow: integer("context_window"),
    maxOutputTokens: integer("max_output_tokens"),
    inputPricePer1k: numeric("input_price_per_1k", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    outputPricePer1k: numeric("output_price_per_1k", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    isDefault: boolean("is_default").notNull().default(false),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    providerIdx: index("ai_models_provider_idx").on(table.providerId),
    typeIdx: index("ai_models_type_idx").on(table.modelType),
    statusIdx: index("ai_models_status_idx").on(table.status),
    providerModelIdx: uniqueIndex("ai_models_provider_model_idx").on(
      table.providerId,
      table.modelKey
    ),
  })
);

export const aiModelRoutes = pgTable(
  "ai_model_routes",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    // chat / embedding / vision / image / summarize / classify / agent
    purpose: varchar("purpose", { length: 32 }).notNull(),
    strategy: varchar("strategy", { length: 20 }).notNull().default("priority"),
    description: text("description"),
    isDefault: boolean("is_default").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    // 超时、重试、预算保护、降级目标等
    config: jsonb("config").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("ai_routes_org_idx").on(table.organizationId),
    purposeIdx: index("ai_routes_purpose_idx").on(table.purpose),
    activeIdx: index("ai_routes_active_idx").on(table.isActive),
    orgNameIdx: uniqueIndex("ai_routes_org_name_idx").on(
      table.organizationId,
      table.name
    ),
  })
);

export const aiModelRouteTargets = pgTable(
  "ai_model_route_targets",
  {
    id: idColumn(),
    routeId: varchar("route_id", { length: 36 }).notNull(),
    modelId: varchar("model_id", { length: 36 }).notNull(),
    priority: integer("priority").notNull().default(100),
    weight: integer("weight").notNull().default(1),
    fallbackOrder: integer("fallback_order").notNull().default(0),
    maxRetries: integer("max_retries").notNull().default(1),
    // 条件路由：token 阈值、标签、租户、业务场景等
    conditions: jsonb("conditions").$type<Record<string, unknown>>().default({}),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    routeIdx: index("ai_route_targets_route_idx").on(table.routeId),
    modelIdx: index("ai_route_targets_model_idx").on(table.modelId),
    routeModelIdx: uniqueIndex("ai_route_targets_route_model_idx").on(
      table.routeId,
      table.modelId
    ),
  })
);

export const aiUsageQuotas = pgTable(
  "ai_usage_quotas",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }).notNull(),
    // organization / user / agent / api_key
    scope: varchar("scope", { length: 20 }).notNull().default("organization"),
    scopeId: varchar("scope_id", { length: 64 }),
    metric: varchar("metric", { length: 32 }).notNull(),
    // daily / monthly / rolling_30d / total
    period: varchar("period", { length: 20 }).notNull(),
    limitValue: numeric("limit_value", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    usedValue: numeric("used_value", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    // token / request / CNY / MB
    unit: varchar("unit", { length: 20 }).notNull().default("token"),
    alertThreshold: integer("alert_threshold").notNull().default(80),
    actionOnExceed: varchar("action_on_exceed", { length: 20 })
      .notNull()
      .default("notify"),
    periodStart: timestamp("period_start", { withTimezone: true }),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgMetricIdx: index("ai_usage_org_metric_idx").on(
      table.organizationId,
      table.metric,
      table.period
    ),
    scopeIdx: index("ai_usage_scope_idx").on(table.scope, table.scopeId),
  })
);

export const promptTemplates = pgTable(
  "prompt_templates",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    // system / agent / workflow / marketing / analysis / email
    category: varchar("category", { length: 64 }).notNull(),
    scene: varchar("scene", { length: 64 }),
    content: text("content").notNull(),
    variables: jsonb("variables").$type<string[]>().default([]),
    version: integer("version").notNull().default(1),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    tags: jsonb("tags").$type<string[]>().default([]),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("prompt_templates_org_idx").on(table.organizationId),
    categoryIdx: index("prompt_templates_category_idx").on(table.category),
    statusIdx: index("prompt_templates_status_idx").on(table.status),
  })
);

// ==========================================
// 二、知识库增强：成员权限、文档处理流水、引用溯源
// ==========================================

/** 知识库成员权限占位枚举 */
export const KNOWLEDGE_PERMISSIONS = ["read", "write", "admin"] as const;
/** 文档处理阶段占位枚举 */
export const DOCUMENT_PROCESS_STAGES = [
  "parse",
  "ocr",
  "chunk",
  "embed",
  "index",
] as const;

export const knowledgeBaseMembers = pgTable(
  "knowledge_base_members",
  {
    id: idColumn(),
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }).notNull(),
    // user / role / department / organization
    memberType: varchar("member_type", { length: 20 }).notNull(),
    memberId: varchar("member_id", { length: 36 }).notNull(),
    permission: varchar("permission", { length: 20 }).notNull().default("read"),
    grantedBy: varchar("granted_by", { length: 36 }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    knowledgeBaseIdx: index("kb_members_kb_idx").on(table.knowledgeBaseId),
    memberIdx: index("kb_members_member_idx").on(
      table.memberType,
      table.memberId
    ),
    uniqueMemberIdx: uniqueIndex("kb_members_unique_idx").on(
      table.knowledgeBaseId,
      table.memberType,
      table.memberId
    ),
  })
);

export const documentProcessJobs = pgTable(
  "document_process_jobs",
  {
    id: idColumn(),
    documentId: varchar("document_id", { length: 36 }).notNull(),
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }),
    stage: varchar("stage", { length: 20 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    engine: varchar("engine", { length: 64 }),
    attempts: integer("attempts").notNull().default(0),
    errorMessage: text("error_message"),
    output: jsonb("output").$type<Record<string, unknown>>().default({}),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    documentIdx: index("doc_process_jobs_doc_idx").on(table.documentId),
    knowledgeBaseIdx: index("doc_process_jobs_kb_idx").on(table.knowledgeBaseId),
    statusIdx: index("doc_process_jobs_status_idx").on(
      table.stage,
      table.status
    ),
  })
);

export const chatMessageCitations = pgTable(
  "chat_message_citations",
  {
    id: idColumn(),
    sessionId: varchar("session_id", { length: 36 }),
    messageId: varchar("message_id", { length: 64 }),
    agentId: varchar("agent_id", { length: 36 }),
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }),
    documentId: varchar("document_id", { length: 36 }),
    chunkId: varchar("chunk_id", { length: 64 }),
    documentName: varchar("document_name", { length: 256 }),
    snippet: text("snippet"),
    score: numeric("score", { precision: 10, scale: 6 }),
    rank: integer("rank"),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    sessionIdx: index("chat_citations_session_idx").on(table.sessionId),
    messageIdx: index("chat_citations_message_idx").on(table.messageId),
    documentIdx: index("chat_citations_doc_idx").on(table.documentId),
  })
);

// ==========================================
// 三、工作流增强：版本与触发器
// ==========================================

/** 工作流触发器类型占位枚举 */
export const WORKFLOW_TRIGGER_TYPES = [
  "cron",
  "interval",
  "webhook",
  "event",
  "manual",
] as const;

export const workflowVersions = pgTable(
  "workflow_versions",
  {
    id: idColumn(),
    workflowId: varchar("workflow_id", { length: 36 }).notNull(),
    version: integer("version").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    nodes: jsonb("nodes").$type<unknown[]>().notNull().default([]),
    edges: jsonb("edges").$type<unknown[]>().notNull().default([]),
    triggerConfig: jsonb("trigger_config")
      .$type<Record<string, unknown>>()
      .default({}),
    variables: jsonb("variables").$type<Record<string, unknown>>().default({}),
    changeSummary: text("change_summary"),
    createdBy: varchar("created_by", { length: 128 }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    workflowIdx: index("wf_versions_workflow_idx").on(table.workflowId),
    versionIdx: uniqueIndex("wf_versions_unique_idx").on(
      table.workflowId,
      table.version
    ),
    statusIdx: index("wf_versions_status_idx").on(table.status),
  })
);

export const workflowTriggers = pgTable(
  "workflow_triggers",
  {
    id: idColumn(),
    workflowId: varchar("workflow_id", { length: 36 }).notNull(),
    type: varchar("type", { length: 20 }).notNull(),
    name: varchar("name", { length: 128 }),
    // cron 表达式、时区、事件类型、Webhook 密钥、过滤条件等
    config: jsonb("config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    lastStatus: varchar("last_status", { length: 20 }),
    failureCount: integer("failure_count").notNull().default(0),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    workflowIdx: index("wf_triggers_workflow_idx").on(table.workflowId),
    typeIdx: index("wf_triggers_type_idx").on(table.type),
    nextRunIdx: index("wf_triggers_next_run_idx").on(
      table.isActive,
      table.nextRunAt
    ),
  })
);

// ==========================================
// 四、外贸业务：店铺、线索、跟进、邮件、报价、渠道商品
// ==========================================

/** 线索状态占位枚举 */
export const TRADE_LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "converted",
  "lost",
  "invalid",
] as const;
/** 跟进方式占位枚举 */
export const TRADE_FOLLOW_UP_TYPES = [
  "email",
  "call",
  "meeting",
  "whatsapp",
  "wechat",
  "note",
  "task",
] as const;
/** 邮件状态占位枚举 */
export const TRADE_EMAIL_STATUSES = [
  "draft",
  "queued",
  "sent",
  "delivered",
  "opened",
  "replied",
  "bounced",
  "failed",
] as const;
/** 报价单状态占位枚举 */
export const TRADE_QUOTATION_STATUSES = [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
  "converted",
] as const;

export const shops = pgTable(
  "shops",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    // amazon / tiktok_shop / temu / shein / shopify / xiaohongshu / douyin / independent
    platform: varchar("platform", { length: 32 }).notNull(),
    name: varchar("name", { length: 128 }).notNull(),
    code: varchar("code", { length: 64 }),
    sellerId: varchar("seller_id", { length: 128 }),
    country: varchar("country", { length: 32 }),
    currency: varchar("currency", { length: 8 }).notNull().default("USD"),
    timezone: varchar("timezone", { length: 64 }),
    warehouseId: varchar("warehouse_id", { length: 36 }),
    // 关联 platform_accounts.id 或 publish_authorizations.id
    authId: varchar("auth_id", { length: 36 }),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("shops_org_idx").on(table.organizationId),
    platformIdx: index("shops_platform_idx").on(table.platform),
    statusIdx: index("shops_status_idx").on(table.status),
    orgPlatformCodeIdx: uniqueIndex("shops_org_platform_code_idx").on(
      table.organizationId,
      table.platform,
      table.code
    ),
  })
);

export const tradeLeads = pgTable(
  "trade_leads",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    company: varchar("company", { length: 256 }).default(""),
    country: varchar("country", { length: 64 }).default(""),
    industry: varchar("industry", { length: 128 }).default(""),
    email: varchar("email", { length: 255 }).default(""),
    phone: varchar("phone", { length: 64 }).default(""),
    website: varchar("website", { length: 256 }).default(""),
    // website / referral / exhibition / linkedin / crawler / import / manual
    source: varchar("source", { length: 32 }).default("manual"),
    sourceRef: varchar("source_ref", { length: 256 }),
    status: varchar("status", { length: 20 }).notNull().default("new"),
    score: integer("score").notNull().default(0),
    ownerId: varchar("owner_id", { length: 36 }),
    tags: jsonb("tags").$type<string[]>().default([]),
    notes: text("notes"),
    convertedCustomerId: varchar("converted_customer_id", { length: 36 }),
    lastContactAt: timestamp("last_contact_at", { withTimezone: true }),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("trade_leads_org_idx").on(table.organizationId),
    statusIdx: index("trade_leads_status_idx").on(table.status),
    ownerIdx: index("trade_leads_owner_idx").on(table.ownerId),
    emailIdx: index("trade_leads_email_idx").on(table.email),
    nextFollowUpIdx: index("trade_leads_next_followup_idx").on(
      table.nextFollowUpAt
    ),
  })
);

export const tradeFollowUps = pgTable(
  "trade_follow_ups",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    leadId: varchar("lead_id", { length: 36 }),
    customerId: varchar("customer_id", { length: 36 }),
    type: varchar("type", { length: 20 }).notNull().default("note"),
    subject: varchar("subject", { length: 256 }),
    content: text("content"),
    outcome: varchar("outcome", { length: 32 }),
    nextAction: varchar("next_action", { length: 256 }),
    nextFollowUpAt: timestamp("next_follow_up_at", { withTimezone: true }),
    operatorId: varchar("operator_id", { length: 36 }),
    attachments: jsonb("attachments").$type<unknown[]>().default([]),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    leadIdx: index("trade_followups_lead_idx").on(table.leadId),
    customerIdx: index("trade_followups_customer_idx").on(table.customerId),
    createdIdx: index("trade_followups_created_idx").on(table.createdAt),
    nextFollowUpIdx: index("trade_followups_next_idx").on(
      table.nextFollowUpAt
    ),
  })
);

export const tradeEmails = pgTable(
  "trade_emails",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    direction: varchar("direction", { length: 10 }).notNull().default("outbound"),
    leadId: varchar("lead_id", { length: 36 }),
    customerId: varchar("customer_id", { length: 36 }),
    threadId: varchar("thread_id", { length: 128 }),
    messageId: varchar("message_id", { length: 256 }),
    fromAddress: varchar("from_address", { length: 255 }),
    toAddress: text("to_address"),
    ccAddress: text("cc_address"),
    bccAddress: text("bcc_address"),
    subject: varchar("subject", { length: 512 }),
    bodyText: text("body_text"),
    bodyHtml: text("body_html"),
    // inquiry / quotation / order / followup / complaint / unsubscribe / other
    intent: varchar("intent", { length: 32 }),
    aiSummary: text("ai_summary"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    attachments: jsonb("attachments").$type<unknown[]>().default([]),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("trade_emails_org_idx").on(table.organizationId),
    leadIdx: index("trade_emails_lead_idx").on(table.leadId),
    customerIdx: index("trade_emails_customer_idx").on(table.customerId),
    statusIdx: index("trade_emails_status_idx").on(table.status),
    threadIdx: index("trade_emails_thread_idx").on(table.threadId),
    messageIdx: index("trade_emails_message_idx").on(table.messageId),
  })
);

export const tradeQuotations = pgTable(
  "trade_quotations",
  {
    id: idColumn(),
    quoteNumber: varchar("quote_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    leadId: varchar("lead_id", { length: 36 }),
    customerId: varchar("customer_id", { length: 36 }),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("1"),
    validUntil: date("valid_until"),
    totalAmount: numeric("total_amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    terms: text("terms"),
    notes: text("notes"),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    quoteNumberIdx: uniqueIndex("trade_quotations_number_idx").on(
      table.quoteNumber
    ),
    orgIdx: index("trade_quotations_org_idx").on(table.organizationId),
    leadIdx: index("trade_quotations_lead_idx").on(table.leadId),
    customerIdx: index("trade_quotations_customer_idx").on(table.customerId),
    statusIdx: index("trade_quotations_status_idx").on(table.status),
  })
);

export const tradeQuotationLines = pgTable(
  "trade_quotation_lines",
  {
    id: idColumn(),
    quotationId: varchar("quotation_id", { length: 36 }).notNull(),
    productId: varchar("product_id", { length: 36 }),
    sku: varchar("sku", { length: 128 }).default(""),
    productName: varchar("product_name", { length: 256 }).default(""),
    quantity: numeric("quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    unitPrice: numeric("unit_price", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    discountRate: numeric("discount_rate", { precision: 10, scale: 4 })
      .notNull()
      .default("0"),
    amount: numeric("amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    remark: text("remark"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    quotationIdx: index("trade_quote_lines_quotation_idx").on(
      table.quotationId
    ),
    skuIdx: index("trade_quote_lines_sku_idx").on(table.sku),
  })
);

export const productChannelMappings = pgTable(
  "product_channel_mappings",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    productId: varchar("product_id", { length: 36 }).notNull(),
    sku: varchar("sku", { length: 128 }).default(""),
    platform: varchar("platform", { length: 32 }).notNull(),
    shopId: varchar("shop_id", { length: 36 }),
    channelProductId: varchar("channel_product_id", { length: 128 }),
    channelSku: varchar("channel_sku", { length: 128 }),
    title: varchar("title", { length: 512 }),
    price: numeric("price", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    currency: varchar("currency", { length: 8 }).default("USD"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    productIdx: index("product_channel_product_idx").on(table.productId),
    shopIdx: index("product_channel_shop_idx").on(table.shopId),
    channelSkuIdx: index("product_channel_sku_idx").on(
      table.platform,
      table.channelSku
    ),
    uniqueMappingIdx: uniqueIndex("product_channel_unique_idx").on(
      table.platform,
      table.shopId,
      table.channelSku
    ),
  })
);

// ==========================================
// 五、交易履约补充：调拨、盘点、销售退货
// ==========================================

/** 调拨单状态占位枚举 */
export const INVENTORY_TRANSFER_STATUSES = [
  "draft",
  "pending",
  "approved",
  "in_transit",
  "received",
  "cancelled",
] as const;
/** 盘点单状态占位枚举 */
export const INVENTORY_COUNT_STATUSES = [
  "draft",
  "counting",
  "pending_review",
  "adjusted",
  "cancelled",
] as const;
/** 销售退货状态占位枚举 */
export const SALES_RETURN_STATUSES = [
  "requested",
  "approved",
  "rejected",
  "received",
  "refunded",
  "completed",
  "cancelled",
] as const;

export const inventoryTransfers = pgTable(
  "inventory_transfers",
  {
    id: idColumn(),
    transferNumber: varchar("transfer_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    fromWarehouseId: varchar("from_warehouse_id", { length: 36 }).notNull(),
    toWarehouseId: varchar("to_warehouse_id", { length: 36 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    requestedBy: varchar("requested_by", { length: 128 }),
    approvedBy: varchar("approved_by", { length: 128 }),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    note: text("note"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    numberIdx: uniqueIndex("inv_transfers_number_idx").on(table.transferNumber),
    orgIdx: index("inv_transfers_org_idx").on(table.organizationId),
    statusIdx: index("inv_transfers_status_idx").on(table.status),
    fromIdx: index("inv_transfers_from_idx").on(table.fromWarehouseId),
    toIdx: index("inv_transfers_to_idx").on(table.toWarehouseId),
  })
);

export const inventoryTransferLines = pgTable(
  "inventory_transfer_lines",
  {
    id: idColumn(),
    transferId: varchar("transfer_id", { length: 36 }).notNull(),
    sku: varchar("sku", { length: 128 }).notNull(),
    productId: varchar("product_id", { length: 36 }),
    quantity: numeric("quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    shippedQuantity: numeric("shipped_quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    receivedQuantity: numeric("received_quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    batchNo: varchar("batch_no", { length: 64 }),
    unitCost: numeric("unit_cost", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    transferIdx: index("inv_transfer_lines_transfer_idx").on(table.transferId),
    skuIdx: index("inv_transfer_lines_sku_idx").on(table.sku),
  })
);

export const inventoryCounts = pgTable(
  "inventory_counts",
  {
    id: idColumn(),
    countNumber: varchar("count_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    warehouseId: varchar("warehouse_id", { length: 36 }).notNull(),
    // full / cycle / spot
    type: varchar("type", { length: 20 }).notNull().default("full"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    plannedAt: timestamp("planned_at", { withTimezone: true }),
    countedAt: timestamp("counted_at", { withTimezone: true }),
    adjustedAt: timestamp("adjusted_at", { withTimezone: true }),
    createdBy: varchar("created_by", { length: 128 }),
    approvedBy: varchar("approved_by", { length: 128 }),
    note: text("note"),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    numberIdx: uniqueIndex("inv_counts_number_idx").on(table.countNumber),
    orgIdx: index("inv_counts_org_idx").on(table.organizationId),
    warehouseIdx: index("inv_counts_warehouse_idx").on(table.warehouseId),
    statusIdx: index("inv_counts_status_idx").on(table.status),
  })
);

export const inventoryCountLines = pgTable(
  "inventory_count_lines",
  {
    id: idColumn(),
    countId: varchar("count_id", { length: 36 }).notNull(),
    sku: varchar("sku", { length: 128 }).notNull(),
    batchNo: varchar("batch_no", { length: 64 }),
    systemQuantity: numeric("system_quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    countedQuantity: numeric("counted_quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    variance: numeric("variance", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    unitCost: numeric("unit_cost", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    adjustmentLedgerId: varchar("adjustment_ledger_id", { length: 36 }),
    note: text("note"),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    countIdx: index("inv_count_lines_count_idx").on(table.countId),
    skuIdx: index("inv_count_lines_sku_idx").on(table.sku),
  })
);

export const salesReturns = pgTable(
  "sales_returns",
  {
    id: idColumn(),
    returnNumber: varchar("return_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    orderId: varchar("order_id", { length: 36 }).notNull(),
    orderNumber: varchar("order_number", { length: 64 }),
    channel: varchar("channel", { length: 32 }).default("internal"),
    shopId: varchar("shop_id", { length: 36 }),
    customerId: varchar("customer_id", { length: 36 }),
    reason: varchar("reason", { length: 128 }),
    // refund / return / return_refund / exchange
    returnType: varchar("return_type", { length: 20 })
      .notNull()
      .default("return_refund"),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("1"),
    totalAmount: numeric("total_amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    status: varchar("status", { length: 20 }).notNull().default("requested"),
    requestedBy: varchar("requested_by", { length: 128 }),
    approvedBy: varchar("approved_by", { length: 128 }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    note: text("note"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    numberIdx: uniqueIndex("sales_returns_number_idx").on(table.returnNumber),
    orgIdx: index("sales_returns_org_idx").on(table.organizationId),
    orderIdx: index("sales_returns_order_idx").on(table.orderId),
    statusIdx: index("sales_returns_status_idx").on(table.status),
  })
);

export const salesReturnLines = pgTable(
  "sales_return_lines",
  {
    id: idColumn(),
    returnId: varchar("return_id", { length: 36 }).notNull(),
    orderLineId: varchar("order_line_id", { length: 36 }),
    sku: varchar("sku", { length: 128 }).notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    unitPrice: numeric("unit_price", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    amount: numeric("amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    restock: boolean("restock").notNull().default(false),
    condition: varchar("condition", { length: 32 }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    returnIdx: index("sales_return_lines_return_idx").on(table.returnId),
    skuIdx: index("sales_return_lines_sku_idx").on(table.sku),
  })
);

// ==========================================
// 六、财务补充：应收应付、收付款、核销
// ==========================================

/** 发票方向占位枚举 */
export const INVOICE_DIRECTIONS = ["receivable", "payable"] as const;
/** 发票状态占位枚举 */
export const INVOICE_STATUSES = [
  "draft",
  "open",
  "partial",
  "paid",
  "overdue",
  "void",
] as const;
/** 收付款状态占位枚举 */
export const PAYMENT_STATUSES = [
  "pending",
  "confirmed",
  "failed",
  "cancelled",
] as const;

export const invoices = pgTable(
  "invoices",
  {
    id: idColumn(),
    invoiceNumber: varchar("invoice_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    direction: varchar("direction", { length: 20 }).notNull(),
    // sales_order / purchase_order / settlement / manual
    refType: varchar("ref_type", { length: 32 }).default(""),
    refId: varchar("ref_id", { length: 36 }).default(""),
    refNumber: varchar("ref_number", { length: 64 }).default(""),
    // customer / supplier / platform
    partnerType: varchar("partner_type", { length: 20 }),
    partnerId: varchar("partner_id", { length: 36 }),
    partnerName: varchar("partner_name", { length: 256 }),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("1"),
    amount: numeric("amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    paidAmount: numeric("paid_amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    balanceAmount: numeric("balance_amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    issueDate: date("issue_date"),
    dueDate: date("due_date"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    note: text("note"),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    numberIdx: uniqueIndex("invoices_number_idx").on(table.invoiceNumber),
    orgIdx: index("invoices_org_idx").on(table.organizationId),
    directionStatusIdx: index("invoices_direction_status_idx").on(
      table.direction,
      table.status
    ),
    partnerIdx: index("invoices_partner_idx").on(
      table.partnerType,
      table.partnerId
    ),
    dueDateIdx: index("invoices_due_date_idx").on(table.dueDate),
    refIdx: index("invoices_ref_idx").on(table.refType, table.refId),
  })
);

export const payments = pgTable(
  "payments",
  {
    id: idColumn(),
    paymentNumber: varchar("payment_number", { length: 64 }).notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    // receipt（收款） / payment（付款）
    direction: varchar("direction", { length: 20 }).notNull(),
    // bank_transfer / alipay / wechat / paypal / stripe / cash / other
    method: varchar("method", { length: 32 }).notNull().default("bank_transfer"),
    partnerType: varchar("partner_type", { length: 20 }),
    partnerId: varchar("partner_id", { length: 36 }),
    partnerName: varchar("partner_name", { length: 256 }),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("1"),
    amount: numeric("amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    referenceNo: varchar("reference_no", { length: 128 }),
    voucherUrl: text("voucher_url"),
    note: text("note"),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    numberIdx: uniqueIndex("payments_number_idx").on(table.paymentNumber),
    orgIdx: index("payments_org_idx").on(table.organizationId),
    directionStatusIdx: index("payments_direction_status_idx").on(
      table.direction,
      table.status
    ),
    partnerIdx: index("payments_partner_idx").on(
      table.partnerType,
      table.partnerId
    ),
  })
);

export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: idColumn(),
    paymentId: varchar("payment_id", { length: 36 }).notNull(),
    invoiceId: varchar("invoice_id", { length: 36 }).notNull(),
    amount: numeric("amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    diff: numeric("diff", { precision: 20, scale: 6 }).notNull().default("0"),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    paymentIdx: index("payment_allocations_payment_idx").on(table.paymentId),
    invoiceIdx: index("payment_allocations_invoice_idx").on(table.invoiceId),
    uniqueAllocIdx: uniqueIndex("payment_allocations_unique_idx").on(
      table.paymentId,
      table.invoiceId
    ),
  })
);

// ==========================================
// 七、营销发布补充：互动与指标
// ==========================================

/** 营销互动状态占位枚举 */
export const PUBLISH_INTERACTION_STATUSES = [
  "pending",
  "replied",
  "ignored",
  "failed",
] as const;

export const publishInteractions = pgTable(
  "publish_interactions",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    platform: varchar("platform", { length: 32 }).notNull(),
    publishTaskId: varchar("publish_task_id", { length: 36 }),
    authorizationId: varchar("authorization_id", { length: 36 }),
    // comment / dm / mention / review
    type: varchar("type", { length: 20 }).notNull(),
    externalId: varchar("external_id", { length: 128 }).notNull(),
    parentExternalId: varchar("parent_external_id", { length: 128 }),
    authorName: varchar("author_name", { length: 128 }),
    authorId: varchar("author_id", { length: 128 }),
    content: text("content"),
    sentiment: varchar("sentiment", { length: 20 }).default("unknown"),
    intent: varchar("intent", { length: 32 }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    replyContent: text("reply_content"),
    repliedAt: timestamp("replied_at", { withTimezone: true }),
    assignedAgentId: varchar("assigned_agent_id", { length: 36 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    taskIdx: index("publish_interactions_task_idx").on(table.publishTaskId),
    platformIdx: index("publish_interactions_platform_idx").on(table.platform),
    statusIdx: index("publish_interactions_status_idx").on(table.status),
    typeIdx: index("publish_interactions_type_idx").on(table.type),
    uniqueExternalIdx: uniqueIndex("publish_interactions_external_idx").on(
      table.platform,
      table.externalId
    ),
  })
);

export const publishMetrics = pgTable(
  "publish_metrics",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    publishTaskId: varchar("publish_task_id", { length: 36 }).notNull(),
    platform: varchar("platform", { length: 32 }).notNull(),
    contentId: varchar("content_id", { length: 36 }),
    views: integer("views").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    comments: integer("comments").notNull().default(0),
    shares: integer("shares").notNull().default(0),
    collects: integer("collects").notNull().default(0),
    followersGained: integer("followers_gained").notNull().default(0),
    conversions: integer("conversions").notNull().default(0),
    spend: numeric("spend", { precision: 20, scale: 6 }).notNull().default("0"),
    revenue: numeric("revenue", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    taskIdx: index("publish_metrics_task_idx").on(table.publishTaskId),
    platformIdx: index("publish_metrics_platform_idx").on(table.platform),
    capturedIdx: index("publish_metrics_captured_idx").on(table.capturedAt),
    uniqueCaptureIdx: uniqueIndex("publish_metrics_unique_idx").on(
      table.publishTaskId,
      table.capturedAt
    ),
  })
);

// ==========================================
// 八、集成与事件：连接器、同步日志、Webhook
// ==========================================

export const integrationConnections = pgTable(
  "integration_connections",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    // feishu / wecom / dingtalk / email / smtp / slack / custom
    provider: varchar("provider", { length: 32 }).notNull(),
    // im / email / storage / crm / rpa / webhook
    category: varchar("category", { length: 32 }).notNull(),
    // oauth2 / api_key / webhook / cookie / smtp
    authType: varchar("auth_type", { length: 20 }),
    // 仅保存配置结构、密钥引用或密文
    config: jsonb("config").$type<Record<string, unknown>>().default({}),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("integration_conns_org_idx").on(table.organizationId),
    providerIdx: index("integration_conns_provider_idx").on(table.provider),
    statusIdx: index("integration_conns_status_idx").on(table.status),
    orgNameIdx: uniqueIndex("integration_conns_org_name_idx").on(
      table.organizationId,
      table.name
    ),
  })
);

export const integrationSyncLogs = pgTable(
  "integration_sync_logs",
  {
    id: idColumn(),
    connectionId: varchar("connection_id", { length: 36 }).notNull(),
    direction: varchar("direction", { length: 10 }).notNull().default("pull"),
    resourceType: varchar("resource_type", { length: 64 }),
    status: varchar("status", { length: 20 }).notNull().default("running"),
    itemCount: integer("item_count").notNull().default(0),
    successCount: integer("success_count").notNull().default(0),
    failCount: integer("fail_count").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    errorMessage: text("error_message"),
    cursor: varchar("cursor", { length: 256 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    connectionIdx: index("integration_sync_conn_idx").on(table.connectionId),
    startedIdx: index("integration_sync_started_idx").on(table.startedAt),
    statusIdx: index("integration_sync_status_idx").on(table.status),
  })
);

export const webhookEndpoints = pgTable(
  "webhook_endpoints",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }),
    name: varchar("name", { length: 128 }).notNull(),
    url: text("url").notNull(),
    secret: varchar("secret", { length: 128 }),
    events: jsonb("events").$type<string[]>().default([]),
    isActive: boolean("is_active").notNull().default(true),
    lastTriggeredAt: timestamp("last_triggered_at", { withTimezone: true }),
    failureCount: integer("failure_count").notNull().default(0),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("webhook_endpoints_org_idx").on(table.organizationId),
    activeIdx: index("webhook_endpoints_active_idx").on(table.isActive),
  })
);

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: idColumn(),
    endpointId: varchar("endpoint_id", { length: 36 }).notNull(),
    eventId: varchar("event_id", { length: 64 }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    responseStatus: integer("response_status"),
    responseBody: text("response_body"),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    endpointIdx: index("webhook_deliveries_endpoint_idx").on(table.endpointId),
    statusIdx: index("webhook_deliveries_status_idx").on(table.status),
    createdIdx: index("webhook_deliveries_created_idx").on(table.createdAt),
    eventIdx: index("webhook_deliveries_event_idx").on(table.eventType),
  })
);

// ==========================================
// 九、多租户与商业化：成员、邀请、套餐、订阅
// ==========================================

/** 组织成员角色占位枚举 */
export const ORGANIZATION_ROLES = [
  "owner",
  "admin",
  "member",
  "guest",
] as const;
/** 订阅状态占位枚举 */
export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "expired",
] as const;

export const organizationMembers = pgTable(
  "organization_members",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }).notNull(),
    userId: varchar("user_id", { length: 36 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("member"),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    invitedBy: varchar("invited_by", { length: 36 }),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("org_members_org_idx").on(table.organizationId),
    userIdx: index("org_members_user_idx").on(table.userId),
    statusIdx: index("org_members_status_idx").on(table.status),
    uniqueMemberIdx: uniqueIndex("org_members_unique_idx").on(
      table.organizationId,
      table.userId
    ),
  })
);

export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    role: varchar("role", { length: 20 }).notNull().default("member"),
    token: varchar("token", { length: 128 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    invitedBy: varchar("invited_by", { length: 36 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: createdAtColumn(),
  },
  (table) => ({
    orgIdx: index("org_invitations_org_idx").on(table.organizationId),
    emailIdx: index("org_invitations_email_idx").on(table.email),
    statusIdx: index("org_invitations_status_idx").on(table.status),
    tokenIdx: uniqueIndex("org_invitations_token_idx").on(table.token),
  })
);

export const plans = pgTable(
  "plans",
  {
    id: idColumn(),
    code: varchar("code", { length: 32 }).notNull(),
    name: varchar("name", { length: 64 }).notNull(),
    description: text("description"),
    priceMonthly: numeric("price_monthly", { precision: 20, scale: 2 })
      .notNull()
      .default("0"),
    priceYearly: numeric("price_yearly", { precision: 20, scale: 2 })
      .notNull()
      .default("0"),
    currency: varchar("currency", { length: 8 }).notNull().default("CNY"),
    // maxUsers / maxAgents / maxKnowledgeBases / monthlyConversations / storageMb
    limits: jsonb("limits").$type<Record<string, number>>().default({}),
    features: jsonb("features").$type<string[]>().default([]),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    codeIdx: uniqueIndex("plans_code_idx").on(table.code),
    activeIdx: index("plans_active_idx").on(table.isActive),
  })
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: idColumn(),
    organizationId: varchar("organization_id", { length: 36 }).notNull(),
    planId: varchar("plan_id", { length: 36 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("trialing"),
    billingCycle: varchar("billing_cycle", { length: 20 })
      .notNull()
      .default("monthly"),
    seats: integer("seats").notNull().default(1),
    currentPeriodStart: timestamp("current_period_start", {
      withTimezone: true,
    }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    externalSubscriptionId: varchar("external_subscription_id", {
      length: 128,
    }),
    createdAt: createdAtColumn(),
    updatedAt: updatedAtColumn(),
  },
  (table) => ({
    orgIdx: index("subscriptions_org_idx").on(table.organizationId),
    planIdx: index("subscriptions_plan_idx").on(table.planId),
    statusIdx: index("subscriptions_status_idx").on(table.status),
    periodIdx: index("subscriptions_period_idx").on(table.currentPeriodEnd),
  })
);

// ==========================================
// Zod Schemas（insert / update）
// ==========================================

export const insertAiProviderSchema = createCoercedInsertSchema(aiProviders);
export const updateAiProviderSchema =
  createCoercedInsertSchema(aiProviders).partial();
export const insertAiModelSchema = createCoercedInsertSchema(aiModels);
export const updateAiModelSchema = createCoercedInsertSchema(aiModels).partial();
export const insertAiModelRouteSchema = createCoercedInsertSchema(aiModelRoutes);
export const updateAiModelRouteSchema =
  createCoercedInsertSchema(aiModelRoutes).partial();
export const insertAiModelRouteTargetSchema =
  createCoercedInsertSchema(aiModelRouteTargets);
export const updateAiModelRouteTargetSchema =
  createCoercedInsertSchema(aiModelRouteTargets).partial();
export const insertAiUsageQuotaSchema = createCoercedInsertSchema(aiUsageQuotas);
export const updateAiUsageQuotaSchema =
  createCoercedInsertSchema(aiUsageQuotas).partial();
export const insertPromptTemplateSchema =
  createCoercedInsertSchema(promptTemplates);
export const updatePromptTemplateSchema =
  createCoercedInsertSchema(promptTemplates).partial();

export const insertKnowledgeBaseMemberSchema =
  createCoercedInsertSchema(knowledgeBaseMembers);
export const updateKnowledgeBaseMemberSchema =
  createCoercedInsertSchema(knowledgeBaseMembers).partial();
export const insertDocumentProcessJobSchema =
  createCoercedInsertSchema(documentProcessJobs);
export const updateDocumentProcessJobSchema =
  createCoercedInsertSchema(documentProcessJobs).partial();
export const insertChatMessageCitationSchema =
  createCoercedInsertSchema(chatMessageCitations);
export const updateChatMessageCitationSchema =
  createCoercedInsertSchema(chatMessageCitations).partial();

export const insertWorkflowVersionSchema =
  createCoercedInsertSchema(workflowVersions);
export const updateWorkflowVersionSchema =
  createCoercedInsertSchema(workflowVersions).partial();
export const insertWorkflowTriggerSchema =
  createCoercedInsertSchema(workflowTriggers);
export const updateWorkflowTriggerSchema =
  createCoercedInsertSchema(workflowTriggers).partial();

export const insertShopSchema = createCoercedInsertSchema(shops);
export const updateShopSchema = createCoercedInsertSchema(shops).partial();
export const insertTradeLeadSchema = createCoercedInsertSchema(tradeLeads);
export const updateTradeLeadSchema = createCoercedInsertSchema(tradeLeads).partial();
export const insertTradeFollowUpSchema = createCoercedInsertSchema(tradeFollowUps);
export const updateTradeFollowUpSchema =
  createCoercedInsertSchema(tradeFollowUps).partial();
export const insertTradeEmailSchema = createCoercedInsertSchema(tradeEmails);
export const updateTradeEmailSchema = createCoercedInsertSchema(tradeEmails).partial();
export const insertTradeQuotationSchema =
  createCoercedInsertSchema(tradeQuotations);
export const updateTradeQuotationSchema =
  createCoercedInsertSchema(tradeQuotations).partial();
export const insertTradeQuotationLineSchema =
  createCoercedInsertSchema(tradeQuotationLines);
export const updateTradeQuotationLineSchema =
  createCoercedInsertSchema(tradeQuotationLines).partial();
export const insertProductChannelMappingSchema =
  createCoercedInsertSchema(productChannelMappings);
export const updateProductChannelMappingSchema =
  createCoercedInsertSchema(productChannelMappings).partial();

export const insertInventoryTransferSchema =
  createCoercedInsertSchema(inventoryTransfers);
export const updateInventoryTransferSchema =
  createCoercedInsertSchema(inventoryTransfers).partial();
export const insertInventoryTransferLineSchema =
  createCoercedInsertSchema(inventoryTransferLines);
export const updateInventoryTransferLineSchema =
  createCoercedInsertSchema(inventoryTransferLines).partial();
export const insertInventoryCountSchema =
  createCoercedInsertSchema(inventoryCounts);
export const updateInventoryCountSchema =
  createCoercedInsertSchema(inventoryCounts).partial();
export const insertInventoryCountLineSchema =
  createCoercedInsertSchema(inventoryCountLines);
export const updateInventoryCountLineSchema =
  createCoercedInsertSchema(inventoryCountLines).partial();
export const insertSalesReturnSchema = createCoercedInsertSchema(salesReturns);
export const updateSalesReturnSchema =
  createCoercedInsertSchema(salesReturns).partial();
export const insertSalesReturnLineSchema =
  createCoercedInsertSchema(salesReturnLines);
export const updateSalesReturnLineSchema =
  createCoercedInsertSchema(salesReturnLines).partial();

export const insertInvoiceSchema = createCoercedInsertSchema(invoices);
export const updateInvoiceSchema = createCoercedInsertSchema(invoices).partial();
export const insertPaymentSchema = createCoercedInsertSchema(payments);
export const updatePaymentSchema = createCoercedInsertSchema(payments).partial();
export const insertPaymentAllocationSchema =
  createCoercedInsertSchema(paymentAllocations);
export const updatePaymentAllocationSchema =
  createCoercedInsertSchema(paymentAllocations).partial();

export const insertPublishInteractionSchema =
  createCoercedInsertSchema(publishInteractions);
export const updatePublishInteractionSchema =
  createCoercedInsertSchema(publishInteractions).partial();
export const insertPublishMetricSchema = createCoercedInsertSchema(publishMetrics);
export const updatePublishMetricSchema =
  createCoercedInsertSchema(publishMetrics).partial();

export const insertIntegrationConnectionSchema =
  createCoercedInsertSchema(integrationConnections);
export const updateIntegrationConnectionSchema =
  createCoercedInsertSchema(integrationConnections).partial();
export const insertIntegrationSyncLogSchema =
  createCoercedInsertSchema(integrationSyncLogs);
export const updateIntegrationSyncLogSchema =
  createCoercedInsertSchema(integrationSyncLogs).partial();
export const insertWebhookEndpointSchema =
  createCoercedInsertSchema(webhookEndpoints);
export const updateWebhookEndpointSchema =
  createCoercedInsertSchema(webhookEndpoints).partial();
export const insertWebhookDeliverySchema =
  createCoercedInsertSchema(webhookDeliveries);
export const updateWebhookDeliverySchema =
  createCoercedInsertSchema(webhookDeliveries).partial();

export const insertOrganizationMemberSchema =
  createCoercedInsertSchema(organizationMembers);
export const updateOrganizationMemberSchema =
  createCoercedInsertSchema(organizationMembers).partial();
export const insertOrganizationInvitationSchema =
  createCoercedInsertSchema(organizationInvitations);
export const updateOrganizationInvitationSchema =
  createCoercedInsertSchema(organizationInvitations).partial();
export const insertPlanSchema = createCoercedInsertSchema(plans);
export const updatePlanSchema = createCoercedInsertSchema(plans).partial();
export const insertSubscriptionSchema = createCoercedInsertSchema(subscriptions);
export const updateSubscriptionSchema =
  createCoercedInsertSchema(subscriptions).partial();

// ==========================================
// TypeScript Types
// ==========================================

export type AiProvider = typeof aiProviders.$inferSelect;
export type InsertAiProvider = z.infer<typeof insertAiProviderSchema>;
export type UpdateAiProvider = z.infer<typeof updateAiProviderSchema>;

export type AiModel = typeof aiModels.$inferSelect;
export type InsertAiModel = z.infer<typeof insertAiModelSchema>;
export type UpdateAiModel = z.infer<typeof updateAiModelSchema>;

export type AiModelRoute = typeof aiModelRoutes.$inferSelect;
export type InsertAiModelRoute = z.infer<typeof insertAiModelRouteSchema>;
export type UpdateAiModelRoute = z.infer<typeof updateAiModelRouteSchema>;

export type AiModelRouteTarget = typeof aiModelRouteTargets.$inferSelect;
export type InsertAiModelRouteTarget = z.infer<
  typeof insertAiModelRouteTargetSchema
>;
export type UpdateAiModelRouteTarget = z.infer<
  typeof updateAiModelRouteTargetSchema
>;

export type AiUsageQuota = typeof aiUsageQuotas.$inferSelect;
export type InsertAiUsageQuota = z.infer<typeof insertAiUsageQuotaSchema>;
export type UpdateAiUsageQuota = z.infer<typeof updateAiUsageQuotaSchema>;

export type PromptTemplate = typeof promptTemplates.$inferSelect;
export type InsertPromptTemplate = z.infer<typeof insertPromptTemplateSchema>;
export type UpdatePromptTemplate = z.infer<typeof updatePromptTemplateSchema>;

export type KnowledgeBaseMember = typeof knowledgeBaseMembers.$inferSelect;
export type InsertKnowledgeBaseMember = z.infer<
  typeof insertKnowledgeBaseMemberSchema
>;
export type UpdateKnowledgeBaseMember = z.infer<
  typeof updateKnowledgeBaseMemberSchema
>;

export type DocumentProcessJob = typeof documentProcessJobs.$inferSelect;
export type InsertDocumentProcessJob = z.infer<
  typeof insertDocumentProcessJobSchema
>;
export type UpdateDocumentProcessJob = z.infer<
  typeof updateDocumentProcessJobSchema
>;

export type ChatMessageCitation = typeof chatMessageCitations.$inferSelect;
export type InsertChatMessageCitation = z.infer<
  typeof insertChatMessageCitationSchema
>;
export type UpdateChatMessageCitation = z.infer<
  typeof updateChatMessageCitationSchema
>;

export type WorkflowVersion = typeof workflowVersions.$inferSelect;
export type InsertWorkflowVersion = z.infer<typeof insertWorkflowVersionSchema>;
export type UpdateWorkflowVersion = z.infer<typeof updateWorkflowVersionSchema>;

export type WorkflowTrigger = typeof workflowTriggers.$inferSelect;
export type InsertWorkflowTrigger = z.infer<typeof insertWorkflowTriggerSchema>;
export type UpdateWorkflowTrigger = z.infer<typeof updateWorkflowTriggerSchema>;

export type Shop = typeof shops.$inferSelect;
export type InsertShop = z.infer<typeof insertShopSchema>;
export type UpdateShop = z.infer<typeof updateShopSchema>;

export type TradeLead = typeof tradeLeads.$inferSelect;
export type InsertTradeLead = z.infer<typeof insertTradeLeadSchema>;
export type UpdateTradeLead = z.infer<typeof updateTradeLeadSchema>;

export type TradeFollowUp = typeof tradeFollowUps.$inferSelect;
export type InsertTradeFollowUp = z.infer<typeof insertTradeFollowUpSchema>;
export type UpdateTradeFollowUp = z.infer<typeof updateTradeFollowUpSchema>;

export type TradeEmail = typeof tradeEmails.$inferSelect;
export type InsertTradeEmail = z.infer<typeof insertTradeEmailSchema>;
export type UpdateTradeEmail = z.infer<typeof updateTradeEmailSchema>;

export type TradeQuotation = typeof tradeQuotations.$inferSelect;
export type InsertTradeQuotation = z.infer<typeof insertTradeQuotationSchema>;
export type UpdateTradeQuotation = z.infer<typeof updateTradeQuotationSchema>;

export type TradeQuotationLine = typeof tradeQuotationLines.$inferSelect;
export type InsertTradeQuotationLine = z.infer<
  typeof insertTradeQuotationLineSchema
>;
export type UpdateTradeQuotationLine = z.infer<
  typeof updateTradeQuotationLineSchema
>;

export type ProductChannelMapping = typeof productChannelMappings.$inferSelect;
export type InsertProductChannelMapping = z.infer<
  typeof insertProductChannelMappingSchema
>;
export type UpdateProductChannelMapping = z.infer<
  typeof updateProductChannelMappingSchema
>;

export type InventoryTransfer = typeof inventoryTransfers.$inferSelect;
export type InsertInventoryTransfer = z.infer<
  typeof insertInventoryTransferSchema
>;
export type UpdateInventoryTransfer = z.infer<
  typeof updateInventoryTransferSchema
>;

export type InventoryTransferLine = typeof inventoryTransferLines.$inferSelect;
export type InsertInventoryTransferLine = z.infer<
  typeof insertInventoryTransferLineSchema
>;
export type UpdateInventoryTransferLine = z.infer<
  typeof updateInventoryTransferLineSchema
>;

export type InventoryCount = typeof inventoryCounts.$inferSelect;
export type InsertInventoryCount = z.infer<typeof insertInventoryCountSchema>;
export type UpdateInventoryCount = z.infer<typeof updateInventoryCountSchema>;

export type InventoryCountLine = typeof inventoryCountLines.$inferSelect;
export type InsertInventoryCountLine = z.infer<
  typeof insertInventoryCountLineSchema
>;
export type UpdateInventoryCountLine = z.infer<
  typeof updateInventoryCountLineSchema
>;

export type SalesReturn = typeof salesReturns.$inferSelect;
export type InsertSalesReturn = z.infer<typeof insertSalesReturnSchema>;
export type UpdateSalesReturn = z.infer<typeof updateSalesReturnSchema>;

export type SalesReturnLine = typeof salesReturnLines.$inferSelect;
export type InsertSalesReturnLine = z.infer<typeof insertSalesReturnLineSchema>;
export type UpdateSalesReturnLine = z.infer<typeof updateSalesReturnLineSchema>;

export type Invoice = typeof invoices.$inferSelect;
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type UpdateInvoice = z.infer<typeof updateInvoiceSchema>;

export type Payment = typeof payments.$inferSelect;
export type InsertPayment = z.infer<typeof insertPaymentSchema>;
export type UpdatePayment = z.infer<typeof updatePaymentSchema>;

export type PaymentAllocation = typeof paymentAllocations.$inferSelect;
export type InsertPaymentAllocation = z.infer<
  typeof insertPaymentAllocationSchema
>;
export type UpdatePaymentAllocation = z.infer<
  typeof updatePaymentAllocationSchema
>;

export type PublishInteraction = typeof publishInteractions.$inferSelect;
export type InsertPublishInteraction = z.infer<
  typeof insertPublishInteractionSchema
>;
export type UpdatePublishInteraction = z.infer<
  typeof updatePublishInteractionSchema
>;

export type PublishMetric = typeof publishMetrics.$inferSelect;
export type InsertPublishMetric = z.infer<typeof insertPublishMetricSchema>;
export type UpdatePublishMetric = z.infer<typeof updatePublishMetricSchema>;

export type IntegrationConnection = typeof integrationConnections.$inferSelect;
export type InsertIntegrationConnection = z.infer<
  typeof insertIntegrationConnectionSchema
>;
export type UpdateIntegrationConnection = z.infer<
  typeof updateIntegrationConnectionSchema
>;

export type IntegrationSyncLog = typeof integrationSyncLogs.$inferSelect;
export type InsertIntegrationSyncLog = z.infer<
  typeof insertIntegrationSyncLogSchema
>;
export type UpdateIntegrationSyncLog = z.infer<
  typeof updateIntegrationSyncLogSchema
>;

export type WebhookEndpoint = typeof webhookEndpoints.$inferSelect;
export type InsertWebhookEndpoint = z.infer<typeof insertWebhookEndpointSchema>;
export type UpdateWebhookEndpoint = z.infer<typeof updateWebhookEndpointSchema>;

export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type InsertWebhookDelivery = z.infer<typeof insertWebhookDeliverySchema>;
export type UpdateWebhookDelivery = z.infer<typeof updateWebhookDeliverySchema>;

export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type InsertOrganizationMember = z.infer<
  typeof insertOrganizationMemberSchema
>;
export type UpdateOrganizationMember = z.infer<
  typeof updateOrganizationMemberSchema
>;

export type OrganizationInvitation = typeof organizationInvitations.$inferSelect;
export type InsertOrganizationInvitation = z.infer<
  typeof insertOrganizationInvitationSchema
>;
export type UpdateOrganizationInvitation = z.infer<
  typeof updateOrganizationInvitationSchema
>;

export type Plan = typeof plans.$inferSelect;
export type InsertPlan = z.infer<typeof insertPlanSchema>;
export type UpdatePlan = z.infer<typeof updatePlanSchema>;

export type Subscription = typeof subscriptions.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type UpdateSubscription = z.infer<typeof updateSubscriptionSchema>;
