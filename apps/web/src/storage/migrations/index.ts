/**
 * 数据库迁移系统
 *
 * 目标：把原先散落在 db-client.ts 中「运行时裸 DDL + 临时 ALTER/DROP」的做法，
 * 收敛为带版本号、可审计、事务化的迁移。
 *
 * 设计要点：
 * - 迁移按 id 升序执行，记录于 `_migrations` 表（含 applied_at），永不重复执行。
 * - 每个迁移在事务中执行，失败整体回滚，避免半成品 schema。
 * - 基线迁移（0001）以 `CREATE TABLE IF NOT EXISTS` 表达，对既有库幂等。
 * - 迁移只增不改：已发布的迁移不得修改，变更通过新增迁移表达。
 */

import type { Database } from 'better-sqlite3';
import { createLogger } from '@/lib/logger';

const logger = createLogger('db-migrations');

export interface Migration {
  /** 唯一且单调递增的迁移标识，如 0001_baseline */
  id: string;
  /** 迁移说明 */
  description: string;
  /** 正向迁移（幂等） */
  up: (db: Database) => void;
  /** 可选：回滚（能表达时才提供） */
  down?: (db: Database) => void;
}

// ============================================================
// 0001 基线：核心业务表结构
// ============================================================
const BASELINE_SQL = `
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT, department TEXT, parentId TEXT,
  description TEXT, systemPrompt TEXT, capabilities TEXT DEFAULT '[]', knowledgeBaseId TEXT,
  is_active INTEGER DEFAULT 1, status TEXT DEFAULT 'online',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, description TEXT,
  priority TEXT DEFAULT 'medium', status TEXT DEFAULT 'pending', assigned_agent_id TEXT,
  created_by TEXT, metadata TEXT DEFAULT '{}', completed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, type TEXT DEFAULT 'workflow',
  definition TEXT, status TEXT DEFAULT 'draft', isTemplate INTEGER DEFAULT 0, createdBy TEXT,
  runCount INTEGER DEFAULT 0, successCount INTEGER DEFAULT 0, failCount INTEGER DEFAULT 0,
  lastRunAt TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS workflow_executions (
  id TEXT PRIMARY KEY, workflowId TEXT, status TEXT DEFAULT 'pending', triggerType TEXT,
  triggerBy TEXT, input TEXT, output TEXT, currentStep INTEGER DEFAULT 0, totalSteps INTEGER DEFAULT 0,
  progress REAL DEFAULT 0, startedAt TEXT, completedAt TEXT, duration INTEGER DEFAULT 0,
  errorMessage TEXT, errorStack TEXT, logs TEXT, metadata TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS workflow_step_executions (
  id TEXT PRIMARY KEY, executionId TEXT, stepId TEXT, nodeId TEXT, nodeName TEXT, nodeType TEXT,
  stepName TEXT, stepType TEXT, status TEXT DEFAULT 'pending', input TEXT, output TEXT,
  errorMessage TEXT, errorStack TEXT, startedAt TEXT, completedAt TEXT, duration INTEGER DEFAULT 0,
  retryCount INTEGER DEFAULT 0, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crawler_tasks (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, target_url TEXT NOT NULL,
  task_type TEXT NOT NULL DEFAULT 'article', status TEXT NOT NULL DEFAULT 'pending',
  config TEXT DEFAULT '{}', result_count INTEGER DEFAULT 0, error TEXT,
  created_by TEXT NOT NULL DEFAULT 'system', started_at TEXT, completed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS crawler_results (
  id TEXT PRIMARY KEY, task_id TEXT NOT NULL, url TEXT NOT NULL, title TEXT, content TEXT,
  data TEXT DEFAULT '{}', images TEXT DEFAULT '[]', metadata TEXT DEFAULT '{}',
  crawled_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, parentId TEXT, description TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS employees (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT, phone TEXT, departmentId TEXT,
  position TEXT, status TEXT DEFAULT 'active', hireDate TEXT, salary REAL,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS job_positions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, departmentId TEXT, description TEXT, requirements TEXT,
  status TEXT DEFAULT 'open', createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS job_applications (
  id TEXT PRIMARY KEY, positionId TEXT, applicantName TEXT, applicantEmail TEXT, applicantPhone TEXT,
  resume TEXT, status TEXT DEFAULT 'applied',
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY, employeeId TEXT, date TEXT NOT NULL, status TEXT DEFAULT 'normal',
  checkInTime TEXT, checkOutTime TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY, employeeId TEXT, type TEXT, startDate TEXT, endDate TEXT, reason TEXT,
  status TEXT DEFAULT 'pending', createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS performance_reviews (
  id TEXT PRIMARY KEY, employeeId TEXT, reviewPeriod TEXT, score REAL, comments TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS salary_records (
  id TEXT PRIMARY KEY, employeeId TEXT, month TEXT, baseSalary REAL, bonus REAL, deductions REAL,
  netSalary REAL, createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, purchasePrice REAL, purchaseDate TEXT,
  location TEXT, status TEXT DEFAULT 'active',
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversation_boxes (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, createdBy TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversation_box_agents (
  id TEXT PRIMARY KEY, boxId TEXT, agentId TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversation_box_messages (
  id TEXT PRIMARY KEY, boxId TEXT, senderId TEXT, content TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversation_box_agent_responses (
  id TEXT PRIMARY KEY, messageId TEXT, agentId TEXT, content TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, agentId TEXT, taskId TEXT, userMessage TEXT NOT NULL, agentResponse TEXT,
  modelUsed TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS conversation_sessions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, agentId TEXT NOT NULL, agentName TEXT, lastMessage TEXT,
  messages TEXT DEFAULT '[]', messageCount INTEGER DEFAULT 0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS knowledge_bases (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, type TEXT DEFAULT 'individual',
  documentCount INTEGER DEFAULT 0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, knowledgeBaseId TEXT, title TEXT NOT NULL, content TEXT, contentHash TEXT,
  metadata TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS data_sources (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, url TEXT, config TEXT,
  status TEXT DEFAULT 'active', createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS analysis_reports (
  id TEXT PRIMARY KEY, dataSourceId TEXT, title TEXT NOT NULL, content TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS task_deliverables (
  id TEXT PRIMARY KEY, taskId TEXT, agentId TEXT, title TEXT NOT NULL, type TEXT, content TEXT,
  status TEXT DEFAULT 'approved', version INTEGER DEFAULT 1, metadata TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS ai_model_call_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, model TEXT, type TEXT, prompt TEXT, response TEXT,
  tokensUsed INTEGER DEFAULT 0, success INTEGER DEFAULT 1, errorMessage TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS chat_sessions (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, agentId TEXT NOT NULL, agentName TEXT, lastMessage TEXT,
  messages TEXT DEFAULT '[]', messageCount INTEGER DEFAULT 0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS auto_saves (
  id TEXT PRIMARY KEY, user_id TEXT, module_key TEXT NOT NULL, data TEXT NOT NULL,
  data_hash TEXT NOT NULL, version TEXT DEFAULT '1.0',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT, synced INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS trade_customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, company TEXT DEFAULT '', industry TEXT DEFAULT '',
  country TEXT DEFAULT '', email TEXT DEFAULT '', phone TEXT DEFAULT '', tier TEXT DEFAULT 'Standard',
  totalOrders INTEGER DEFAULT 0, totalAmount REAL DEFAULT 0, status TEXT DEFAULT 'active',
  lifecycleStage TEXT DEFAULT 'customer', createdAt TEXT, lastContact TEXT, tags TEXT DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS trade_products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, sku TEXT DEFAULT '', category TEXT DEFAULT '',
  price REAL DEFAULT 0, cost REAL DEFAULT 0, stock INTEGER DEFAULT 0, status TEXT DEFAULT 'active',
  description TEXT DEFAULT '', images TEXT DEFAULT '[]', createdAt TEXT, updatedAt TEXT
);
CREATE TABLE IF NOT EXISTS trade_orders (
  id TEXT PRIMARY KEY, orderNumber TEXT NOT NULL, customerId TEXT DEFAULT '',
  customerName TEXT DEFAULT '', items TEXT DEFAULT '[]', totalAmount REAL DEFAULT 0,
  status TEXT DEFAULT 'pending', paymentStatus TEXT DEFAULT 'unpaid', shippingAddress TEXT DEFAULT '',
  notes TEXT DEFAULT '', createdAt TEXT, updatedAt TEXT
);
CREATE TABLE IF NOT EXISTS trade_suppliers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, contactPerson TEXT DEFAULT '', email TEXT DEFAULT '',
  phone TEXT DEFAULT '', address TEXT DEFAULT '', country TEXT DEFAULT '', status TEXT DEFAULT 'active',
  rating REAL DEFAULT 0, products TEXT DEFAULT '[]', notes TEXT DEFAULT '', createdAt TEXT, updatedAt TEXT
);
`;

