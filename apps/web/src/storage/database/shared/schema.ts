import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  timestamp,
  boolean,
  integer,
  decimal,
  jsonb,
  index,
  date,
  uniqueIndex,
  serial,
} from "drizzle-orm/pg-core";
import { createSchemaFactory } from "drizzle-zod";
import { z } from "zod";

// ==========================================
// 用户表 - 系统用户账户
// ==========================================
export const users = pgTable(
  "users",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 128 }),
    password: text("password"),
    avatar: text("avatar"),
    role: varchar("role", { length: 20 }).notNull().default("user"),
    organizationId: varchar("organization_id", { length: 36 }),
    isActive: boolean("is_active").default(true).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    emailIdx: uniqueIndex("users_email_idx").on(table.email),
    organizationIdIdx: index("users_organization_id_idx").on(table.organizationId),
    roleIdx: index("users_role_idx").on(table.role),
  })
);

// ==========================================
// 组织表 - 多租户组织架构
// ==========================================
export const organizations = pgTable(
  "organizations",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 128 }).notNull(),
    slug: varchar("slug", { length: 128 }).notNull(),
    logo: text("logo"),
    plan: varchar("plan", { length: 20 }).notNull().default("free"),
    maxUsers: integer("max_users").default(10).notNull(),
    maxAgents: integer("max_agents").default(5).notNull(),
    features: jsonb("features").$type<string[]>().default([]),
    settings: jsonb("settings").$type<Record<string, any>>().default({}),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    slugIdx: uniqueIndex("organizations_slug_idx").on(table.slug),
  })
);

// ==========================================
// 角色表 - RBAC角色定义
// ==========================================
export const roles = pgTable(
  "roles",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 50 }).notNull(),
    displayName: varchar("display_name", { length: 128 }).notNull(),
    description: text("description"),
    organizationId: varchar("organization_id", { length: 36 }),
    isSystem: boolean("is_system").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    nameIdx: uniqueIndex("roles_name_org_idx").on(table.name, table.organizationId),
    organizationIdIdx: index("roles_organization_id_idx").on(table.organizationId),
  })
);

// ==========================================
// 权限表 - RBAC权限定义
// ==========================================
export const permissions = pgTable(
  "permissions",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 100 }).notNull(),
    displayName: varchar("display_name", { length: 128 }).notNull(),
    module: varchar("module", { length: 50 }).notNull(),
    action: varchar("action", { length: 50 }).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    nameIdx: uniqueIndex("permissions_name_idx").on(table.name),
    moduleIdx: index("permissions_module_idx").on(table.module),
  })
);

// ==========================================
// 角色权限关联表
// ==========================================
export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: integer("role_id").notNull(),
    permissionId: integer("permission_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    rolePermIdx: uniqueIndex("role_permissions_rp_idx").on(table.roleId, table.permissionId),
    roleIdIdx: index("role_permissions_role_idx").on(table.roleId),
    permissionIdIdx: index("role_permissions_perm_idx").on(table.permissionId),
  })
);

// ==========================================
// 用户角色关联表
// ==========================================
export const userRoles = pgTable(
  "user_roles",
  {
    userId: varchar("user_id", { length: 36 }).notNull(),
    roleId: integer("role_id").notNull(),
    organizationId: varchar("organization_id", { length: 36 }),
    grantedBy: varchar("granted_by", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userRoleOrgIdx: uniqueIndex("user_roles_uro_idx").on(table.userId, table.roleId, table.organizationId),
    userIdIdx: index("user_roles_user_idx").on(table.userId),
    roleIdIdx: index("user_roles_role_idx").on(table.roleId),
  })
);

// ==========================================
// 文档版本表 - 知识库文档版本管理
// ==========================================
export const documentVersions = pgTable(
  "document_versions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    documentId: varchar("document_id", { length: 36 }).notNull(),
    version: integer("version").notNull(),
    content: text("content"),
    filePath: text("file_path"),
    changeSummary: text("change_summary"),
    createdBy: varchar("created_by", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    documentIdIdx: index("doc_versions_document_id_idx").on(table.documentId),
    versionIdx: index("doc_versions_version_idx").on(table.documentId, table.version),
  })
);

// ==========================================
// 审计日志表 - 操作审计追踪
// ==========================================
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: varchar("user_id", { length: 36 }),
    action: varchar("action", { length: 100 }).notNull(),
    resource: varchar("resource", { length: 100 }).notNull(),
    resourceId: varchar("resource_id", { length: 36 }),
    details: jsonb("details"),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: text("user_agent"),
    organizationId: varchar("organization_id", { length: 36 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("audit_logs_user_id_idx").on(table.userId),
    actionIdx: index("audit_logs_action_idx").on(table.action),
    resourceIdx: index("audit_logs_resource_idx").on(table.resource),
    organizationIdIdx: index("audit_logs_org_id_idx").on(table.organizationId),
    createdAtIdx: index("audit_logs_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 智能体表 - 存储公司架构中的各个智能体
// ==========================================
export const agents = pgTable(
  "agents",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 128 }).notNull(),
    role: varchar("role", { length: 128 }).notNull(), // 角色，如CEO、CTO、产品经理等
    department: varchar("department", { length: 128 }), // 部门
    parentId: varchar("parent_id", { length: 36 }), // 上级智能体ID，用于树形结构
    description: text("description"), // 智能体描述
    systemPrompt: text("system_prompt"), // 系统提示词
    capabilities: jsonb("capabilities"), // 能力列表，如["技术决策", "团队管理", "产品规划"]
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }), // 关联的知识库ID
    isActive: boolean("is_active").default(true).notNull(), // 是否启用
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    parentIdIdx: index("agents_parent_id_idx").on(table.parentId),
    departmentIdx: index("agents_department_idx").on(table.department),
  })
);

// ==========================================
// 知识库表 - 存储知识库信息
// ==========================================
export const knowledgeBases = pgTable(
  "knowledge_bases",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 128 }).notNull(),
    type: varchar("type", { length: 20 }).notNull(), // 类型：common（通用）/individual（独立）
    agentId: varchar("agent_id", { length: 36 }), // 关联的智能体ID（如果类型为individual）
    description: text("description"), // 知识库描述
    documentCount: integer("document_count").default(0).notNull(), // 文档数量
    isActive: boolean("is_active").default(true).notNull(), // 是否启用
    modifiedBy: varchar("modified_by", { length: 128 }), // 最后修改人
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    agentIdIdx: index("knowledge_bases_agent_id_idx").on(table.agentId),
    typeIdx: index("knowledge_bases_type_idx").on(table.type),
  })
);

// ==========================================
// 任务表 - 存储CEO发布的任务
// ==========================================
export const tasks = pgTable(
  "tasks",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    title: varchar("title", { length: 256 }).notNull(), // 任务标题
    description: text("description").notNull(), // 任务描述
    assignedAgentId: varchar("assigned_agent_id", { length: 36 }), // 分配给哪个智能体
    status: varchar("status", { length: 20 }).notNull().default("pending"), // 状态：pending/assigned/in_progress/completed
    priority: varchar("priority", { length: 20 }).notNull().default("medium"), // 优先级：high/medium/low
    createdBy: varchar("created_by", { length: 128 }).notNull(), // 创建者（CEO）
    metadata: jsonb("metadata"), // 元数据，如标签、截止日期等
    completedAt: timestamp("completed_at", { withTimezone: true }), // 完成时间
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    assignedAgentIdIdx: index("tasks_assigned_agent_id_idx").on(table.assignedAgentId),
    statusIdx: index("tasks_status_idx").on(table.status),
    createdAtIdx: index("tasks_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 对话记录表 - 存储与智能体的对话
// ==========================================
export const conversations = pgTable(
  "conversations",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 关联的智能体ID
    taskId: varchar("task_id", { length: 36 }), // 关联的任务ID（可选）
    userMessage: text("user_message").notNull(), // 用户消息
    agentResponse: text("agent_response"), // 智能体响应
    modelUsed: varchar("model_used", { length: 128 }), // 使用的模型
    metadata: jsonb("metadata"), // 元数据，如tokens数、耗时等
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    agentIdIdx: index("conversations_agent_id_idx").on(table.agentId),
    taskIdIdx: index("conversations_task_id_idx").on(table.taskId),
    createdAtIdx: index("conversations_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 对话会话表 - conversationSessions (coze-coding-dev-sdk 依赖)
// ==========================================
export const conversationSessions = pgTable(
  "conversation_sessions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    title: varchar("title", { length: 256 }),
    agentId: varchar("agent_id", { length: 36 }),
    taskId: varchar("task_id", { length: 36 }),
    content: text("content"),
    savedBy: varchar("saved_by", { length: 128 }),
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }),
    tags: jsonb("tags"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    agentIdIdx: index("conversation_sessions_agent_id_idx").on(table.agentId),
    taskIdIdx: index("conversation_sessions_task_id_idx").on(table.taskId),
  })
);

// ==========================================
// 对话会话表 - 保存完整的对话会话记录
// ==========================================
export const chatSessions = pgTable(
  "chat_sessions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    // 会话归属用户；由服务端从已认证请求注入，禁止信任客户端传入值。
    // 历史数据该列为空，读取时一律按 user_id 过滤，无主数据不会展示给任何用户。
    userId: varchar("user_id", { length: 36 }),
    organizationId: varchar("organization_id", { length: 36 }),
    title: varchar("title", { length: 256 }).notNull(),
    agentId: varchar("agent_id", { length: 36 }).notNull(),
    agentName: varchar("agent_name", { length: 128 }),
    lastMessage: text("last_message"),
    messages: jsonb("messages"),
    messageCount: integer("message_count").default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    agentIdIdx: index("chat_sessions_agent_id_idx").on(table.agentId),
    createdAtIdx: index("chat_sessions_created_at_idx").on(table.createdAt),
    userIdIdx: index("chat_sessions_user_id_idx").on(table.userId),
    userUpdatedIdx: index("chat_sessions_user_updated_idx").on(
      table.userId,
      table.updatedAt
    ),
  })
);

