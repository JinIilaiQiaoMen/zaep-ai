import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const accounts = pgTable(
  "accounts",
  {
    userId: varchar("user_id", { length: 255 }).notNull(),
    type: varchar("type", { length: 255 }).notNull(),
    provider: varchar("provider", { length: 255 }).notNull(),
    providerAccountId: varchar("provider_account_id", { length: 255 }).notNull(),
    refreshToken: text("refresh_token"),
    accessToken: text("access_token"),
    expiresAt: integer("expires_at"),
    tokenType: varchar("token_type", { length: 255 }),
    scope: text("scope"),
    idToken: text("id_token"),
    sessionState: varchar("session_state", { length: 255 }),
  },
  (table) => ({
    compoundKey: primaryKey({ columns: [table.provider, table.providerAccountId] }),
  })
);

export const sessions = pgTable("sessions", {
  sessionToken: varchar("session_token", { length: 255 }).primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: varchar("identifier", { length: 255 }).notNull(),
    token: varchar("token", { length: 255 }).notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (table) => ({
    compositePk: primaryKey({ columns: [table.identifier, table.token] }),
  })
);

export const workflowSubscriptions = pgTable(
  "workflow_subscriptions",
  {
    id: text("id").primaryKey(),
    workflowId: text("workflow_id").notNull(),
    eventType: text("event_type").notNull(),
    webhookUrl: text("webhook_url"),
    headers: jsonb("headers").$type<Record<string, string>>(),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    workflowIdIdx: index("wf_sub_workflow_id_idx").on(table.workflowId),
    eventTypeIdx: index("wf_sub_event_type_idx").on(table.eventType),
  })
);

export const autoSaves = pgTable("auto_saves", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  moduleKey: text("module_key").notNull(),
  data: jsonb("data").notNull(),
  dataHash: text("data_hash").notNull(),
  version: text("version").default("1.0"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  synced: boolean("synced").default(false),
});

export const diligenceReports = pgTable("diligence_reports", {
  id: text("id").primaryKey(),
  companyName: text("company_name").notNull(),
  country: text("country"),
  industry: text("industry"),
  riskLevel: text("risk_level").default("medium"),
  score: integer("score").default(0),
  summary: text("summary"),
  status: text("status").default("processing"),
  createdAt: timestamp("created_at", { withTimezone: true }),
  rawContent: text("raw_content"),
  details: jsonb("details"),
  basicInfo: jsonb("basic_info"),
  recommendation: text("recommendation"),
  riskWarning: text("risk_warning"),
  verifiedData: jsonb("verified_data"),
  dataSources: jsonb("data_sources"),
  verificationStatus: text("verification_status").default("none"),
});