// ============================================================
// 0006 库存流水与快照
//
// 设计铁律：库存数量只是派生缓存，唯一真相是「只追加的库存流水」。
// 因此本迁移不引入任何「库存数量」字段作为真值来源，只建流水与快照表。
// ============================================================
const INVENTORY_SQL = `
CREATE TABLE IF NOT EXISTS inventory_warehouses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'domestic',
  country TEXT DEFAULT '',
  isActive INTEGER NOT NULL DEFAULT 1,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_inv_warehouse_code ON inventory_warehouses(code);

CREATE TABLE IF NOT EXISTS inventory_ledger (
  id TEXT PRIMARY KEY,
  groupId TEXT,
  sku TEXT NOT NULL,
  productId TEXT,
  warehouseId TEXT NOT NULL,
  movementType TEXT NOT NULL,
  bucket TEXT NOT NULL,
  quantity REAL NOT NULL,
  unitCost REAL DEFAULT 0,
  totalCost REAL DEFAULT 0,
  batchNo TEXT,
  refType TEXT,
  refId TEXT,
  operator TEXT,
  note TEXT,
  occurredAt TEXT NOT NULL,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_sku_wh ON inventory_ledger(sku, warehouseId);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_bucket ON inventory_ledger(sku, warehouseId, bucket);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_group ON inventory_ledger(groupId);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_occurred ON inventory_ledger(occurredAt);
CREATE INDEX IF NOT EXISTS idx_inv_ledger_ref ON inventory_ledger(refType, refId);

CREATE TABLE IF NOT EXISTS inventory_idempotency (
  key TEXT PRIMARY KEY,
  movementType TEXT NOT NULL,
  sku TEXT NOT NULL,
  warehouseId TEXT NOT NULL,
  entryCount INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventory_snapshots (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  warehouseId TEXT NOT NULL,
  onHand REAL NOT NULL DEFAULT 0,
  reserved REAL NOT NULL DEFAULT 0,
  available REAL NOT NULL DEFAULT 0,
  inTransit REAL NOT NULL DEFAULT 0,
  ledgerMaxSeq INTEGER NOT NULL DEFAULT 0,
  takenAt TEXT NOT NULL,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_inv_snapshot_sku_wh ON inventory_snapshots(sku, warehouseId, takenAt);

CREATE TABLE IF NOT EXISTS inventory_reconciliation_runs (
  id TEXT PRIMARY KEY,
  startedAt TEXT NOT NULL,
  finishedAt TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  itemCount INTEGER NOT NULL DEFAULT 0,
  mismatchCount INTEGER NOT NULL DEFAULT 0,
  checkedAgainst TEXT NOT NULL DEFAULT 'both',
  note TEXT
);

CREATE TABLE IF NOT EXISTS inventory_reconciliation_items (
  id TEXT PRIMARY KEY,
  runId TEXT NOT NULL,
  sku TEXT NOT NULL,
  warehouseId TEXT NOT NULL,
  source TEXT NOT NULL,
  expected REAL NOT NULL DEFAULT 0,
  actual REAL NOT NULL DEFAULT 0,
  diff REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok',
  detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_inv_recon_item_run ON inventory_reconciliation_items(runId);
`;