// ==========================================
// 对话盒子表 - 多智能体协作对话容器
// ==========================================
export const conversationBoxes = pgTable(
  "conversation_boxes",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    title: varchar("title", { length: 256 }).notNull(), // 盒子标题
    description: text("description"), // 盒子描述
    taskId: varchar("task_id", { length: 36 }), // 关联的任务ID（可选）
    createdBy: varchar("created_by", { length: 128 }).notNull(), // 创建者
    status: varchar("status", { length: 20 }).notNull().default("active"), // 状态：active/archived
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    taskIdIdx: index("conv_boxes_task_idx").on(table.taskId),
    statusIdx: index("conv_boxes_status_idx").on(table.status),
    createdByIdx: index("conv_boxes_created_by_idx").on(table.createdBy),
  })
);

// ==========================================
// 对话盒子智能体关联表
// ==========================================
export const conversationBoxAgents = pgTable(
  "conversation_box_agents",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    boxId: varchar("box_id", { length: 36 }).notNull(), // 对话盒子ID
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 智能体ID
    role: varchar("role", { length: 20 }).notNull().default("participant"), // 角色：owner/participant
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    boxIdIdx: index("conv_box_agents_box_idx").on(table.boxId),
    agentIdIdx: index("conv_box_agents_agent_idx").on(table.agentId),
  })
);

// ==========================================
// 对话盒子消息表
// ==========================================
export const conversationBoxMessages = pgTable(
  "conversation_box_messages",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    boxId: varchar("box_id", { length: 36 }).notNull(), // 对话盒子ID
    content: text("content").notNull(), // 消息内容
    senderType: varchar("sender_type", { length: 20 }).notNull(), // 发送者类型：user/agent
    senderAgentId: varchar("sender_agent_id", { length: 36 }), // 如果是智能体发送，记录智能体ID
    replyToId: varchar("reply_to_id", { length: 36 }), // 回复的消息ID（可选）
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    boxIdIdx: index("conv_box_msgs_box_idx").on(table.boxId),
    senderAgentIdIdx: index("conv_box_msgs_agent_idx").on(table.senderAgentId),
    replyToIdIdx: index("conv_box_msgs_reply_idx").on(table.replyToId),
    createdAtIdx: index("conv_box_msgs_created_idx").on(table.createdAt),
  })
);

// ==========================================
// 智能体响应表
// ==========================================
export const conversationBoxAgentResponses = pgTable(
  "conversation_box_agent_responses",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    messageId: varchar("message_id", { length: 36 }).notNull(), // 消息ID
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 响应的智能体ID
    content: text("content").notNull(), // 响应内容
    isHidden: boolean("is_hidden").default(false).notNull(), // 是否隐藏（用于内部智能体间对话）
    metadata: jsonb("metadata"), // 元数据（如 tokens 数、耗时等）
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    messageIdIdx: index("conv_box_resps_msg_idx").on(table.messageId),
    agentIdIdx: index("conv_box_resps_agent_idx").on(table.agentId),
  })
);

// ==========================================
// 文档表 - 存储上传的文档信息
// ==========================================
export const documents = pgTable(
  "documents",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    fileName: varchar("file_name", { length: 256 }).notNull(), // 文件名
    filePath: text("file_path").notNull(), // 文件存储路径
    fileType: varchar("file_type", { length: 20 }).notNull(), // 文件类型：pdf,docx,xlsx,txt,md,csv,json等
    fileSize: integer("file_size").notNull(), // 文件大小（字节）
    content: text("content"), // 解析后的文本内容
    status: varchar("status", { length: 20 }).notNull().default("pending"), // 状态：pending/parsing/analyzed/failed
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }), // 关联的知识库ID
    uploadedBy: varchar("uploaded_by", { length: 128 }).notNull(), // 上传人
    uploadedAt: timestamp("uploaded_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    metadata: jsonb("metadata").$type<{
      docId?: string;
      matchScore?: number;
      matchReason?: string;
      analysis?: string;
      recommendation?: string;
      [key: string]: any;
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    knowledgeBaseIdIdx: index("documents_kb_idx").on(table.knowledgeBaseId),
    statusIdx: index("documents_status_idx").on(table.status),
    createdAtIdx: index("documents_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 文档分类表
// ==========================================
export const documentCategories = pgTable(
  "document_categories",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 100 }).notNull(),
    color: varchar("color", { length: 7 }).notNull().default("#3b82f6"),
    icon: varchar("icon", { length: 50 }).default("folder"),
    description: text("description"),
    knowledgeBaseId: varchar("knowledge_base_id", { length: 36 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    knowledgeBaseIdIdx: index("doc_categories_kb_idx").on(table.knowledgeBaseId),
  })
);

// ==========================================
// Zod Schemas for validation
// ==========================================
const { createInsertSchema: createCoercedInsertSchema } = createSchemaFactory({
  coerce: { date: true },
});

// User schemas
export const insertUserSchema = createCoercedInsertSchema(users).pick({
  email: true,
  name: true,
  password: true,
  avatar: true,
  role: true,
  organizationId: true,
  isActive: true,
});

export const updateUserSchema = createCoercedInsertSchema(users)
  .pick({
    name: true,
    avatar: true,
    role: true,
    organizationId: true,
    isActive: true,
  })
  .partial();

export const loginUserSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少6个字符"),
});

export const registerUserSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(6, "密码至少6个字符").max(128, "密码最多128个字符"),
  name: z.string().min(1, "请输入姓名").max(128, "姓名最多128个字符"),
  organizationName: z.string().min(1, "请输入组织名称").max(128, "组织名称最多128个字符").optional(),
});

// Organization schemas
export const insertOrganizationSchema = createCoercedInsertSchema(organizations).pick({
  name: true,
  slug: true,
  logo: true,
  plan: true,
  maxUsers: true,
  maxAgents: true,
  features: true,
  settings: true,
});

// Document Version schemas
export const insertDocumentVersionSchema = createCoercedInsertSchema(documentVersions).pick({
  documentId: true,
  version: true,
  content: true,
  filePath: true,
  changeSummary: true,
  createdBy: true,
});

// Audit Log schemas
export const insertAuditLogSchema = createCoercedInsertSchema(auditLogs).pick({
  userId: true,
  action: true,
  resource: true,
  resourceId: true,
  details: true,
  ipAddress: true,
  userAgent: true,
  organizationId: true,
});

// Agent schemas
export const insertAgentSchema = createCoercedInsertSchema(agents).pick({
  id: true,
  name: true,
  role: true,
  department: true,
  parentId: true,
  description: true,
  systemPrompt: true,
  capabilities: true,
  knowledgeBaseId: true,
  isActive: true,
});

export const updateAgentSchema = createCoercedInsertSchema(agents)
  .pick({
    name: true,
    role: true,
    department: true,
    parentId: true,
    description: true,
    systemPrompt: true,
    capabilities: true,
    knowledgeBaseId: true,
    isActive: true,
  })
  .partial();

// KnowledgeBase schemas
export const insertKnowledgeBaseSchema = createCoercedInsertSchema(knowledgeBases).pick({
  name: true,
  type: true,
  agentId: true,
  description: true,
  isActive: true,
  modifiedBy: true,
});

export const updateKnowledgeBaseSchema = createCoercedInsertSchema(knowledgeBases)
  .pick({
    name: true,
    type: true,
    agentId: true,
    description: true,
    documentCount: true,
    isActive: true,
    modifiedBy: true,
  })
  .partial();

// Task schemas
export const insertTaskSchema = createCoercedInsertSchema(tasks).pick({
  title: true,
  description: true,
  assignedAgentId: true,
  status: true,
  priority: true,
  createdBy: true,
  metadata: true,
});

export const updateTaskSchema = createCoercedInsertSchema(tasks)
  .pick({
    title: true,
    description: true,
    assignedAgentId: true,
    status: true,
    priority: true,
    metadata: true,
    completedAt: true,
  })
  .partial();

// Conversation schemas
export const insertConversationSchema = createCoercedInsertSchema(conversations).pick({
  agentId: true,
  taskId: true,
  userMessage: true,
  agentResponse: true,
  modelUsed: true,
  metadata: true,
});

