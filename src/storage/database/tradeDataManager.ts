/**
 * 外贸业务数据服务 - 基于 SQLite 持久化存储
 *
 * 修复：原来使用内存 mock 数据，服务器重启后所有修改丢失
 * 现已切换到 SQLite 数据库，数据写入 data/zaep.db 文件永久保存
 * 仅在数据库表为空时 seed 初始数据，保证首次启动有演示数据
 */

import { getDb } from "@/lib/coze-compat";
import { createLogger } from "@/lib/logger";

const logger = createLogger("TradeDataManager");

// ==========================================
// 类型定义（保持与原有 API 完全兼容）
// ==========================================

export interface TradeCustomer {
  id: string;
  name: string;
  company: string;
  industry: string;
  country: string;
  email: string;
  phone: string;
  totalOrders: number;
  totalAmount: number;
  tier: "VIP" | "Premium" | "Standard";
  status: "active" | "inactive";
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

export interface TradeProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  description: string;
  status: "active" | "draft" | "archived";
  createdAt: string;
}

export interface TradeOrder {
  id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    price: number;
    subtotal: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  status: "draft" | "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "returned";
  paymentStatus: "unpaid" | "partial" | "paid" | "refunded";
  shippingAddress: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  expectedDelivery?: string;
}

export interface TradeSupplier {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  status: "active" | "inactive" | "pending";
  rating: number;
  products: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** 供应商分类（展示用，DB 未持久化，默认"其他"） */
  category?: string;
  /** 平均交货周期（天） */
  avgLeadTime?: number;
  /** 履约/准时率（%） */
  fulfillmentRate?: number;
}

export interface SalesData {
  month: string;
  revenue: number;
  orders: number;
  customers: number;
  avgOrderValue: number;
}

export interface ProductSales {
  name: string;
  revenue: number;
  quantity: number;
  percentage: number;
}

export interface RegionData {
  name: string;
  revenue: number;
  orders: number;
  percentage: number;
  color: string;
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  activeCustomers: number;
  growthRate: number;
  revenueChange: number;
  ordersChange: number;
  customersChange: number;
}

export interface BusinessInsight {
  id: string;
  type: "trend" | "anomaly" | "opportunity" | "risk";
  category: "sales" | "inventory" | "customer" | "operation";
  title: string;
  description: string;
  impact: "high" | "medium" | "low";
  relatedData: any;
  createdAt: string;
}

export interface AIRecommendation {
  id: string;
  type: "inventory" | "marketing" | "pricing" | "customer_retention" | "expansion";
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
  actionItems: string[];
  expectedImpact: string;
  createdAt: string;
}

export interface BusinessPlan {
  timeframe: "quarterly" | "yearly";
  generatedAt: string;
  executiveSummary: string;
  keyObjectives: string[];
  actionPlan: AIRecommendation[];
  riskAnalysis: Array<{
    risk: string;
    likelihood: string;
    mitigation: string;
  }>;
  resourceRequirements: {
    budget: string;
    personnel: string;
    technology: string;
  };
  expectedOutcomes: {
    revenue: string;
    profit: string;
    marketShare: string;
    customerSatisfaction: string;
  };
}

// ==========================================
// 辅助函数
// ==========================================