export const seedStatus = pgTable("seed_status", {
  key: text("key").primaryKey(),
  value: text("value"),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const tradeCustomers = pgTable("trade_customers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  company: text("company").default(""),
  industry: text("industry").default(""),
  country: text("country").default(""),
  email: text("email").default(""),
  phone: text("phone").default(""),
  tier: text("tier").default("Standard"),
  totalOrders: integer("total_orders").default(0),
  totalAmount: numeric("total_amount", { precision: 20, scale: 6 }).default("0"),
  status: text("status").default("active"),
  lifecycleStage: text("lifecycle_stage").default("customer"),
  createdAt: timestamp("created_at", { withTimezone: true }),
  lastContact: timestamp("last_contact", { withTimezone: true }),
  tags: jsonb("tags").default([]),
});

export const tradeProducts = pgTable("trade_products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  sku: text("sku").default(""),
  category: text("category").default(""),
  price: numeric("price", { precision: 20, scale: 6 }).default("0"),
  cost: numeric("cost", { precision: 20, scale: 6 }).default("0"),
  stock: numeric("stock", { precision: 20, scale: 6 }).default("0"),
  status: text("status").default("active"),
  description: text("description").default(""),
  images: jsonb("images").default([]),
  createdAt: timestamp("created_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const tradeOrders = pgTable("trade_orders", {
  id: text("id").primaryKey(),
  orderNumber: text("order_number").notNull(),
  customerId: text("customer_id").default(""),
  customerName: text("customer_name").default(""),
  items: jsonb("items").default([]),
  totalAmount: numeric("total_amount", { precision: 20, scale: 6 }).default("0"),
  status: text("status").default("pending"),
  paymentStatus: text("payment_status").default("unpaid"),
  shippingAddress: text("shipping_address").default(""),
  notes: text("notes").default(""),
  createdAt: timestamp("created_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const tradeSuppliers = pgTable("trade_suppliers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  contactPerson: text("contact_person").default(""),
  email: text("email").default(""),
  phone: text("phone").default(""),
  address: text("address").default(""),
  country: text("country").default(""),
  status: text("status").default("active"),
  rating: numeric("rating", { precision: 20, scale: 6 }).default("0"),
  products: jsonb("products").default([]),
  notes: text("notes").default(""),
  createdAt: timestamp("created_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const inventoryWarehouses = pgTable(
  "inventory_warehouses",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    type: text("type").notNull().default("domestic"),
    country: text("country").default(""),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    codeIdx: uniqueIndex("uniq_inv_warehouse_code").on(table.code),
  })
);

export const inventoryLedger = pgTable(
  "inventory_ledger",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id"),
    sku: text("sku").notNull(),
    productId: text("product_id"),
    warehouseId: text("warehouse_id").notNull(),
    movementType: text("movement_type").notNull(),
    bucket: text("bucket").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 6 }).notNull(),
    unitCost: numeric("unit_cost", { precision: 20, scale: 6 }).default("0"),
    totalCost: numeric("total_cost", { precision: 20, scale: 6 }).default("0"),
    batchNo: text("batch_no"),
    refType: text("ref_type"),
    refId: text("ref_id"),
    operator: text("operator"),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    skuWarehouseIdx: index("idx_inv_ledger_sku_wh").on(table.sku, table.warehouseId),
    bucketIdx: index("idx_inv_ledger_bucket").on(table.sku, table.warehouseId, table.bucket),
    groupIdx: index("idx_inv_ledger_group").on(table.groupId),
    occurredIdx: index("idx_inv_ledger_occurred").on(table.occurredAt),
    refIdx: index("idx_inv_ledger_ref").on(table.refType, table.refId),
  })
);