// ==========================================
// 任务成果表 - 存储任务的各种输出成果
// ==========================================
export const taskDeliverables = pgTable(
  "task_deliverables",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    taskId: varchar("task_id", { length: 36 }).notNull(), // 关联的任务ID
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 创建该成果的智能体ID
    title: varchar("title", { length: 256 }).notNull(), // 成果标题
    type: varchar("type", { length: 50 }).notNull(), // 成果类型：conversation（对话）,code（代码文件）,document（文档）,file（文件）,report（报告）,design（设计稿）等
    content: text("content"), // 文本内容（对话、代码、文档等）
    filePath: text("file_path"), // 文件路径（如果是文件类型）
    fileName: varchar("file_name", { length: 256 }), // 文件名
    fileSize: integer("file_size"), // 文件大小（字节）
    fileType: varchar("file_type", { length: 50 }), // 文件类型：js,ts,py,md,pdf等
    status: varchar("status", { length: 20 }).notNull().default("draft"), // 状态：draft（草稿）,reviewing（审核中）,approved（已批准）,rejected（已拒绝）
    version: integer("version").default(1).notNull(), // 版本号
    metadata: jsonb("metadata"), // 元数据，如依赖关系、测试结果等
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    taskIdIdx: index("task_deliverables_task_id_idx").on(table.taskId),
    agentIdIdx: index("task_deliverables_agent_id_idx").on(table.agentId),
    typeIdx: index("task_deliverables_type_idx").on(table.type),
    statusIdx: index("task_deliverables_status_idx").on(table.status),
    createdAtIdx: index("task_deliverables_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 智能体API配置表 - 存储智能体的API模型接口配置
// ==========================================
export const agentApiConfigs = pgTable(
  "agent_api_configs",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 关联的智能体ID
    name: varchar("name", { length: 128 }).notNull(), // API名称
    type: varchar("type", { length: 20 }).notNull().default("REST"), // API类型：REST, GraphQL, WebSocket
    url: text("url").notNull(), // API地址
    method: varchar("method", { length: 10 }).notNull().default("GET"), // HTTP方法：GET, POST, PUT, DELETE, PATCH
    headers: jsonb("headers").$type<Record<string, string>>(), // 请求头
    queryParams: jsonb("query_params").$type<Record<string, string>>(), // 查询参数
    bodyTemplate: text("body_template"), // 请求体模板（支持变量替换）
    authType: varchar("auth_type", { length: 20 }), // 认证类型：none, api_key, bearer, oauth2, basic
    authConfig: jsonb("auth_config").$type<{
      apiKey?: string;
      apiKeyHeader?: string;
      token?: string;
      username?: string;
      password?: string;
      clientId?: string;
      clientSecret?: string;
      oauthUrl?: string;
      [key: string]: any;
    }>(), // 认证配置
    description: text("description"), // 描述
    isActive: boolean("is_active").default(true).notNull(), // 是否启用
    timeout: integer("timeout").default(30000).notNull(), // 超时时间（毫秒）
    retryCount: integer("retry_count").default(0).notNull(), // 重试次数
    rateLimit: integer("rate_limit").default(60).notNull(), // 速率限制（每分钟请求数）
    metadata: jsonb("metadata").$type<{
      tags?: string[];
      category?: string;
      version?: string;
      documentation?: string;
      responseSchema?: any;
      [key: string]: any;
    }>(), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    agentIdIdx: index("agent_api_configs_agent_id_idx").on(table.agentId),
    typeIdx: index("agent_api_configs_type_idx").on(table.type),
    isActiveIdx: index("agent_api_configs_is_active_idx").on(table.isActive),
    createdAtIdx: index("agent_api_configs_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// API执行日志表 - 存储API调用日志
// ==========================================
export const apiExecutionLogs = pgTable(
  "api_execution_logs",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    apiConfigId: varchar("api_config_id", { length: 36 }).notNull(), // 关联的API配置ID
    taskId: varchar("task_id", { length: 36 }), // 关联的任务ID（可选）
    agentId: varchar("agent_id", { length: 36 }).notNull(), // 调用该API的智能体ID
    requestUrl: text("request_url").notNull(), // 请求URL
    requestMethod: varchar("request_method", { length: 10 }).notNull(), // 请求方法
    requestHeaders: jsonb("request_headers").$type<Record<string, string>>(), // 请求头
    requestBody: text("request_body"), // 请求体
    responseStatus: integer("response_status"), // 响应状态码
    responseHeaders: jsonb("response_headers").$type<Record<string, string>>(), // 响应头
    responseBody: text("response_body"), // 响应体
    status: varchar("status", { length: 20 }).notNull(), // 执行状态：success, failed, timeout, error
    errorMessage: text("error_message"), // 错误信息
    executionTime: integer("execution_time").notNull(), // 执行耗时（毫秒）
    retries: integer("retries").default(0).notNull(), // 重试次数
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    apiConfigIdIdx: index("api_exec_logs_api_config_id_idx").on(table.apiConfigId),
    taskIdIdx: index("api_exec_logs_task_id_idx").on(table.taskId),
    agentIdIdx: index("api_exec_logs_agent_id_idx").on(table.agentId),
    statusIdx: index("api_exec_logs_status_idx").on(table.status),
    createdAtIdx: index("api_exec_logs_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// OpenClaw配置表 - 存储OpenClaw集成配置
// ==========================================
export const openclawConfigs = pgTable(
  "openclaw_configs",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    webhookUrl: text("webhook_url").notNull(), // Webhook URL
    apiKey: text("api_key").notNull(), // API Key
    autoTrigger: boolean("auto_trigger").default(false).notNull(), // 自动触发
    notifyOnStart: boolean("notify_on_start").default(true).notNull(), // 任务开始通知
    notifyOnComplete: boolean("notify_on_complete").default(true).notNull(), // 任务完成通知
    notifyOnError: boolean("notify_on_error").default(true).notNull(), // 任务错误通知
    description: text("description"), // 描述
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    createdAtIdx: index("openclaw_configs_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// TypeScript types
// ==========================================
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpdateUser = z.infer<typeof updateUserSchema>;

export type Organization = typeof organizations.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;

export type Role = typeof roles.$inferSelect;
export type Permission = typeof permissions.$inferSelect;
export type RolePermission = typeof rolePermissions.$inferSelect;
export type UserRole = typeof userRoles.$inferSelect;

export type DocumentVersion = typeof documentVersions.$inferSelect;
export type InsertDocumentVersion = z.infer<typeof insertDocumentVersionSchema>;

export type AuditLog = typeof auditLogs.$inferSelect;

export type Agent = typeof agents.$inferSelect;
export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type UpdateAgent = z.infer<typeof updateAgentSchema>;

export type KnowledgeBase = typeof knowledgeBases.$inferSelect;
export type InsertKnowledgeBase = z.infer<typeof insertKnowledgeBaseSchema>;
export type UpdateKnowledgeBase = z.infer<typeof updateKnowledgeBaseSchema>;

export type Task = typeof tasks.$inferSelect;
export type InsertTask = z.infer<typeof insertTaskSchema>;
export type UpdateTask = z.infer<typeof updateTaskSchema>;

export type Conversation = typeof conversations.$inferSelect;
export type InsertConversation = z.infer<typeof insertConversationSchema>;

export type ConversationSession = typeof conversationSessions.$inferSelect;

// ==========================================
// Conversation Session Schemas
// ==========================================
export const insertConversationSessionSchema = createCoercedInsertSchema(conversationSessions).pick({
  title: true,
  agentId: true,
  taskId: true,
  content: true,
  savedBy: true,
  knowledgeBaseId: true,
  tags: true,
  metadata: true,
});

export type InsertConversationSession = z.infer<typeof insertConversationSessionSchema>;

// ==========================================
// Conversation Box Schemas
// ==========================================
export const insertConversationBoxSchema = createCoercedInsertSchema(conversationBoxes).pick({
  title: true,
  description: true,
  taskId: true,
  createdBy: true,
  status: true,
  metadata: true,
});

export const updateConversationBoxSchema = createCoercedInsertSchema(conversationBoxes)
  .pick({
    title: true,
    description: true,
    status: true,
    metadata: true,
  })
  .partial();

export const insertConversationBoxAgentSchema = createCoercedInsertSchema(conversationBoxAgents).pick({
  boxId: true,
  agentId: true,
  role: true,
});

export const insertConversationBoxMessageSchema = createCoercedInsertSchema(conversationBoxMessages).pick({
  boxId: true,
  content: true,
  senderType: true,
  senderAgentId: true,
  replyToId: true,
  metadata: true,
});

export const insertConversationBoxAgentResponseSchema = createCoercedInsertSchema(conversationBoxAgentResponses).pick({
  messageId: true,
  agentId: true,
  content: true,
  isHidden: true,
  metadata: true,
});

// ==========================================
// TypeScript types
// ==========================================
export type ConversationBox = typeof conversationBoxes.$inferSelect;
export type InsertConversationBox = z.infer<typeof insertConversationBoxSchema>;
export type UpdateConversationBox = z.infer<typeof updateConversationBoxSchema>;

export type ConversationBoxAgent = typeof conversationBoxAgents.$inferSelect;
export type InsertConversationBoxAgent = z.infer<typeof insertConversationBoxAgentSchema>;

export type ConversationBoxMessage = typeof conversationBoxMessages.$inferSelect;
export type InsertConversationBoxMessage = z.infer<typeof insertConversationBoxMessageSchema>;

export type ConversationBoxAgentResponse = typeof conversationBoxAgentResponses.$inferSelect;
export type InsertConversationBoxAgentResponse = z.infer<typeof insertConversationBoxAgentResponseSchema>;

// ==========================================
// Document Schemas
// ==========================================
export const insertDocumentSchema = createCoercedInsertSchema(documents).pick({
  fileName: true,
  filePath: true,
  fileType: true,
  fileSize: true,
  content: true,
  status: true,
  knowledgeBaseId: true,
  uploadedBy: true,
  metadata: true,
});

// Document Category schemas
export const insertDocumentCategorySchema = createCoercedInsertSchema(
  documentCategories
).pick({
  name: true,
  color: true,
  icon: true,
  description: true,
  knowledgeBaseId: true,
});

export const updateDocumentCategorySchema = createCoercedInsertSchema(
  documentCategories
).pick({
  name: true,
  color: true,
  icon: true,
  description: true,
}).partial();

export type DocumentCategory = typeof documentCategories.$inferSelect;
export type InsertDocumentCategory = z.infer<typeof insertDocumentCategorySchema>;

// Task Deliverable schemas
export const insertTaskDeliverableSchema = createCoercedInsertSchema(taskDeliverables).pick({
  taskId: true,
  agentId: true,
  title: true,
  type: true,
  content: true,
  filePath: true,
  fileName: true,
  fileSize: true,
  fileType: true,
  status: true,
  version: true,
  metadata: true,
});

export const updateTaskDeliverableSchema = createCoercedInsertSchema(taskDeliverables)
  .pick({
    taskId: true,
    agentId: true,
    title: true,
    type: true,
    content: true,
    filePath: true,
    fileName: true,
    fileSize: true,
    fileType: true,
    status: true,
    version: true,
    metadata: true,
  })
  .partial();

export type Document = typeof documents.$inferSelect;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;

export type TaskDeliverable = typeof taskDeliverables.$inferSelect;
export type InsertTaskDeliverable = z.infer<typeof insertTaskDeliverableSchema>;
export type UpdateTaskDeliverable = z.infer<typeof updateTaskDeliverableSchema>;

// ==========================================
// Agent API Config schemas
// ==========================================
export const insertAgentApiConfigSchema = createCoercedInsertSchema(agentApiConfigs).pick({
  id: true,
  agentId: true,
  name: true,
  type: true,
  url: true,
  method: true,
  headers: true,
  queryParams: true,
  bodyTemplate: true,
  authType: true,
  authConfig: true,
  description: true,
  isActive: true,
  timeout: true,
  retryCount: true,
  rateLimit: true,
  metadata: true,
  createdAt: true,
  updatedAt: true,
});

export const updateAgentApiConfigSchema = createCoercedInsertSchema(agentApiConfigs)
  .pick({
    name: true,
    type: true,
    url: true,
  method: true,
  headers: true,
  queryParams: true,
  bodyTemplate: true,
  authType: true,
  authConfig: true,
  description: true,
  isActive: true,
  timeout: true,
  retryCount: true,
  rateLimit: true,
  metadata: true,
  })
  .partial();

// API Execution Log schemas
export const insertApiExecutionLogSchema = createCoercedInsertSchema(apiExecutionLogs).pick({
  apiConfigId: true,
  taskId: true,
  agentId: true,
  requestUrl: true,
  requestMethod: true,
  requestHeaders: true,
  requestBody: true,
  responseStatus: true,
  responseHeaders: true,
  responseBody: true,
  status: true,
  errorMessage: true,
  executionTime: true,
  retries: true,
  metadata: true,
});

// OpenClaw Config schemas
export const insertOpenClawConfigSchema = createCoercedInsertSchema(openclawConfigs).pick({
  webhookUrl: true,
  apiKey: true,
  autoTrigger: true,
  notifyOnStart: true,
  notifyOnComplete: true,
  notifyOnError: true,
  description: true,
});

export const updateOpenClawConfigSchema = createCoercedInsertSchema(openclawConfigs)
  .pick({
    webhookUrl: true,
    apiKey: true,
    autoTrigger: true,
    notifyOnStart: true,
    notifyOnComplete: true,
    notifyOnError: true,
    description: true,
  })
  .partial();

// ==========================================
// TypeScript types
// ==========================================
export type AgentApiConfig = typeof agentApiConfigs.$inferSelect;
export type InsertAgentApiConfig = z.infer<typeof insertAgentApiConfigSchema>;
export type UpdateAgentApiConfig = z.infer<typeof updateAgentApiConfigSchema>;

export type ApiExecutionLog = typeof apiExecutionLogs.$inferSelect;
export type InsertApiExecutionLog = z.infer<typeof insertApiExecutionLogSchema>;

export type OpenClawConfig = typeof openclawConfigs.$inferSelect;
export type InsertOpenClawConfig = z.infer<typeof insertOpenClawConfigSchema>;
export type UpdateOpenClawConfig = z.infer<typeof updateOpenClawConfigSchema>;




// ==========================================
// 企业管理模块 - 部门表
// ==========================================
export const departments = pgTable(
  "departments",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 128 }).notNull(),
    code: varchar("code", { length: 32 }),
    parentId: varchar("parent_id", { length: 36 }),
    managerId: varchar("manager_id", { length: 36 }),
    description: text("description"),
    employeeCount: integer("employee_count").default(0).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    parentIdIdx: index("departments_parent_id_idx").on(table.parentId),
    managerIdIdx: index("departments_manager_id_idx").on(table.managerId),
    codeIdx: index("departments_code_idx").on(table.code),
  })
);

// ==========================================
// 企业管理模块 - 员工表
// ==========================================
export const employees = pgTable(
  "employees",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    employeeNo: varchar("employee_no", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 64 }).notNull(),
    email: varchar("email", { length: 128 }).notNull().unique(),
    phone: varchar("phone", { length: 32 }),
    avatar: text("avatar"), // 头像URL
    gender: varchar("gender", { length: 10 }),
    birthDate: date("birth_date"),
    idNumber: varchar("id_number", { length: 32 }),
    departmentId: varchar("department_id", { length: 36 }),
    position: varchar("position", { length: 64 }),
    level: varchar("level", { length: 32 }),
    managerId: varchar("manager_id", { length: 36 }),
    hireDate: date("hire_date").notNull(), // 入职日期
    leaveDate: date("leave_date"), // 离职日期
    status: varchar("status", { length: 20 }).notNull().default("active"),
    employmentType: varchar("employment_type", { length: 20 }).default("full_time"), // 雇佣类型
    // 合同信息
    contractFile: text("contract_file"), // 合同文件URL
    contractStartDate: date("contract_start_date"), // 合同开始日期
    contractEndDate: date("contract_end_date"), // 合同结束日期
    // 薪资信息
    baseSalary: decimal("base_salary", { precision: 12, scale: 2 }), // 基本薪资
    salaryType: varchar("salary_type", { length: 20 }).default("monthly"), // 薪资类型：monthly/annual
    // 联系信息
    address: text("address"),
    emergencyContact: varchar("emergency_contact", { length: 64 }),
    emergencyPhone: varchar("emergency_phone", { length: 32 }),
    // 银行信息
    bankName: varchar("bank_name", { length: 64 }),
    bankAccount: varchar("bank_account", { length: 64 }),
    // 其他
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    departmentIdIdx: index("employees_department_id_idx").on(table.departmentId),
    managerIdIdx: index("employees_manager_id_idx").on(table.managerId),
    statusIdx: index("employees_status_idx").on(table.status),
    employeeNoIdx: index("employees_employee_no_idx").on(table.employeeNo),
  })
);

// ==========================================
// 企业管理模块 - 招聘职位表
// ==========================================
export const jobPositions = pgTable(
  "job_positions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    title: varchar("title", { length: 128 }).notNull(),
    departmentId: varchar("department_id", { length: 36 }),
    location: varchar("location", { length: 128 }),
    type: varchar("type", { length: 32 }).default("full_time"),
    salaryMin: decimal("salary_min", { precision: 12, scale: 2 }),
    salaryMax: decimal("salary_max", { precision: 12, scale: 2 }),
    headcount: integer("headcount").default(1).notNull(),
    hiredCount: integer("hired_count").default(0).notNull(),
    description: text("description").notNull(),
    requirements: text("requirements"),
    benefits: text("benefits"),
    status: varchar("status", { length: 20 }).notNull().default("open"),
    priority: varchar("priority", { length: 20 }).default("medium"),
    deadline: date("deadline"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    departmentIdIdx: index("job_positions_department_id_idx").on(table.departmentId),
    statusIdx: index("job_positions_status_idx").on(table.status),
  })
);