const generateId = () => `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

/** 安全解析 JSON 字段 */
function safeParseJSON<T>(jsonStr: string | null | undefined, fallback: T): T {
  if (!jsonStr) return fallback;
  try {
    return JSON.parse(jsonStr);
  } catch {
    return fallback;
  }
}

// ==========================================
// Seed 数据（仅在数据库表为空时写入）
// ==========================================

const SEED_CUSTOMERS: TradeCustomer[] = [
  {
    id: "cust_001",
    name: "张伟",
    company: "上海创新科技有限公司",
    industry: "电子科技",
    country: "中国",
    email: "zhangwei@example.com",
    phone: "+86 138 0000 0001",
    totalOrders: 45,
    totalAmount: 1245000,
    tier: "VIP",
    status: "active",
    createdAt: "2024-01-15",
    lastContact: "2024-12-10",
    tags: ["高价值客户", "长期合作", "电子行业"],
  },
  {
    id: "cust_002",
    name: "John Smith",
    company: "Tech Solutions Inc.",
    industry: "Software",
    country: "美国",
    email: "john.smith@example.com",
    phone: "+1 555 123 4567",
    totalOrders: 32,
    totalAmount: 892000,
    tier: "Premium",
    status: "active",
    createdAt: "2024-02-20",
    lastContact: "2024-12-08",
    tags: ["北美客户", "技术公司", "增长潜力"],
  },
  {
    id: "cust_003",
    name: "田中太郎",
    company: "東京商事株式会社",
    industry: "贸易",
    country: "日本",
    email: "tanaka@example.jp",
    phone: "+81 3 1234 5678",
    totalOrders: 25,
    totalAmount: 678000,
    tier: "Premium",
    status: "active",
    createdAt: "2024-03-10",
    lastContact: "2024-12-05",
    tags: ["日本市场", "贸易公司"],
  },
  {
    id: "cust_004",
    name: "李明",
    company: "深圳科技集团",
    industry: "制造业",
    country: "中国",
    email: "liming@example.com",
    phone: "+86 139 0000 0002",
    totalOrders: 58,
    totalAmount: 1568000,
    tier: "VIP",
    status: "active",
    createdAt: "2024-01-05",
    lastContact: "2024-12-12",
    tags: ["VIP客户", "制造业", "高频率订单"],
  },
];

const SEED_PRODUCTS: TradeProduct[] = [
  {
    id: "prod_001",
    name: "智能无线耳机 Pro",
    sku: "AUDIO-001",
    category: "音频设备",
    price: 1299,
    cost: 580,
    stock: 2450,
    description: "高端无线降噪耳机，支持主动降噪和空间音频",
    status: "active",
    createdAt: "2024-01-10",
  },
  {
    id: "prod_002",
    name: "便携充电宝 20000mAh",
    sku: "POWER-002",
    category: "移动电源",
    price: 199,
    cost: 85,
    stock: 8500,
    description: "大容量移动电源，支持双向快充",
    status: "active",
    createdAt: "2024-01-15",
  },
  {
    id: "prod_003",
    name: "智能家居套装",
    sku: "SMART-003",
    category: "智能家居",
    price: 899,
    cost: 420,
    stock: 1200,
    description: "完整智能家居解决方案，支持语音控制",
    status: "active",
    createdAt: "2024-02-01",
  },
  {
    id: "prod_004",
    name: "防水运动手表",
    sku: "WATCH-004",
    category: "可穿戴设备",
    price: 699,
    cost: 310,
    stock: 3200,
    description: "专业运动手表，支持50米防水和心率监测",
    status: "active",
    createdAt: "2024-02-10",
  },
];

const SEED_SUPPLIERS: TradeSupplier[] = [
  {
    id: "supp_001",
    name: "深圳电子制造有限公司",
    contactPerson: "王经理",
    email: "sales@sz-electronics.com",
    phone: "+86 755 1234 5678",
    address: "深圳市宝安区西乡街道",
    country: "中国",
    status: "active",
    rating: 4.5,
    products: ["智能无线耳机 Pro", "便携充电宝 20000mAh"],
    notes: "主要电子产品供应商，质量稳定",
    createdAt: "2023-10-15",
    updatedAt: "2024-02-28",
    category: "电子产品",
    avgLeadTime: 7,
    fulfillmentRate: 98,
  },
  {
    id: "supp_002",
    name: "广东智能设备厂",
    contactPerson: "李总",
    email: "contact@gd-smart.com",
    phone: "+86 20 8765 4321",
    address: "广州市天河区珠江新城",
    country: "中国",
    status: "active",
    rating: 4.8,
    products: ["智能家居套装", "防水运动手表"],
    notes: "高端智能设备供应商，交货准时",
    createdAt: "2023-11-20",
    updatedAt: "2024-03-05",
    category: "智能设备",
    avgLeadTime: 5,
    fulfillmentRate: 99,
  },
  {
    id: "supp_003",
    name: "香港环球贸易公司",
    contactPerson: "陈小姐",
    email: "info@hk-global.com",
    phone: "+852 1234 5678",
    address: "香港中环",
    country: "中国",
    status: "pending",
    rating: 0,
    products: [],
    notes: "新供应商，正在评估中",
    createdAt: "2024-02-10",
    updatedAt: "2024-02-10",
    category: "贸易",
    avgLeadTime: 10,
    fulfillmentRate: 90,
  },
];

// ==========================================
// 数据库 Seeder（仅在表为空时执行）
// ==========================================

let seedPromise: Promise<void> | null = null;
let seedCompleted = false;

const SEED_STATUS_KEY = "trade_data_seed_completed";

async function isSeedCompleted(db: any): Promise<boolean> {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS seed_status (
        key TEXT PRIMARY KEY,
        value TEXT,
        updatedAt TEXT
      )
    `);
    const row = db.prepare("SELECT value FROM seed_status WHERE key = ?").get(SEED_STATUS_KEY);
    return row?.value === "true";
  } catch {
    return false;
  }
}

async function markSeedCompleted(db: any): Promise<void> {
  try {
    db.prepare(`
      INSERT OR REPLACE INTO seed_status (key, value, updatedAt)
      VALUES (?, ?, ?)
    `).run(SEED_STATUS_KEY, "true", new Date().toISOString());
  } catch (error) {
    logger.warn("标记 seed 完成状态失败:", error);
  }
}