// ============================================================
// 0007 交易闭环
//
// 覆盖订单 / 采购 / 履约 / 财务 四个域的表结构。库存域已由 0006 承载，
// 本迁移只新增「业务单据 + 状态流转日志 + 统一幂等」三类表：
//   - 状态变更只追加到 *_status_log，不回写覆盖历史；
//   - 幂等键统一收敛到 trade_idempotency，覆盖订单/库存/资金三类操作；
//   - 金额一律以本位币金额（baseAmount）+ 原币金额 + 汇率三元组表达。
// ============================================================
const TRADE_CLOSURE_SQL = `
CREATE TABLE IF NOT EXISTS sales_orders (
  id TEXT PRIMARY KEY,
  orderNumber TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'internal',
  shopId TEXT DEFAULT '',
  channelOrderNo TEXT DEFAULT '',
  customerId TEXT DEFAULT '',
  customerName TEXT DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'CNY',
  exchangeRate REAL NOT NULL DEFAULT 1,
  totalAmount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending_review',
  paymentStatus TEXT NOT NULL DEFAULT 'unpaid',
  warehouseId TEXT,
  shippingAddress TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  idempotencyKey TEXT,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_sales_order_number ON sales_orders(orderNumber);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_sales_channel_order
  ON sales_orders(channel, shopId, channelOrderNo) WHERE channelOrderNo != '';
CREATE INDEX IF NOT EXISTS idx_sales_order_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_sales_order_created ON sales_orders(createdAt);

CREATE TABLE IF NOT EXISTS sales_order_lines (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL,
  sku TEXT NOT NULL,
  productId TEXT,
  productName TEXT DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0,
  unitPrice REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_sales_line_order ON sales_order_lines(orderId);
CREATE INDEX IF NOT EXISTS idx_sales_line_sku ON sales_order_lines(sku);

CREATE TABLE IF NOT EXISTS sales_order_status_log (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL,
  fromStatus TEXT,
  toStatus TEXT NOT NULL,
  operator TEXT,
  note TEXT,
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sales_status_order ON sales_order_status_log(orderId, createdAt);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  orderNumber TEXT NOT NULL,
  supplierId TEXT DEFAULT '',
  supplierName TEXT DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'CNY',
  exchangeRate REAL NOT NULL DEFAULT 1,
  totalAmount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  expectedAt TEXT,
  warehouseId TEXT,
  notes TEXT DEFAULT '',
  createdBy TEXT,
  idempotencyKey TEXT,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_purchase_order_number ON purchase_orders(orderNumber);
CREATE INDEX IF NOT EXISTS idx_purchase_order_status ON purchase_orders(status);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL,
  sku TEXT NOT NULL,
  productId TEXT,
  productName TEXT DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0,
  receivedQuantity REAL NOT NULL DEFAULT 0,
  unitPrice REAL NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  freight REAL NOT NULL DEFAULT 0,
  tariff REAL NOT NULL DEFAULT 0,
  weight REAL NOT NULL DEFAULT 0,
  volume REAL NOT NULL DEFAULT 0,
  batchNo TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_purchase_line_order ON purchase_order_lines(orderId);
CREATE INDEX IF NOT EXISTS idx_purchase_line_sku ON purchase_order_lines(sku);

CREATE TABLE IF NOT EXISTS purchase_receipts (
  id TEXT PRIMARY KEY,
  receiptNumber TEXT NOT NULL,
  purchaseOrderId TEXT NOT NULL,
  warehouseId TEXT NOT NULL,
  receivedAt TEXT NOT NULL,
  operator TEXT,
  note TEXT,
  idempotencyKey TEXT,
  createdAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_purchase_receipt_number ON purchase_receipts(receiptNumber);
CREATE INDEX IF NOT EXISTS idx_purchase_receipt_order ON purchase_receipts(purchaseOrderId);

CREATE TABLE IF NOT EXISTS purchase_receipt_lines (
  id TEXT PRIMARY KEY,
  receiptId TEXT NOT NULL,
  purchaseOrderId TEXT NOT NULL,
  lineId TEXT,
  sku TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  unitPrice REAL NOT NULL DEFAULT 0,
  batchNo TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_purchase_receipt_line_receipt ON purchase_receipt_lines(receiptId);

CREATE TABLE IF NOT EXISTS purchase_order_status_log (
  id TEXT PRIMARY KEY,
  orderId TEXT NOT NULL,
  fromStatus TEXT,
  toStatus TEXT NOT NULL,
  operator TEXT,
  note TEXT,
  createdAt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_purchase_status_order ON purchase_order_status_log(orderId, createdAt);

CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY,
  shipmentNumber TEXT NOT NULL,
  orderId TEXT NOT NULL,
  orderNumber TEXT NOT NULL,
  warehouseId TEXT NOT NULL,
  carrier TEXT DEFAULT '',
  trackingNo TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  shippedAt TEXT,
  deliveredAt TEXT,
  notes TEXT DEFAULT '',
  idempotencyKey TEXT,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_shipment_number ON shipments(shipmentNumber);
CREATE INDEX IF NOT EXISTS idx_shipment_order ON shipments(orderId);
CREATE INDEX IF NOT EXISTS idx_shipment_status ON shipments(status);

CREATE TABLE IF NOT EXISTS shipment_lines (
  id TEXT PRIMARY KEY,
  shipmentId TEXT NOT NULL,
  orderLineId TEXT,
  sku TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipment_line_shipment ON shipment_lines(shipmentId);

CREATE TABLE IF NOT EXISTS tracking_events (
  id TEXT PRIMARY KEY,
  shipmentId TEXT NOT NULL,
  trackingNo TEXT DEFAULT '',
  status TEXT NOT NULL,
  description TEXT DEFAULT '',
  occurredAt TEXT NOT NULL,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_tracking_shipment ON tracking_events(shipmentId, occurredAt);

CREATE TABLE IF NOT EXISTS finance_documents (
  id TEXT PRIMARY KEY,
  docNumber TEXT NOT NULL,
  type TEXT NOT NULL,
  refType TEXT DEFAULT '',
  refId TEXT DEFAULT '',
  sku TEXT,
  currency TEXT NOT NULL DEFAULT 'CNY',
  exchangeRate REAL NOT NULL DEFAULT 1,
  amount REAL NOT NULL DEFAULT 0,
  baseAmount REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  note TEXT,
  occurredAt TEXT NOT NULL,
  createdAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_finance_doc_number ON finance_documents(docNumber);
CREATE INDEX IF NOT EXISTS idx_finance_doc_ref ON finance_documents(refType, refId);
CREATE INDEX IF NOT EXISTS idx_finance_doc_type ON finance_documents(type, status);

CREATE TABLE IF NOT EXISTS cost_allocations (
  id TEXT PRIMARY KEY,
  batchId TEXT NOT NULL,
  refType TEXT DEFAULT '',
  refId TEXT DEFAULT '',
  sku TEXT NOT NULL,
  basis TEXT NOT NULL,
  basisValue REAL NOT NULL DEFAULT 0,
  ratio REAL NOT NULL DEFAULT 0,
  allocated REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'CNY',
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_cost_alloc_batch ON cost_allocations(batchId);
CREATE INDEX IF NOT EXISTS idx_cost_alloc_ref ON cost_allocations(refType, refId);

CREATE TABLE IF NOT EXISTS settlements (
  id TEXT PRIMARY KEY,
  settlementNumber TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'internal',
  shopId TEXT DEFAULT '',
  period TEXT DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'CNY',
  exchangeRate REAL NOT NULL DEFAULT 1,
  totalAmount REAL NOT NULL DEFAULT 0,
  settledAt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  note TEXT,
  createdAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_settlement_number ON settlements(settlementNumber);

CREATE TABLE IF NOT EXISTS settlement_allocations (
  id TEXT PRIMARY KEY,
  settlementId TEXT NOT NULL,
  orderNumber TEXT NOT NULL,
  allocatedAmount REAL NOT NULL DEFAULT 0,
  diff REAL NOT NULL DEFAULT 0,
  diffType TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  note TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_settle_alloc_settlement ON settlement_allocations(settlementId);
CREATE INDEX IF NOT EXISTS idx_settle_alloc_order ON settlement_allocations(orderNumber);

CREATE TABLE IF NOT EXISTS profit_snapshots (
  id TEXT PRIMARY KEY,
  period TEXT NOT NULL,
  sku TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'CNY',
  revenue REAL NOT NULL DEFAULT 0,
  productCost REAL NOT NULL DEFAULT 0,
  firstLegFreight REAL NOT NULL DEFAULT 0,
  grossProfit REAL NOT NULL DEFAULT 0,
  platformFee REAL NOT NULL DEFAULT 0,
  adSpend REAL NOT NULL DEFAULT 0,
  storageFee REAL NOT NULL DEFAULT 0,
  refund REAL NOT NULL DEFAULT 0,
  netProfit REAL NOT NULL DEFAULT 0,
  takenAt TEXT NOT NULL,
  createdAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_profit_period_sku ON profit_snapshots(period, sku);
CREATE INDEX IF NOT EXISTS idx_profit_taken ON profit_snapshots(takenAt);

CREATE TABLE IF NOT EXISTS trade_idempotency (
  key TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  refType TEXT DEFAULT '',
  refId TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  result TEXT,
  error TEXT,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_trade_idem_scope ON trade_idempotency(scope, status);
`;