// ==========================================
// 企业管理模块 - 求职申请表
// ==========================================
export const jobApplications = pgTable(
  "job_applications",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    positionId: varchar("position_id", { length: 36 }).notNull(),
    candidateName: varchar("candidate_name", { length: 64 }).notNull(),
    candidateEmail: varchar("candidate_email", { length: 128 }).notNull(),
    candidatePhone: varchar("candidate_phone", { length: 32 }),
    resumeUrl: text("resume_url"),
    coverLetter: text("cover_letter"),
    source: varchar("source", { length: 32 }),
    status: varchar("status", { length: 20 }).notNull().default("applied"),
    currentStage: varchar("current_stage", { length: 32 }),
    interviewDate: timestamp("interview_date", { withTimezone: true }),
    interviewFeedback: text("interview_feedback"),
    expectedSalary: decimal("expected_salary", { precision: 12, scale: 2 }),
    availableDate: date("available_date"),
    notes: text("notes"),
    evaluatorId: varchar("evaluator_id", { length: 36 }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    positionIdIdx: index("job_applications_position_id_idx").on(table.positionId),
    statusIdx: index("job_applications_status_idx").on(table.status),
    createdAtIdx: index("job_applications_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 企业管理模块 - 考勤记录表
// ==========================================
export const attendanceRecords = pgTable(
  "attendance_records",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    employeeId: varchar("employee_id", { length: 36 }).notNull(),
    date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD format
    clockIn: timestamp("clock_in", { withTimezone: true }),
    clockOut: timestamp("clock_out", { withTimezone: true }),
    workHours: decimal("work_hours", { precision: 4, scale: 2 }),
    status: varchar("status", { length: 20 }).notNull().default("present"),
    overtimeHours: decimal("overtime_hours", { precision: 4, scale: 2 }),
    location: varchar("location", { length: 128 }),
    deviceId: varchar("device_id", { length: 36 }),
    ip: varchar("ip", { length: 64 }),
    notes: text("notes"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    employeeIdIdx: index("attendance_records_employee_id_idx").on(table.employeeId),
    dateIdx: index("attendance_records_date_idx").on(table.date),
    statusIdx: index("attendance_records_status_idx").on(table.status),
  })
);

// ==========================================
// 企业管理模块 - 请假申请表
// ==========================================
export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    employeeId: varchar("employee_id", { length: 36 }).notNull(),
    leaveType: varchar("leave_type", { length: 32 }).notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    days: decimal("days", { precision: 4, scale: 1 }).notNull(),
    reason: text("reason"),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    approverId: varchar("approver_id", { length: 36 }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    attachment: text("attachment"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    employeeIdIdx: index("leave_requests_employee_id_idx").on(table.employeeId),
    statusIdx: index("leave_requests_status_idx").on(table.status),
    startDateIdx: index("leave_requests_start_date_idx").on(table.startDate),
  })
);

// ==========================================
// 企业管理模块 - 绩效评估表
// ==========================================
export const performanceReviews = pgTable(
  "performance_reviews",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    employeeId: varchar("employee_id", { length: 36 }).notNull(),
    reviewerId: varchar("reviewer_id", { length: 36 }).notNull(),
    period: varchar("period", { length: 32 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    score: decimal("score", { precision: 3, scale: 1 }),
    level: varchar("level", { length: 20 }),
    goals: text("goals"),
    achievements: text("achievements"),
    strengths: text("strengths"),
    improvements: text("improvements"),
    feedback: text("feedback"),
    reviewerComments: text("reviewer_comments"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    employeeIdIdx: index("performance_reviews_employee_id_idx").on(table.employeeId),
    reviewerIdIdx: index("performance_reviews_reviewer_id_idx").on(table.reviewerId),
    periodIdx: index("performance_reviews_period_idx").on(table.period),
    statusIdx: index("performance_reviews_status_idx").on(table.status),
  })
);

// ==========================================
// 企业管理模块 - 薪资记录表
// ==========================================
export const salaryRecords = pgTable(
  "salary_records",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    employeeId: varchar("employee_id", { length: 36 }).notNull(),
    month: varchar("month", { length: 7 }).notNull(),
    baseSalary: decimal("base_salary", { precision: 12, scale: 2 }).notNull(),
    bonus: decimal("bonus", { precision: 12, scale: 2 }).default("0"),
    allowance: decimal("allowance", { precision: 12, scale: 2 }).default("0"),
    overtimePay: decimal("overtime_pay", { precision: 12, scale: 2 }).default("0"),
    deductions: decimal("deductions", { precision: 12, scale: 2 }).default("0"),
    tax: decimal("tax", { precision: 12, scale: 2 }).default("0"),
    socialInsurance: decimal("social_insurance", { precision: 12, scale: 2 }).default("0"),
    housingFund: decimal("housing_fund", { precision: 12, scale: 2 }).default("0"),
    netSalary: decimal("net_salary", { precision: 12, scale: 2 }).notNull(),
    workDays: integer("work_days").default(22),
    actualWorkDays: integer("actual_work_days"),
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    notes: text("notes"),
    metadata: jsonb("metadata"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    employeeIdIdx: index("salary_records_employee_id_idx").on(table.employeeId),
    monthIdx: index("salary_records_month_idx").on(table.month),
    statusIdx: index("salary_records_status_idx").on(table.status),
  })
);

// ==========================================
// 企业管理模块 - 资产表
// ==========================================
export const assets = pgTable(
  "assets",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    assetNo: varchar("asset_no", { length: 32 }).notNull().unique(),
    name: varchar("name", { length: 128 }).notNull(),
    category: varchar("category", { length: 64 }).notNull(),
    brand: varchar("brand", { length: 64 }),
    model: varchar("model", { length: 64 }),
    serialNo: varchar("serial_no", { length: 64 }),
    purchaseDate: date("purchase_date"),
    purchasePrice: decimal("purchase_price", { precision: 12, scale: 2 }),
    currentValue: decimal("current_value", { precision: 12, scale: 2 }),
    status: varchar("status", { length: 20 }).notNull().default("available"),
    location: varchar("location", { length: 128 }),
    assignedToId: varchar("assigned_to_id", { length: 36 }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }),
    warrantyExpiry: date("warranty_expiry"),
    notes: text("notes"),
    image: text("image"),
    metadata: jsonb("metadata"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    assetNoIdx: index("assets_asset_no_idx").on(table.assetNo),
    categoryIdx: index("assets_category_idx").on(table.category),
    statusIdx: index("assets_status_idx").on(table.status),
    assignedToIdIdx: index("assets_assigned_to_id_idx").on(table.assignedToId),
  })
);