export const inventoryIdempotency = pgTable("inventory_idempotency", {
  key: text("key").primaryKey(),
  movementType: text("movement_type").notNull(),
  sku: text("sku").notNull(),
  warehouseId: text("warehouse_id").notNull(),
  entryCount: integer("entry_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const inventorySnapshots = pgTable(
  "inventory_snapshots",
  {
    id: text("id").primaryKey(),
    sku: text("sku").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    onHand: numeric("on_hand", { precision: 20, scale: 6 }).notNull().default("0"),
    reserved: numeric("reserved", { precision: 20, scale: 6 }).notNull().default("0"),
    available: numeric("available", { precision: 20, scale: 6 }).notNull().default("0"),
    inTransit: numeric("in_transit", { precision: 20, scale: 6 }).notNull().default("0"),
    ledgerMaxSeq: integer("ledger_max_seq").notNull().default(0),
    takenAt: timestamp("taken_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    skuWarehouseIdx: index("idx_inv_snapshot_sku_wh").on(
      table.sku,
      table.warehouseId,
      table.takenAt
    ),
  })
);

export const inventoryReconciliationRuns = pgTable("inventory_reconciliation_runs", {
  id: text("id").primaryKey(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: text("status").notNull().default("running"),
  itemCount: integer("item_count").notNull().default(0),
  mismatchCount: integer("mismatch_count").notNull().default(0),
  checkedAgainst: text("checked_against").notNull().default("both"),
  note: text("note"),
});

export const inventoryReconciliationItems = pgTable(
  "inventory_reconciliation_items",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").notNull(),
    sku: text("sku").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    source: text("source").notNull(),
    expected: numeric("expected", { precision: 20, scale: 6 }).notNull().default("0"),
    actual: numeric("actual", { precision: 20, scale: 6 }).notNull().default("0"),
    diff: numeric("diff", { precision: 20, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("ok"),
    detail: text("detail"),
  },
  (table) => ({
    runIdx: index("idx_inv_recon_item_run").on(table.runId),
  })
);

export const salesOrders = pgTable(
  "sales_orders",
  {
    id: text("id").primaryKey(),
    orderNumber: text("order_number").notNull(),
    channel: text("channel").notNull().default("internal"),
    shopId: text("shop_id").default(""),
    channelOrderNo: text("channel_order_no").default(""),
    customerId: text("customer_id").default(""),
    customerName: text("customer_name").default(""),
    currency: text("currency").notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 }).notNull().default("1"),
    totalAmount: numeric("total_amount", { precision: 20, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("pending_review"),
    paymentStatus: text("payment_status").notNull().default("unpaid"),
    warehouseId: text("warehouse_id"),
    shippingAddress: text("shipping_address").default(""),
    notes: text("notes").default(""),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    orderNumberIdx: uniqueIndex("uniq_sales_order_number").on(table.orderNumber),
    channelOrderIdx: uniqueIndex("uniq_sales_channel_order")
      .on(table.channel, table.shopId, table.channelOrderNo)
      .where(sql`${table.channelOrderNo} != ''`),
    statusIdx: index("idx_sales_order_status").on(table.status),
    createdIdx: index("idx_sales_order_created").on(table.createdAt),
  })
);

export const salesOrderLines = pgTable(
  "sales_order_lines",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull(),
    sku: text("sku").notNull(),
    productId: text("product_id"),
    productName: text("product_name").default(""),
    quantity: numeric("quantity", { precision: 20, scale: 6 }).notNull().default("0"),
    unitPrice: numeric("unit_price", { precision: 20, scale: 6 }).notNull().default("0"),
    amount: numeric("amount", { precision: 20, scale: 6 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    orderIdx: index("idx_sales_line_order").on(table.orderId),
    skuIdx: index("idx_sales_line_sku").on(table.sku),
  })
);

export const salesOrderStatusLog = pgTable(
  "sales_order_status_log",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    operator: text("operator"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => ({
    orderIdx: index("idx_sales_status_order").on(table.orderId, table.createdAt),
  })
);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: text("id").primaryKey(),
    orderNumber: text("order_number").notNull(),
    supplierId: text("supplier_id").default(""),
    supplierName: text("supplier_name").default(""),
    currency: text("currency").notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 }).notNull().default("1"),
    totalAmount: numeric("total_amount", { precision: 20, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("draft"),
    expectedAt: timestamp("expected_at", { withTimezone: true }),
    warehouseId: text("warehouse_id"),
    notes: text("notes").default(""),
    createdBy: text("created_by"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    orderNumberIdx: uniqueIndex("uniq_purchase_order_number").on(table.orderNumber),
    statusIdx: index("idx_purchase_order_status").on(table.status),
  })
);

export const purchaseOrderLines = pgTable(
  "purchase_order_lines",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull(),
    sku: text("sku").notNull(),
    productId: text("product_id"),
    productName: text("product_name").default(""),
    quantity: numeric("quantity", { precision: 20, scale: 6 }).notNull().default("0"),
    receivedQuantity: numeric("received_quantity", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    unitPrice: numeric("unit_price", { precision: 20, scale: 6 }).notNull().default("0"),
    amount: numeric("amount", { precision: 20, scale: 6 }).notNull().default("0"),
    freight: numeric("freight", { precision: 20, scale: 6 }).notNull().default("0"),
    tariff: numeric("tariff", { precision: 20, scale: 6 }).notNull().default("0"),
    weight: numeric("weight", { precision: 20, scale: 6 }).notNull().default("0"),
    volume: numeric("volume", { precision: 20, scale: 6 }).notNull().default("0"),
    batchNo: text("batch_no"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    orderIdx: index("idx_purchase_line_order").on(table.orderId),
    skuIdx: index("idx_purchase_line_sku").on(table.sku),
  })
);

export const purchaseReceipts = pgTable(
  "purchase_receipts",
  {
    id: text("id").primaryKey(),
    receiptNumber: text("receipt_number").notNull(),
    purchaseOrderId: text("purchase_order_id").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    operator: text("operator"),
    note: text("note"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    receiptNumberIdx: uniqueIndex("uniq_purchase_receipt_number").on(table.receiptNumber),
    orderIdx: index("idx_purchase_receipt_order").on(table.purchaseOrderId),
  })
);

export const purchaseReceiptLines = pgTable(
  "purchase_receipt_lines",
  {
    id: text("id").primaryKey(),
    receiptId: text("receipt_id").notNull(),
    purchaseOrderId: text("purchase_order_id").notNull(),
    lineId: text("line_id"),
    sku: text("sku").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 6 }).notNull().default("0"),
    unitPrice: numeric("unit_price", { precision: 20, scale: 6 }).notNull().default("0"),
    batchNo: text("batch_no"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    receiptIdx: index("idx_purchase_receipt_line_receipt").on(table.receiptId),
  })
);

