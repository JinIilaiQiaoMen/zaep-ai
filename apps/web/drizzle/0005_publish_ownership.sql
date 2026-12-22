-- 0006：publish 业务表增加 owner/tenant 归属（修复基线「多用户无数据隔离」缺陷）
-- 归属由服务端从已认证请求注入，禁止信任客户端字段。
-- 历史数据迁移后 owner_id 为空，由一次性导入/回填脚本绑定到真实用户；
-- 应用层读取一律按 COALESCE(owner_id,'') / COALESCE(tenant_id,'') 过滤，
-- 全量保存（原 DELETE 全表 + INSERT）收敛为「仅覆盖当前作用域」。

ALTER TABLE "publish_authorizations" ADD COLUMN "tenant_id" varchar(36);
--> statement-breakpoint
ALTER TABLE "publish_authorizations" ADD COLUMN "owner_id" varchar(128);
--> statement-breakpoint
CREATE INDEX "publish_authorizations_owner_idx" ON "publish_authorizations" USING btree ("owner_id");
--> statement-breakpoint

ALTER TABLE "publish_tasks" ADD COLUMN "tenant_id" varchar(36);
--> statement-breakpoint
ALTER TABLE "publish_tasks" ADD COLUMN "owner_id" varchar(128);
--> statement-breakpoint
CREATE INDEX "publish_tasks_owner_idx" ON "publish_tasks" USING btree ("owner_id");
--> statement-breakpoint

ALTER TABLE "publish_content_queue" ADD COLUMN "tenant_id" varchar(36);
--> statement-breakpoint
ALTER TABLE "publish_content_queue" ADD COLUMN "owner_id" varchar(128);
--> statement-breakpoint
CREATE INDEX "publish_content_queue_owner_idx" ON "publish_content_queue" USING btree ("owner_id");
--> statement-breakpoint

ALTER TABLE "publish_agent_config" ADD COLUMN "tenant_id" varchar(36);
--> statement-breakpoint
ALTER TABLE "publish_agent_config" ADD COLUMN "owner_id" varchar(128);
--> statement-breakpoint
CREATE INDEX "publish_agent_config_owner_idx" ON "publish_agent_config" USING btree ("owner_id");