// ==========================================
// 企业管理模块 - Zod Schemas
// ==========================================

// Department schemas
export const insertDepartmentSchema = createCoercedInsertSchema(departments).pick({
  name: true,
  code: true,
  parentId: true,
  managerId: true,
  description: true,
  status: true,
});

export const updateDepartmentSchema = createCoercedInsertSchema(departments)
  .pick({
    name: true,
    code: true,
    parentId: true,
    managerId: true,
    description: true,
    employeeCount: true,
    status: true,
  })
  .partial();

// Employee schemas
export const insertEmployeeSchema = createCoercedInsertSchema(employees).pick({
  employeeNo: true,
  name: true,
  email: true,
  phone: true,
  avatar: true,
  gender: true,
  birthDate: true,
  idNumber: true,
  departmentId: true,
  position: true,
  level: true,
  managerId: true,
  hireDate: true,
  status: true,
  employmentType: true,
  // 合同信息
  contractFile: true,
  contractStartDate: true,
  contractEndDate: true,
  // 薪资信息
  baseSalary: true,
  salaryType: true,
  // 联系信息
  address: true,
  emergencyContact: true,
  emergencyPhone: true,
  // 银行信息
  bankName: true,
  bankAccount: true,
  // 其他
  metadata: true,
});

export const updateEmployeeSchema = createCoercedInsertSchema(employees)
  .pick({
    employeeNo: true,
    name: true,
    email: true,
    phone: true,
    avatar: true,
    gender: true,
    birthDate: true,
    idNumber: true,
    departmentId: true,
    position: true,
    level: true,
    managerId: true,
    hireDate: true,
    leaveDate: true,
    status: true,
    employmentType: true,
    // 合同信息
    contractFile: true,
    contractStartDate: true,
    contractEndDate: true,
    // 薪资信息
    baseSalary: true,
    salaryType: true,
    // 联系信息
    address: true,
    emergencyContact: true,
    emergencyPhone: true,
    // 银行信息
    bankName: true,
    bankAccount: true,
    // 其他
    metadata: true,
  })
  .partial();

// Job Position schemas
export const insertJobPositionSchema = createCoercedInsertSchema(jobPositions).pick({
  title: true,
  departmentId: true,
  location: true,
  type: true,
  salaryMin: true,
  salaryMax: true,
  headcount: true,
  description: true,
  requirements: true,
  benefits: true,
  status: true,
  priority: true,
  deadline: true,
  createdBy: true,
});

export const updateJobPositionSchema = createCoercedInsertSchema(jobPositions)
  .pick({
    title: true,
    departmentId: true,
    location: true,
    type: true,
    salaryMin: true,
    salaryMax: true,
    headcount: true,
    hiredCount: true,
    description: true,
    requirements: true,
    benefits: true,
    status: true,
    priority: true,
    deadline: true,
    publishedAt: true,
  })
  .partial();

// Job Application schemas
export const insertJobApplicationSchema = createCoercedInsertSchema(jobApplications).pick({
  positionId: true,
  candidateName: true,
  candidateEmail: true,
  candidatePhone: true,
  resumeUrl: true,
  coverLetter: true,
  source: true,
  status: true,
  currentStage: true,
  interviewDate: true,
  interviewFeedback: true,
  expectedSalary: true,
  availableDate: true,
  notes: true,
  evaluatorId: true,
  metadata: true,
});

export const updateJobApplicationSchema = createCoercedInsertSchema(jobApplications)
  .pick({
    status: true,
    currentStage: true,
    interviewDate: true,
    interviewFeedback: true,
    expectedSalary: true,
    availableDate: true,
    notes: true,
    evaluatorId: true,
    metadata: true,
  })
  .partial();

// Attendance Record schemas
export const insertAttendanceRecordSchema = createCoercedInsertSchema(attendanceRecords).pick({
  employeeId: true,
  date: true,
  clockIn: true,
  clockOut: true,
  workHours: true,
  status: true,
  overtimeHours: true,
  location: true,
  deviceId: true,
  ip: true,
  notes: true,
  metadata: true,
});

export const updateAttendanceRecordSchema = createCoercedInsertSchema(attendanceRecords)
  .pick({
    clockIn: true,
    clockOut: true,
    workHours: true,
    status: true,
    overtimeHours: true,
    location: true,
    deviceId: true,
    ip: true,
    notes: true,
    metadata: true,
  })
  .partial();

// Leave Request schemas
export const insertLeaveRequestSchema = createCoercedInsertSchema(leaveRequests).pick({
  employeeId: true,
  leaveType: true,
  startDate: true,
  endDate: true,
  days: true,
  reason: true,
  status: true,
  attachment: true,
  metadata: true,
});

export const updateLeaveRequestSchema = createCoercedInsertSchema(leaveRequests)
  .pick({
    leaveType: true,
    startDate: true,
    endDate: true,
    days: true,
    reason: true,
    status: true,
    approverId: true,
    approvedAt: true,
    rejectionReason: true,
    attachment: true,
    metadata: true,
  })
  .partial();

// Performance Review schemas
export const insertPerformanceReviewSchema = createCoercedInsertSchema(performanceReviews).pick({
  employeeId: true,
  reviewerId: true,
  period: true,
  type: true,
  score: true,
  level: true,
  goals: true,
  achievements: true,
  strengths: true,
  improvements: true,
  feedback: true,
  reviewerComments: true,
  status: true,
  metadata: true,
});

export const updatePerformanceReviewSchema = createCoercedInsertSchema(performanceReviews)
  .pick({
    score: true,
    level: true,
    goals: true,
    achievements: true,
    strengths: true,
    improvements: true,
    feedback: true,
    reviewerComments: true,
    status: true,
    confirmedAt: true,
    metadata: true,
  })
  .partial();

// Salary Record schemas
export const insertSalaryRecordSchema = createCoercedInsertSchema(salaryRecords).pick({
  employeeId: true,
  month: true,
  baseSalary: true,
  bonus: true,
  allowance: true,
  overtimePay: true,
  deductions: true,
  tax: true,
  socialInsurance: true,
  housingFund: true,
  netSalary: true,
  workDays: true,
  actualWorkDays: true,
  status: true,
  notes: true,
  metadata: true,
  createdBy: true,
});

