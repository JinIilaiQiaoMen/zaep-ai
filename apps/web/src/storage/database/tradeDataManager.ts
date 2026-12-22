/**
 * 外贸业务数据服务 —— PostgreSQL 持久化（trade_customers / trade_products /
 * trade_orders / trade_suppliers）
 *
 * 与旧实现的差异（均为去 SQLite 残留的必要改造）：
 *   1. 全部查询/写入改为 pg 参数化异步；不再在请求路径执行 CREATE TABLE 等 DDL。
 *   2. Seed 状态改用权威表 seed_status 记录，事务内一次性写入，幂等可重跑。
 *   3. 金额/库存以 numeric(20,6) 字符串落库；时间统一 timestamptz，
 *      对外按 ISO 字符串返回（结构不变）。
 *   4. 客户统计（订单数/金额）在写订单的同一事务内重算，避免汇总漂移。
 */

import { pool, withTransaction } from '@/lib/db/connection';
import type { PoolClient } from 'pg';
import { createLogger } from '@/lib/logger';
import {
  execute,
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('TradeDataManager');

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
  tier: 'VIP' | 'Premium' | 'Standard';
  status: 'active' | 'inactive';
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
  status: 'active' | 'draft' | 'archived';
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
  status: 'draft' | 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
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
  status: 'active' | 'inactive' | 'pending';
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
  type: 'trend' | 'anomaly' | 'opportunity' | 'risk';
  category: 'sales' | 'inventory' | 'customer' | 'operation';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  relatedData: any;
  createdAt: string;
}

export interface AIRecommendation {
  id: string;
  type: 'inventory' | 'marketing' | 'pricing' | 'customer_retention' | 'expansion';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  actionItems: string[];
  expectedImpact: string;
  createdAt: string;
}

export interface BusinessPlan {
  timeframe: 'quarterly' | 'yearly';
  generatedAt: string;
  executiveSummary: string;
  keyObjectives: string[];
  actionPlan: AIRecommendation[];
  riskAnalysis: Array<{ risk: string; likelihood: string; mitigation: string }>;
  resourceRequirements: { budget: string; personnel: string; technology: string };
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

const generateId = () => `id_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;

/** jsonb 列读回即数组/对象；兼容历史文本 */
function safeParseJSON<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  if (raw.trim() === '') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ==========================================
// Seed 数据（仅当库为空且 seed_status 未标记时写入）
// ==========================================

const SEED_CUSTOMERS: TradeCustomer[] = [
  { id: 'cust_001', name: '张伟', company: '上海创新科技有限公司', industry: '电子科技', country: '中国', email: 'zhangwei@example.com', phone: '+86 138 0000 0001', totalOrders: 45, totalAmount: 1245000, tier: 'VIP', status: 'active', createdAt: '2024-01-15', lastContact: '2024-12-10', tags: ['高价值客户', '长期合作', '电子行业'] },
  { id: 'cust_002', name: 'John Smith', company: 'Tech Solutions Inc.', industry: 'Software', country: '美国', email: 'john.smith@example.com', phone: '+1 555 123 4567', totalOrders: 32, totalAmount: 892000, tier: 'Premium', status: 'active', createdAt: '2024-02-20', lastContact: '2024-12-08', tags: ['北美客户', '技术公司', '增长潜力'] },
  { id: 'cust_003', name: '田中太郎', company: '東京商事株式会社', industry: '贸易', country: '日本', email: 'tanaka@example.jp', phone: '+81 3 1234 5678', totalOrders: 25, totalAmount: 678000, tier: 'Premium', status: 'active', createdAt: '2024-03-10', lastContact: '2024-12-05', tags: ['日本市场', '贸易公司'] },
  { id: 'cust_004', name: '李明', company: '深圳科技集团', industry: '制造业', country: '中国', email: 'liming@example.com', phone: '+86 139 0000 0002', totalOrders: 58, totalAmount: 1568000, tier: 'VIP', status: 'active', createdAt: '2024-01-05', lastContact: '2024-12-12', tags: ['VIP客户', '制造业', '高频率订单'] },
];

const SEED_PRODUCTS: TradeProduct[] = [
  { id: 'prod_001', name: '智能无线耳机 Pro', sku: 'AUDIO-001', category: '音频设备', price: 1299, cost: 580, stock: 2450, description: '高端无线降噪耳机，支持主动降噪和空间音频', status: 'active', createdAt: '2024-01-10' },
  { id: 'prod_002', name: '便携充电宝 20000mAh', sku: 'POWER-002', category: '移动电源', price: 199, cost: 85, stock: 8500, description: '大容量移动电源，支持双向快充', status: 'active', createdAt: '2024-01-15' },
  { id: 'prod_003', name: '智能家居套装', sku: 'SMART-003', category: '智能家居', price: 899, cost: 420, stock: 1200, description: '完整智能家居解决方案，支持语音控制', status: 'active', createdAt: '2024-02-01' },
  { id: 'prod_004', name: '防水运动手表', sku: 'WATCH-004', category: '可穿戴设备', price: 699, cost: 310, stock: 3200, description: '专业运动手表，支持50米防水和心率监测', status: 'active', createdAt: '2024-02-10' },
];

const SEED_SUPPLIERS: TradeSupplier[] = [
  { id: 'supp_001', name: '深圳电子制造有限公司', contactPerson: '王经理', email: 'sales@sz-electronics.com', phone: '+86 755 1234 5678', address: '深圳市宝安区西乡街道', country: '中国', status: 'active', rating: 4.5, products: ['智能无线耳机 Pro', '便携充电宝 20000mAh'], notes: '主要电子产品供应商，质量稳定', createdAt: '2023-10-15', updatedAt: '2024-02-28', category: '电子产品', avgLeadTime: 7, fulfillmentRate: 98 },
  { id: 'supp_002', name: '广东智能设备厂', contactPerson: '李总', email: 'contact@gd-smart.com', phone: '+86 20 8765 4321', address: '广州市天河区珠江新城', country: '中国', status: 'active', rating: 4.8, products: ['智能家居套装', '防水运动手表'], notes: '高端智能设备供应商，交货准时', createdAt: '2023-11-20', updatedAt: '2024-03-05', category: '智能设备', avgLeadTime: 5, fulfillmentRate: 99 },
  { id: 'supp_003', name: '香港环球贸易公司', contactPerson: '陈小姐', email: 'info@hk-global.com', phone: '+852 1234 5678', address: '香港中环', country: '中国', status: 'pending', rating: 0, products: [], notes: '新供应商，正在评估中', createdAt: '2024-02-10', updatedAt: '2024-02-10', category: '贸易', avgLeadTime: 10, fulfillmentRate: 90 },
];

// ==========================================
// Seed（seed_status 标记 + 事务写入）
// ==========================================

let seedPromise: Promise<void> | null = null;
let seedCompleted = false;
const SEED_STATUS_KEY = 'trade_data_seed_completed';

async function isSeedCompleted(): Promise<boolean> {
  const row = await queryOne<{ value: string }>(
    pool,
    'SELECT value FROM seed_status WHERE key = $1',
    [SEED_STATUS_KEY],
  );
  return row?.value === 'true';
}

async function markSeedCompleted(client: PoolClient): Promise<void> {
  await execute(
    client,
    `INSERT INTO seed_status (key, value, updated_at) VALUES ($1, 'true', now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [SEED_STATUS_KEY],
  );
}

