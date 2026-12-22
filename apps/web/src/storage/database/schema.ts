import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  blob,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name"),
  email: text("email").notNull(),
  emailVerified: integer("emailVerified", { mode: "timestamp" }),
  image: text("image"),
  password: text("password"),
  role: text("role").default("user"),
  createdAt: integer("createdAt", { mode: "timestamp" }).default(
    sql`(strftime('%s', 'now'))`
  ),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).default(
    sql`(strftime('%s', 'now'))`
  ),
});

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => ({
    providerAccountIdIndex: uniqueIndex("provider_account_id_idx").on(
      account.provider,
      account.providerAccountId
    ),
  })
);

export const sessions = sqliteTable("sessions", {
  id: text("id"),
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires", { mode: "timestamp" }).notNull(),
});

export const verificationTokens = sqliteTable(
  "verificationTokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: integer("expires", { mode: "timestamp" }).notNull(),
  },
  (vt) => ({
    uniqueIndex: uniqueIndex("identifier_token_idx").on(vt.identifier, vt.token),
  })
);

// ==========================================
// 工作流定义表
// ==========================================
export const workflows = sqliteTable(
  "workflows",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    type: text("type").default("manual"),
    status: text("status").default("draft"),
    isTemplate: integer("is_template", { mode: "boolean" }).default(false),
    tags: text("tags", { mode: "json" }).$type<string[]>(),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, any>>(),
    createdBy: text("created_by"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(
      sql`(strftime('%s', 'now'))`
    ),
    updatedAt: integer("updated_at", { mode: "timestamp" }).default(
      sql`(strftime('%s', 'now'))`
    ),
    lastRunAt: integer("last_run_at", { mode: "timestamp" }),
    runCount: integer("run_count").default(0),
    successCount: integer("success_count").default(0),
    failCount: integer("fail_count").default(0),
  },
  (table) => ({
    statusIdx: index("workflows_status_idx").on(table.status),
    typeIdx: index("workflows_type_idx").on(table.type),
    createdByIdx: index("workflows_created_by_idx").on(table.createdBy),
    isTemplateIdx: index("workflows_is_template_idx").on(table.isTemplate),
  })
);

// ==========================================
// 工作流执行记录表
// ==========================================
export const workflowExecutions = sqliteTable(
  "workflow_executions",
  {
    id: text("id").primaryKey(),
    workflowId: text("workflow_id").notNull(),
    status: text("status").default("pending"),
    triggerType: text("trigger_type").default("manual"),
    triggerBy: text("trigger_by"),
    input: text("input", { mode: "json" }).$type<Record<string, any>>(),
    output: text("output", { mode: "json" }).$type<Record<string, any>>(),
    currentStep: integer("current_step").default(0),
    totalSteps: integer("total_steps").default(0),
    progress: integer("progress").default(0),
    startedAt: integer("started_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    duration: integer("duration"),
    errorMessage: text("error_message"),
    errorStack: text("error_stack"),
    logs: text("logs", { mode: "json" }).$type<any[]>(),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, any>>(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(
      sql`(strftime('%s', 'now'))`
    ),
  },
  (table) => ({
    workflowIdIdx: index("wf_exec_workflow_id_idx").on(table.workflowId),
    statusIdx: index("wf_exec_status_idx").on(table.status),
    triggerTypeIdx: index("wf_exec_trigger_type_idx").on(table.triggerType),
    createdAtIdx: index("wf_exec_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 工作流步骤执行记录表
// ==========================================
export const workflowStepExecutions = sqliteTable(
  "workflow_step_executions",
  {
    id: text("id").primaryKey(),
    executionId: text("execution_id").notNull(),
    workflowId: text("workflow_id"),
    nodeId: text("node_id"),
    nodeName: text("node_name"),
    nodeType: text("node_type"),
    status: text("status").default("pending"),
    input: text("input", { mode: "json" }).$type<Record<string, any>>(),
    output: text("output", { mode: "json" }).$type<Record<string, any>>(),
    errorMessage: text("error_message"),
    startedAt: integer("started_at", { mode: "timestamp" }),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    duration: integer("duration"),
    retryCount: integer("retry_count").default(0),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, any>>(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(
      sql`(strftime('%s', 'now'))`
    ),
  },
  (table) => ({
    executionIdIdx: index("wf_step_exec_id_idx").on(table.executionId),
    workflowIdIdx: index("wf_step_workflow_id_idx").on(table.workflowId),
    statusIdx: index("wf_step_status_idx").on(table.status),
  })
);

// ==========================================
// 工作流事件订阅表（事件驱动）
// ==========================================
export const workflowSubscriptions = sqliteTable(
  "workflow_subscriptions",
  {
    id: text("id").primaryKey(),
    workflowId: text("workflow_id").notNull(),
    eventType: text("event_type").notNull(),
    webhookUrl: text("webhook_url"),
    headers: text("headers", { mode: "json" }).$type<Record<string, string>>(),
    isActive: integer("is_active", { mode: "boolean" }).default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).default(
      sql`(strftime('%s', 'now'))`
    ),
  },
  (table) => ({
    workflowIdIdx: index("wf_sub_workflow_id_idx").on(table.workflowId),
    eventTypeIdx: index("wf_sub_event_type_idx").on(table.eventType),
  })
);