export const updateSalaryRecordSchema = createCoercedInsertSchema(salaryRecords)
  .pick({
    baseSalary: true,
    bonus: true,
    allowance: true,
    overtimePay: true,
    deductions: true,
    tax: true,
    socialInsurance: true,
    housingFund: true,
    netSalary: true,
    workDays: true,
    actualWorkDays: true,
    status: true,
    paidAt: true,
    notes: true,
    metadata: true,
  })
  .partial();

// Asset schemas
export const insertAssetSchema = createCoercedInsertSchema(assets).pick({
  assetNo: true,
  name: true,
  category: true,
  brand: true,
  model: true,
  serialNo: true,
  purchaseDate: true,
  purchasePrice: true,
  currentValue: true,
  status: true,
  location: true,
  assignedToId: true,
  assignedAt: true,
  warrantyExpiry: true,
  notes: true,
  image: true,
  metadata: true,
  createdBy: true,
});

export const updateAssetSchema = createCoercedInsertSchema(assets)
  .pick({
    assetNo: true,
    name: true,
    category: true,
    brand: true,
    model: true,
    serialNo: true,
    purchaseDate: true,
    purchasePrice: true,
    currentValue: true,
    status: true,
    location: true,
    assignedToId: true,
    assignedAt: true,
    warrantyExpiry: true,
    notes: true,
    image: true,
    metadata: true,
  })
  .partial();

// ==========================================
// 企业管理模块 - TypeScript types
// ==========================================
export type Department = typeof departments.$inferSelect;
export type InsertDepartment = z.infer<typeof insertDepartmentSchema>;
export type UpdateDepartment = z.infer<typeof updateDepartmentSchema>;

export type Employee = typeof employees.$inferSelect;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type UpdateEmployee = z.infer<typeof updateEmployeeSchema>;

export type JobPosition = typeof jobPositions.$inferSelect;
export type InsertJobPosition = z.infer<typeof insertJobPositionSchema>;
export type UpdateJobPosition = z.infer<typeof updateJobPositionSchema>;

export type JobApplication = typeof jobApplications.$inferSelect;
export type InsertJobApplication = z.infer<typeof insertJobApplicationSchema>;
export type UpdateJobApplication = z.infer<typeof updateJobApplicationSchema>;

export type AttendanceRecord = typeof attendanceRecords.$inferSelect;
export type InsertAttendanceRecord = z.infer<typeof insertAttendanceRecordSchema>;
export type UpdateAttendanceRecord = z.infer<typeof updateAttendanceRecordSchema>;

export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type InsertLeaveRequest = z.infer<typeof insertLeaveRequestSchema>;
export type UpdateLeaveRequest = z.infer<typeof updateLeaveRequestSchema>;

export type PerformanceReview = typeof performanceReviews.$inferSelect;
export type InsertPerformanceReview = z.infer<typeof insertPerformanceReviewSchema>;
export type UpdatePerformanceReview = z.infer<typeof updatePerformanceReviewSchema>;

export type SalaryRecord = typeof salaryRecords.$inferSelect;
export type InsertSalaryRecord = z.infer<typeof insertSalaryRecordSchema>;
export type UpdateSalaryRecord = z.infer<typeof updateSalaryRecordSchema>;

export type Asset = typeof assets.$inferSelect;
export type InsertAsset = z.infer<typeof insertAssetSchema>;
export type UpdateAsset = z.infer<typeof updateAssetSchema>;

// ==========================================
// 数据分析模块 - 数据源表
// ==========================================
export const dataSources = pgTable(
  "data_sources",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 128 }).notNull(),
    type: varchar("type", { length: 20 }).notNull(), // file, feishu
    description: text("description"),
    // 文件类型相关
    fileName: varchar("file_name", { length: 256 }),
    filePath: text("file_path"), // 对象存储中的 key
    fileSize: integer("file_size"),
    fileType: varchar("file_type", { length: 20 }), // xlsx, csv, etc.
    // 飞书表格相关
    feishuSpreadsheetUrl: text("feishu_spreadsheet_url"),
    feishuSpreadsheetId: varchar("feishu_spreadsheet_id", { length: 128 }),
    feishuSheetId: varchar("feishu_sheet_id", { length: 128 }),
    feishuAppId: varchar("feishu_app_id", { length: 64 }),
    feishuAppSecret: varchar("feishu_app_secret", { length: 128 }), // 加密存储
    // 数据信息
    rowCount: integer("row_count").default(0),
    columnCount: integer("column_count").default(0),
    columns: jsonb("columns").$type<Array<{
      name: string;
      type: string;
      sampleValues?: any[];
    }>>(),
    // 解析后的数据（小数据集直接存储，大数据集只存元数据）
    data: jsonb("data").$type<any[]>(),
    // 状态
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, parsing, ready, error
    errorMessage: text("error_message"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    // 元数据
    metadata: jsonb("metadata"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    typeIdx: index("data_sources_type_idx").on(table.type),
    statusIdx: index("data_sources_status_idx").on(table.status),
    createdByIdx: index("data_sources_created_by_idx").on(table.createdBy),
    createdAtIdx: index("data_sources_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 数据分析模块 - 分析报告表
// ==========================================
export const analysisReports = pgTable(
  "analysis_reports",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    dataSourceId: varchar("data_source_id", { length: 36 }).notNull(),
    title: varchar("title", { length: 256 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(), // overview, trend, comparison, prediction
    // 分析配置
    config: jsonb("config").$type<{
      metrics?: string[];
      dimensions?: string[];
      filters?: Record<string, any>;
      dateRange?: { start: string; end: string };
    }>(),
    // 分析结果
    summary: text("summary"), // AI 生成的摘要
    insights: jsonb("insights").$type<Array<{
      type: string;
      title: string;
      description: string;
      data?: any;
    }>>(),
    charts: jsonb("charts").$type<Array<{
      type: string;
      title: string;
      data: any;
    }>>(),
    // 元数据
    metadata: jsonb("metadata"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    dataSourceIdIdx: index("analysis_reports_data_source_id_idx").on(table.dataSourceId),
    typeIdx: index("analysis_reports_type_idx").on(table.type),
    createdAtIdx: index("analysis_reports_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 数据分析模块 - Zod Schemas
// ==========================================
export const insertDataSourceSchema = createCoercedInsertSchema(dataSources).pick({
  name: true,
  type: true,
  description: true,
  fileName: true,
  filePath: true,
  fileSize: true,
  fileType: true,
  feishuSpreadsheetUrl: true,
  feishuSpreadsheetId: true,
  feishuSheetId: true,
  feishuAppId: true,
  feishuAppSecret: true,
  rowCount: true,
  columnCount: true,
  columns: true,
  data: true,
  status: true,
  errorMessage: true,
  metadata: true,
  createdBy: true,
});

export const updateDataSourceSchema = createCoercedInsertSchema(dataSources)
  .pick({
    name: true,
    description: true,
    rowCount: true,
    columnCount: true,
    columns: true,
    data: true,
    status: true,
    errorMessage: true,
    lastSyncAt: true,
    metadata: true,
  })
  .partial();

export const insertAnalysisReportSchema = createCoercedInsertSchema(analysisReports).pick({
  dataSourceId: true,
  title: true,
  type: true,
  config: true,
  summary: true,
  insights: true,
  charts: true,
  metadata: true,
  createdBy: true,
});

export const updateAnalysisReportSchema = createCoercedInsertSchema(analysisReports)
  .pick({
    title: true,
    config: true,
    summary: true,
    insights: true,
    charts: true,
    metadata: true,
  })
  .partial();

// ==========================================
// 数据采集任务表
// ==========================================
export const crawlerTasks = pgTable(
  "crawler_tasks",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 256 }).notNull(), // 任务名称
    targetUrl: text("target_url").notNull(), // 目标URL
    taskType: varchar("task_type", { length: 50 }).notNull(), // 任务类型：product,article,social,api等
    status: varchar("status", { length: 20 }).notNull().default("pending"), // pending,running,completed,failed
    config: jsonb("config").$type<{
      selectors?: Record<string, string>; // CSS选择器
      pagination?: { enabled: boolean; selector?: string; maxPages?: number };
      delay?: number; // 请求延迟(ms)
      headers?: Record<string, string>; // 请求头
      cookies?: string; // Cookies
    }>(), // 采集配置
    resultCount: integer("result_count").default(0).notNull(), // 采集结果数量
    error: text("error"), // 错误信息
    createdBy: varchar("created_by", { length: 128 }).notNull(), // 创建者
    startedAt: timestamp("started_at", { withTimezone: true }), // 开始时间
    completedAt: timestamp("completed_at", { withTimezone: true }), // 完成时间
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    statusIdx: index("crawler_tasks_status_idx").on(table.status),
    taskTypeIdx: index("crawler_tasks_type_idx").on(table.taskType),
    createdByIdx: index("crawler_tasks_created_by_idx").on(table.createdBy),
    createdAtIdx: index("crawler_tasks_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 数据采集结果表
// ==========================================
export const crawlerResults = pgTable(
  "crawler_results",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    taskId: varchar("task_id", { length: 36 }).notNull(), // 关联的任务ID
    url: text("url").notNull(), // 数据来源URL
    title: varchar("title", { length: 512 }), // 标题
    content: text("content"), // 内容
    data: jsonb("data").$type<Record<string, any>>(), // 结构化数据
    images: jsonb("images").$type<string[]>(), // 图片URL列表
    metadata: jsonb("metadata").$type<{
      author?: string;
      publishDate?: string;
      tags?: string[];
      price?: string;
      rating?: number;
      [key: string]: any;
    }>(), // 元数据
    crawledAt: timestamp("crawled_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    taskIdIdx: index("crawler_results_task_id_idx").on(table.taskId),
    crawledAtIdx: index("crawler_results_crawled_at_idx").on(table.crawledAt),
  })
);

// Crawler schemas
export const insertCrawlerTaskSchema = createCoercedInsertSchema(crawlerTasks).pick({
  name: true,
  targetUrl: true,
  taskType: true,
  status: true,
  config: true,
  createdBy: true,
});

export const updateCrawlerTaskSchema = createCoercedInsertSchema(crawlerTasks)
  .pick({
    name: true,
    targetUrl: true,
    taskType: true,
    status: true,
    config: true,
    resultCount: true,
    error: true,
    startedAt: true,
    completedAt: true,
  })
  .partial();

export const insertCrawlerResultSchema = createCoercedInsertSchema(crawlerResults).pick({
  taskId: true,
  url: true,
  title: true,
  content: true,
  data: true,
  images: true,
  metadata: true,
});

// ==========================================
// 数据采集模块 - TypeScript types
// ==========================================
export type CrawlerTask = typeof crawlerTasks.$inferSelect;
export type InsertCrawlerTask = z.infer<typeof insertCrawlerTaskSchema>;
export type UpdateCrawlerTask = z.infer<typeof updateCrawlerTaskSchema>;

export type CrawlerResult = typeof crawlerResults.$inferSelect;
export type InsertCrawlerResult = z.infer<typeof insertCrawlerResultSchema>;

// ==========================================
// 数据分析模块 - TypeScript types
// ==========================================
export type DataSource = typeof dataSources.$inferSelect;
export type InsertDataSource = z.infer<typeof insertDataSourceSchema>;
export type UpdateDataSource = z.infer<typeof updateDataSourceSchema>;

export type AnalysisReport = typeof analysisReports.$inferSelect;
export type InsertAnalysisReport = z.infer<typeof insertAnalysisReportSchema>;
export type UpdateAnalysisReport = z.infer<typeof updateAnalysisReportSchema>;

// ==========================================
// 账号链接表 - 存储平台账号认证信息
// ==========================================
export const platformAccounts = pgTable(
  "platform_accounts",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    platform: varchar("platform", { length: 32 }).notNull(), // 平台标识：xiaohongshu, taobao, jd, douyin 等
    accountName: varchar("account_name", { length: 128 }).notNull(), // 账号名称（用户自定义）
    accountId: varchar("account_id", { length: 128 }), // 平台账号ID
    avatar: text("avatar"), // 头像URL
    status: varchar("status", { length: 20 }).notNull().default("active"), // active, expired, error
    // 认证信息
    cookies: text("cookies"), // Cookie 字符串
    cookiesJson: jsonb("cookies_json").$type<Array<{name: string; value: string; domain?: string; path?: string}>>(), // 结构化 Cookie
    token: text("token"), // Token（如果有）
    refreshToken: text("refresh_token"), // 刷新 Token
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }), // Token 过期时间
    // 其他认证配置
    apiKey: varchar("api_key", { length: 256 }), // API Key
    apiSecret: varchar("api_secret", { length: 256 }), // API Secret
    // 权限和功能
    permissions: jsonb("permissions").$type<string[]>(), // 权限列表
    features: jsonb("features").$type<string[]>(), // 可用功能
    // 状态信息
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }), // 最后使用时间
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }), // 最后同步时间
    autoSync: boolean("auto_sync").default(false).notNull(), // 自动同步
    syncInterval: integer("sync_interval").default(3600), // 同步间隔（秒）
    // 元数据
    metadata: jsonb("metadata").$type<{
      userAgent?: string;
      deviceInfo?: string;
      loginUrl?: string;
      notes?: string;
      [key: string]: any;
    }>(),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    platformIdx: index("platform_accounts_platform_idx").on(table.platform),
    statusIdx: index("platform_accounts_status_idx").on(table.status),
    createdByIdx: index("platform_accounts_created_by_idx").on(table.createdBy),
    createdAtIdx: index("platform_accounts_created_at_idx").on(table.createdAt),
  })
);

