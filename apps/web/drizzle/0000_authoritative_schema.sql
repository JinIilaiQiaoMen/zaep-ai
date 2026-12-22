CREATE TABLE "agent_api_configs" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"name" varchar(128) NOT NULL,
	"type" varchar(20) DEFAULT 'REST' NOT NULL,
	"url" text NOT NULL,
	"method" varchar(10) DEFAULT 'GET' NOT NULL,
	"headers" jsonb,
	"query_params" jsonb,
	"body_template" text,
	"auth_type" varchar(20),
	"auth_config" jsonb,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"timeout" integer DEFAULT 30000 NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"rate_limit" integer DEFAULT 60 NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"role" varchar(128) NOT NULL,
	"department" varchar(128),
	"parent_id" varchar(36),
	"description" text,
	"system_prompt" text,
	"capabilities" jsonb,
	"knowledge_base_id" varchar(36),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ai_model_call_logs" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_id" varchar(64) NOT NULL,
	"model_name" varchar(128) NOT NULL,
	"provider" varchar(32) NOT NULL,
	"model_type" varchar(20) DEFAULT 'chat' NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"total_tokens" integer DEFAULT 0 NOT NULL,
	"cost_per_1k_input" numeric(10, 6),
	"cost_per_1k_output" numeric(10, 6),
	"input_cost" numeric(12, 6) DEFAULT '0' NOT NULL,
	"output_cost" numeric(12, 6) DEFAULT '0' NOT NULL,
	"total_cost" numeric(12, 6) DEFAULT '0' NOT NULL,
	"cache_hit" boolean DEFAULT false,
	"cached_tokens" integer DEFAULT 0,
	"cost_saved" numeric(12, 6) DEFAULT '0',
	"latency" integer NOT NULL,
	"time_to_first_token" integer,
	"agent_id" varchar(36),
	"conversation_id" varchar(36),
	"session_id" varchar(36),
	"task_id" varchar(36),
	"user_id" varchar(128),
	"request_type" varchar(20) NOT NULL,
	"streaming" boolean DEFAULT false,
	"success" boolean DEFAULT true NOT NULL,
	"error_message" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analysis_reports" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"data_source_id" varchar(36) NOT NULL,
	"title" varchar(256) NOT NULL,
	"type" varchar(32) NOT NULL,
	"config" jsonb,
	"summary" text,
	"insights" jsonb,
	"charts" jsonb,
	"metadata" jsonb,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "api_execution_logs" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"api_config_id" varchar(36) NOT NULL,
	"task_id" varchar(36),
	"agent_id" varchar(36) NOT NULL,
	"request_url" text NOT NULL,
	"request_method" varchar(10) NOT NULL,
	"request_headers" jsonb,
	"request_body" text,
	"response_status" integer,
	"response_headers" jsonb,
	"response_body" text,
	"status" varchar(20) NOT NULL,
	"error_message" text,
	"execution_time" integer NOT NULL,
	"retries" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_no" varchar(32) NOT NULL,
	"name" varchar(128) NOT NULL,
	"category" varchar(64) NOT NULL,
	"brand" varchar(64),
	"model" varchar(64),
	"serial_no" varchar(64),
	"purchase_date" date,
	"purchase_price" numeric(12, 2),
	"current_value" numeric(12, 2),
	"status" varchar(20) DEFAULT 'available' NOT NULL,
	"location" varchar(128),
	"assigned_to_id" varchar(36),
	"assigned_at" timestamp with time zone,
	"warranty_expiry" date,
	"notes" text,
	"image" text,
	"metadata" jsonb,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "assets_asset_no_unique" UNIQUE("asset_no")
);
--> statement-breakpoint
CREATE TABLE "attendance_records" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" varchar(36) NOT NULL,
	"date" varchar(10) NOT NULL,
	"clock_in" timestamp with time zone,
	"clock_out" timestamp with time zone,
	"work_hours" numeric(4, 2),
	"status" varchar(20) DEFAULT 'present' NOT NULL,
	"overtime_hours" numeric(4, 2),
	"location" varchar(128),
	"device_id" varchar(36),
	"ip" varchar(64),
	"notes" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar(36),
	"action" varchar(100) NOT NULL,
	"resource" varchar(100) NOT NULL,
	"resource_id" varchar(36),
	"details" jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"organization_id" varchar(36),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_sessions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(256) NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"agent_name" varchar(128),
	"last_message" text,
	"messages" jsonb,
	"message_count" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conversation_box_agent_responses" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" varchar(36) NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"content" text NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_box_agents" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"box_id" varchar(36) NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"role" varchar(20) DEFAULT 'participant' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_box_messages" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"box_id" varchar(36) NOT NULL,
	"content" text NOT NULL,
	"sender_type" varchar(20) NOT NULL,
	"sender_agent_id" varchar(36),
	"reply_to_id" varchar(36),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_boxes" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(256) NOT NULL,
	"description" text,
	"task_id" varchar(36),
	"created_by" varchar(128) NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conversation_sessions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(256),
	"agent_id" varchar(36),
	"task_id" varchar(36),
	"content" text,
	"saved_by" varchar(128),
	"knowledge_base_id" varchar(36),
	"tags" jsonb,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"task_id" varchar(36),
	"user_message" text NOT NULL,
	"agent_response" text,
	"model_used" varchar(128),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawler_results" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" varchar(36) NOT NULL,
	"url" text NOT NULL,
	"title" varchar(512),
	"content" text,
	"data" jsonb,
	"images" jsonb,
	"metadata" jsonb,
	"crawled_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crawler_tasks" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(256) NOT NULL,
	"target_url" text NOT NULL,
	"task_type" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"config" jsonb,
	"result_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_by" varchar(128) NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "data_sources" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"type" varchar(20) NOT NULL,
	"description" text,
	"file_name" varchar(256),
	"file_path" text,
	"file_size" integer,
	"file_type" varchar(20),
	"feishu_spreadsheet_url" text,
	"feishu_spreadsheet_id" varchar(128),
	"feishu_sheet_id" varchar(128),
	"feishu_app_id" varchar(64),
	"feishu_app_secret" varchar(128),
	"row_count" integer DEFAULT 0,
	"column_count" integer DEFAULT 0,
	"columns" jsonb,
	"data" jsonb,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"last_sync_at" timestamp with time zone,
	"metadata" jsonb,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"code" varchar(32),
	"parent_id" varchar(36),
	"manager_id" varchar(36),
	"description" text,
	"employee_count" integer DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "document_categories" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"color" varchar(7) DEFAULT '#3b82f6' NOT NULL,
	"icon" varchar(50) DEFAULT 'folder',
	"description" text,
	"knowledge_base_id" varchar(36) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_versions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" varchar(36) NOT NULL,
	"version" integer NOT NULL,
	"content" text,
	"file_path" text,
	"change_summary" text,
	"created_by" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"file_name" varchar(256) NOT NULL,
	"file_path" text NOT NULL,
	"file_type" varchar(20) NOT NULL,
	"file_size" integer NOT NULL,
	"content" text,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"knowledge_base_id" varchar(36),
	"uploaded_by" varchar(128) NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_no" varchar(32) NOT NULL,
	"name" varchar(64) NOT NULL,
	"email" varchar(128) NOT NULL,
	"phone" varchar(32),
	"avatar" text,
	"gender" varchar(10),
	"birth_date" date,
	"id_number" varchar(32),
	"department_id" varchar(36),
	"position" varchar(64),
	"level" varchar(32),
	"manager_id" varchar(36),
	"hire_date" date NOT NULL,
	"leave_date" date,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"employment_type" varchar(20) DEFAULT 'full_time',
	"contract_file" text,
	"contract_start_date" date,
	"contract_end_date" date,
	"base_salary" numeric(12, 2),
	"salary_type" varchar(20) DEFAULT 'monthly',
	"address" text,
	"emergency_contact" varchar(64),
	"emergency_phone" varchar(32),
	"bank_name" varchar(64),
	"bank_account" varchar(64),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "employees_employee_no_unique" UNIQUE("employee_no"),
	CONSTRAINT "employees_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "job_applications" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"position_id" varchar(36) NOT NULL,
	"candidate_name" varchar(64) NOT NULL,
	"candidate_email" varchar(128) NOT NULL,
	"candidate_phone" varchar(32),
	"resume_url" text,
	"cover_letter" text,
	"source" varchar(32),
	"status" varchar(20) DEFAULT 'applied' NOT NULL,
	"current_stage" varchar(32),
	"interview_date" timestamp with time zone,
	"interview_feedback" text,
	"expected_salary" numeric(12, 2),
	"available_date" date,
	"notes" text,
	"evaluator_id" varchar(36),
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "job_positions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(128) NOT NULL,
	"department_id" varchar(36),
	"location" varchar(128),
	"type" varchar(32) DEFAULT 'full_time',
	"salary_min" numeric(12, 2),
	"salary_max" numeric(12, 2),
	"headcount" integer DEFAULT 1 NOT NULL,
	"hired_count" integer DEFAULT 0 NOT NULL,
	"description" text NOT NULL,
	"requirements" text,
	"benefits" text,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"priority" varchar(20) DEFAULT 'medium',
	"deadline" date,
	"published_at" timestamp with time zone,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "knowledge_bases" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"type" varchar(20) NOT NULL,
	"agent_id" varchar(36),
	"description" text,
	"document_count" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"modified_by" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" varchar(36) NOT NULL,
	"leave_type" varchar(32) NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"days" numeric(4, 1) NOT NULL,
	"reason" text,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"approver_id" varchar(36),
	"approved_at" timestamp with time zone,
	"rejection_reason" text,
	"attachment" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar(128) NOT NULL,
	"type" varchar(32) NOT NULL,
	"title" varchar(256) NOT NULL,
	"message" text NOT NULL,
	"priority" varchar(20) DEFAULT 'medium' NOT NULL,
	"data" jsonb,
	"read" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "openclaw_configs" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"webhook_url" text NOT NULL,
	"api_key" text NOT NULL,
	"auto_trigger" boolean DEFAULT false NOT NULL,
	"notify_on_start" boolean DEFAULT true NOT NULL,
	"notify_on_complete" boolean DEFAULT true NOT NULL,
	"notify_on_error" boolean DEFAULT true NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(128) NOT NULL,
	"slug" varchar(128) NOT NULL,
	"logo" text,
	"plan" varchar(20) DEFAULT 'free' NOT NULL,
	"max_users" integer DEFAULT 10 NOT NULL,
	"max_agents" integer DEFAULT 5 NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb,
	"settings" jsonb DEFAULT '{}'::jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "performance_reviews" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" varchar(36) NOT NULL,
	"reviewer_id" varchar(36) NOT NULL,
	"period" varchar(32) NOT NULL,
	"type" varchar(32) NOT NULL,
	"score" numeric(3, 1),
	"level" varchar(20),
	"goals" text,
	"achievements" text,
	"strengths" text,
	"improvements" text,
	"feedback" text,
	"reviewer_comments" text,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"confirmed_at" timestamp with time zone,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(100) NOT NULL,
	"display_name" varchar(128) NOT NULL,
	"module" varchar(50) NOT NULL,
	"action" varchar(50) NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "platform_accounts" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"platform" varchar(32) NOT NULL,
	"account_name" varchar(128) NOT NULL,
	"account_id" varchar(128),
	"avatar" text,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"cookies" text,
	"cookies_json" jsonb,
	"token" text,
	"refresh_token" text,
	"token_expires_at" timestamp with time zone,
	"api_key" varchar(256),
	"api_secret" varchar(256),
	"permissions" jsonb,
	"features" jsonb,
	"last_used_at" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"auto_sync" boolean DEFAULT false NOT NULL,
	"sync_interval" integer DEFAULT 3600,
	"metadata" jsonb,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" integer NOT NULL,
	"permission_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(50) NOT NULL,
	"display_name" varchar(128) NOT NULL,
	"description" text,
	"organization_id" varchar(36),
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salary_records" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" varchar(36) NOT NULL,
	"month" varchar(7) NOT NULL,
	"base_salary" numeric(12, 2) NOT NULL,
	"bonus" numeric(12, 2) DEFAULT '0',
	"allowance" numeric(12, 2) DEFAULT '0',
	"overtime_pay" numeric(12, 2) DEFAULT '0',
	"deductions" numeric(12, 2) DEFAULT '0',
	"tax" numeric(12, 2) DEFAULT '0',
	"social_insurance" numeric(12, 2) DEFAULT '0',
	"housing_fund" numeric(12, 2) DEFAULT '0',
	"net_salary" numeric(12, 2) NOT NULL,
	"work_days" integer DEFAULT 22,
	"actual_work_days" integer,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"paid_at" timestamp with time zone,
	"notes" text,
	"metadata" jsonb,
	"created_by" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_deliverables" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" varchar(36) NOT NULL,
	"agent_id" varchar(36) NOT NULL,
	"title" varchar(256) NOT NULL,
	"type" varchar(50) NOT NULL,
	"content" text,
	"file_path" text,
	"file_name" varchar(256),
	"file_size" integer,
	"file_type" varchar(50),
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(256) NOT NULL,
	"description" text NOT NULL,
	"assigned_agent_id" varchar(36),
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"priority" varchar(20) DEFAULT 'medium' NOT NULL,
	"created_by" varchar(128) NOT NULL,
	"metadata" jsonb,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" varchar(36) NOT NULL,
	"role_id" integer NOT NULL,
	"organization_id" varchar(36),
	"granted_by" varchar(36),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"name" varchar(128),
	"password" text,
	"avatar" text,
	"role" varchar(20) DEFAULT 'user' NOT NULL,
	"organization_id" varchar(36),
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "workflow_executions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workflow_id" varchar(36) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"trigger_type" varchar(20) NOT NULL,
	"trigger_by" varchar(128),
	"input" jsonb,
	"output" jsonb,
	"current_step" integer DEFAULT 0,
	"total_steps" integer DEFAULT 0,
	"progress" integer DEFAULT 0,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"duration" integer,
	"error_message" text,
	"error_stack" text,
	"logs" jsonb,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_step_executions" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" varchar(36) NOT NULL,
	"workflow_id" varchar(36) NOT NULL,
	"node_id" varchar(36) NOT NULL,
	"node_name" varchar(256) NOT NULL,
	"node_type" varchar(50) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"duration" integer,
	"retry_count" integer DEFAULT 0,
	"error_message" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows" (
	"id" varchar(36) PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(256) NOT NULL,
	"description" text,
	"type" varchar(50) DEFAULT 'manual' NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"trigger_config" jsonb,
	"nodes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"edges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"variables" jsonb,
	"timeout" integer DEFAULT 3600000,
	"retry_count" integer DEFAULT 3,
	"retry_interval" integer DEFAULT 60000,
	"created_by" varchar(128) NOT NULL,
	"last_run_at" timestamp with time zone,
	"run_count" integer DEFAULT 0 NOT NULL,
	"success_count" integer DEFAULT 0 NOT NULL,
	"fail_count" integer DEFAULT 0 NOT NULL,
	"is_template" boolean DEFAULT false NOT NULL,
	"tags" jsonb,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "agent_api_configs_agent_id_idx" ON "agent_api_configs" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "agent_api_configs_type_idx" ON "agent_api_configs" USING btree ("type");--> statement-breakpoint