// ============================================================
// 0008 灰度上线
//
// 覆盖方案第五章的四类控制：功能开关、租户分批、影子双跑、指标判据与回滚。
//   - 开关与阶段分开存：开关是「能力可见性」，阶段是「业务范围」，两者正交；
//   - 影子差异单独落表（不只存差异率），否则回滚时无法定位到具体单据；
//   - 指标快照 + 回滚事件只追加，保证「为什么回滚」可追溯；
//   - 双写死信按幂等键唯一，避免同一条业务被重复重放。
// ============================================================
const GRAY_RELEASE_SQL = `
CREATE TABLE IF NOT EXISTS gray_flags (
  key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  percent INTEGER,
  tenantAllowlist TEXT DEFAULT '[]',
  tenantBlocklist TEXT DEFAULT '[]',
  shopAllowlist TEXT DEFAULT '[]',
  warehouseAllowlist TEXT DEFAULT '[]',
  updatedBy TEXT,
  createdAt TEXT,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS gray_tenant_stages (
  tenantId TEXT PRIMARY KEY,
  stage TEXT NOT NULL DEFAULT 'S0',
  percent INTEGER,
  reason TEXT DEFAULT '',
  updatedBy TEXT,
  createdAt TEXT,
  updatedAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_stage_stage ON gray_tenant_stages(stage);

CREATE TABLE IF NOT EXISTS gray_shadow_runs (
  id TEXT PRIMARY KEY,
  dimension TEXT NOT NULL,
  primaryCount INTEGER NOT NULL DEFAULT 0,
  shadowCount INTEGER NOT NULL DEFAULT 0,
  matchedCount INTEGER NOT NULL DEFAULT 0,
  diffCount INTEGER NOT NULL DEFAULT 0,
  diffRate REAL NOT NULL DEFAULT 0,
  note TEXT,
  comparedAt TEXT NOT NULL,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_shadow_dim ON gray_shadow_runs(dimension, comparedAt);

CREATE TABLE IF NOT EXISTS gray_shadow_diffs (
  id TEXT PRIMARY KEY,
  runId TEXT NOT NULL,
  dimension TEXT NOT NULL,
  bizKey TEXT NOT NULL,
  type TEXT NOT NULL,
  primaryQuantity REAL,
  shadowQuantity REAL,
  quantityDiff REAL NOT NULL DEFAULT 0,
  primaryAmount REAL,
  shadowAmount REAL,
  amountDiff REAL NOT NULL DEFAULT 0,
  detail TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_shadow_diff_run ON gray_shadow_diffs(runId);
CREATE INDEX IF NOT EXISTS idx_gray_shadow_diff_type ON gray_shadow_diffs(type);

CREATE TABLE IF NOT EXISTS gray_metric_snapshots (
  id TEXT PRIMARY KEY,
  tenantId TEXT DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'S0',
  orderSuccessRate REAL NOT NULL DEFAULT 0,
  inventoryDiffRate REAL NOT NULL DEFAULT 0,
  financeDiffRate REAL NOT NULL DEFAULT 0,
  duplicateDocuments INTEGER NOT NULL DEFAULT 0,
  interfaceErrorRate REAL NOT NULL DEFAULT 0,
  manualRate REAL NOT NULL DEFAULT 0,
  backfillDocuments INTEGER NOT NULL DEFAULT 0,
  verdict TEXT NOT NULL DEFAULT 'pass',
  breaches TEXT DEFAULT '[]',
  windowStart TEXT,
  windowEnd TEXT,
  takenAt TEXT NOT NULL,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_metric_taken ON gray_metric_snapshots(takenAt);
CREATE INDEX IF NOT EXISTS idx_gray_metric_tenant ON gray_metric_snapshots(tenantId, takenAt);

CREATE TABLE IF NOT EXISTS gray_rollback_events (
  id TEXT PRIMARY KEY,
  tenantId TEXT DEFAULT '',
  fromStage TEXT NOT NULL,
  toStage TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  metricSnapshotId TEXT,
  operator TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_rollback_tenant ON gray_rollback_events(tenantId, createdAt);

CREATE TABLE IF NOT EXISTS gray_dead_letters (
  id TEXT PRIMARY KEY,
  idempotencyKey TEXT NOT NULL,
  dimension TEXT NOT NULL,
  payload TEXT NOT NULL,
  error TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',
  lastAttemptAt TEXT,
  resolvedAt TEXT,
  createdAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS uniq_gray_dl_key ON gray_dead_letters(idempotencyKey);
CREATE INDEX IF NOT EXISTS idx_gray_dl_status ON gray_dead_letters(status, createdAt);
`;