export const purchaseOrderStatusLog = pgTable(
  "purchase_order_status_log",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    operator: text("operator"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => ({
    orderIdx: index("idx_purchase_status_order").on(table.orderId, table.createdAt),
  })
);

export const shipments = pgTable(
  "shipments",
  {
    id: text("id").primaryKey(),
    shipmentNumber: text("shipment_number").notNull(),
    orderId: text("order_id").notNull(),
    orderNumber: text("order_number").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    carrier: text("carrier").default(""),
    trackingNo: text("tracking_no").default(""),
    status: text("status").notNull().default("pending"),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    notes: text("notes").default(""),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    shipmentNumberIdx: uniqueIndex("uniq_shipment_number").on(table.shipmentNumber),
    orderIdx: index("idx_shipment_order").on(table.orderId),
    statusIdx: index("idx_shipment_status").on(table.status),
  })
);

export const shipmentLines = pgTable(
  "shipment_lines",
  {
    id: text("id").primaryKey(),
    shipmentId: text("shipment_id").notNull(),
    orderLineId: text("order_line_id"),
    sku: text("sku").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 6 }).notNull().default("0"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    shipmentIdx: index("idx_shipment_line_shipment").on(table.shipmentId),
  })
);

export const trackingEvents = pgTable(
  "tracking_events",
  {
    id: text("id").primaryKey(),
    shipmentId: text("shipment_id").notNull(),
    trackingNo: text("tracking_no").default(""),
    status: text("status").notNull(),
    description: text("description").default(""),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    shipmentIdx: index("idx_tracking_shipment").on(table.shipmentId, table.occurredAt),
  })
);

export const financeDocuments = pgTable(
  "finance_documents",
  {
    id: text("id").primaryKey(),
    docNumber: text("doc_number").notNull(),
    type: text("type").notNull(),
    refType: text("ref_type").default(""),
    refId: text("ref_id").default(""),
    sku: text("sku"),
    currency: text("currency").notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 }).notNull().default("1"),
    amount: numeric("amount", { precision: 20, scale: 6 }).notNull().default("0"),
    baseAmount: numeric("base_amount", { precision: 20, scale: 6 }).notNull().default("0"),
    status: text("status").notNull().default("open"),
    note: text("note"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    docNumberIdx: uniqueIndex("uniq_finance_doc_number").on(table.docNumber),
    refIdx: index("idx_finance_doc_ref").on(table.refType, table.refId),
    typeIdx: index("idx_finance_doc_type").on(table.type, table.status),
  })
);