CREATE INDEX "agent_api_configs_is_active_idx" ON "agent_api_configs" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "agent_api_configs_created_at_idx" ON "agent_api_configs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "agents_parent_id_idx" ON "agents" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "agents_department_idx" ON "agents" USING btree ("department");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_model_id_idx" ON "ai_model_call_logs" USING btree ("model_id");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_provider_idx" ON "ai_model_call_logs" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_agent_id_idx" ON "ai_model_call_logs" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_user_id_idx" ON "ai_model_call_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_created_at_idx" ON "ai_model_call_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_model_call_logs_success_idx" ON "ai_model_call_logs" USING btree ("success");--> statement-breakpoint
CREATE INDEX "analysis_reports_data_source_id_idx" ON "analysis_reports" USING btree ("data_source_id");--> statement-breakpoint
CREATE INDEX "analysis_reports_type_idx" ON "analysis_reports" USING btree ("type");--> statement-breakpoint
CREATE INDEX "analysis_reports_created_at_idx" ON "analysis_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "api_exec_logs_api_config_id_idx" ON "api_execution_logs" USING btree ("api_config_id");--> statement-breakpoint
CREATE INDEX "api_exec_logs_task_id_idx" ON "api_execution_logs" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "api_exec_logs_agent_id_idx" ON "api_execution_logs" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "api_exec_logs_status_idx" ON "api_execution_logs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "api_exec_logs_created_at_idx" ON "api_execution_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "assets_asset_no_idx" ON "assets" USING btree ("asset_no");--> statement-breakpoint
CREATE INDEX "assets_category_idx" ON "assets" USING btree ("category");--> statement-breakpoint
CREATE INDEX "assets_status_idx" ON "assets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "assets_assigned_to_id_idx" ON "assets" USING btree ("assigned_to_id");--> statement-breakpoint
CREATE INDEX "attendance_records_employee_id_idx" ON "attendance_records" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "attendance_records_date_idx" ON "attendance_records" USING btree ("date");--> statement-breakpoint
CREATE INDEX "attendance_records_status_idx" ON "attendance_records" USING btree ("status");--> statement-breakpoint
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs" USING btree ("resource");--> statement-breakpoint
CREATE INDEX "audit_logs_org_id_idx" ON "audit_logs" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "chat_sessions_agent_id_idx" ON "chat_sessions" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "chat_sessions_created_at_idx" ON "chat_sessions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "conv_box_resps_msg_idx" ON "conversation_box_agent_responses" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "conv_box_resps_agent_idx" ON "conversation_box_agent_responses" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "conv_box_agents_box_idx" ON "conversation_box_agents" USING btree ("box_id");--> statement-breakpoint
CREATE INDEX "conv_box_agents_agent_idx" ON "conversation_box_agents" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "conv_box_msgs_box_idx" ON "conversation_box_messages" USING btree ("box_id");--> statement-breakpoint
CREATE INDEX "conv_box_msgs_agent_idx" ON "conversation_box_messages" USING btree ("sender_agent_id");--> statement-breakpoint
CREATE INDEX "conv_box_msgs_reply_idx" ON "conversation_box_messages" USING btree ("reply_to_id");--> statement-breakpoint
CREATE INDEX "conv_box_msgs_created_idx" ON "conversation_box_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "conv_boxes_task_idx" ON "conversation_boxes" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "conv_boxes_status_idx" ON "conversation_boxes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "conv_boxes_created_by_idx" ON "conversation_boxes" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "conversation_sessions_agent_id_idx" ON "conversation_sessions" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "conversation_sessions_task_id_idx" ON "conversation_sessions" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "conversations_agent_id_idx" ON "conversations" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "conversations_task_id_idx" ON "conversations" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "conversations_created_at_idx" ON "conversations" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "crawler_results_task_id_idx" ON "crawler_results" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "crawler_results_crawled_at_idx" ON "crawler_results" USING btree ("crawled_at");--> statement-breakpoint
CREATE INDEX "crawler_tasks_status_idx" ON "crawler_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "crawler_tasks_type_idx" ON "crawler_tasks" USING btree ("task_type");--> statement-breakpoint
CREATE INDEX "crawler_tasks_created_by_idx" ON "crawler_tasks" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "crawler_tasks_created_at_idx" ON "crawler_tasks" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "data_sources_type_idx" ON "data_sources" USING btree ("type");--> statement-breakpoint
CREATE INDEX "data_sources_status_idx" ON "data_sources" USING btree ("status");--> statement-breakpoint
CREATE INDEX "data_sources_created_by_idx" ON "data_sources" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "data_sources_created_at_idx" ON "data_sources" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "departments_parent_id_idx" ON "departments" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "departments_manager_id_idx" ON "departments" USING btree ("manager_id");--> statement-breakpoint
CREATE INDEX "departments_code_idx" ON "departments" USING btree ("code");--> statement-breakpoint
CREATE INDEX "doc_categories_kb_idx" ON "document_categories" USING btree ("knowledge_base_id");--> statement-breakpoint
CREATE INDEX "doc_versions_document_id_idx" ON "document_versions" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "doc_versions_version_idx" ON "document_versions" USING btree ("document_id","version");--> statement-breakpoint
CREATE INDEX "documents_kb_idx" ON "documents" USING btree ("knowledge_base_id");--> statement-breakpoint
CREATE INDEX "documents_status_idx" ON "documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "documents_created_at_idx" ON "documents" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "employees_department_id_idx" ON "employees" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "employees_manager_id_idx" ON "employees" USING btree ("manager_id");--> statement-breakpoint
CREATE INDEX "employees_status_idx" ON "employees" USING btree ("status");--> statement-breakpoint
CREATE INDEX "employees_employee_no_idx" ON "employees" USING btree ("employee_no");--> statement-breakpoint
CREATE INDEX "job_applications_position_id_idx" ON "job_applications" USING btree ("position_id");--> statement-breakpoint
CREATE INDEX "job_applications_status_idx" ON "job_applications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "job_applications_created_at_idx" ON "job_applications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "job_positions_department_id_idx" ON "job_positions" USING btree ("department_id");--> statement-breakpoint
CREATE INDEX "job_positions_status_idx" ON "job_positions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "knowledge_bases_agent_id_idx" ON "knowledge_bases" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "knowledge_bases_type_idx" ON "knowledge_bases" USING btree ("type");--> statement-breakpoint
CREATE INDEX "leave_requests_employee_id_idx" ON "leave_requests" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "leave_requests_status_idx" ON "leave_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leave_requests_start_date_idx" ON "leave_requests" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_type_idx" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE INDEX "notifications_read_idx" ON "notifications" USING btree ("read");--> statement-breakpoint
CREATE INDEX "notifications_priority_idx" ON "notifications" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "notifications_created_at_idx" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "openclaw_configs_created_at_idx" ON "openclaw_configs" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_slug_idx" ON "organizations" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "performance_reviews_employee_id_idx" ON "performance_reviews" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "performance_reviews_reviewer_id_idx" ON "performance_reviews" USING btree ("reviewer_id");--> statement-breakpoint
CREATE INDEX "performance_reviews_period_idx" ON "performance_reviews" USING btree ("period");--> statement-breakpoint
CREATE INDEX "performance_reviews_status_idx" ON "performance_reviews" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "permissions_name_idx" ON "permissions" USING btree ("name");--> statement-breakpoint
CREATE INDEX "permissions_module_idx" ON "permissions" USING btree ("module");--> statement-breakpoint
CREATE INDEX "platform_accounts_platform_idx" ON "platform_accounts" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "platform_accounts_status_idx" ON "platform_accounts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "platform_accounts_created_by_idx" ON "platform_accounts" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "platform_accounts_created_at_idx" ON "platform_accounts" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "role_permissions_rp_idx" ON "role_permissions" USING btree ("role_id","permission_id");--> statement-breakpoint
CREATE INDEX "role_permissions_role_idx" ON "role_permissions" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "role_permissions_perm_idx" ON "role_permissions" USING btree ("permission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_name_org_idx" ON "roles" USING btree ("name","organization_id");--> statement-breakpoint
CREATE INDEX "roles_organization_id_idx" ON "roles" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "salary_records_employee_id_idx" ON "salary_records" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "salary_records_month_idx" ON "salary_records" USING btree ("month");--> statement-breakpoint
CREATE INDEX "salary_records_status_idx" ON "salary_records" USING btree ("status");--> statement-breakpoint
CREATE INDEX "task_deliverables_task_id_idx" ON "task_deliverables" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "task_deliverables_agent_id_idx" ON "task_deliverables" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "task_deliverables_type_idx" ON "task_deliverables" USING btree ("type");--> statement-breakpoint
CREATE INDEX "task_deliverables_status_idx" ON "task_deliverables" USING btree ("status");--> statement-breakpoint
CREATE INDEX "task_deliverables_created_at_idx" ON "task_deliverables" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "tasks_assigned_agent_id_idx" ON "tasks" USING btree ("assigned_agent_id");--> statement-breakpoint
CREATE INDEX "tasks_status_idx" ON "tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "tasks_created_at_idx" ON "tasks" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_roles_uro_idx" ON "user_roles" USING btree ("user_id","role_id","organization_id");--> statement-breakpoint
CREATE INDEX "user_roles_user_idx" ON "user_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_roles_role_idx" ON "user_roles" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_organization_id_idx" ON "users" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "workflow_executions_workflow_id_idx" ON "workflow_executions" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "workflow_executions_status_idx" ON "workflow_executions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "workflow_executions_trigger_type_idx" ON "workflow_executions" USING btree ("trigger_type");--> statement-breakpoint
CREATE INDEX "workflow_executions_created_at_idx" ON "workflow_executions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "workflow_step_executions_execution_id_idx" ON "workflow_step_executions" USING btree ("execution_id");--> statement-breakpoint
CREATE INDEX "workflow_step_executions_workflow_id_idx" ON "workflow_step_executions" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "workflow_step_executions_node_id_idx" ON "workflow_step_executions" USING btree ("node_id");--> statement-breakpoint
CREATE INDEX "workflow_step_executions_status_idx" ON "workflow_step_executions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "workflow_step_executions_created_at_idx" ON "workflow_step_executions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "workflows_type_idx" ON "workflows" USING btree ("type");--> statement-breakpoint
CREATE INDEX "workflows_status_idx" ON "workflows" USING btree ("status");--> statement-breakpoint
CREATE INDEX "workflows_created_by_idx" ON "workflows" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "workflows_created_at_idx" ON "workflows" USING btree ("created_at");