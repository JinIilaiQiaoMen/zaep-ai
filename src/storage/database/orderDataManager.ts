/**
 * 订单数据管理器 - 基于 SQLite 持久化存储
 *
 * 修复：原来使用内存 Map 存储，服务器重启后所有修改丢失
 * 现已切换到 SQLite 数据库，数据写入 data/zaep.db 文件永久保存
 * 仅在表为空时 seed 初始数据，保证首次启动有演示数据
 */

import { getDb } from "@/lib/coze-compat";
import { createLogger } from "@/lib/logger";

const logger = createLogger("OrderDataManager");

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  items: OrderItem[];
  totalAmount: number;
  status: "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "partial" | "refunded";
  shippingAddress: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

const SEED_ORDERS: Order[] = [
  {
    id: "ORD001",
    orderNumber: "ORD-2024-0001",
    customerId: "C004",
    customerName: "深圳创新科技",
    items: [
      { id: "1-1", productId: "P001", productName: "智能无线耳机 Pro", sku: "TW-001", quantity: 100, price: 299.99 },
      { id: "1-2", productId: "P002", productName: "便携充电宝 20000mAh", sku: "PB-002", quantity: 200, price: 49.99 },
    ],
    totalAmount: 39997.00,
    status: "delivered",
    paymentStatus: "paid",
    shippingAddress: "深圳市南山区科技园123号",
    notes: "重要客户订单，请优先处理",
    createdAt: "2024-02-15",
    updatedAt: "2024-02-28",
  },
  {
    id: "ORD002",
    orderNumber: "ORD-2024-0002",
    customerId: "C005",
    customerName: "Global Trade Ltd.",
    items: [
      { id: "2-1", productId: "P004", productName: "防水运动手表", sku: "WT-004", quantity: 50, price: 149.99 },
    ],
    totalAmount: 7499.50,
    status: "shipped",
    paymentStatus: "paid",
    shippingAddress: "123 Business Ave, London, UK",
    notes: "国际快递，需要报关文件",
    createdAt: "2024-03-01",
    updatedAt: "2024-03-03",
  },
  {
    id: "ORD003",
    orderNumber: "ORD-2024-0003",
    customerId: "C001",
    customerName: "上海科技有限公司",
    items: [
      { id: "3-1", productId: "P001", productName: "智能无线耳机 Pro", sku: "TW-001", quantity: 50, price: 299.99 },
    ],
    totalAmount: 14999.50,
    status: "processing",
    paymentStatus: "unpaid",
    shippingAddress: "上海市浦东新区张江高科技园区",
    notes: "",
    createdAt: "2024-03-05",
    updatedAt: "2024-03-05",
  },
  {
    id: "ORD004",
    orderNumber: "ORD-2024-0004",
    customerId: "C006",
    customerName: "北京数据服务",
    items: [
      { id: "4-1", productId: "P002", productName: "便携充电宝 20000mAh", sku: "PB-002", quantity: 300, price: 49.99 },
      { id: "4-2", productId: "P004", productName: "防水运动手表", sku: "WT-004", quantity: 100, price: 149.99 },
    ],
    totalAmount: 29996.00,
    status: "confirmed",
    paymentStatus: "paid",
    shippingAddress: "北京市海淀区中关村",
    notes: "老客户返单",
    createdAt: "2024-03-08",
    updatedAt: "2024-03-08",
  },
  {
    id: "ORD005",
    orderNumber: "ORD-2024-0005",
    customerId: "C002",
    customerName: "测试客户",
    items: [],
    totalAmount: 0,
    status: "cancelled",
    paymentStatus: "refunded",
    shippingAddress: "",
    notes: "测试订单，已取消",
    createdAt: "2024-03-10",
    updatedAt: "2024-03-10",
  },
];

function safeParseJSON<T>(jsonStr: string | null | undefined, fallback: T): T {
  if (!jsonStr) return fallback;
  try { return JSON.parse(jsonStr); } catch { return fallback; }
}

let seedPromise: Promise<void> | null = null;