export const costAllocations = pgTable(
  "cost_allocations",
  {
    id: text("id").primaryKey(),
    batchId: text("batch_id").notNull(),
    refType: text("ref_type").default(""),
    refId: text("ref_id").default(""),
    sku: text("sku").notNull(),
    basis: text("basis").notNull(),
    basisValue: numeric("basis_value", { precision: 20, scale: 6 }).notNull().default("0"),
    ratio: numeric("ratio", { precision: 20, scale: 6 }).notNull().default("0"),
    allocated: numeric("allocated", { precision: 20, scale: 6 }).notNull().default("0"),
    currency: text("currency").notNull().default("CNY"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    batchIdx: index("idx_cost_alloc_batch").on(table.batchId),
    refIdx: index("idx_cost_alloc_ref").on(table.refType, table.refId),
  })
);

export const settlements = pgTable(
  "settlements",
  {
    id: text("id").primaryKey(),
    settlementNumber: text("settlement_number").notNull(),
    channel: text("channel").notNull().default("internal"),
    shopId: text("shop_id").default(""),
    period: text("period").default(""),
    currency: text("currency").notNull().default("CNY"),
    exchangeRate: numeric("exchange_rate", { precision: 20, scale: 6 }).notNull().default("1"),
    totalAmount: numeric("total_amount", { precision: 20, scale: 6 }).notNull().default("0"),
    settledAt: timestamp("settled_at", { withTimezone: true }).notNull(),
    status: text("status").notNull().default("open"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    settlementNumberIdx: uniqueIndex("uniq_settlement_number").on(table.settlementNumber),
  })
);

