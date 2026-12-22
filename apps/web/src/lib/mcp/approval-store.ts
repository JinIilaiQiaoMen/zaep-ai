/**
 * MCP 写工具人工审批单（PostgreSQL 专用表持久化）
 *
 * 工程纪律：智能体只能生成「待审批动作」，不能直接落库。审批单是
 * 智能体意图与真实 ERP 写调用之间唯一的闸门，因此必须：
 *   - 持久化（进程重启不丢，人工可查）
 *   - 留痕（谁申请、谁批准、批注、执行结果）
 *   - 状态单向流转（pending → approved/rejected → executed/failed）
 *
 * 存储：PostgreSQL mcp_approvals 表（迁移 0002_mcp_persistence.sql）。
 * 审批属安全状态，禁止写入 app_state_records 白名单。
 * 查询/写入失败一律向上抛错，不得返回空集或假成功。
 */

import { randomBytes } from "node:crypto";

import { getMcpPool } from "./pg";
import type { ToolAccess, ToolRisk } from "./tool-policy";

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executed"
  | "failed";

export interface ApprovalPolicySnapshot {
  access: ToolAccess;
  risk: ToolRisk;
  reason: string;
}

export interface ApprovalRecord {
  id: string;
  /** MCP 服务名 */
  server: string;
  /** 服务端原始工具名 */
  tool: string;
  /** 注册到 ToolRegistry 的命名空间工具名 */
  namespacedTool: string;
  /** 调用参数（原始意图，执行时原样使用） */
  args: Record<string, unknown>;
  /** 幂等键，执行阶段据此去重 */
  idempotencyKey: string;
  policy: ApprovalPolicySnapshot;
  status: ApprovalStatus;
  requestedBy?: string;
  organizationId?: string;
  requestedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  executedAt?: string;
  result?: unknown;
  error?: string;
}

export interface CreateApprovalInput {
  server: string;
  tool: string;
  namespacedTool: string;
  args: Record<string, unknown>;
  idempotencyKey: string;
  policy: ApprovalPolicySnapshot;
  requestedBy?: string;
  organizationId?: string;
}

