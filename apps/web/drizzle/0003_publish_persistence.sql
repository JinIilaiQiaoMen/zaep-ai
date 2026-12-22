-- publish 凭证/任务/内容/配置 专用表持久化（迁移 0003_publish_persistence.sql）
-- 安全要求：RPA 平台凭证（密码/apiKey/apiSecret/cookies）以 AES 加密落库（@/lib/crypto），绝不落明文。
-- access_token / refresh_token / platform_data.cookies 由应用层 encryptIfNeeded 加密后写入，
-- 读取时 decryptIfNeeded 解密。时间统一 timestamptz，结构化数据统一 jsonb。

CREATE TABLE "publish_authorizations" (
	"id" text PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"platform_name" text,
	"account_name" text,
	"account_id" text,
	"avatar" text,
	"auth_method" text,
	"access_token" text,
	"refresh_token" text,
	"token_expires_at" timestamp with time zone,
	"error_message" text,
	"platform_data" jsonb,
	"status" text,
	"publish_count" integer DEFAULT 0 NOT NULL,
	"success_count" integer DEFAULT 0 NOT NULL,
	"fail_count" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "publish_authorizations_platform_idx" ON "publish_authorizations" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "publish_authorizations_status_idx" ON "publish_authorizations" USING btree ("status");--> statement-breakpoint

CREATE TABLE "publish_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"content_id" text,
	"platform" text NOT NULL,
	"status" text NOT NULL,
	"authorization_id" text,
	"content" jsonb,
	"result" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "publish_tasks_status_idx" ON "publish_tasks" USING btree ("status");--> statement-breakpoint
CREATE INDEX "publish_tasks_content_idx" ON "publish_tasks" USING btree ("content_id");--> statement-breakpoint

CREATE TABLE "publish_content_queue" (
	"id" text PRIMARY KEY NOT NULL,
	"config_id" text,
	"title" text,
	"content" text,
	"tags" jsonb,
	"style" text,
	"length" text,
	"channels" jsonb,
	"data_source_type" text,
	"data_source_id" text,
	"status" text,
	"quality_score" integer,
	"scheduled_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "publish_content_queue_status_idx" ON "publish_content_queue" USING btree ("status");--> statement-breakpoint

CREATE TABLE "publish_agent_config" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"daily_limit" integer,
	"content_style" text,
	"content_length" text,
	"generalization" text,
	"target_audience" jsonb,
	"keywords" jsonb,
	"publish_windows" jsonb,
	"channels" jsonb,
	"review_mode" text,
	"is_active" boolean DEFAULT false,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