export const settlementAllocations = pgTable(
  "settlement_allocations",
  {
    id: text("id").primaryKey(),
    settlementId: text("settlement_id").notNull(),
    orderNumber: text("order_number").notNull(),
    allocatedAmount: numeric("allocated_amount", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    diff: numeric("diff", { precision: 20, scale: 6 }).notNull().default("0"),
    diffType: text("diff_type"),
    status: text("status").notNull().default("open"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    settlementIdx: index("idx_settle_alloc_settlement").on(table.settlementId),
    orderIdx: index("idx_settle_alloc_order").on(table.orderNumber),
  })
);

export const profitSnapshots = pgTable(
  "profit_snapshots",
  {
    id: text("id").primaryKey(),
    period: text("period").notNull(),
    sku: text("sku").notNull(),
    currency: text("currency").notNull().default("CNY"),
    revenue: numeric("revenue", { precision: 20, scale: 6 }).notNull().default("0"),
    productCost: numeric("product_cost", { precision: 20, scale: 6 }).notNull().default("0"),
    firstLegFreight: numeric("first_leg_freight", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    grossProfit: numeric("gross_profit", { precision: 20, scale: 6 }).notNull().default("0"),
    platformFee: numeric("platform_fee", { precision: 20, scale: 6 }).notNull().default("0"),
    adSpend: numeric("ad_spend", { precision: 20, scale: 6 }).notNull().default("0"),
    storageFee: numeric("storage_fee", { precision: 20, scale: 6 }).notNull().default("0"),
    refund: numeric("refund", { precision: 20, scale: 6 }).notNull().default("0"),
    netProfit: numeric("net_profit", { precision: 20, scale: 6 }).notNull().default("0"),
    takenAt: timestamp("taken_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    periodSkuIdx: uniqueIndex("uniq_profit_period_sku").on(table.period, table.sku),
    takenIdx: index("idx_profit_taken").on(table.takenAt),
  })
);

export const tradeIdempotency = pgTable(
  "trade_idempotency",
  {
    key: text("key").primaryKey(),
    scope: text("scope").notNull(),
    refType: text("ref_type").default(""),
    refId: text("ref_id").default(""),
    status: text("status").notNull().default("pending"),
    result: jsonb("result"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    scopeIdx: index("idx_trade_idem_scope").on(table.scope, table.status),
  })
);

export const grayFlags = pgTable("gray_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  percent: integer("percent"),
  tenantAllowlist: jsonb("tenant_allowlist").default([]),
  tenantBlocklist: jsonb("tenant_blocklist").default([]),
  shopAllowlist: jsonb("shop_allowlist").default([]),
  warehouseAllowlist: jsonb("warehouse_allowlist").default([]),
  updatedBy: text("updated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }),
});

export const grayTenantStages = pgTable(
  "gray_tenant_stages",
  {
    tenantId: text("tenant_id").primaryKey(),
    stage: text("stage").notNull().default("S0"),
    percent: integer("percent"),
    reason: text("reason").default(""),
    updatedBy: text("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => ({
    stageIdx: index("idx_gray_stage_stage").on(table.stage),
  })
);

export const grayShadowRuns = pgTable(
  "gray_shadow_runs",
  {
    id: text("id").primaryKey(),
    dimension: text("dimension").notNull(),
    primaryCount: integer("primary_count").notNull().default(0),
    shadowCount: integer("shadow_count").notNull().default(0),
    matchedCount: integer("matched_count").notNull().default(0),
    diffCount: integer("diff_count").notNull().default(0),
    diffRate: numeric("diff_rate", { precision: 20, scale: 6 }).notNull().default("0"),
    note: text("note"),
    comparedAt: timestamp("compared_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    dimensionIdx: index("idx_gray_shadow_dim").on(table.dimension, table.comparedAt),
  })
);

export const grayShadowDiffs = pgTable(
  "gray_shadow_diffs",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").notNull(),
    dimension: text("dimension").notNull(),
    bizKey: text("biz_key").notNull(),
    type: text("type").notNull(),
    primaryQuantity: numeric("primary_quantity", { precision: 20, scale: 6 }),
    shadowQuantity: numeric("shadow_quantity", { precision: 20, scale: 6 }),
    quantityDiff: numeric("quantity_diff", { precision: 20, scale: 6 }).notNull().default("0"),
    primaryAmount: numeric("primary_amount", { precision: 20, scale: 6 }),
    shadowAmount: numeric("shadow_amount", { precision: 20, scale: 6 }),
    amountDiff: numeric("amount_diff", { precision: 20, scale: 6 }).notNull().default("0"),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    runIdx: index("idx_gray_shadow_diff_run").on(table.runId),
    typeIdx: index("idx_gray_shadow_diff_type").on(table.type),
  })
);

export const grayMetricSnapshots = pgTable(
  "gray_metric_snapshots",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").default(""),
    stage: text("stage").notNull().default("S0"),
    orderSuccessRate: numeric("order_success_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    inventoryDiffRate: numeric("inventory_diff_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    financeDiffRate: numeric("finance_diff_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    duplicateDocuments: integer("duplicate_documents").notNull().default(0),
    interfaceErrorRate: numeric("interface_error_rate", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    manualRate: numeric("manual_rate", { precision: 20, scale: 6 }).notNull().default("0"),
    backfillDocuments: integer("backfill_documents").notNull().default(0),
    verdict: text("verdict").notNull().default("pass"),
    breaches: jsonb("breaches").default([]),
    windowStart: timestamp("window_start", { withTimezone: true }),
    windowEnd: timestamp("window_end", { withTimezone: true }),
    takenAt: timestamp("taken_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    takenIdx: index("idx_gray_metric_taken").on(table.takenAt),
    tenantIdx: index("idx_gray_metric_tenant").on(table.tenantId, table.takenAt),
  })
);

export const grayRollbackEvents = pgTable(
  "gray_rollback_events",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").default(""),
    fromStage: text("from_stage").notNull(),
    toStage: text("to_stage").notNull(),
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    metricSnapshotId: text("metric_snapshot_id"),
    operator: text("operator"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    tenantIdx: index("idx_gray_rollback_tenant").on(table.tenantId, table.createdAt),
  })
);

export const grayDeadLetters = pgTable(
  "gray_dead_letters",
  {
    id: text("id").primaryKey(),
    idempotencyKey: text("idempotency_key").notNull(),
    dimension: text("dimension").notNull(),
    payload: jsonb("payload").notNull(),
    error: text("error").notNull(),
    attempts: integer("attempts").notNull().default(1),
    status: text("status").notNull().default("pending"),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    idempotencyKeyIdx: uniqueIndex("uniq_gray_dl_key").on(table.idempotencyKey),
    statusIdx: index("idx_gray_dl_status").on(table.status, table.createdAt),
  })
);

