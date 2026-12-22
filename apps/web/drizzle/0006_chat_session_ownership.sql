-- 0007：chat_sessions 增加用户归属（修复「会话跨账号共享、重新登录后数据消失」缺陷）
-- 归属由服务端从已认证请求注入，禁止信任客户端字段。
-- 历史数据 user_id 为空，视为无主数据：应用层读取一律按 user_id 精确过滤，
-- 因此历史会话不会串到任何其他账号下；如需保留，可由管理员一次性回填 owner。

ALTER TABLE "chat_sessions" ADD COLUMN IF NOT EXISTS "user_id" varchar(36);
--> statement-breakpoint
ALTER TABLE "chat_sessions" ADD COLUMN IF NOT EXISTS "organization_id" varchar(36);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_sessions_user_id_idx" ON "chat_sessions" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chat_sessions_user_updated_idx" ON "chat_sessions" USING btree ("user_id", "updated_at");
