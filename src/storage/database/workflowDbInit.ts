/**
 * 工作流数据库表初始化
 * 应用启动时自动创建表（如果不存在）
 */

import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

let _initialized = false;

export function initWorkflowTables(): void {
  if (_initialized) return;

  try {
    // Check if existing table has wrong column names (camelCase vs snake_case)
    let needRecreate = false;
    try {
      const cols = db.run(sql`PRAGMA table_info(workflows)`) as any[];
      if (cols && cols.length > 0) {
        const colNames = cols.map((c: any) => c.name);
        // Schema expects snake_case columns; old tables used camelCase
        if (colNames.includes("isTemplate") && !colNames.includes("is_template")) {
          needRecreate = true;
        }
      }
    } catch {
      // Table doesn't exist yet, that's fine
    }

    if (needRecreate) {
      console.log("[WorkflowDB] Detected column name mismatch, dropping and recreating tables...");
      db.run(sql`DROP TABLE IF EXISTS workflow_step_executions`);
      db.run(sql`DROP TABLE IF EXISTS workflow_executions`);
      db.run(sql`DROP TABLE IF EXISTS workflow_subscriptions`);
      db.run(sql`DROP TABLE IF EXISTS workflows`);
    }

    db.run(sql`
      CREATE TABLE IF NOT EXISTS workflows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        type TEXT DEFAULT 'manual',
        status TEXT DEFAULT 'draft',
        is_template INTEGER DEFAULT 0,
        tags TEXT,
        metadata TEXT,
        created_by TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now')),
        updated_at INTEGER DEFAULT (strftime('%s', 'now')),
        last_run_at INTEGER,
        run_count INTEGER DEFAULT 0,
        success_count INTEGER DEFAULT 0,
        fail_count INTEGER DEFAULT 0
      )
    `);

    db.run(sql`CREATE INDEX IF NOT EXISTS workflows_status_idx ON workflows(status)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS workflows_type_idx ON workflows(type)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS workflows_created_by_idx ON workflows(created_by)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS workflows_is_template_idx ON workflows(is_template)`);

    db.run(sql`
      CREATE TABLE IF NOT EXISTS workflow_executions (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        trigger_type TEXT DEFAULT 'manual',
        trigger_by TEXT,
        input TEXT,
        output TEXT,
        current_step INTEGER DEFAULT 0,
        total_steps INTEGER DEFAULT 0,
        progress INTEGER DEFAULT 0,
        started_at INTEGER,
        completed_at INTEGER,
        duration INTEGER,
        error_message TEXT,
        error_stack TEXT,
        logs TEXT,
        metadata TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `);

    db.run(sql`CREATE INDEX IF NOT EXISTS wf_exec_workflow_id_idx ON workflow_executions(workflow_id)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_exec_status_idx ON workflow_executions(status)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_exec_trigger_type_idx ON workflow_executions(trigger_type)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_exec_created_at_idx ON workflow_executions(created_at)`);

    db.run(sql`
      CREATE TABLE IF NOT EXISTS workflow_step_executions (
        id TEXT PRIMARY KEY,
        execution_id TEXT NOT NULL,
        workflow_id TEXT,
        node_id TEXT,
        node_name TEXT,
        node_type TEXT,
        status TEXT DEFAULT 'pending',
        input TEXT,
        output TEXT,
        error_message TEXT,
        started_at INTEGER,
        completed_at INTEGER,
        duration INTEGER,
        retry_count INTEGER DEFAULT 0,
        metadata TEXT,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `);

    db.run(sql`CREATE INDEX IF NOT EXISTS wf_step_exec_id_idx ON workflow_step_executions(execution_id)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_step_workflow_id_idx ON workflow_step_executions(workflow_id)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_step_status_idx ON workflow_step_executions(status)`);

    db.run(sql`
      CREATE TABLE IF NOT EXISTS workflow_subscriptions (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        webhook_url TEXT,
        headers TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER DEFAULT (strftime('%s', 'now'))
      )
    `);

    db.run(sql`CREATE INDEX IF NOT EXISTS wf_sub_workflow_id_idx ON workflow_subscriptions(workflow_id)`);
    db.run(sql`CREATE INDEX IF NOT EXISTS wf_sub_event_type_idx ON workflow_subscriptions(event_type)`);

    console.log("[WorkflowDB] Tables initialized successfully");
    _initialized = true;
  } catch (error) {
    console.error("[WorkflowDB] Failed to initialize tables:", error);
    _initialized = false;
  }
}