// Platform Account schemas
export const insertPlatformAccountSchema = createCoercedInsertSchema(platformAccounts).pick({
  platform: true,
  accountName: true,
  accountId: true,
  avatar: true,
  status: true,
  cookies: true,
  cookiesJson: true,
  token: true,
  refreshToken: true,
  tokenExpiresAt: true,
  apiKey: true,
  apiSecret: true,
  permissions: true,
  features: true,
  autoSync: true,
  syncInterval: true,
  metadata: true,
  createdBy: true,
});

export const updatePlatformAccountSchema = createCoercedInsertSchema(platformAccounts)
  .pick({
    accountName: true,
    accountId: true,
    avatar: true,
    status: true,
    cookies: true,
    cookiesJson: true,
    token: true,
    refreshToken: true,
    tokenExpiresAt: true,
    apiKey: true,
    apiSecret: true,
    permissions: true,
    features: true,
    lastUsedAt: true,
    lastSyncAt: true,
    autoSync: true,
    syncInterval: true,
    metadata: true,
  })
  .partial();

// ==========================================
// 账号链接模块 - TypeScript types
// ==========================================
export type PlatformAccount = typeof platformAccounts.$inferSelect;
export type InsertPlatformAccount = z.infer<typeof insertPlatformAccountSchema>;
export type UpdatePlatformAccount = z.infer<typeof updatePlatformAccountSchema>;