async function runSeed(): Promise<void> {
  const alreadyCompleted = await isSeedCompleted();
  if (alreadyCompleted) {
    seedCompleted = true;
    return;
  }

  await withTransaction(async (client) => {
    const customerCount = await queryOne<{ cnt: string }>(
      client,
      'SELECT COUNT(*)::text AS cnt FROM trade_customers',
    );

    if (fromNumeric(customerCount?.cnt) > 0) {
      // 客户已有数据时，仍补齐空的供应商表（历史行为）
      const supplierCount = await queryOne<{ cnt: string }>(
        client,
        'SELECT COUNT(*)::text AS cnt FROM trade_suppliers',
      );
      if (fromNumeric(supplierCount?.cnt) === 0) {
        logger.info('供应商表为空，补充 seed...');
        for (const s of SEED_SUPPLIERS) {
          await client.query(
            `INSERT INTO trade_suppliers
              (id, name, contact_person, email, phone, address, country, status, rating, products, notes, created_at, updated_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13)`,
            [s.id, s.name, s.contactPerson, s.email, s.phone, s.address, s.country, s.status, toNumeric(s.rating), JSON.stringify(s.products), s.notes, s.createdAt, s.updatedAt],
          );
        }
      }
      logger.info('贸易数据已存在，跳过 seed');
      await markSeedCompleted(client);
      seedCompleted = true;
      return;
    }

    logger.info('贸易数据表为空，开始 seed 初始数据...');

    for (const c of SEED_CUSTOMERS) {
      await client.query(
        `INSERT INTO trade_customers
          (id, name, company, industry, country, email, phone, tier, total_orders, total_amount,
           status, lifecycle_stage, created_at, last_contact, tags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'customer',$12,$13,$14::jsonb)`,
        [c.id, c.name, c.company, c.industry, c.country, c.email, c.phone, c.tier, c.totalOrders, toNumeric(c.totalAmount), c.status, c.createdAt, c.lastContact ?? null, JSON.stringify(c.tags)],
      );
    }

    for (const p of SEED_PRODUCTS) {
      await client.query(
        `INSERT INTO trade_products
          (id, name, sku, category, price, cost, stock, status, description, images, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'[]'::jsonb,$10,$11)`,
        [p.id, p.name, p.sku, p.category, toNumeric(p.price), toNumeric(p.cost), toNumeric(p.stock), p.status, p.description, p.createdAt, p.createdAt],
      );
    }

    const orderStatuses = ['delivered', 'delivered', 'shipped', 'confirmed', 'pending'];
    const paymentStatuses = ['paid', 'paid', 'paid', 'partial', 'unpaid'];
    for (let i = 0; i < 20; i++) {
      const customer = SEED_CUSTOMERS[i % SEED_CUSTOMERS.length];
      const product = SEED_PRODUCTS[i % SEED_PRODUCTS.length];
      const quantity = Math.floor(Math.random() * 20) + 1;
      const subtotal = product.price * quantity;
      const totalAmount = subtotal * 1.13;
      const items = [{
        id: `item_${i + 1}`,
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        quantity,
        price: product.price,
        subtotal,
      }];
      const date = new Date(2024, Math.floor(i / 3), (i % 28) + 1);
      const dateStr = date.toISOString();

      await client.query(
        `INSERT INTO trade_orders
          (id, order_number, customer_id, customer_name, items, total_amount, status,
           payment_status, shipping_address, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$11)`,
        [
          `order_${String(i + 1).padStart(4, '0')}`,
          `ORD-${date.getFullYear()}-${String(i + 1).padStart(5, '0')}`,
          customer.id,
          customer.name,
          JSON.stringify(items),
          toNumeric(Math.round(totalAmount)),
          orderStatuses[i % orderStatuses.length],
          paymentStatuses[i % paymentStatuses.length],
          `${customer.company} - ${customer.country}`,
          i % 3 === 0 ? '请在工作日送货' : '',
          dateStr,
        ],
      );
    }

    for (const s of SEED_SUPPLIERS) {
      await client.query(
        `INSERT INTO trade_suppliers
          (id, name, contact_person, email, phone, address, country, status, rating, products, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13)`,
        [s.id, s.name, s.contactPerson, s.email, s.phone, s.address, s.country, s.status, toNumeric(s.rating), JSON.stringify(s.products), s.notes, s.createdAt, s.updatedAt],
      );
    }

    await markSeedCompleted(client);
    seedCompleted = true;
    logger.info('贸易数据 seed 完成');
  });
}