async function ensureSeedData(): Promise<void> {
  if (seedCompleted && seedPromise) return seedPromise;

  if (seedPromise) {
    try {
      await seedPromise;
      if (seedCompleted) return;
    } catch {
      // seed 失败，重置后重试
    }
  }

  seedPromise = (async () => {
    try {
      const db = await getDb(null);

      // 检查持久化的 seed 状态
      const alreadyCompleted = await isSeedCompleted(db);
      if (alreadyCompleted) {
        seedCompleted = true;
        return;
      }

      // 确保所有表存在（幂等操作）
      db.exec("CREATE TABLE IF NOT EXISTS trade_suppliers (id TEXT PRIMARY KEY, name TEXT, contactPerson TEXT, email TEXT, phone TEXT, address TEXT, country TEXT, status TEXT DEFAULT 'active', rating REAL DEFAULT 0, products TEXT DEFAULT '[]', notes TEXT DEFAULT '', createdAt TEXT, updatedAt TEXT)");

      // 检查是否已有数据
      const count = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers").get() as { cnt: number };
      if (count.cnt > 0) {
        // 即使客户数据已存在，也需要确保供应商表有种子数据
        const suppCount = db.prepare("SELECT COUNT(*) as cnt FROM trade_suppliers").get() as { cnt: number };
        if (suppCount.cnt === 0) {
          logger.info("供应商表为空，补充 seed...");
          const insertSupplier = db.prepare(`
            INSERT INTO trade_suppliers (id, name, contactPerson, email, phone, address, country, status, rating, products, notes, createdAt, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const s of SEED_SUPPLIERS) {
            insertSupplier.run(
              s.id, s.name, s.contactPerson, s.email, s.phone, s.address,
              s.country, s.status, s.rating, JSON.stringify(s.products), s.notes,
              s.createdAt, s.updatedAt
            );
          }
        }
        logger.info("贸易数据已存在，跳过 seed");
        seedCompleted = true;
        await markSeedCompleted(db);
        return;
      }

      logger.info("贸易数据表为空，开始 seed 初始数据...");

      // Seed 客户
      const insertCustomer = db.prepare(`
        INSERT INTO trade_customers (id, name, company, industry, country, email, phone, tier, totalOrders, totalAmount, status, lifecycleStage, createdAt, lastContact, tags)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const c of SEED_CUSTOMERS) {
        insertCustomer.run(
          c.id, c.name, c.company, c.industry, c.country, c.email, c.phone,
          c.tier, c.totalOrders, c.totalAmount, c.status, "customer",
          c.createdAt, c.lastContact || null, JSON.stringify(c.tags)
        );
      }

      // Seed 产品
      const insertProduct = db.prepare(`
        INSERT INTO trade_products (id, name, sku, category, price, cost, stock, status, description, images, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const p of SEED_PRODUCTS) {
        insertProduct.run(
          p.id, p.name, p.sku, p.category, p.price, p.cost, p.stock,
          p.status, p.description, "[]", p.createdAt, p.createdAt
        );
      }

      // Seed 订单（基于客户和产品生成确定性数据）
      const insertOrder = db.prepare(`
        INSERT INTO trade_orders (id, orderNumber, customerId, customerName, items, totalAmount, status, paymentStatus, shippingAddress, notes, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const orderStatuses = ["delivered", "delivered", "shipped", "confirmed", "pending"];
      const paymentStatuses = ["paid", "paid", "paid", "partial", "unpaid"];

      for (let i = 0; i < 20; i++) {
        const customer = SEED_CUSTOMERS[i % SEED_CUSTOMERS.length];
        const product = SEED_PRODUCTS[i % SEED_PRODUCTS.length];
        const quantity = Math.floor(Math.random() * 20) + 1;
        const subtotal = product.price * quantity;
        const totalAmount = subtotal * 1.13; // 含税
        const items = JSON.stringify([{
          id: `item_${i + 1}`,
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          quantity,
          price: product.price,
          subtotal,
        }]);
        const date = new Date(2024, Math.floor(i / 3), (i % 28) + 1);
        const dateStr = date.toISOString();

        insertOrder.run(
          `order_${String(i + 1).padStart(4, "0")}`,
          `ORD-${date.getFullYear()}-${String(i + 1).padStart(5, "0")}`,
          customer.id,
          customer.name,
          items,
          Math.round(totalAmount),
          orderStatuses[i % orderStatuses.length],
          paymentStatuses[i % paymentStatuses.length],
          `${customer.company} - ${customer.country}`,
          i % 3 === 0 ? "请在工作日送货" : "",
          dateStr,
          dateStr
        );
      }

      logger.info("贸易数据 seed 完成");

      // Seed 供应商
      const insertSupplier = db.prepare(`
        INSERT INTO trade_suppliers (id, name, contactPerson, email, phone, address, country, status, rating, products, notes, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const s of SEED_SUPPLIERS) {
        insertSupplier.run(
          s.id, s.name, s.contactPerson, s.email, s.phone, s.address,
          s.country, s.status, s.rating, JSON.stringify(s.products), s.notes,
          s.createdAt, s.updatedAt
        );
      }

      logger.info("供应商数据 seed 完成");
      seedCompleted = true;
      await markSeedCompleted(db);
    } catch (error) {
      seedPromise = null;
      logger.error("贸易数据 seed 失败:", error);
      throw error;
    }
  })();

  return seedPromise;
}

// ==========================================
// TradeDataManager 类 - 持久化版本
// ==========================================

export class TradeDataManager {
  constructor() {
    // 构造时触发 seed 检查
    ensureSeedData().catch(err =>
      logger.error("TradeDataManager seed 初始化失败:", err)
    );
  }

  // ------------------------------------------
  // 客户 CRUD
  // ------------------------------------------

  async getCustomers(): Promise<TradeCustomer[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_customers ORDER BY createdAt DESC").all() as any[];
    return rows.map(this.rowToCustomer);
  }

  async getCustomerById(id: string): Promise<TradeCustomer | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_customers WHERE id = ?").get(id) as any;
    return row ? this.rowToCustomer(row) : undefined;
  }

  async createCustomer(data: Partial<TradeCustomer>): Promise<TradeCustomer> {
    const db = await getDb(null);
    const id = data.id || generateId();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO trade_customers (id, name, company, industry, country, email, phone, tier, totalOrders, totalAmount, status, lifecycleStage, createdAt, lastContact, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.name || "", data.company || "", data.industry || "",
      data.country || "", data.email || "", data.phone || "",
      data.tier || "Standard", data.totalOrders || 0, data.totalAmount || 0,
      data.status || "active", "customer", now, data.lastContact || null,
      JSON.stringify(data.tags || [])
    );
    return (await this.getCustomerById(id))!;
  }

  async updateCustomer(id: string, data: Partial<TradeCustomer>): Promise<TradeCustomer | undefined> {
    const db = await getDb(null);
    const existing = await this.getCustomerById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      name: data.name, company: data.company, industry: data.industry,
      country: data.country, email: data.email, phone: data.phone,
      tier: data.tier, totalOrders: data.totalOrders, totalAmount: data.totalAmount,
      status: data.status, lastContact: data.lastContact,
      tags: data.tags ? JSON.stringify(data.tags) : undefined,
    };

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        sets.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (sets.length === 0) return existing;
    values.push(id);
    db.prepare(`UPDATE trade_customers SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getCustomerById(id);
  }

  async deleteCustomer(id: string): Promise<boolean> {
    const db = await getDb(null);
    const result = db.prepare("DELETE FROM trade_customers WHERE id = ?").run(id);
    return result.changes > 0;
  }

  // ------------------------------------------
  // 产品 CRUD
  // ------------------------------------------

  async getProducts(): Promise<TradeProduct[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_products ORDER BY createdAt DESC").all() as any[];
    return rows.map(this.rowToProduct);
  }

  async getProductById(id: string): Promise<TradeProduct | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_products WHERE id = ?").get(id) as any;
    return row ? this.rowToProduct(row) : undefined;
  }

  async createProduct(data: Partial<TradeProduct>): Promise<TradeProduct> {
    const db = await getDb(null);
    const id = data.id || generateId();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO trade_products (id, name, sku, category, price, cost, stock, status, description, images, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.name || "", data.sku || "", data.category || "",
      data.price || 0, data.cost || 0, data.stock || 0,
      data.status || "draft", data.description || "", "[]", now, now
    );
    return (await this.getProductById(id))!;
  }

  async updateProduct(id: string, data: Partial<TradeProduct>): Promise<TradeProduct | undefined> {
    const db = await getDb(null);
    const existing = await this.getProductById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      name: data.name, sku: data.sku, category: data.category,
      price: data.price, cost: data.cost, stock: data.stock,
      status: data.status, description: data.description,
    };

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        sets.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (sets.length > 0) {
      sets.push("updatedAt = ?");
      values.push(new Date().toISOString());
    }

    if (sets.length === 0) return existing;
    values.push(id);
    db.prepare(`UPDATE trade_products SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getProductById(id);
  }

  async deleteProduct(id: string): Promise<boolean> {
    const db = await getDb(null);
    const result = db.prepare("DELETE FROM trade_products WHERE id = ?").run(id);
    return result.changes > 0;
  }

  // ------------------------------------------
  // 订单 CRUD
  // ------------------------------------------

  async getOrders(limit?: number, status?: string): Promise<TradeOrder[]> {
    const db = await getDb(null);
    await ensureSeedData();

    let sql = "SELECT * FROM trade_orders";
    const params: any[] = [];

    if (status) {
      sql += " WHERE status = ?";
      params.push(status);
    }

    sql += " ORDER BY createdAt DESC";

    if (limit) {
      sql += " LIMIT ?";
      params.push(limit);
    }

    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map(this.rowToOrder);
  }

  async getOrderById(id: string): Promise<TradeOrder | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_orders WHERE id = ?").get(id) as any;
    return row ? this.rowToOrder(row) : undefined;
  }

  async createOrder(data: Partial<TradeOrder>): Promise<TradeOrder> {
    const db = await getDb(null);
    const id = data.id || generateId();
    const now = new Date().toISOString();
    const items = data.items || [];
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const tax = subtotal * 0.13;

    db.prepare(`
      INSERT INTO trade_orders (id, orderNumber, customerId, customerName, items, totalAmount, status, paymentStatus, shippingAddress, notes, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.orderNo || `ORD-${new Date().getFullYear()}-${Date.now()}`,
      data.customerId || "", data.customerName || "",
      JSON.stringify(items),
      data.total || Math.round(subtotal + tax),
      data.status || "draft", data.paymentStatus || "unpaid",
      data.shippingAddress || "", data.notes || "",
      now, now
    );
    await this.recalculateCustomerStats(data.customerId || "");
    return (await this.getOrderById(id))!;
  }

  async updateOrder(id: string, data: Partial<TradeOrder>): Promise<TradeOrder | undefined> {
    const db = await getDb(null);
    const existing = await this.getOrderById(id);
    if (!existing) return undefined;

    const oldCustomerId = existing.customerId;
    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      customerId: data.customerId,
      customerName: data.customerName,
      totalAmount: data.total,
      status: data.status,
      paymentStatus: data.paymentStatus,
      shippingAddress: data.shippingAddress,
      notes: data.notes,
    };

    if (data.items) {
      fields.items = JSON.stringify(data.items);
    }

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        sets.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (sets.length > 0) {
      sets.push("updatedAt = ?");
      values.push(new Date().toISOString());
    }

    if (sets.length === 0) return existing;
    values.push(id);
    db.prepare(`UPDATE trade_orders SET ${sets.join(", ")} WHERE id = ?`).run(...values);

    const newCustomerId = data.customerId !== undefined ? data.customerId : oldCustomerId;
    if (data.customerId !== undefined && data.customerId !== oldCustomerId) {
      await this.recalculateCustomerStats(oldCustomerId);
      await this.recalculateCustomerStats(newCustomerId);
    } else if (data.total !== undefined) {
      await this.recalculateCustomerStats(oldCustomerId);
    }

    return this.getOrderById(id);
  }

  async deleteOrder(id: string): Promise<boolean> {
    const db = await getDb(null);
    const order = await this.getOrderById(id);
    const result = db.prepare("DELETE FROM trade_orders WHERE id = ?").run(id);
    if (result.changes > 0 && order) {
      await this.recalculateCustomerStats(order.customerId);
    }
    return result.changes > 0;
  }

  private async recalculateCustomerStats(customerId: string): Promise<void> {
    if (!customerId) return;
    const db = await getDb(null);
    const result = db.prepare(`
      SELECT COUNT(*) as count, COALESCE(SUM(totalAmount), 0) as total
      FROM trade_orders
      WHERE customerId = ?
    `).get(customerId) as { count: number; total: number };

    db.prepare(`
      UPDATE trade_customers
      SET totalOrders = ?, totalAmount = ?
      WHERE id = ?
    `).run(result.count, result.total, customerId);
  }

  // ------------------------------------------
  // 供应商 CRUD
  // ------------------------------------------

  async getSuppliers(): Promise<TradeSupplier[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_suppliers ORDER BY createdAt DESC").all() as any[];
    return rows.map(this.rowToSupplier);
  }

  async getSupplierById(id: string): Promise<TradeSupplier | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_suppliers WHERE id = ?").get(id) as any;
    return row ? this.rowToSupplier(row) : undefined;
  }

  async createSupplier(data: Partial<TradeSupplier>): Promise<TradeSupplier> {
    const db = await getDb(null);
    const id = data.id || generateId();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO trade_suppliers (id, name, contactPerson, email, phone, address, country, status, rating, products, notes, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.name || "", data.contactPerson || "", data.email || "",
      data.phone || "", data.address || "", data.country || "",
      data.status || "active", data.rating || 0,
      JSON.stringify(data.products || []), data.notes || "",
      now, now
    );
    return (await this.getSupplierById(id))!;
  }

  async updateSupplier(id: string, data: Partial<TradeSupplier>): Promise<TradeSupplier | undefined> {
    const db = await getDb(null);
    const existing = await this.getSupplierById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      name: data.name, contactPerson: data.contactPerson, email: data.email,
      phone: data.phone, address: data.address, country: data.country,
      status: data.status, rating: data.rating, notes: data.notes,
      products: data.products ? JSON.stringify(data.products) : undefined,
    };

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        sets.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (sets.length > 0) {
      sets.push("updatedAt = ?");
      values.push(new Date().toISOString());
    }

    if (sets.length === 0) return existing;
    values.push(id);
    db.prepare(`UPDATE trade_suppliers SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getSupplierById(id);
  }

  async deleteSupplier(id: string): Promise<boolean> {
    const db = await getDb(null);
    const result = db.prepare("DELETE FROM trade_suppliers WHERE id = ?").run(id);
    return result.changes > 0;
  }

  // ------------------------------------------
  // 销售数据 & 统计（从订单实时聚合）
  // ------------------------------------------

  async getSalesData(months?: number): Promise<SalesData[]> {
    const db = await getDb(null);
    await ensureSeedData();

    const rows = db.prepare(`
      SELECT
        substr(o.createdAt, 1, 7) as month,
        SUM(o.totalAmount) as revenue,
        COUNT(*) as orders,
        COUNT(DISTINCT o.customerId) as customers
      FROM trade_orders o
      WHERE o.status NOT IN ('cancelled', 'returned')
      GROUP BY substr(o.createdAt, 1, 7)
      ORDER BY month ASC
    `).all() as any[];

    const result: SalesData[] = rows.map(row => ({
      month: row.month,
      revenue: Math.round(row.revenue || 0),
      orders: row.orders || 0,
      customers: row.customers || 0,
      avgOrderValue: row.orders > 0 ? Math.round(row.revenue / row.orders) : 0,
    }));

    return months ? result.slice(-months) : result;
  }

  async getProductSales(): Promise<ProductSales[]> {
    const db = await getDb(null);
    await ensureSeedData();

    const products = await this.getProducts();
    const orders = await this.getOrders();
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);

    return products.map(product => {
      let revenue = 0;
      let quantity = 0;

      for (const order of orders) {
        for (const item of order.items) {
          if (item.productId === product.id) {
            revenue += item.subtotal;
            quantity += item.quantity;
          }
        }
      }

      return {
        name: product.name,
        revenue: Math.round(revenue),
        quantity,
        percentage: totalRevenue > 0 ? Math.round((revenue / totalRevenue) * 10000) / 100 : 0,
      };
    }).sort((a, b) => b.revenue - a.revenue);
  }

  async getRegionData(): Promise<RegionData[]> {
    const db = await getDb(null);
    await ensureSeedData();

    const rows = db.prepare(`
      SELECT
        c.country as country,
        SUM(o.totalAmount) as revenue,
        COUNT(DISTINCT o.id) as orders
      FROM trade_orders o
      JOIN trade_customers c ON o.customerId = c.id
      WHERE o.status NOT IN ('cancelled', 'returned')
      GROUP BY c.country
      ORDER BY revenue DESC
    `).all() as any[];

    const colors = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#84cc16"];
    const totalRevenue = rows.reduce((sum: number, r: any) => sum + (r.revenue || 0), 0);

    if (rows.length > 0) {
      return rows.map((row: any, i: number) => ({
        name: row.country || "未知",
        revenue: Math.round(row.revenue || 0),
        orders: row.orders || 0,
        percentage: totalRevenue > 0 ? Math.round((row.revenue / totalRevenue) * 10000) / 100 : 0,
        color: colors[i % colors.length],
      }));
    }

    return [];
  }

  async getDashboardStats(): Promise<DashboardStats> {
    await ensureSeedData();

    const customers = await this.getCustomers();
    const orders = await this.getOrders();
    const salesData = await this.getSalesData(12);

    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const currentMonth = salesData[salesData.length - 1];
    const previousMonth = salesData[salesData.length - 2];

    const revenueChange = previousMonth
      ? ((currentMonth.revenue - previousMonth.revenue) / previousMonth.revenue) * 100
      : 0;
    const ordersChange = previousMonth
      ? ((currentMonth.orders - previousMonth.orders) / previousMonth.orders) * 100
      : 0;
    const customersChange = previousMonth
      ? ((currentMonth.customers - previousMonth.customers) / previousMonth.customers) * 100
      : 0;

    return {
      totalRevenue: salesData.reduce((sum, d) => sum + d.revenue, 0),
      totalOrders: orders.length,
      avgOrderValue: orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0,
      activeCustomers: customers.filter(c => c.status === "active").length,
      growthRate: 12.5,
      revenueChange: Math.round(revenueChange * 10) / 10,
      ordersChange: Math.round(ordersChange * 10) / 10,
      customersChange: Math.round(customersChange * 10) / 10,
    };
  }

  // ------------------------------------------
  // 业务洞察 & AI 推荐（保持固定内容，不存 DB）
  // ------------------------------------------

  async getInsights(): Promise<BusinessInsight[]> {
    return [
      {
        id: generateId(),
        type: "trend",
        category: "sales",
        title: "Q4收入增长趋势分析",
        description: "Q4季度收入相比Q3增长23.5%，主要得益于北美市场的强劲表现",
        impact: "high",
        relatedData: { quarter: "Q4", growth: 23.5, region: "北美" },
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        type: "opportunity",
        category: "inventory",
        title: "高库存产品促销机会",
        description: "产品'便携充电宝'库存超过8000件，建议开展促销活动清理库存",
        impact: "medium",
        relatedData: { product: "便携充电宝", stock: 8500, suggestedAction: "促销" },
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        type: "anomaly",
        category: "customer",
        title: "VIP客户订单量下降",
        description: "VIP客户'John Smith'最近30天订单量下降42%，可能存在流失风险",
        impact: "high",
        relatedData: { customer: "John Smith", change: -42, period: "30天" },
        createdAt: new Date().toISOString(),
      },
    ];
  }

  async getRecommendations(): Promise<AIRecommendation[]> {
    return [
      {
        id: generateId(),
        type: "inventory",
        priority: "high",
        title: "智能无线耳机库存优化建议",
        description: "基于历史销售数据，建议将智能无线耳机的目标库存从2000件调整为2500件，以应对Q1的需求增长",
        actionItems: ["增加目标库存量至2500件", "安排供应商在12月前交货", "更新库存预警阈值", "准备季节性促销活动"],
        expectedImpact: "预计可减少缺货率28%，增加销售额约15万元",
        createdAt: new Date().toISOString(),
      },
      {
        id: generateId(),
        type: "marketing",
        priority: "medium",
        title: "欧洲市场扩张计划",
        description: "欧洲市场最近增长18%，建议增加在欧洲的营销投入，重点推广智能手表和无线耳机",
        actionItems: ["增加在欧洲的广告预算", "建立欧洲本地仓库", "开发多语言网站", "参加欧洲电子展会"],
        expectedImpact: "预计可增加欧洲市场份额5-8%",
        createdAt: new Date().toISOString(),
      },
    ];
  }

  async generateBusinessPlan(timeframe: "quarterly" | "yearly" = "quarterly"): Promise<BusinessPlan> {
    const stats = await this.getDashboardStats();
    const recommendations = await this.getRecommendations();

    return {
      timeframe,
      generatedAt: new Date().toISOString(),
      executiveSummary: `基于当前数据分析，${timeframe === "quarterly" ? "下一季度" : "明年"}预计收入增长15-20%。重点关注北美市场扩张和高库存产品促销。`,
      keyObjectives: [
        "拓展欧洲和亚洲市场，增加市场份额5%",
        "增加产品种类15%，引入3个新产品线",
        "提高客户留存率至95%，建立VIP会员体系",
        "优化供应链，降低成本10%",
      ],
      actionPlan: recommendations.slice(0, 3),
      riskAnalysis: [
        { risk: "供应链延迟", likelihood: "medium", mitigation: "寻找备选供应商，建立安全库存" },
        { risk: "市场竞争加剧", likelihood: "high", mitigation: "加强产品创新和差异化营销" },
        { risk: "汇率波动", likelihood: "medium", mitigation: "使用金融工具对冲风险" },
      ],
      resourceRequirements: {
        budget: "500万元",
        personnel: "增加10名员工",
        technology: "升级ERP和CRM系统",
      },
      expectedOutcomes: {
        revenue: "预计年收入增长20%",
        profit: "利润率提高3-5个百分点",
        marketShare: "增加2-3个百分点",
        customerSatisfaction: "提高至95分",
      },
    };
  }

  // ------------------------------------------
  // AI 查询接口
  // ------------------------------------------

  async queryData(naturalLanguage: string): Promise<any> {
    const lowerQuery = naturalLanguage.toLowerCase();

    if (lowerQuery.includes("销售") || lowerQuery.includes("收入") || lowerQuery.includes("revenue")) {
      const stats = await this.getDashboardStats();
      const sales = await this.getSalesData(6);
      return {
        type: "sales_data",
        query: naturalLanguage,
        answer: `当前总营收为 ${new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(stats.totalRevenue)}，共 ${stats.totalOrders} 个订单。最近6个月销售数据已提供。`,
        data: { stats, salesData: sales },
      };
    }

    if (lowerQuery.includes("产品") || lowerQuery.includes("product")) {
      const products = await this.getProducts();
      const productSales = await this.getProductSales();
      return {
        type: "product_data",
        query: naturalLanguage,
        answer: `共有 ${products.length} 个产品，产品销售数据已提供。销售额最高的是 ${productSales[0]?.name || "未知"}。`,
        data: { products, productSales },
      };
    }

    if (lowerQuery.includes("客户") || lowerQuery.includes("customer")) {
      const customers = await this.getCustomers();
      const stats = await this.getDashboardStats();
      return {
        type: "customer_data",
        query: naturalLanguage,
        answer: `当前共有 ${customers.length} 个客户，其中活跃客户 ${stats.activeCustomers} 个。`,
        data: { customers, stats },
      };
    }

    if (lowerQuery.includes("洞察") || lowerQuery.includes("分析") || lowerQuery.includes("insight")) {
      const insights = await this.getInsights();
      return {
        type: "insights",
        query: naturalLanguage,
        answer: `为您找到 ${insights.length} 个业务洞察，包括趋势分析、机会识别和风险预警。`,
        data: { insights },
      };
    }

    if (lowerQuery.includes("建议") || lowerQuery.includes("推荐") || lowerQuery.includes("recommendation")) {
      const recommendations = await this.getRecommendations();
      return {
        type: "recommendations",
        query: naturalLanguage,
        answer: `为您生成了 ${recommendations.length} 个AI推荐，包括库存优化、市场扩张等建议。`,
        data: { recommendations },
      };
    }

    const stats = await this.getDashboardStats();
    return {
      type: "overview",
      query: naturalLanguage,
      answer: "这是业务数据概览。您可以查询销售数据、产品情况、客户信息、业务洞察或AI推荐。",
      data: { stats },
    };
  }

  // ------------------------------------------
  // 行数据转换器
  // ------------------------------------------

  private rowToCustomer(row: any): TradeCustomer {
    return {
      id: row.id,
      name: row.name,
      company: row.company || "",
      industry: row.industry || "",
      country: row.country || "",
      email: row.email || "",
      phone: row.phone || "",
      totalOrders: row.totalOrders || row.totalOrders || 0,
      totalAmount: row.totalAmount || 0,
      tier: row.tier || "Standard",
      status: row.status || "active",
      createdAt: row.createdAt || row.created_at || "",
      lastContact: row.lastContact || row.last_contact || undefined,
      tags: safeParseJSON<string[]>(row.tags, []),
    };
  }

  private rowToProduct(row: any): TradeProduct {
    return {
      id: row.id,
      name: row.name,
      sku: row.sku || "",
      category: row.category || "",
      price: row.price || 0,
      cost: row.cost || 0,
      stock: row.stock || 0,
      description: row.description || "",
      status: row.status || "active",
      createdAt: row.createdAt || row.created_at || "",
    };
  }

  private rowToOrder(row: any): TradeOrder {
    const items = safeParseJSON<any[]>(row.items, []);
    const subtotal = items.reduce((sum: number, item: any) => sum + (item.subtotal || 0), 0);
    const tax = subtotal * 0.13;

    return {
      id: row.id,
      orderNo: row.orderNumber || row.orderNo || "",
      customerId: row.customerId || "",
      customerName: row.customerName || "",
      items,
      subtotal,
      tax: Math.round(tax * 100) / 100,
      total: row.totalAmount || 0,
      currency: "CNY",
      status: row.status || "pending",
      paymentStatus: row.paymentStatus || "unpaid",
      shippingAddress: row.shippingAddress || "",
      notes: row.notes || undefined,
      createdAt: row.createdAt || row.created_at || "",
      updatedAt: row.updatedAt || row.updated_at || "",
      expectedDelivery: undefined,
    };
  }
  private rowToSupplier(row: any): TradeSupplier {
    return {
      id: row.id,
      name: row.name || "",
      contactPerson: row.contactPerson || "",
      email: row.email || "",
      phone: row.phone || "",
      address: row.address || "",
      country: row.country || "",
      status: row.status || "active",
      rating: row.rating || 0,
      products: safeParseJSON<string[]>(row.products, []),
      notes: row.notes || "",
      createdAt: row.createdAt || "",
      updatedAt: row.updatedAt || "",
      category: row.category || "其他",
      avgLeadTime: row.avgLeadTime || 7,
      fulfillmentRate: row.fulfillmentRate || 95,
    };
  }
}

export const tradeDataManager = new TradeDataManager();