interface ApprovalRow {
  id: string;
  server: string;
  tool: string;
  namespaced_tool: string;
  args: unknown;
  idempotency_key: string;
  policy: unknown;
  status: string;
  requested_by: string | null;
  organization_id: string | null;
  requested_at: Date;
  decided_by: string | null;
  decided_at: Date | null;
  decision_note: string | null;
  executed_at: Date | null;
  result: unknown;
  error: string | null;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${randomBytes(4).toString("hex")}`;
}

function toIsoString(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toRecord(row: ApprovalRow): ApprovalRecord {
  const record: ApprovalRecord = {
    id: row.id,
    server: row.server,
    tool: row.tool,
    namespacedTool: row.namespaced_tool,
    args: (row.args as Record<string, unknown> | null) ?? {},
    idempotencyKey: row.idempotency_key,
    policy: row.policy as ApprovalPolicySnapshot,
    status: row.status as ApprovalStatus,
    requestedAt: toIsoString(row.requested_at) as string,
  };
  if (row.requested_by) record.requestedBy = row.requested_by;
  if (row.organization_id) record.organizationId = row.organization_id;
  if (row.decided_by) record.decidedBy = row.decided_by;
  const decidedAt = toIsoString(row.decided_at);
  if (decidedAt) record.decidedAt = decidedAt;
  if (row.decision_note) record.decisionNote = row.decision_note;
  const executedAt = toIsoString(row.executed_at);
  if (executedAt) record.executedAt = executedAt;
  if (row.result !== null && row.result !== undefined) record.result = row.result;
  if (row.error) record.error = row.error;
  return record;
}

/** 创建审批单（始终以 pending 落库） */
export async function createApproval(input: CreateApprovalInput): Promise<ApprovalRecord> {
  const pool = await getMcpPool();
  const result = await pool.query<ApprovalRow>(
    `INSERT INTO mcp_approvals
       (id, server, tool, namespaced_tool, args, idempotency_key, policy, status, requested_by, organization_id, requested_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, 'pending', $8, $9, now())
     RETURNING *`,
    [
      makeId("appr"),
      input.server,
      input.tool,
      input.namespacedTool,
      JSON.stringify(input.args ?? {}),
      input.idempotencyKey,
      JSON.stringify(input.policy),
      input.requestedBy ?? null,
      input.organizationId ?? null,
    ],
  );
  if (!result.rows[0]) {
    throw new Error("审批单写入失败：数据库未返回记录");
  }
  return toRecord(result.rows[0]);
}

/** 按 id 查询审批单；不存在返回 undefined */
export async function getApproval(id: string): Promise<ApprovalRecord | undefined> {
  const pool = await getMcpPool();
  const result = await pool.query<ApprovalRow>("SELECT * FROM mcp_approvals WHERE id = $1", [id]);
  return result.rows[0] ? toRecord(result.rows[0]) : undefined;
}

/** 列出审批单（按请求时间倒序） */
export async function listApprovals(
  options: {
    status?: ApprovalStatus;
    server?: string;
    organizationId?: string;
    limit?: number;
  } = {},
): Promise<ApprovalRecord[]> {
  const pool = await getMcpPool();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options.status) {
    params.push(options.status);
    conditions.push(`status = $${params.length}`);
  }
  if (options.server) {
    params.push(options.server);
    conditions.push(`server = $${params.length}`);
  }
  if (options.organizationId) {
    params.push(options.organizationId);
    conditions.push(`organization_id = $${params.length}`);
  }

  const rawLimit = options.limit ?? 100;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 100;

  let sql = "SELECT * FROM mcp_approvals";
  if (conditions.length > 0) sql += " WHERE " + conditions.join(" AND ");
  sql += " ORDER BY requested_at DESC, id DESC";
  params.push(limit);
  sql += ` LIMIT $${params.length}`;

  const result = await pool.query<ApprovalRow>(sql, params);
  return result.rows.map(toRecord);
}

/** 审批通过：仅 pending 可批，避免对已决策单据重复操作 */
export async function approveApproval(
  id: string,
  decidedBy?: string,
  note?: string,
): Promise<ApprovalRecord | undefined> {
  const pool = await getMcpPool();
  const result = await pool.query<ApprovalRow>(
    `UPDATE mcp_approvals
        SET status = 'approved', decided_by = $2, decided_at = now(), decision_note = $3
      WHERE id = $1 AND status = 'pending'
      RETURNING *`,
    [id, decidedBy ?? null, note ?? null],
  );
  return result.rows[0] ? toRecord(result.rows[0]) : undefined;
}

/** 审批驳回：仅 pending 可驳回 */
export async function rejectApproval(
  id: string,
  decidedBy?: string,
  note?: string,
): Promise<ApprovalRecord | undefined> {
  const pool = await getMcpPool();
  const result = await pool.query<ApprovalRow>(
    `UPDATE mcp_approvals
        SET status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3
      WHERE id = $1 AND status = 'pending'
      RETURNING *`,
    [id, decidedBy ?? null, note ?? null],
  );
  return result.rows[0] ? toRecord(result.rows[0]) : undefined;
}

/** 标记执行成功（仅已审批通过的单据可执行） */
export async function markApprovalExecuted(
  id: string,
  result: unknown,
): Promise<ApprovalRecord | undefined> {
  const pool = await getMcpPool();
  const updated = await pool.query<ApprovalRow>(
    `UPDATE mcp_approvals
        SET status = 'executed', executed_at = now(), result = $2::jsonb
      WHERE id = $1 AND status = 'approved'
      RETURNING *`,
    [id, result === undefined ? null : JSON.stringify(result)],
  );
  return updated.rows[0] ? toRecord(updated.rows[0]) : undefined;
}

/** 标记执行失败（仅已审批通过的单据可执行） */
export async function markApprovalFailed(
  id: string,
  error: string,
): Promise<ApprovalRecord | undefined> {
  const pool = await getMcpPool();
  const updated = await pool.query<ApprovalRow>(
    `UPDATE mcp_approvals
        SET status = 'failed', executed_at = now(), error = $2
      WHERE id = $1 AND status = 'approved'
      RETURNING *`,
    [id, error],
  );
  return updated.rows[0] ? toRecord(updated.rows[0]) : undefined;
}

/** 测试辅助：清空审批单 */
export async function clearApprovalStore(): Promise<void> {
  const pool = await getMcpPool();
  await pool.query("DELETE FROM mcp_approvals");
}