async function ensureSeedData(): Promise<void> {
  if (seedCompleted) return;
  if (!seedPromise) {
    seedPromise = runSeed().catch((error) => {
      seedPromise = null;
      logger.error('贸易数据 seed 失败:', error);
      throw error;
    });
  }
  await seedPromise;
}

// ==========================================
// TradeDataManager 类 - 持久化版本
// ==========================================

export class TradeDataManager {
  // ------------------------------------------
  // 客户 CRUD
  // ------------------------------------------

  async getCustomers(): Promise<TradeCustomer[]> {
    await ensureSeedData();
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM trade_customers ORDER BY created_at DESC, id DESC',
    );
    return rows.map((r) => this.rowToCustomer(r));
  }

  async getCustomerById(id: string): Promise<TradeCustomer | undefined> {
    await ensureSeedData();
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_customers WHERE id = $1',
      [id],
    );
    return row ? this.rowToCustomer(row) : undefined;
  }

  async createCustomer(data: Partial<TradeCustomer>): Promise<TradeCustomer> {
    const id = data.id || generateId();
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO trade_customers
        (id, name, company, industry, country, email, phone, tier, total_orders, total_amount,
         status, lifecycle_stage, created_at, last_contact, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'customer',$12,$13,$14::jsonb)`,
      [
        id,
        data.name || '',
        data.company || '',
        data.industry || '',
        data.country || '',
        data.email || '',
        data.phone || '',
        data.tier || 'Standard',
        Math.max(0, Math.trunc(Number(data.totalOrders) || 0)),
        toNumeric(data.totalAmount || 0),
        data.status || 'active',
        now,
        data.lastContact || null,
        JSON.stringify(data.tags || []),
      ],
    );
    const created = await this.getCustomerById(id);
    if (!created) throw new Error('客户写入后读取失败');
    return created;
  }

  async updateCustomer(id: string, data: Partial<TradeCustomer>): Promise<TradeCustomer | undefined> {
    const updated = await withTransaction(async (client) => {
      const existing = await queryOne<{ id: string }>(
        client,
        'SELECT id FROM trade_customers WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!existing) return false;

      const sets: string[] = [];
      const values: unknown[] = [];
      const push = (column: string, value: unknown) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      };

      if (data.name !== undefined) push('name', data.name);
      if (data.company !== undefined) push('company', data.company);
      if (data.industry !== undefined) push('industry', data.industry);
      if (data.country !== undefined) push('country', data.country);
      if (data.email !== undefined) push('email', data.email);
      if (data.phone !== undefined) push('phone', data.phone);
      if (data.tier !== undefined) push('tier', data.tier);
      if (data.totalOrders !== undefined) push('total_orders', Math.max(0, Math.trunc(Number(data.totalOrders) || 0)));
      if (data.totalAmount !== undefined) push('total_amount', toNumeric(data.totalAmount));
      if (data.status !== undefined) push('status', data.status);
      if (data.lastContact !== undefined) push('last_contact', data.lastContact || null);
      if (data.tags !== undefined) push('tags', JSON.stringify(data.tags));

      if (sets.length > 0) {
        values.push(id);
        await execute(
          client,
          `UPDATE trade_customers SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values,
        );
      }
      return true;
    });

    if (!updated) return undefined;
    return this.getCustomerById(id);
  }

  async deleteCustomer(id: string): Promise<boolean> {
    const changed = await execute(pool, 'DELETE FROM trade_customers WHERE id = $1', [id]);
    return changed > 0;
  }

  // ------------------------------------------
  // 产品 CRUD
  // ------------------------------------------

  async getProducts(): Promise<TradeProduct[]> {
    await ensureSeedData();
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM trade_products ORDER BY created_at DESC, id DESC',
    );
    return rows.map((r) => this.rowToProduct(r));
  }

  async getProductById(id: string): Promise<TradeProduct | undefined> {
    await ensureSeedData();
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_products WHERE id = $1',
      [id],
    );
    return row ? this.rowToProduct(row) : undefined;
  }

  async createProduct(data: Partial<TradeProduct>): Promise<TradeProduct> {
    const id = data.id || generateId();
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO trade_products
        (id, name, sku, category, price, cost, stock, status, description, images, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'[]'::jsonb,$10,$10)`,
      [
        id,
        data.name || '',
        data.sku || '',
        data.category || '',
        toNumeric(data.price || 0),
        toNumeric(data.cost || 0),
        toNumeric(data.stock || 0),
        data.status || 'draft',
        data.description || '',
        now,
      ],
    );
    const created = await this.getProductById(id);
    if (!created) throw new Error('产品写入后读取失败');
    return created;
  }

  async updateProduct(id: string, data: Partial<TradeProduct>): Promise<TradeProduct | undefined> {
    const existing = await this.getProductById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: unknown[] = [];
    const push = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };

    if (data.name !== undefined) push('name', data.name);
    if (data.sku !== undefined) push('sku', data.sku);
    if (data.category !== undefined) push('category', data.category);
    if (data.price !== undefined) push('price', toNumeric(data.price));
    if (data.cost !== undefined) push('cost', toNumeric(data.cost));
    if (data.stock !== undefined) push('stock', toNumeric(data.stock));
    if (data.status !== undefined) push('status', data.status);
    if (data.description !== undefined) push('description', data.description);

    if (sets.length === 0) return existing;
    values.push(new Date());
    sets.push(`updated_at = $${values.length}`);
    values.push(id);
    await execute(
      pool,
      `UPDATE trade_products SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    return this.getProductById(id);
  }

  async deleteProduct(id: string): Promise<boolean> {
    const changed = await execute(pool, 'DELETE FROM trade_products WHERE id = $1', [id]);
    return changed > 0;
  }

  // ------------------------------------------
  // 订单 CRUD
  // ------------------------------------------

  async getOrders(limit?: number, status?: string): Promise<TradeOrder[]> {
    await ensureSeedData();
    const params: unknown[] = [];
    let where = '';
    if (status) {
      params.push(status);
      where = `WHERE status = $${params.length}`;
    }
    let sql = `SELECT * FROM trade_orders ${where} ORDER BY created_at DESC, id DESC`;
    if (limit) {
      params.push(Math.max(1, Math.trunc(limit)));
      sql += ` LIMIT $${params.length}`;
    }
    const rows = await queryRows<Record<string, any>>(pool, sql, params);
    return rows.map((r) => this.rowToOrder(r));
  }

  async getOrderById(id: string): Promise<TradeOrder | undefined> {
    await ensureSeedData();
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_orders WHERE id = $1',
      [id],
    );
    return row ? this.rowToOrder(row) : undefined;
  }

  async createOrder(data: Partial<TradeOrder>): Promise<TradeOrder> {
    const id = data.id || generateId();
    const now = new Date();
    const items = data.items || [];
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const tax = subtotal * 0.13;

    await withTransaction(async (client) => {
      await execute(
        client,
        `INSERT INTO trade_orders
          (id, order_number, customer_id, customer_name, items, total_amount, status,
           payment_status, shipping_address, notes, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$11)`,
        [
          id,
          data.orderNo || `ORD-${new Date().getFullYear()}-${Date.now()}`,
          data.customerId || '',
          data.customerName || '',
          JSON.stringify(items),
          toNumeric(data.total || Math.round(subtotal + tax)),
          data.status || 'draft',
          data.paymentStatus || 'unpaid',
          data.shippingAddress || '',
          data.notes || '',
          now,
        ],
      );
      await this.recalculateCustomerStats(client, data.customerId || '');
    });

    const created = await this.getOrderById(id);
    if (!created) throw new Error('订单写入后读取失败');
    return created;
  }

  async updateOrder(id: string, data: Partial<TradeOrder>): Promise<TradeOrder | undefined> {
    const changed = await withTransaction(async (client) => {
      const existingRow = await queryOne<Record<string, any>>(
        client,
        'SELECT * FROM trade_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!existingRow) return false;
      const existing = this.rowToOrder(existingRow);
      const oldCustomerId = existing.customerId;

      const sets: string[] = [];
      const values: unknown[] = [];
      const push = (column: string, value: unknown) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      };

      if (data.customerId !== undefined) push('customer_id', data.customerId);
      if (data.customerName !== undefined) push('customer_name', data.customerName);
      if (data.total !== undefined) push('total_amount', toNumeric(data.total));
      if (data.status !== undefined) push('status', data.status);
      if (data.paymentStatus !== undefined) push('payment_status', data.paymentStatus);
      if (data.shippingAddress !== undefined) push('shipping_address', data.shippingAddress);
      if (data.notes !== undefined) push('notes', data.notes);
      if (data.items !== undefined) push('items', JSON.stringify(data.items));

      if (sets.length > 0) {
        values.push(new Date());
        sets.push(`updated_at = $${values.length}`);
        values.push(id);
        await execute(
          client,
          `UPDATE trade_orders SET ${sets.join(', ')} WHERE id = $${values.length}`,
          values,
        );
      }

      const newCustomerId = data.customerId !== undefined ? data.customerId : oldCustomerId;
      if (data.customerId !== undefined && data.customerId !== oldCustomerId) {
        await this.recalculateCustomerStats(client, oldCustomerId);
        await this.recalculateCustomerStats(client, newCustomerId);
      } else if (data.total !== undefined) {
        await this.recalculateCustomerStats(client, oldCustomerId);
      }
      return true;
    });

    if (!changed) return undefined;
    return this.getOrderById(id);
  }

  async deleteOrder(id: string): Promise<boolean> {
    return withTransaction(async (client) => {
      const order = await queryOne<{ customer_id: string }>(
        client,
        'SELECT customer_id FROM trade_orders WHERE id = $1 FOR UPDATE',
        [id],
      );
      const changed = await execute(client, 'DELETE FROM trade_orders WHERE id = $1', [id]);
      if (changed > 0 && order) {
        await this.recalculateCustomerStats(client, order.customer_id || '');
      }
      return changed > 0;
    });
  }

  private async recalculateCustomerStats(client: PoolClient, customerId: string): Promise<void> {
    if (!customerId) return;
    const result = await queryOne<{ count: string; total: string }>(
      client,
      `SELECT COUNT(*)::text AS count, COALESCE(SUM(total_amount), 0)::text AS total
       FROM trade_orders WHERE customer_id = $1`,
      [customerId],
    );
    await execute(
      client,
      'UPDATE trade_customers SET total_orders = $1, total_amount = $2 WHERE id = $3',
      [Math.trunc(fromNumeric(result?.count)), toNumeric(fromNumeric(result?.total)), customerId],
    );
  }

  // ------------------------------------------
  // 供应商 CRUD
  // ------------------------------------------

  async getSuppliers(): Promise<TradeSupplier[]> {
    await ensureSeedData();
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM trade_suppliers ORDER BY created_at DESC, id DESC',
    );
    return rows.map((r) => this.rowToSupplier(r));
  }

  async getSupplierById(id: string): Promise<TradeSupplier | undefined> {
    await ensureSeedData();
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_suppliers WHERE id = $1',
      [id],
    );
    return row ? this.rowToSupplier(row) : undefined;
  }

  async createSupplier(data: Partial<TradeSupplier>): Promise<TradeSupplier> {
    const id = data.id || generateId();
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO trade_suppliers
        (id, name, contact_person, email, phone, address, country, status, rating, products, notes, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$12)`,
      [
        id,
        data.name || '',
        data.contactPerson || '',
        data.email || '',
        data.phone || '',
        data.address || '',
        data.country || '',
        data.status || 'active',
        toNumeric(data.rating || 0),
        JSON.stringify(data.products || []),
        data.notes || '',
        now,
      ],
    );
    const created = await this.getSupplierById(id);
    if (!created) throw new Error('供应商写入后读取失败');
    return created;
  }

  async updateSupplier(id: string, data: Partial<TradeSupplier>): Promise<TradeSupplier | undefined> {
    const existing = await this.getSupplierById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: unknown[] = [];
    const push = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };

    if (data.name !== undefined) push('name', data.name);
    if (data.contactPerson !== undefined) push('contact_person', data.contactPerson);
    if (data.email !== undefined) push('email', data.email);
    if (data.phone !== undefined) push('phone', data.phone);
    if (data.address !== undefined) push('address', data.address);
    if (data.country !== undefined) push('country', data.country);
    if (data.status !== undefined) push('status', data.status);
    if (data.rating !== undefined) push('rating', toNumeric(data.rating));
    if (data.notes !== undefined) push('notes', data.notes);
    if (data.products !== undefined) push('products', JSON.stringify(data.products));

    if (sets.length === 0) return existing;
    values.push(new Date());
    sets.push(`updated_at = $${values.length}`);
    values.push(id);
    await execute(
      pool,
      `UPDATE trade_suppliers SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    return this.getSupplierById(id);
  }

  async deleteSupplier(id: string): Promise<boolean> {
    const changed = await execute(pool, 'DELETE FROM trade_suppliers WHERE id = $1', [id]);
    return changed > 0;
  }

  // ------------------------------------------
  // 销售数据 & 统计（从订单实时聚合）
  // ------------------------------------------

  async getSalesData(months?: number): Promise<SalesData[]> {
    await ensureSeedData();
    const rows = await queryRows<Record<string, any>>(
      pool,
      `SELECT
         to_char(o.created_at, 'YYYY-MM') AS month,
         SUM(o.total_amount)::text AS revenue,
         COUNT(*)::text AS orders,
         COUNT(DISTINCT o.customer_id)::text AS customers
       FROM trade_orders o
       WHERE o.status NOT IN ('cancelled', 'returned')
       GROUP BY to_char(o.created_at, 'YYYY-MM')
       ORDER BY month ASC`,
    );

    const result: SalesData[] = rows.map((row) => {
      const revenue = fromNumeric(row.revenue);
      const orders = fromNumeric(row.orders);
      return {
        month: row.month,
        revenue: Math.round(revenue),
        orders,
        customers: fromNumeric(row.customers),
        avgOrderValue: orders > 0 ? Math.round(revenue / orders) : 0,
      };
    });

    return months ? result.slice(-months) : result;
  }

  async getProductSales(): Promise<ProductSales[]> {
    await ensureSeedData();
    const products = await this.getProducts();
    const orders = await this.getOrders();
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);

    return products
      .map((product) => {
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
      })
      .sort((a, b) => b.revenue - a.revenue);
  }

  async getRegionData(): Promise<RegionData[]> {
    await ensureSeedData();
    const rows = await queryRows<Record<string, any>>(
      pool,
      `SELECT
         c.country AS country,
         SUM(o.total_amount)::text AS revenue,
         COUNT(DISTINCT o.id)::text AS orders
       FROM trade_orders o
       JOIN trade_customers c ON o.customer_id = c.id
       WHERE o.status NOT IN ('cancelled', 'returned')
       GROUP BY c.country
       ORDER BY SUM(o.total_amount) DESC`,
    );

    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16'];
    const totalRevenue = rows.reduce((sum, r) => sum + fromNumeric(r.revenue), 0);
    if (rows.length === 0) return [];

    return rows.map((row, i) => {
      const revenue = fromNumeric(row.revenue);
      return {
        name: row.country || '未知',
        revenue: Math.round(revenue),
        orders: fromNumeric(row.orders),
        percentage: totalRevenue > 0 ? Math.round((revenue / totalRevenue) * 10000) / 100 : 0,
        color: colors[i % colors.length],
      };
    });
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
      activeCustomers: customers.filter((c) => c.status === 'active').length,
      growthRate: 12.5,
      revenueChange: Math.round(revenueChange * 10) / 10,
      ordersChange: Math.round(ordersChange * 10) / 10,
      customersChange: Math.round(customersChange * 10) / 10,
    };
  }

  // ------------------------------------------
  // 业务洞察 & AI 推荐（固定内容，不存 DB）
  // ------------------------------------------

  async getInsights(): Promise<BusinessInsight[]> {
    return [
      { id: generateId(), type: 'trend', category: 'sales', title: 'Q4收入增长趋势分析', description: 'Q4季度收入相比Q3增长23.5%，主要得益于北美市场的强劲表现', impact: 'high', relatedData: { quarter: 'Q4', growth: 23.5, region: '北美' }, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'opportunity', category: 'inventory', title: '高库存产品促销机会', description: "产品'便携充电宝'库存超过8000件，建议开展促销活动清理库存", impact: 'medium', relatedData: { product: '便携充电宝', stock: 8500, suggestedAction: '促销' }, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'anomaly', category: 'customer', title: 'VIP客户订单量下降', description: "VIP客户'John Smith'最近30天订单量下降42%，可能存在流失风险", impact: 'high', relatedData: { customer: 'John Smith', change: -42, period: '30天' }, createdAt: new Date().toISOString() },
    ];
  }

  async getRecommendations(): Promise<AIRecommendation[]> {
    return [
      { id: generateId(), type: 'inventory', priority: 'high', title: '智能无线耳机库存优化建议', description: '基于历史销售数据，建议将智能无线耳机的目标库存从2000件调整为2500件，以应对Q1的需求增长', actionItems: ['增加目标库存量至2500件', '安排供应商在12月前交货', '更新库存预警阈值', '准备季节性促销活动'], expectedImpact: '预计可减少缺货率28%，增加销售额约15万元', createdAt: new Date().toISOString() },
      { id: generateId(), type: 'marketing', priority: 'medium', title: '欧洲市场扩张计划', description: '欧洲市场最近增长18%，建议增加在欧洲的营销投入，重点推广智能手表和无线耳机', actionItems: ['增加在欧洲的广告预算', '建立欧洲本地仓库', '开发多语言网站', '参加欧洲电子展会'], expectedImpact: '预计可增加欧洲市场份额5-8%', createdAt: new Date().toISOString() },
    ];
  }

  async generateBusinessPlan(timeframe: 'quarterly' | 'yearly' = 'quarterly'): Promise<BusinessPlan> {
    const stats = await this.getDashboardStats();
    const recommendations = await this.getRecommendations();

    return {
      timeframe,
      generatedAt: new Date().toISOString(),
      executiveSummary: `基于当前数据分析，${timeframe === 'quarterly' ? '下一季度' : '明年'}预计收入增长15-20%。重点关注北美市场扩张和高库存产品促销。`,
      keyObjectives: ['拓展欧洲和亚洲市场，增加市场份额5%', '增加产品种类15%，引入3个新产品线', '提高客户留存率至95%，建立VIP会员体系', '优化供应链，降低成本10%'],
      actionPlan: recommendations.slice(0, 3),
      riskAnalysis: [
        { risk: '供应链延迟', likelihood: 'medium', mitigation: '寻找备选供应商，建立安全库存' },
        { risk: '市场竞争加剧', likelihood: 'high', mitigation: '加强产品创新和差异化营销' },
        { risk: '汇率波动', likelihood: 'medium', mitigation: '使用金融工具对冲风险' },
      ],
      resourceRequirements: { budget: '500万元', personnel: '增加10名员工', technology: '升级ERP和CRM系统' },
      expectedOutcomes: { revenue: '预计年收入增长20%', profit: '利润率提高3-5个百分点', marketShare: '增加2-3个百分点', customerSatisfaction: '提高至95分' },
    };
  }

  // ------------------------------------------
  // AI 查询接口
  // ------------------------------------------

  async queryData(naturalLanguage: string): Promise<any> {
    const lowerQuery = naturalLanguage.toLowerCase();

    if (lowerQuery.includes('销售') || lowerQuery.includes('收入') || lowerQuery.includes('revenue')) {
      const stats = await this.getDashboardStats();
      const sales = await this.getSalesData(6);
      return {
        type: 'sales_data',
        query: naturalLanguage,
        answer: `当前总营收为 ${new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' }).format(stats.totalRevenue)}，共 ${stats.totalOrders} 个订单。最近6个月销售数据已提供。`,
        data: { stats, salesData: sales },
      };
    }

    if (lowerQuery.includes('产品') || lowerQuery.includes('product')) {
      const products = await this.getProducts();
      const productSales = await this.getProductSales();
      return {
        type: 'product_data',
        query: naturalLanguage,
        answer: `共有 ${products.length} 个产品，产品销售数据已提供。销售额最高的是 ${productSales[0]?.name || '未知'}。`,
        data: { products, productSales },
      };
    }

    if (lowerQuery.includes('客户') || lowerQuery.includes('customer')) {
      const customers = await this.getCustomers();
      const stats = await this.getDashboardStats();
      return {
        type: 'customer_data',
        query: naturalLanguage,
        answer: `当前共有 ${customers.length} 个客户，其中活跃客户 ${stats.activeCustomers} 个。`,
        data: { customers, stats },
      };
    }

    if (lowerQuery.includes('洞察') || lowerQuery.includes('分析') || lowerQuery.includes('insight')) {
      const insights = await this.getInsights();
      return {
        type: 'insights',
        query: naturalLanguage,
        answer: `为您找到 ${insights.length} 个业务洞察，包括趋势分析、机会识别和风险预警。`,
        data: { insights },
      };
    }

    if (lowerQuery.includes('建议') || lowerQuery.includes('推荐') || lowerQuery.includes('recommendation')) {
      const recommendations = await this.getRecommendations();
      return {
        type: 'recommendations',
        query: naturalLanguage,
        answer: `为您生成了 ${recommendations.length} 个AI推荐，包括库存优化、市场扩张等建议。`,
        data: { recommendations },
      };
    }

    const stats = await this.getDashboardStats();
    return {
      type: 'overview',
      query: naturalLanguage,
      answer: '这是业务数据概览。您可以查询销售数据、产品情况、客户信息、业务洞察或AI推荐。',
      data: { stats },
    };
  }

  // ------------------------------------------
  // 行数据转换器
  // ------------------------------------------

  private rowToCustomer(row: Record<string, any>): TradeCustomer {
    return {
      id: row.id,
      name: row.name,
      company: row.company || '',
      industry: row.industry || '',
      country: row.country || '',
      email: row.email || '',
      phone: row.phone || '',
      totalOrders: Math.trunc(fromNumeric(row.total_orders)),
      totalAmount: fromNumeric(row.total_amount),
      tier: row.tier || 'Standard',
      status: row.status || 'active',
      createdAt: timestampToIso(row.created_at),
      lastContact: row.last_contact ? timestampToIso(row.last_contact) : undefined,
      tags: safeParseJSON<string[]>(row.tags, []),
    };
  }

  private rowToProduct(row: Record<string, any>): TradeProduct {
    return {
      id: row.id,
      name: row.name,
      sku: row.sku || '',
      category: row.category || '',
      price: fromNumeric(row.price),
      cost: fromNumeric(row.cost),
      stock: fromNumeric(row.stock),
      description: row.description || '',
      status: row.status || 'active',
      createdAt: timestampToIso(row.created_at),
    };
  }

  private rowToOrder(row: Record<string, any>): TradeOrder {
    const items = safeParseJSON<any[]>(row.items, []);
    const subtotal = items.reduce((sum: number, item: any) => sum + (item.subtotal || 0), 0);
    const tax = subtotal * 0.13;

    return {
      id: row.id,
      orderNo: row.order_number || '',
      customerId: row.customer_id || '',
      customerName: row.customer_name || '',
      items,
      subtotal,
      tax: Math.round(tax * 100) / 100,
      total: fromNumeric(row.total_amount),
      currency: 'CNY',
      status: row.status || 'pending',
      paymentStatus: row.payment_status || 'unpaid',
      shippingAddress: row.shipping_address || '',
      notes: row.notes || undefined,
      createdAt: timestampToIso(row.created_at),
      updatedAt: timestampToIso(row.updated_at),
      expectedDelivery: undefined,
    };
  }

  private rowToSupplier(row: Record<string, any>): TradeSupplier {
    return {
      id: row.id,
      name: row.name || '',
      contactPerson: row.contact_person || '',
      email: row.email || '',
      phone: row.phone || '',
      address: row.address || '',
      country: row.country || '',
      status: row.status || 'active',
      rating: fromNumeric(row.rating),
      products: safeParseJSON<string[]>(row.products, []),
      notes: row.notes || '',
      createdAt: timestampToIso(row.created_at),
      updatedAt: timestampToIso(row.updated_at),
      category: row.category || '其他',
      avgLeadTime: Number(row.avg_lead_time) || 7,
      fulfillmentRate: Number(row.fulfillment_rate) || 95,
    };
  }
}

export const tradeDataManager = new TradeDataManager();
