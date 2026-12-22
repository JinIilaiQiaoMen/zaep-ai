/**
 * 工作流数据库表初始化
 *
 * 历史实现是一个同步 SQLite DDL 初始化器（CREATE TABLE / PRAGMA / DROP TABLE），
 * 会在 Web 请求路径执行 DDL，违反「迁移入口只允许由版本化迁移执行、请求路径禁止 DDL」的约束。
 *
 * 现在 workflows / workflow_executions / workflow_step_executions / workflow_subscriptions
 * 均由 drizzle/0000_authoritative_schema.sql 与 0001_external_persistence.sql 版本化迁移建表，
 * 这里保留幂等 no-op 以兼容既有调用方（workflowManager 的 import）；不执行任何 SQL。
 */

let _initialized = false;

export function initWorkflowTables(): void {
  // 幂等 no-op：不建表、不检查、不执行 DDL（表由版本化迁移负责）
  _initialized = true;
}

/** 仅供诊断：返回本模块是否已被调用过（不代表数据库表状态） */
export function isWorkflowTablesInitializerInvoked(): boolean {
  return _initialized;
}
