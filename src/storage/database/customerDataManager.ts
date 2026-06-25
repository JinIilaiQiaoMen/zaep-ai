/**
 * 客户数据管理器 - 基于 SQLite 持久化存储
 *
 * 修复：原来使用内存 Map 存储，服务器重启后所有修改丢失
 * 现已切换到 SQLite 数据库，数据写入 data/zaep.db 文件永久保存
 * 仅在表为空时 seed 初始数据，保证首次启动有演示数据
 */

import { getDb } from "@/lib/coze-compat";
import { createLogger } from "@/lib/logger";

const logger = createLogger("CustomerDataManager");

export interface TradeCustomer {
  id: string;
  name: string;
  company: string;
  industry: string;
  country: string;
  email: string;
  phone: string;
  score?: number;
  source?: string;
  notes?: string;
  tier?: "VIP" | "Premium" | "Standard";
  totalOrders?: number;
  totalAmount?: number;
  status: "active" | "inactive" | "converted" | "lost";
  lifecycleStage: "lead" | "prospect" | "customer" | "churned";
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

// 初始客户数据（仅在数据库表为空时写入）
const SEED_CUSTOMERS: TradeCustomer[] = [
  {
    id: "C001",
    name: "张伟",
    company: "上海科技有限公司",
    industry: "电子科技",
    country: "中国",
    email: "zhangwei@example.com",
    phone: "+86 138 0000 0001",
    totalOrders: 12,
    totalAmount: 320000,
    tier: "Premium",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2024-03-05",
    lastContact: "2024-03-04",
    tags: ["高潜力", "展会线索"],
    score: 8,
  },
  {
    id: "C002",
    name: "John Smith",
    company: "Tech Solutions Inc.",
    industry: "Software",
    country: "USA",
    email: "john.smith@example.com",
    phone: "+1 555 123 4567",
    totalOrders: 28,
    totalAmount: 850000,
    tier: "VIP",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2023-06-15",
    lastContact: "2024-03-03",
    tags: ["北美", "长期合作"],
    score: 9,
  },
  {
    id: "C003",
    name: "田中太郎",
    company: "東京商事株式会社",
    industry: "贸易",
    country: "日本",
    email: "tanaka@example.jp",
    phone: "+81 3 1234 5678",
    totalOrders: 18,
    totalAmount: 580000,
    tier: "Premium",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2023-09-20",
    lastContact: "2024-03-01",
    tags: ["日本市场", "分销商"],
    score: 8,
  },
  {
    id: "C004",
    name: "李明",
    company: "深圳创新科技",
    industry: "智能制造",
    country: "中国",
    email: "liming@example.com",
    phone: "+86 139 0000 0004",
    totalOrders: 45,
    totalAmount: 1250000,
    tier: "VIP",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2021-03-01",
    lastContact: "2024-03-01",
    tags: ["长期合作", "大客户"],
    score: 10,
  },
  {
    id: "C005",
    name: "Emma Wilson",
    company: "Global Trade Ltd.",
    industry: "Import/Export",
    country: "UK",
    email: "emma.wilson@example.co.uk",
    phone: "+44 20 7123 4567",
    totalOrders: 28,
    totalAmount: 680000,
    tier: "Premium",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2023-01-15",
    lastContact: "2024-02-28",
    tags: ["欧洲市场", "分销商"],
    score: 8,
  },
  {
    id: "C006",
    name: "王芳",
    company: "北京数据服务",
    industry: "数据服务",
    country: "中国",
    email: "wangfang@example.com",
    phone: "+86 136 0000 0006",
    totalOrders: 8,
    totalAmount: 180000,
    tier: "Standard",
    status: "inactive",
    lifecycleStage: "churned",
    createdAt: "2022-06-01",
    lastContact: "2023-12-01",
    tags: ["流失风险"],
    score: 4,
  },
  {
    id: "C007",
    name: "Michael Brown",
    company: "Enterprise Solutions",
    industry: "Enterprise",
    country: "USA",
    email: "michael.brown@example.com",
    phone: "+1 555 987 6543",
    totalOrders: 15,
    totalAmount: 420000,
    tier: "Premium",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2023-11-10",
    lastContact: "2024-02-27",
    tags: ["推荐", "中型企业"],
    score: 7,
  },
  {
    id: "C008",
    name: "陈静",
    company: "杭州数字营销",
    industry: "数字营销",
    country: "中国",
    email: "chenjing@example.com",
    phone: "+86 137 0000 0008",
    totalOrders: 35,
    totalAmount: 890000,
    tier: "Premium",
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2022-09-01",
    lastContact: "2024-03-05",
    tags: ["数字营销", "KA客户"],
    score: 9,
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
      const count = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers").get() as { cnt: number };
      if (count.cnt > 0) return;

      logger.info("客户数据表为空，开始 seed...");
      const stmt = db.prepare(`
        INSERT INTO trade_customers (id, name, company, industry, country, email, phone, score, source, notes, tier, totalOrders, totalAmount, status, lifecycleStage, createdAt, lastContact, tags)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const c of SEED_CUSTOMERS) {
        stmt.run(
          c.id, c.name, c.company, c.industry, c.country, c.email, c.phone,
          c.score || 5, c.source || "", c.notes || "",
          c.tier || "Standard", c.totalOrders || 0, c.totalAmount || 0,
          c.status, c.lifecycleStage || "customer", c.createdAt, c.lastContact || null,
          JSON.stringify(c.tags)
        );
      }
      logger.info("客户数据 seed 完成");
    } catch (error) {
      logger.error("客户数据 seed 失败:", error);
    }
  })();

  return seedPromise;
}

class CustomerDataManager {
  constructor() {
    ensureSeedData().catch(err => logger.error("CustomerDataManager seed 初始化失败:", err));
  }

  private generateId(): string {
    return "C" + Date.now().toString().slice(-8);
  }

  private rowToCustomer(row: any): TradeCustomer {
    return {
      id: row.id,
      name: row.name,
      company: row.company || "",
      industry: row.industry || "",
      country: row.country || "",
      email: row.email || "",
      phone: row.phone || "",
      score: row.score ?? 5,
      source: row.source || "",
      notes: row.notes || "",
      tier: row.tier || "Standard",
      totalOrders: row.totalOrders || 0,
      totalAmount: row.totalAmount || 0,
      status: row.status || "active",
      lifecycleStage: row.lifecycleStage || "customer",
      createdAt: row.createdAt || row.created_at || "",
      lastContact: row.lastContact || row.last_contact || undefined,
      tags: safeParseJSON<string[]>(row.tags, []),
    };
  }

  async getAllCustomers(): Promise<TradeCustomer[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const rows = db.prepare("SELECT * FROM trade_customers ORDER BY createdAt DESC").all() as any[];
    return rows.map(r => this.rowToCustomer(r));
  }

  async getCustomerById(id: string): Promise<TradeCustomer | undefined> {
    const db = await getDb(null);
    await ensureSeedData();
    const row = db.prepare("SELECT * FROM trade_customers WHERE id = ?").get(id) as any;
    return row ? this.rowToCustomer(row) : undefined;
  }

  async searchCustomers(keyword: string): Promise<TradeCustomer[]> {
    const db = await getDb(null);
    await ensureSeedData();
    const k = `%${keyword}%`;
    const rows = db.prepare(`
      SELECT * FROM trade_customers
      WHERE name LIKE ? OR company LIKE ? OR email LIKE ? OR industry LIKE ? OR country LIKE ?
      ORDER BY createdAt DESC
    `).all(k, k, k, k, k) as any[];
    return rows.map(r => this.rowToCustomer(r));
  }

  async createCustomer(data: Omit<TradeCustomer, "id" | "createdAt">): Promise<TradeCustomer> {
    const db = await getDb(null);
    const id = this.generateId();
    const createdAt = new Date().toISOString().split("T")[0];

    db.prepare(`
      INSERT INTO trade_customers (id, name, company, industry, country, email, phone, score, source, notes, tier, totalOrders, totalAmount, status, lifecycleStage, createdAt, lastContact, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.name ?? "", data.company ?? "", data.industry ?? "", data.country ?? "", data.email ?? "", data.phone ?? "",
      data.score ?? 5, data.source ?? null, data.notes ?? null,
      data.tier ?? "Standard", data.totalOrders ?? 0, data.totalAmount ?? 0,
      data.status ?? "active", data.lifecycleStage ?? "customer", createdAt, data.lastContact ?? null,
      JSON.stringify(data.tags ?? [])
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
      score: data.score, source: data.source, notes: data.notes,
      tier: data.tier, totalOrders: data.totalOrders, totalAmount: data.totalAmount,
      status: data.status, lifecycleStage: data.lifecycleStage,
      lastContact: data.lastContact,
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

  async batchCreateCustomers(dataList: Omit<TradeCustomer, "id" | "createdAt">[]): Promise<TradeCustomer[]> {
    const created: TradeCustomer[] = [];
    for (const data of dataList) {
      const c = await this.createCustomer(data);
      created.push(c);
    }
    return created;
  }

  async getStats() {
    const db = await getDb(null);
    await ensureSeedData();

    const total = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers").get() as { cnt: number };
    const active = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers WHERE status = 'active'").get() as { cnt: number };
    const inactive = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers WHERE status = 'inactive'").get() as { cnt: number };
    const vip = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers WHERE tier = 'VIP'").get() as { cnt: number };
    const premium = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers WHERE tier = 'Premium'").get() as { cnt: number };
    const standard = db.prepare("SELECT COUNT(*) as cnt FROM trade_customers WHERE tier = 'Standard'").get() as { cnt: number };
    const revenue = db.prepare("SELECT COALESCE(SUM(totalAmount), 0) as total FROM trade_customers").get() as { total: number };

    return {
      total: total.cnt,
      active: active.cnt,
      inactive: inactive.cnt,
      vipCount: vip.cnt,
      premiumCount: premium.cnt,
      standardCount: standard.cnt,
      totalRevenue: revenue.total,
    };
  }
}

export const customerDataManager = new CustomerDataManager();
