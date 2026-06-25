/**
 * 产品数据管理器 - 基于 SQLite 持久化存储
 *
 * 修复：原来使用内存 Map 存储，服务器重启后所有修改丢失
 * 现已切换到 SQLite 数据库，数据写入 data/zaep.db 文件永久保存
 * 仅在表为空时 seed 初始数据，保证首次启动有演示数据
 */

import { getDb } from "@/lib/coze-compat";
import { createLogger } from "@/lib/logger";

const logger = createLogger("ProductDataManager");

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  status: "active" | "inactive" | "out_of_stock";
  description: string;
  images: string[];
  createdAt: string;
  updatedAt: string;
}

const SEED_PRODUCTS: Product[] = [
  {
    id: "P001",
    name: "智能无线耳机 Pro",
    sku: "TW-001",
    category: "电子产品",
    price: 299.99,
    cost: 120.00,
    stock: 500,
    status: "active",
    description: "高品质无线蓝牙耳机，支持主动降噪",
    images: [],
    createdAt: "2024-01-15",
    updatedAt: "2024-03-01",
  },
  {
    id: "P002",
    name: "便携充电宝 20000mAh",
    sku: "PB-002",
    category: "电子产品",
    price: 49.99,
    cost: 18.00,
    stock: 1200,
    status: "active",
    description: "大容量便携式移动电源，支持快充",
    images: [],
    createdAt: "2024-01-20",
    updatedAt: "2024-03-05",
  },
  {
    id: "P003",
    name: "智能家居套装",
    sku: "SM-003",
    category: "智能家居",
    price: 199.99,
    cost: 85.00,
    stock: 0,
    status: "out_of_stock",
    description: "包含智能灯泡、插座、温湿度传感器的完整套装",
    images: [],
    createdAt: "2024-02-01",
    updatedAt: "2024-02-28",
  },
  {
    id: "P004",
    name: "防水运动手表",
    sku: "WT-004",
    category: "手表",
    price: 149.99,
    cost: 55.00,
    stock: 300,
    status: "active",
    description: "50米防水，支持心率监测和GPS定位",
    images: [],
    createdAt: "2024-02-10",
    updatedAt: "2024-03-02",
  },
  {
    id: "P005",
    name: "旧款蓝牙音箱",
    sku: "SP-005",
    category: "电子产品",
    price: 79.99,
    cost: 30.00,
    stock: 150,
    status: "inactive",
    description: "已停产的旧款产品",
    images: [],
    createdAt: "2023-12-01",
    updatedAt: "2024-01-15",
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
      const count = db.prepare("SELECT COUNT(*) as cnt FROM trade_products").get() as { cnt: number };
      if (count.cnt > 0) return;

      logger.info("产品数据表为空，开始 seed...");
      const stmt = db.prepare(`
        INSERT INTO trade_products (id, name, sku, category, price, cost, stock, status, description, images, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const p of SEED_PRODUCTS) {
        stmt.run(
          p.id, p.name, p.sku, p.category, p.price, p.cost, p.stock,
          p.status, p.description, JSON.stringify(p.images || []),
          p.createdAt, p.updatedAt
        );
      }
      logger.info("产品数据 seed 完成");
    } catch (error) {
      logger.error("产品数据 seed 失败:", error);
    }
  })();

  return seedPromise;
}

class ProductDataManager {
  constructor() {
    ensureSeedData().catch(err => logger.error("ProductDataManager seed 初始化失败:", err));
  }

  private generateId(): string {
    return "P" + Date.now().toString().slice(-8);
  }

  private rowToProduct(row: any): Product {
    return {
      id: row.id,
      name: row.name,
      sku: row.sku || "",
      category: row.category || "",
      price: row.price || 0,
      cost: row.cost || 0,
      stock: row.stock || 0,
      status: row.status || "active",
      description: row.description || "",
      images: safeParseJSON<string[]>(row.images, []),
      createdAt: row.createdAt || row.created_at || "",
      updatedAt: row.updatedAt || row.updated_at || "",
    };
  }

  async getAllProducts(): Promise<Product[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_products ORDER BY createdAt DESC").all() as any[];
    return rows.map(r => this.rowToProduct(r));
  }

  async getProductById(id: string): Promise<Product | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_products WHERE id = ?").get(id) as any;
    return row ? this.rowToProduct(row) : undefined;
  }

  async createProduct(data: Omit<Product, "id" | "createdAt" | "updatedAt">): Promise<Product> {
    const db = await getDb(null);
    const id = this.generateId();
    const now = new Date().toISOString().split("T")[0];

    db.prepare(`
      INSERT INTO trade_products (id, name, sku, category, price, cost, stock, status, description, images, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.name, data.sku || "", data.category || "",
      data.price || 0, data.cost || 0, data.stock || 0,
      data.status || "active", data.description || "",
      JSON.stringify(data.images || []),
      now, now
    );

    return (await this.getProductById(id))!;
  }

  async updateProduct(id: string, data: Partial<Product>): Promise<Product | undefined> {
    const db = await getDb(null);
    const existing = await this.getProductById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: any[] = [];

    const fields: Record<string, any> = {
      name: data.name, sku: data.sku, category: data.category,
      price: data.price, cost: data.cost, stock: data.stock,
      status: data.status, description: data.description,
      images: data.images ? JSON.stringify(data.images) : undefined,
    };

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
    db.prepare(`UPDATE trade_products SET ${sets.join(", ")} WHERE id = ?`).run(...values);
    return this.getProductById(id);
  }

  async updateStock(id: string, newStock: number): Promise<Product | undefined> {
    let product = await this.updateProduct(id, { stock: newStock });
    if (product) {
      if (newStock === 0 && product.status === "active") {
        product = await this.updateProduct(id, { status: "out_of_stock" });
      } else if (newStock > 0 && product.status === "out_of_stock") {
        product = await this.updateProduct(id, { status: "active" });
      }
    }
    return product;
  }

  async deleteProduct(id: string): Promise<boolean> {
    const db = await getDb(null);
    const result = db.prepare("DELETE FROM trade_products WHERE id = ?").run(id);
    return result.changes > 0;
  }

  async getStats() {
    const db = await getDb(null);
    await ensureSeedData();

    const total = db.prepare("SELECT COUNT(*) as cnt FROM trade_products").get() as { cnt: number };
    const active = db.prepare("SELECT COUNT(*) as cnt FROM trade_products WHERE status = 'active'").get() as { cnt: number };
    const oos = db.prepare("SELECT COUNT(*) as cnt FROM trade_products WHERE status = 'out_of_stock'").get() as { cnt: number };
    const value = db.prepare("SELECT COALESCE(SUM(price * stock), 0) as total FROM trade_products WHERE status = 'active'").get() as { total: number };

    return {
      totalProducts: total.cnt,
      activeProducts: active.cnt,
      totalValue: value.total,
      outOfStock: oos.cnt,
    };
  }
}

export const productDataManager = new ProductDataManager();