// ============================================================
// 0009 切线快照
// 约定：租户首次进入「写阶段（S2）」之前必须先留一份切线快照，
// 此后回滚只回退增量（阶段与开关），存量以该快照为基线，避免二次污染。
// ============================================================
const GRAY_CUTOVER_SQL = `
CREATE TABLE IF NOT EXISTS gray_cutovers (
  id TEXT PRIMARY KEY,
  tenantId TEXT NOT NULL,
  stage TEXT NOT NULL,
  inventorySnapshotAt TEXT,
  inventoryItemCount INTEGER NOT NULL DEFAULT 0,
  ledgerMaxSeq INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  operator TEXT,
  createdAt TEXT
);
CREATE INDEX IF NOT EXISTS idx_gray_cutover_tenant ON gray_cutovers(tenantId, createdAt);
`;

// ============================================================
// 迁移清单（按 id 升序执行，禁止修改已发布迁移）
// ============================================================
export const MIGRATIONS: Migration[] = [
  {
    id: '0001_baseline',
    description: '基线：核心业务表结构',
    up: (db) => {
      db.exec(BASELINE_SQL);
    },
  },
  {
    id: '0002_tasks_legacy_columns',
    description: '为历史 tasks 表补齐 metadata / completed_at 列',
    up: (db) => {
      const cols = (db.pragma('table_info(tasks)') as Array<{ name: string }>).map((c) => c.name);
      if (cols.length === 0) return;
      if (!cols.includes('metadata')) db.exec("ALTER TABLE tasks ADD COLUMN metadata TEXT DEFAULT '{}'");
      if (!cols.includes('completed_at')) db.exec('ALTER TABLE tasks ADD COLUMN completed_at TEXT');
    },
  },
  {
    id: '0003_crawler_tasks_rebuild',
    description: '将历史 crawler_tasks 重建为含 name/task_type 的新结构',
    up: (db) => {
      const cols = (db.pragma('table_info(crawler_tasks)') as Array<{ name: string }>).map((c) => c.name);
      if (cols.length === 0 || cols.includes('name')) return;
      db.exec(`
        CREATE TABLE IF NOT EXISTS crawler_tasks_new (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, target_url TEXT NOT NULL,
          task_type TEXT NOT NULL DEFAULT 'article', status TEXT NOT NULL DEFAULT 'pending',
          config TEXT DEFAULT '{}', result_count INTEGER DEFAULT 0, error TEXT,
          created_by TEXT NOT NULL DEFAULT 'system', started_at TEXT, completed_at TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO crawler_tasks_new (id, target_url, status, created_at, updated_at)
        SELECT id, COALESCE(url, ''), status, createdAt, updatedAt FROM crawler_tasks;
        DROP TABLE crawler_tasks;
        ALTER TABLE crawler_tasks_new RENAME TO crawler_tasks;
      `);
    },
  },
  {
    id: '0004_workflows_alignment',
    description: '将历史 camelCase workflows 系列表归一化为 drizzle 期望的 snake_case 结构',
    up: (db) => {
      const wfCols = (db.pragma('table_info(workflows)') as Array<{ name: string }>).map((c) => c.name);
      // 仅当检测到遗留 camelCase 结构（有 isTemplate、无 is_template）时才重建，避免误伤已是 snake_case 的库
      if (wfCols.length === 0 || !wfCols.includes('isTemplate') || wfCols.includes('is_template')) {
        return;
      }

      // workflows
      db.exec(`
        CREATE TABLE IF NOT EXISTS workflows_new (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
          type TEXT DEFAULT 'manual', status TEXT DEFAULT 'draft',
          is_template INTEGER DEFAULT 0, tags TEXT, metadata TEXT, created_by TEXT,
          created_at INTEGER DEFAULT (strftime('%s','now')),
          updated_at INTEGER DEFAULT (strftime('%s','now')),
          last_run_at INTEGER, run_count INTEGER DEFAULT 0,
          success_count INTEGER DEFAULT 0, fail_count INTEGER DEFAULT 0
        );
        INSERT INTO workflows_new (id, name, description, type, status, is_template, metadata, created_by, run_count, success_count, fail_count)
        SELECT id, name, description, type, status,
               COALESCE(isTemplate, 0), definition, createdBy,
               COALESCE(runCount, 0), COALESCE(successCount, 0), COALESCE(failCount, 0)
        FROM workflows;
        DROP TABLE workflows;
        ALTER TABLE workflows_new RENAME TO workflows;
        CREATE INDEX IF NOT EXISTS workflows_status_idx ON workflows(status);
        CREATE INDEX IF NOT EXISTS workflows_type_idx ON workflows(type);
        CREATE INDEX IF NOT EXISTS workflows_created_by_idx ON workflows(created_by);
        CREATE INDEX IF NOT EXISTS workflows_is_template_idx ON workflows(is_template);
      `);

      // workflow_executions（若为 camelCase 则重建）
      const execCols = (db.pragma('table_info(workflow_executions)') as Array<{ name: string }>).map((c) => c.name);
      if (execCols.includes('workflowId')) {
        db.exec(`
          CREATE TABLE IF NOT EXISTS workflow_executions_new (
            id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, status TEXT DEFAULT 'pending',
            trigger_type TEXT DEFAULT 'manual', trigger_by TEXT, input TEXT, output TEXT,
            current_step INTEGER DEFAULT 0, total_steps INTEGER DEFAULT 0, progress INTEGER DEFAULT 0,
            started_at INTEGER, completed_at INTEGER, duration INTEGER,
            error_message TEXT, error_stack TEXT, logs TEXT, metadata TEXT,
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );
          INSERT INTO workflow_executions_new (id, workflow_id, status, trigger_type, trigger_by, input, output, current_step, total_steps, progress, error_message, error_stack, logs, metadata)
          SELECT id, workflowId, status, triggerType, triggerBy, input, output,
                 COALESCE(currentStep,0), COALESCE(totalSteps,0), COALESCE(progress,0),
                 errorMessage, errorStack, logs, metadata
          FROM workflow_executions;
          DROP TABLE workflow_executions;
          ALTER TABLE workflow_executions_new RENAME TO workflow_executions;
          CREATE INDEX IF NOT EXISTS wf_exec_workflow_id_idx ON workflow_executions(workflow_id);
          CREATE INDEX IF NOT EXISTS wf_exec_status_idx ON workflow_executions(status);
          CREATE INDEX IF NOT EXISTS wf_exec_trigger_type_idx ON workflow_executions(trigger_type);
          CREATE INDEX IF NOT EXISTS wf_exec_created_at_idx ON workflow_executions(created_at);
        `);
      }

      // workflow_step_executions
      const stepCols = (db.pragma('table_info(workflow_step_executions)') as Array<{ name: string }>).map((c) => c.name);
      if (stepCols.includes('executionId')) {
        db.exec(`
          CREATE TABLE IF NOT EXISTS workflow_step_executions_new (
            id TEXT PRIMARY KEY, execution_id TEXT NOT NULL, workflow_id TEXT,
            node_id TEXT, node_name TEXT, node_type TEXT, status TEXT DEFAULT 'pending',
            input TEXT, output TEXT, error_message TEXT,
            started_at INTEGER, completed_at INTEGER, duration INTEGER,
            retry_count INTEGER DEFAULT 0, metadata TEXT,
            created_at INTEGER DEFAULT (strftime('%s','now'))
          );
          INSERT INTO workflow_step_executions_new (id, execution_id, node_id, node_name, node_type, status, input, output, error_message, retry_count, metadata)
          SELECT id, executionId, nodeId, nodeName, nodeType, status, input, output,
                 errorMessage, COALESCE(retryCount,0), NULL
          FROM workflow_step_executions;
          DROP TABLE workflow_step_executions;
          ALTER TABLE workflow_step_executions_new RENAME TO workflow_step_executions;
          CREATE INDEX IF NOT EXISTS wf_step_exec_id_idx ON workflow_step_executions(execution_id);
          CREATE INDEX IF NOT EXISTS wf_step_workflow_id_idx ON workflow_step_executions(workflow_id);
          CREATE INDEX IF NOT EXISTS wf_step_status_idx ON workflow_step_executions(status);
        `);
      }
    },
  },
  {
    id: '0005_unify_core_tables',
    description: '统一 agents/tasks/knowledge_bases/agent_api_configs 为 snake_case + TEXT 主键，合并 mock_* 历史表',
    up: (db) => {
      const tableExists = (t: string) =>
        (db.pragma(`table_info(${t})`) as Array<{ name: string }>).length > 0;
      const columnsOf = (t: string) =>
        (db.pragma(`table_info(${t})`) as Array<{ name: string }>).map((c) => c.name);

      // ---------------------------------------------------------
      // agents：mock_agents（真数据）为首选数据源，退化时从旧 agents 迁移
      // ---------------------------------------------------------
      db.exec(`
        CREATE TABLE agents_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT '',
          department TEXT,
          parent_id TEXT,
          description TEXT,
          system_prompt TEXT,
          capabilities TEXT,
          knowledge_base_id TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          status TEXT DEFAULT 'online',
          created_at TEXT NOT NULL,
          updated_at TEXT
        );
      `);
      if (tableExists('mock_agents')) {
        db.exec(`
          INSERT OR IGNORE INTO agents_new
            (id, name, role, department, parent_id, description, system_prompt,
             capabilities, knowledge_base_id, is_active, status, created_at, updated_at)
          SELECT id, name, role, department, parent_id, description, system_prompt,
                 capabilities, knowledge_base_id, COALESCE(is_active, 1), 'online',
                 created_at, updated_at
          FROM mock_agents;
        `);
      } else if (tableExists('agents') && columnsOf('agents').includes('parentId')) {
        db.exec(`
          INSERT OR IGNORE INTO agents_new
            (id, name, role, department, parent_id, description, system_prompt,
             capabilities, knowledge_base_id, is_active, status, created_at, updated_at)
          SELECT id, name, COALESCE(role, ''), department, parentId, description,
                 systemPrompt, capabilities, knowledgeBaseId, COALESCE(is_active, 1),
                 COALESCE(status, 'online'),
                 COALESCE(created_at, CURRENT_TIMESTAMP), updated_at
          FROM agents;
        `);
      } else if (tableExists('agents')) {
        db.exec(`
          INSERT OR IGNORE INTO agents_new
            (id, name, role, department, parent_id, description, system_prompt,
             capabilities, knowledge_base_id, is_active, status, created_at, updated_at)
          SELECT id, name, COALESCE(role, ''), department, parent_id, description,
                 system_prompt, capabilities, knowledge_base_id, COALESCE(is_active, 1),
                 COALESCE(status, 'online'),
                 COALESCE(created_at, CURRENT_TIMESTAMP), updated_at
          FROM agents;
        `);
      }
      db.exec(`
        DROP TABLE IF EXISTS mock_agents;
        DROP TABLE IF EXISTS agents;
        ALTER TABLE agents_new RENAME TO agents;
        CREATE INDEX IF NOT EXISTS idx_agents_parent_id ON agents(parent_id);
        CREATE INDEX IF NOT EXISTS idx_agents_department ON agents(department);
      `);

      // ---------------------------------------------------------
      // tasks：合并 mock_tasks(TEXT id) 与历史 tasks(INTEGER 自增 id)
      // ---------------------------------------------------------
      db.exec(`
        CREATE TABLE tasks_new (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT,
          assigned_agent_id TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          priority TEXT NOT NULL DEFAULT 'medium',
          created_by TEXT NOT NULL DEFAULT 'user',
          metadata TEXT,
          completed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT
        );
      `);
      if (tableExists('mock_tasks')) {
        db.exec(`
          INSERT OR IGNORE INTO tasks_new
            (id, title, description, assigned_agent_id, status, priority,
             created_by, metadata, completed_at, created_at, updated_at)
          SELECT id, title, description, assigned_agent_id, status, priority,
                 COALESCE(created_by, 'user'), metadata, completed_at, created_at, updated_at
          FROM mock_tasks;
        `);
      }
      if (tableExists('tasks')) {
        db.exec(`
          INSERT OR IGNORE INTO tasks_new
            (id, title, description, assigned_agent_id, status, priority,
             created_by, metadata, completed_at, created_at, updated_at)
          SELECT CAST(id AS TEXT), title, description, assigned_agent_id,
                 COALESCE(status, 'pending'), COALESCE(priority, 'medium'),
                 COALESCE(created_by, 'user'), metadata, completed_at,
                 COALESCE(created_at, CURRENT_TIMESTAMP), updated_at
          FROM tasks;
        `);
      }
      db.exec(`
        DROP TABLE IF EXISTS mock_tasks;
        DROP TABLE IF EXISTS tasks;
        ALTER TABLE tasks_new RENAME TO tasks;
        CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
        CREATE INDEX IF NOT EXISTS idx_tasks_assigned_agent_id ON tasks(assigned_agent_id);
      `);

      // ---------------------------------------------------------
      // knowledge_bases：补齐 agent_id / is_active / modified_by
      // ---------------------------------------------------------
      db.exec(`
        CREATE TABLE knowledge_bases_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'individual',
          agent_id TEXT,
          description TEXT,
          document_count INTEGER NOT NULL DEFAULT 0,
          is_active INTEGER NOT NULL DEFAULT 1,
          modified_by TEXT,
          created_at TEXT,
          updated_at TEXT
        );
      `);
      if (tableExists('mock_knowledge_bases')) {
        db.exec(`
          INSERT OR IGNORE INTO knowledge_bases_new
            (id, name, type, agent_id, description, document_count, is_active,
             modified_by, created_at, updated_at)
          SELECT id, name, COALESCE(type, 'individual'), agent_id, description,
                 COALESCE(document_count, 0), COALESCE(is_active, 1),
                 modified_by, created_at, updated_at
          FROM mock_knowledge_bases;
        `);
      } else if (tableExists('knowledge_bases')) {
        // 基线库用的是 camelCase（documentCount/createdAt/updatedAt），
        // 若直接引用 snake_case 列名，全新库在 prepare 阶段就会报
        // "no such column"，导致整个迁移链中断、应用无法冷启动。
        // 这里按实际存在的列名动态拼 SQL，两种形态都能安全迁移。
        const kbCols = columnsOf('knowledge_bases');
        const pick = (...names: string[]) => names.find((n) => kbCols.includes(n));
        const docCount = pick('document_count', 'documentCount');
        const createdAt = pick('created_at', 'createdAt');
        const updatedAt = pick('updated_at', 'updatedAt');
        const agentId = pick('agent_id', 'agentId');
        const isActive = pick('is_active', 'isActive');
        const modifiedBy = pick('modified_by', 'modifiedBy');

        db.exec(`
          INSERT OR IGNORE INTO knowledge_bases_new
            (id, name, type, agent_id, description, document_count, is_active,
             modified_by, created_at, updated_at)
          SELECT id, name, COALESCE(type, 'individual'),
                 ${agentId ?? 'NULL'}, description,
                 COALESCE(${docCount ?? '0'}, 0),
                 ${isActive ? `COALESCE(${isActive}, 1)` : '1'},
                 ${modifiedBy ?? 'NULL'},
                 ${createdAt ? `COALESCE(${createdAt}, CURRENT_TIMESTAMP)` : 'CURRENT_TIMESTAMP'},
                 ${updatedAt ?? 'NULL'}
          FROM knowledge_bases;
        `);
      }
      db.exec(`
        DROP TABLE IF EXISTS mock_knowledge_bases;
        DROP TABLE IF EXISTS knowledge_bases;
        ALTER TABLE knowledge_bases_new RENAME TO knowledge_bases;
        CREATE INDEX IF NOT EXISTS idx_kb_agent_id ON knowledge_bases(agent_id);
      `);

      // ---------------------------------------------------------
      // agent_api_configs：去掉 mock_ 前缀
      // ---------------------------------------------------------
      db.exec(`
        CREATE TABLE IF NOT EXISTS agent_api_configs (
          id TEXT PRIMARY KEY,
          agent_id TEXT NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'REST',
          url TEXT NOT NULL,
          method TEXT NOT NULL DEFAULT 'GET',
          headers TEXT,
          query_params TEXT,
          body_template TEXT,
          auth_type TEXT,
          auth_config TEXT,
          description TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          timeout INTEGER NOT NULL DEFAULT 30000,
          retry_count INTEGER NOT NULL DEFAULT 0,
          rate_limit INTEGER NOT NULL DEFAULT 60,
          metadata TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT
        );
      `);
      if (tableExists('mock_agent_api_configs')) {
        db.exec(`
          INSERT OR IGNORE INTO agent_api_configs
            (id, agent_id, name, type, url, method, headers, query_params,
             body_template, auth_type, auth_config, description, is_active,
             timeout, retry_count, rate_limit, metadata, created_at, updated_at)
          SELECT id, agent_id, name, type, url, method, headers, query_params,
                 body_template, auth_type, auth_config, description, is_active,
                 timeout, retry_count, rate_limit, metadata, created_at, updated_at
          FROM mock_agent_api_configs;
        `);
      }
      db.exec(`
        DROP TABLE IF EXISTS mock_agent_api_configs;
        CREATE INDEX IF NOT EXISTS idx_api_configs_agent_id ON agent_api_configs(agent_id);
      `);
    },
  },
  {
    id: '0006_inventory_ledger',
    description: '库存流水与快照：仓库/流水/幂等/快照/对账 六张表',
    up: (db) => {
      db.exec(INVENTORY_SQL);
    },
  },
  {
    id: '0007_trade_closure',
    description: '交易闭环：订单/采购/履约/财务 四域单据 + 状态日志 + 统一幂等',
    up: (db) => {
      db.exec(TRADE_CLOSURE_SQL);
    },
  },
  {
    id: '0008_gray_release',
    description: '灰度上线：功能开关 / 租户阶段 / 影子双跑 / 指标快照 / 回滚事件 / 双写死信',
    up: (db) => {
      db.exec(GRAY_RELEASE_SQL);
    },
  },
  {
    id: '0009_gray_cutover',
    description: '灰度切线快照：进入写阶段前的存量基线，供回滚时界定「只回退增量」',
    up: (db) => {
      db.exec(GRAY_CUTOVER_SQL);
    },
  },
];