export const grayCutovers = pgTable(
  "gray_cutovers",
  {
    id: text("id").primaryKey(),
    tenantId: text("tenant_id").notNull(),
    stage: text("stage").notNull(),
    inventorySnapshotAt: timestamp("inventory_snapshot_at", { withTimezone: true }),
    inventoryItemCount: integer("inventory_item_count").notNull().default(0),
    ledgerMaxSeq: integer("ledger_max_seq").notNull().default(0),
    note: text("note").default(""),
    operator: text("operator"),
    createdAt: timestamp("created_at", { withTimezone: true }),
  },
  (table) => ({
    tenantIdx: index("idx_gray_cutover_tenant").on(table.tenantId, table.createdAt),
  })
);

export const appStateRecords = pgTable(
  "app_state_records",
  {
    collection: text("collection").notNull(),
    recordId: text("record_id").notNull(),
    payload: jsonb("payload").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    collectionRecordPk: primaryKey({ columns: [table.collection, table.recordId] }),
  })
);

export const storageObjects = pgTable(
  "storage_objects",
  {
    id: text("id").primaryKey(),
    bucket: text("bucket").notNull(),
    key: text("key").notNull(),
    originalName: text("original_name"),
    contentType: text("content_type"),
    size: integer("size"),
    sha256: varchar("sha256", { length: 64 }),
    status: text("status").notNull().default("pending"),
    businessRef: text("business_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    bucketKeyIdx: uniqueIndex("uniq_storage_object_bucket_key").on(table.bucket, table.key),
    businessRefIdx: index("idx_storage_object_business_ref").on(table.businessRef),
  })
);

export const ragVectors = pgTable(
  "rag_vectors",
  {
    collection: text("collection").notNull(),
    id: text("id").notNull(),
    vector: bytea("vector").notNull(),
    content: text("content").notNull(),
    documentId: text("document_id"),
    documentName: text("document_name"),
    chunkIndex: integer("chunk_index"),
    startPosition: integer("start_position"),
    endPosition: integer("end_position"),
    tokenCount: integer("token_count"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    collectionIdPk: primaryKey({ columns: [table.collection, table.id] }),
    documentIdx: index("idx_rag_vectors_document").on(table.collection, table.documentId),
  })
);

export const ragKeywordIndex = pgTable(
  "rag_keyword_index",
  {
    collection: text("collection").notNull(),
    keyword: text("keyword").notNull(),
    vectorId: text("vector_id").notNull(),
    frequency: integer("frequency").default(1),
  },
  (table) => ({
    collectionKeywordVectorPk: primaryKey({
      columns: [table.collection, table.keyword, table.vectorId],
    }),
    keywordIdx: index("idx_rag_keyword_collection_keyword").on(table.collection, table.keyword),
  })
);