async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const db = await getDb(null);
      const count = db.prepare("SELECT COUNT(*) as cnt FROM trade_orders").get() as { cnt: number };
      if (count.cnt > 0) return;

      logger.info("订单数据表为空，开始 seed...");
      const stmt = db.prepare(`
        INSERT INTO trade_orders (id, orderNumber, customerId, customerName, items, totalAmount, status, paymentStatus, shippingAddress, notes, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const o of SEED_ORDERS) {
        stmt.run(
          o.id, o.orderNumber, o.customerId, o.customerName,
          JSON.stringify(o.items), o.totalAmount,
          o.status, o.paymentStatus, o.shippingAddress, o.notes,
          o.createdAt, o.updatedAt
        );
      }
      logger.info("订单数据 seed 完成");
    } catch (error) {
      logger.error("订单数据 seed 失败:", error);
    }
  })();

  return seedPromise;
}

class OrderDataManager {
  constructor() {
    ensureSeedData().catch(err => logger.error("OrderDataManager seed 初始化失败:", err));
  }

  private generateId(): string {
    return "ORD" + Date.now().toString().slice(-8);
  }

  private generateOrderNumber(): string {
    const now = new Date();
    const year = now.getFullYear();
    const seq = Date.now().toString().slice(-4);
    return `ORD-${year}-${seq}`;
  }

  private rowToOrder(row: any): Order {
    return {
      id: row.id,
      orderNumber: row.orderNumber || "",
      customerId: row.customerId || "",
      customerName: row.customerName || "",
      items: safeParseJSON<OrderItem[]>(row.items, []),
      totalAmount: row.totalAmount || 0,
      status: row.status || "pending",
      paymentStatus: row.paymentStatus || "unpaid",
      shippingAddress: row.shippingAddress || "",
      notes: row.notes || "",
      createdAt: row.createdAt || row.created_at || "",
      updatedAt: row.updatedAt || row.updated_at || "",
    };
  }

  async getAllOrders(): Promise<Order[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_orders ORDER BY createdAt DESC").all() as any[];
    return rows.map(r => this.rowToOrder(r));
  }

  async getOrderById(id: string): Promise<Order | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_orders WHERE id = ?").get(id) as any;
    return row ? this.rowToOrder(row) : undefined;
  }

  async createOrder(data: Omit<Order, "id" | "orderNumber" | "createdAt" | "updatedAt">): Promise<Order> {
    const db = await getDb(null);
    const id = this.generateId();
    const now = new Date().toISOString().split("T")[0];

    db.prepare(`
      INSERT INTO trade_orders (id, orderNumber, customerId, customerName, items, totalAmount, status, paymentStatus, shippingAddress, notes, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, this.generateOrderNumber(), data.customerId, data.customerName,
      JSON.stringify(data.items || []), data.totalAmount,
      data.status || "pending", data.paymentStatus || "unpaid",
      data.shippingAddress || "", data.notes || "",
      now, now
    );

    return (await this.getOrderById(id))!;
  }

  async updateOrder(id: string, data: Partial<Order>): Promise<Order | undefined> {
    const db = await getDb(null);
    const existing = await this.getOrderById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      customerName: data.customerName,
      totalAmount: data.totalAmount,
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

    if (sets.length === 0) return existing;

    sets.push("updatedAt = ?");
    values.push(new Date().toISOString().split("T")[0]);

    values.push(id);
    db.prepare(`UPDATE trade_orders SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getOrderById(id);
  }

  async updateOrderStatus(id: string, status: Order["status"]): Promise<Order | undefined> {
    return this.updateOrder(id, { status });
  }

  async updatePaymentStatus(id: string, paymentStatus: Order["paymentStatus"]): Promise<Order | undefined> {
    return this.updateOrder(id, { paymentStatus });
  }

  async deleteOrder(id: string): Promise<boolean> {
    const db = await getDb(null);
    const result = db.prepare("DELETE FROM trade_orders WHERE id = ?").run(id);
    return result.changes > 0;
  }

  async getStats() {
    const db = await getDb(null);
    await ensureSeedData();

    const total = db.prepare("SELECT COUNT(*) as cnt FROM trade_orders").get() as { cnt: number };
    const pending = db.prepare("SELECT COUNT(*) as cnt FROM trade_orders WHERE status = 'pending'").get() as { cnt: number };
    const shipped = db.prepare("SELECT COUNT(*) as cnt FROM trade_orders WHERE status = 'shipped'").get() as { cnt: number };
    const revenue = db.prepare("SELECT COALESCE(SUM(totalAmount), 0) as total FROM trade_orders WHERE paymentStatus = 'paid' AND status != 'cancelled'").get() as { total: number };

    return {
      totalOrders: total.cnt,
      pendingOrders: pending.cnt,
      totalRevenue: revenue.total,
      shippedOrders: shipped.cnt,
    };
  }
}

export const orderDataManager = new OrderDataManager();
