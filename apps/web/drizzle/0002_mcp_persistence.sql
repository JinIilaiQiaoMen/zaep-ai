-- p3 收尾：MCP 审批单与幂等去重表（安全/幂等状态专用表，禁止进入 app_state_records 白名单）
-- 审批单是智能体意图与真实 ERP 写调用之间唯一的人工闸门，必须持久化、可审计、状态单向流转。
-- 幂等键以唯一约束保证「同一业务意图并发只生效一次」。

CREATE TABLE "mcp_approvals" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"server" varchar(128) NOT NULL,
	"tool" varchar(128) NOT NULL,
	"namespaced_tool" varchar(256) NOT NULL,
	"args" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"idempotency_key" varchar(128) NOT NULL,
	"policy" jsonb NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"requested_by" varchar(128),
	"organization_id" varchar(36),
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" varchar(128),
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"executed_at" timestamp with time zone,
	"result" jsonb,
	"error" text,
	CONSTRAINT "mcp_approvals_status_check" CHECK ("status" IN ('pending', 'approved', 'rejected', 'executed', 'failed'))
);
--> statement-breakpoint
CREATE INDEX "mcp_approvals_status_idx" ON "mcp_approvals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "mcp_approvals_requested_at_idx" ON "mcp_approvals" USING btree ("requested_at");--> statement-breakpoint
CREATE INDEX "mcp_approvals_server_idx" ON "mcp_approvals" USING btree ("server");--> statement-breakpoint
CREATE INDEX "mcp_approvals_org_id_idx" ON "mcp_approvals" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "mcp_approvals_idem_key_idx" ON "mcp_approvals" USING btree ("idempotency_key");--> statement-breakpoint

CREATE TABLE "mcp_idempotency" (
	"key" varchar(128) PRIMARY KEY NOT NULL,
	"id" varchar(64) NOT NULL,
	"server" varchar(128) NOT NULL,
	"tool" varchar(128) NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_idempotency_status_check" CHECK ("status" IN ('pending', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "mcp_idempotency_id_idx" ON "mcp_idempotency" USING btree ("id");--> statement-breakpoint
CREATE INDEX "mcp_idempotency_status_idx" ON "mcp_idempotency" USING btree ("status");--> statement-breakpoint
CREATE INDEX "mcp_idempotency_server_idx" ON "mcp_idempotency" USING btree ("server", "tool");--> statement-breakpoint