/** MCP 写工具人工审批单（安全状态，禁止写入 app_state_records 白名单） */
export const mcpApprovals = pgTable(
  "mcp_approvals",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    server: varchar("server", { length: 128 }).notNull(),
    tool: varchar("tool", { length: 128 }).notNull(),
    namespacedTool: varchar("namespaced_tool", { length: 256 }).notNull(),
    args: jsonb("args").notNull().default({}),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    policy: jsonb("policy").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    requestedBy: varchar("requested_by", { length: 128 }),
    organizationId: varchar("organization_id", { length: 36 }),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBy: varchar("decided_by", { length: 128 }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    executedAt: timestamp("executed_at", { withTimezone: true }),
    result: jsonb("result"),
    error: text("error"),
  },
  (table) => ({
    statusIdx: index("mcp_approvals_status_idx").on(table.status),
    requestedAtIdx: index("mcp_approvals_requested_at_idx").on(table.requestedAt),
    serverIdx: index("mcp_approvals_server_idx").on(table.server),
    orgIdIdx: index("mcp_approvals_org_id_idx").on(table.organizationId),
    idempotencyKeyIdx: index("mcp_approvals_idem_key_idx").on(table.idempotencyKey),
  })
);

/** MCP 写工具幂等去重表：key 唯一约束保证并发只生效一次 */
export const mcpIdempotency = pgTable(
  "mcp_idempotency",
  {
    key: varchar("key", { length: 128 }).primaryKey(),
    id: varchar("id", { length: 64 }).notNull(),
    server: varchar("server", { length: 128 }).notNull(),
    tool: varchar("tool", { length: 128 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    result: jsonb("result"),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    idIdx: uniqueIndex("mcp_idempotency_id_idx").on(table.id),
    statusIdx: index("mcp_idempotency_status_idx").on(table.status),
    serverToolIdx: index("mcp_idempotency_server_idx").on(table.server, table.tool),
  })
);

/** publish 平台授权凭证（access_token/refresh_token/platform_data.cookies AES 加密落库） */
export const publishAuthorizations = pgTable(
  "publish_authorizations",
  {
    id: text("id").primaryKey(),
    platform: text("platform").notNull(),
    platformName: text("platform_name"),
    accountName: text("account_name"),
    accountId: text("account_id"),
    avatar: text("avatar"),
    authMethod: text("auth_method"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
    errorMessage: text("error_message"),
    platformData: jsonb("platform_data"),
    status: text("status"),
    publishCount: integer("publish_count").notNull().default(0),
    successCount: integer("success_count").notNull().default(0),
    failCount: integer("fail_count").notNull().default(0),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    platformIdx: index("publish_authorizations_platform_idx").on(table.platform),
    statusIdx: index("publish_authorizations_status_idx").on(table.status),
  })
);

/** publish RPA 发布任务 */
export const publishTasks = pgTable(
  "publish_tasks",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id"),
    platform: text("platform").notNull(),
    status: text("status").notNull(),
    authorizationId: text("authorization_id"),
    content: jsonb("content"),
    result: jsonb("result"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => ({
    statusIdx: index("publish_tasks_status_idx").on(table.status),
    contentIdx: index("publish_tasks_content_idx").on(table.contentId),
  })
);

/** publish 内容发布队列 */
export const publishContentQueue = pgTable(
  "publish_content_queue",
  {
    id: text("id").primaryKey(),
    configId: text("config_id"),
    title: text("title"),
    content: text("content"),
    tags: jsonb("tags"),
    style: text("style"),
    length: text("length"),
    channels: jsonb("channels"),
    dataSourceType: text("data_source_type"),
    dataSourceId: text("data_source_id"),
    status: text("status"),
    qualityScore: integer("quality_score"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    statusIdx: index("publish_content_queue_status_idx").on(table.status),
  })
);

/** publish 内容 Agent 配置 */
export const publishAgentConfig = pgTable("publish_agent_config", {
  id: text("id").primaryKey(),
  name: text("name"),
  dailyLimit: integer("daily_limit"),
  contentStyle: text("content_style"),
  contentLength: text("content_length"),
  generalization: text("generalization"),
  targetAudience: jsonb("target_audience"),
  keywords: jsonb("keywords"),
  publishWindows: jsonb("publish_windows"),
  channels: jsonb("channels"),
  reviewMode: text("review_mode"),
  isActive: boolean("is_active").default(false),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