// ==========================================
// 工作流模块 - 工作流定义表
// ==========================================
export const workflows = pgTable(
  "workflows",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 256 }).notNull(), // 工作流名称
    description: text("description"), // 描述
    type: varchar("type", { length: 50 }).notNull().default("manual"), // 类型：manual（手动触发）, scheduled（定时触发）, webhook（Webhook触发）, event（事件触发）
    status: varchar("status", { length: 20 }).notNull().default("draft"), // 状态：draft（草稿）, active（运行中）, paused（已暂停）, archived（已归档）
    triggerConfig: jsonb("trigger_config").$type<{
      webhookUrl?: string;
      schedule?: string; // cron表达式
      eventType?: string;
      conditions?: Record<string, any>;
    }>(), // 触发器配置
    nodes: jsonb("nodes").$type<Array<{
      id: string;
      type: string;
      name: string;
      position: { x: number; y: number };
      config: Record<string, any>;
      inputs: string[];
      outputs: string[];
    }>>().notNull().default([]), // 工作流节点
    edges: jsonb("edges").$type<Array<{
      id: string;
      source: string;
      target: string;
      label?: string;
    }>>().notNull().default([]), // 工作流连线
    variables: jsonb("variables").$type<Record<string, any>>(), // 工作流变量
    timeout: integer("timeout").default(3600000), // 超时时间（毫秒），默认1小时
    retryCount: integer("retry_count").default(3), // 重试次数
    retryInterval: integer("retry_interval").default(60000), // 重试间隔（毫秒）
    createdBy: varchar("created_by", { length: 128 }).notNull(), // 创建者
    lastRunAt: timestamp("last_run_at", { withTimezone: true }), // 最后执行时间
    runCount: integer("run_count").default(0).notNull(), // 执行次数
    successCount: integer("success_count").default(0).notNull(), // 成功次数
    failCount: integer("fail_count").default(0).notNull(), // 失败次数
    isTemplate: boolean("is_template").default(false).notNull(), // 是否为模板
    tags: jsonb("tags").$type<string[]>(), // 标签
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    typeIdx: index("workflows_type_idx").on(table.type),
    statusIdx: index("workflows_status_idx").on(table.status),
    createdByIdx: index("workflows_created_by_idx").on(table.createdBy),
    createdAtIdx: index("workflows_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 工作流执行记录表
// ==========================================
export const workflowExecutions = pgTable(
  "workflow_executions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    workflowId: varchar("workflow_id", { length: 36 }).notNull(), // 关联的工作流ID
    status: varchar("status", { length: 20 }).notNull().default("pending"), // 状态：pending（待执行）, running（执行中）, completed（已完成）, failed（失败）, cancelled（已取消）, paused（已暂停）
    triggerType: varchar("trigger_type", { length: 20 }).notNull(), // 触发类型：manual, schedule, webhook, event
    triggerBy: varchar("trigger_by", { length: 128 }), // 触发者（用户ID或系统）
    input: jsonb("input").$type<Record<string, any>>(), // 输入参数
    output: jsonb("output").$type<Record<string, any>>(), // 输出结果
    currentStep: integer("current_step").default(0), // 当前执行步骤索引
    totalSteps: integer("total_steps").default(0), // 总步骤数
    progress: integer("progress").default(0), // 进度百分比（0-100）
    startedAt: timestamp("started_at", { withTimezone: true }), // 开始时间
    completedAt: timestamp("completed_at", { withTimezone: true }), // 完成时间
    duration: integer("duration"), // 执行耗时（毫秒）
    errorMessage: text("error_message"), // 错误信息
    errorStack: text("error_stack"), // 错误堆栈
    logs: jsonb("logs").$type<Array<{
      timestamp: string;
      level: string;
      message: string;
      nodeId?: string;
      data?: any;
    }>>(), // 执行日志
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    workflowIdIdx: index("workflow_executions_workflow_id_idx").on(table.workflowId),
    statusIdx: index("workflow_executions_status_idx").on(table.status),
    triggerTypeIdx: index("workflow_executions_trigger_type_idx").on(table.triggerType),
    createdAtIdx: index("workflow_executions_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 工作流步骤执行记录表
// ==========================================
export const workflowStepExecutions = pgTable(
  "workflow_step_executions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    executionId: varchar("execution_id", { length: 36 }).notNull(), // 关联的执行记录ID
    workflowId: varchar("workflow_id", { length: 36 }).notNull(), // 关联的工作流ID
    nodeId: varchar("node_id", { length: 36 }).notNull(), // 节点ID
    nodeName: varchar("node_name", { length: 256 }).notNull(), // 节点名称
    nodeType: varchar("node_type", { length: 50 }).notNull(), // 节点类型
    status: varchar("status", { length: 20 }).notNull().default("pending"), // 状态：pending, running, completed, failed, skipped
    input: jsonb("input").$type<Record<string, any>>(), // 输入数据
    output: jsonb("output").$type<Record<string, any>>(), // 输出数据
    startedAt: timestamp("started_at", { withTimezone: true }), // 开始时间
    completedAt: timestamp("completed_at", { withTimezone: true }), // 完成时间
    duration: integer("duration"), // 执行耗时（毫秒）
    retryCount: integer("retry_count").default(0), // 重试次数
    errorMessage: text("error_message"), // 错误信息
    metadata: jsonb("metadata"), // 元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    executionIdIdx: index("workflow_step_executions_execution_id_idx").on(table.executionId),
    workflowIdIdx: index("workflow_step_executions_workflow_id_idx").on(table.workflowId),
    nodeIdIdx: index("workflow_step_executions_node_id_idx").on(table.nodeId),
    statusIdx: index("workflow_step_executions_status_idx").on(table.status),
    createdAtIdx: index("workflow_step_executions_created_at_idx").on(table.createdAt),
  })
);

// ==========================================
// 工作流模块 - Schemas
// ==========================================
export const insertWorkflowSchema = createCoercedInsertSchema(workflows).pick({
  name: true,
  description: true,
  type: true,
  status: true,
  triggerConfig: true,
  nodes: true,
  edges: true,
  variables: true,
  timeout: true,
  retryCount: true,
  retryInterval: true,
  createdBy: true,
  isTemplate: true,
  tags: true,
  metadata: true,
});

export const updateWorkflowSchema = createCoercedInsertSchema(workflows)
  .pick({
    name: true,
    description: true,
    type: true,
    status: true,
    triggerConfig: true,
    nodes: true,
    edges: true,
    variables: true,
    timeout: true,
    retryCount: true,
    retryInterval: true,
    isTemplate: true,
    tags: true,
    metadata: true,
  })
  .partial();

export const insertWorkflowExecutionSchema = createCoercedInsertSchema(workflowExecutions).pick({
  workflowId: true,
  status: true,
  triggerType: true,
  triggerBy: true,
  input: true,
  output: true,
  currentStep: true,
  totalSteps: true,
  progress: true,
  startedAt: true,
  completedAt: true,
  duration: true,
  errorMessage: true,
  errorStack: true,
  logs: true,
  metadata: true,
});

export const updateWorkflowExecutionSchema = createCoercedInsertSchema(workflowExecutions)
  .pick({
    status: true,
    currentStep: true,
    totalSteps: true,
    progress: true,
    output: true,
    startedAt: true,
    completedAt: true,
    duration: true,
    errorMessage: true,
    errorStack: true,
    logs: true,
    metadata: true,
  })
  .partial();

export const insertWorkflowStepExecutionSchema = createCoercedInsertSchema(workflowStepExecutions).pick({
  executionId: true,
  workflowId: true,
  nodeId: true,
  nodeName: true,
  nodeType: true,
  status: true,
  input: true,
  output: true,
  startedAt: true,
  completedAt: true,
  duration: true,
  retryCount: true,
  errorMessage: true,
  metadata: true,
});

export const updateWorkflowStepExecutionSchema = createCoercedInsertSchema(workflowStepExecutions)
  .pick({
    status: true,
    input: true,
    output: true,
    startedAt: true,
    completedAt: true,
    duration: true,
    retryCount: true,
    errorMessage: true,
    metadata: true,
  })
  .partial();

// ==========================================
// 工作流模块 - TypeScript types
// ==========================================
export type Workflow = typeof workflows.$inferSelect;
export type InsertWorkflow = z.infer<typeof insertWorkflowSchema>;
export type UpdateWorkflow = z.infer<typeof updateWorkflowSchema>;

export type WorkflowExecution = typeof workflowExecutions.$inferSelect;
export type InsertWorkflowExecution = z.infer<typeof insertWorkflowExecutionSchema>;
export type UpdateWorkflowExecution = z.infer<typeof updateWorkflowExecutionSchema>;

export type WorkflowStepExecution = typeof workflowStepExecutions.$inferSelect;
export type InsertWorkflowStepExecution = z.infer<typeof insertWorkflowStepExecutionSchema>;
export type UpdateWorkflowStepExecution = z.infer<typeof updateWorkflowStepExecutionSchema>;

// ==========================================
// AI 模型调用日志表 - 存储 AI 模型调用量和成本数据
// ==========================================
export const aiModelCallLogs = pgTable(
  "ai_model_call_logs",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    // 模型信息
    modelId: varchar("model_id", { length: 64 }).notNull(), // 模型 ID
    modelName: varchar("model_name", { length: 128 }).notNull(), // 模型名称
    provider: varchar("provider", { length: 32 }).notNull(), // 提供商: openai, anthropic, doubao, deepseek 等
    modelType: varchar("model_type", { length: 20 }).notNull().default("chat"), // 模型类型: chat, completion, embedding, image
    
    // Token 使用量
    inputTokens: integer("input_tokens").notNull().default(0), // 输入 token 数
    outputTokens: integer("output_tokens").notNull().default(0), // 输出 token 数
    totalTokens: integer("total_tokens").notNull().default(0), // 总 token 数
    
    // 成本信息（单位：元）
    costPer1kInput: decimal("cost_per_1k_input", { precision: 10, scale: 6 }), // 每 1k 输入 token 成本
    costPer1kOutput: decimal("cost_per_1k_output", { precision: 10, scale: 6 }), // 每 1k 输出 token 成本
    inputCost: decimal("input_cost", { precision: 12, scale: 6 }).notNull().default("0"), // 输入成本
    outputCost: decimal("output_cost", { precision: 12, scale: 6 }).notNull().default("0"), // 输出成本
    totalCost: decimal("total_cost", { precision: 12, scale: 6 }).notNull().default("0"), // 总成本
    
    // 缓存信息
    cacheHit: boolean("cache_hit").default(false), // 是否命中缓存
    cachedTokens: integer("cached_tokens").default(0), // 缓存命中的 token 数
    costSaved: decimal("cost_saved", { precision: 12, scale: 6 }).default("0"), // 缓存节省的成本
    
    // 性能指标
    latency: integer("latency").notNull(), // 响应延迟（毫秒）
    timeToFirstToken: integer("time_to_first_token"), // 首 token 时间（毫秒）
    
    // 关联信息
    agentId: varchar("agent_id", { length: 36 }), // 关联的智能体 ID
    conversationId: varchar("conversation_id", { length: 36 }), // 关联的对话 ID
    sessionId: varchar("session_id", { length: 36 }), // 关联的会话 ID
    taskId: varchar("task_id", { length: 36 }), // 关联的任务 ID
    userId: varchar("user_id", { length: 128 }), // 用户 ID
    
    // 请求信息
    requestType: varchar("request_type", { length: 20 }).notNull(), // 请求类型: chat, completion, embedding
    streaming: boolean("streaming").default(false), // 是否流式请求
    success: boolean("success").notNull().default(true), // 是否成功
    errorMessage: text("error_message"), // 错误信息
    
    // 元数据
    metadata: jsonb("metadata"), // 额外元数据
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    modelIdIdx: index("ai_model_call_logs_model_id_idx").on(table.modelId),
    providerIdx: index("ai_model_call_logs_provider_idx").on(table.provider),
    agentIdIdx: index("ai_model_call_logs_agent_id_idx").on(table.agentId),
    userIdIdx: index("ai_model_call_logs_user_id_idx").on(table.userId),
    createdAtIdx: index("ai_model_call_logs_created_at_idx").on(table.createdAt),
    successIdx: index("ai_model_call_logs_success_idx").on(table.success),
  })
);

// ==========================================
// AI 模型调用日志 - Zod schemas
// ==========================================
export const insertAiModelCallLogSchema = createCoercedInsertSchema(aiModelCallLogs).pick({
  modelId: true,
  modelName: true,
  provider: true,
  modelType: true,
  inputTokens: true,
  outputTokens: true,
  totalTokens: true,
  costPer1kInput: true,
  costPer1kOutput: true,
  inputCost: true,
  outputCost: true,
  totalCost: true,
  cacheHit: true,
  cachedTokens: true,
  costSaved: true,
  latency: true,
  timeToFirstToken: true,
  agentId: true,
  conversationId: true,
  sessionId: true,
  taskId: true,
  userId: true,
  requestType: true,
  streaming: true,
  success: true,
  errorMessage: true,
  metadata: true,
});

// ==========================================
// AI 模型调用日志 - TypeScript types
// ==========================================
export type AiModelCallLog = typeof aiModelCallLogs.$inferSelect;
export type InsertAiModelCallLog = z.infer<typeof insertAiModelCallLogSchema>;

// ==========================================
// 通知记录表 - 持久化存储通知历史
// ==========================================
export const notifications = pgTable(
  "notifications",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    userId: varchar("user_id", { length: 128 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    title: varchar("title", { length: 256 }).notNull(),
    message: text("message").notNull(),
    priority: varchar("priority", { length: 20 }).notNull().default("medium"),
    data: jsonb("data").$type<Record<string, any>>(),
    read: boolean("read").default(false).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("notifications_user_id_idx").on(table.userId),
    typeIdx: index("notifications_type_idx").on(table.type),
    readIdx: index("notifications_read_idx").on(table.read),
    priorityIdx: index("notifications_priority_idx").on(table.priority),
    createdAtIdx: index("notifications_created_at_idx").on(table.createdAt),
  })
);

export const insertNotificationSchema = createCoercedInsertSchema(notifications).pick({
  userId: true,
  type: true,
  title: true,
  message: true,
  priority: true,
  data: true,
  read: true,
  expiresAt: true,
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;

export * from "./persistence-schema";
export * from "./business-schema";
