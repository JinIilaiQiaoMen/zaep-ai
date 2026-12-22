-- 0004：RPA 平台凭证专用表
-- 背景：RPA 浏览器登录 cookies 原先明文写入外部工作区 JSON（browser-profiles/*-cookies.json），
-- 任何能读工作区目录的进程都可直接复用登录态。本迁移把凭证收敛到 PostgreSQL 专用表，
-- payload 必须是应用层 @/lib/crypto（AES-256-GCM）加密后的密文，禁止明文与弱 base64。
-- 作用域唯一索引保证同一 (租户, 用户, 平台, profile, 类型) 只有一条有效凭证。

CREATE TABLE "rpa_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" varchar(36),
	"owner_id" varchar(128),
	"platform" varchar(32) NOT NULL,
	"profile_name" varchar(128) NOT NULL,
	"kind" varchar(32) DEFAULT 'cookies' NOT NULL,
	"payload" text NOT NULL,
	"payload_sha256" varchar(64) NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rpa_credentials_kind_check" CHECK ("kind" IN ('cookies', 'storage_state'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "rpa_credentials_scope_idx" ON "rpa_credentials" USING btree (
	COALESCE("tenant_id", ''),
	COALESCE("owner_id", ''),
	"platform",
	"profile_name",
	"kind"
);
--> statement-breakpoint
CREATE INDEX "rpa_credentials_owner_idx" ON "rpa_credentials" USING btree ("owner_id");