/**
 * 执行所有未应用的迁移。
 * - 记录表 _migrations(id, applied_at) 保证幂等。
 * - 每个迁移单独事务，失败即回滚并抛出，避免半成品 schema。
 */
export function runMigrations(database: Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id TEXT PRIMARY KEY,
      description TEXT,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const applied = new Set(
    (database.prepare('SELECT id FROM _migrations').all() as Array<{ id: string }>).map((r) => r.id)
  );

  const sorted = [...MIGRATIONS].sort((a, b) => a.id.localeCompare(b.id));

  for (const migration of sorted) {
    if (applied.has(migration.id)) continue;

    const apply = database.transaction(() => {
      migration.up(database);
      database
        .prepare('INSERT INTO _migrations (id, description) VALUES (?, ?)')
        .run(migration.id, migration.description);
    });

    try {
      apply();
      logger.info('迁移已应用', { id: migration.id, description: migration.description });
    } catch (error) {
      logger.error('迁移失败，已回滚', {
        id: migration.id,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}

/** 已应用迁移列表（供健康检查/审计） */
export function getAppliedMigrations(database: Database): Array<{ id: string; description: string; applied_at: string }> {
  try {
    return database
      .prepare('SELECT id, description, applied_at FROM _migrations ORDER BY id')
      .all() as Array<{ id: string; description: string; applied_at: string }>;
  } catch {
    return [];
  }
}
