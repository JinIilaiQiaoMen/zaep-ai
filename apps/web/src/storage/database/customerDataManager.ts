/**
 * 客户数据管理器 —— PostgreSQL 持久化（trade_customers）
 *
 * 说明：trade_customers 权威表只覆盖主字段；历史 API 还暴露 score / source / notes
 * 三个 CRM 扩展字段，0001 迁移尚未建列（改迁移不在本任务授权范围）。
 * 为不丢数据、也不静默丢弃字段，这三个低频非交易字段写入白名单表
 * app_state_records（collection = trade_customer_extra），与客户行为同一事务提交，
 * 读取时合并回 API 响应。后续若补齐 trade_customers 列，可直接迁移这批扩展记录。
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
  timestampToIsoOrNull,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('CustomerDataManager');

/** CRM 扩展字段在 app_state_records 白名单中的 collection 名 */
const CUSTOMER_EXTRA_COLLECTION = 'trade_customer_extra';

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
  tier?: 'VIP' | 'Premium' | 'Standard';
  totalOrders?: number;
  totalAmount?: number;
  status: 'active' | 'inactive' | 'converted' | 'lost';
  lifecycleStage: 'lead' | 'prospect' | 'customer' | 'churned';
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

interface CustomerExtra {
  score?: number;
  source?: string;
  notes?: string;
}

function parseStringList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

function parseExtra(raw: unknown): CustomerExtra {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as CustomerExtra;
    } catch {
      return {};
    }
  }
  return raw as CustomerExtra;
}

async function updaterExtra(
  client: PoolClient,
  customerId: string,
  extra: CustomerExtra,
): Promise<void> {
  await execute(
    client,
    `INSERT INTO app_state_records (collection, record_id, payload, version, created_at, updated_at)
     VALUES ($1, $2, $3::jsonb, 1, now(), now())
     ON CONFLICT (collection, record_id) DO UPDATE SET
       payload = EXCLUDED.payload,
       version = app_state_records.version + 1,
       updated_at = now()`,
    [CUSTOMER_EXTRA_COLLECTION, customerId, JSON.stringify(extra)],
  );
}

class CustomerDataManager {
  private generateId(): string {
    return 'C' + Date.now().toString().slice(-8);
  }

  private async loadExtras(ids?: string[]): Promise<Map<string, CustomerExtra>> {
    const rows = ids && ids.length > 0
      ? await queryRows<{ record_id: string; payload: unknown }>(
          pool,
          `SELECT record_id, payload FROM app_state_records
           WHERE collection = $1 AND record_id = ANY($2::text[])`,
          [CUSTOMER_EXTRA_COLLECTION, ids],
        )
      : await queryRows<{ record_id: string; payload: unknown }>(
          pool,
          'SELECT record_id, payload FROM app_state_records WHERE collection = $1',
          [CUSTOMER_EXTRA_COLLECTION],
        );
    const map = new Map<string, CustomerExtra>();
    for (const row of rows) map.set(String(row.record_id), parseExtra(row.payload));
    return map;
  }

  private rowToCustomer(row: Record<string, any>, extra: CustomerExtra = {}): TradeCustomer {
    return {
      id: row.id,
      name: row.name,
      company: row.company || '',
      industry: row.industry || '',
      country: row.country || '',
      email: row.email || '',
      phone: row.phone || '',
      score: extra.score ?? 5,
      source: extra.source ?? '',
      notes: extra.notes ?? '',
      tier: row.tier || 'Standard',
      totalOrders: fromNumeric(row.total_orders),
      totalAmount: fromNumeric(row.total_amount),
      status: row.status || 'active',
      lifecycleStage: row.lifecycle_stage || 'customer',
      createdAt: timestampToIso(row.created_at),
      lastContact: timestampToIsoOrNull(row.last_contact) ?? undefined,
      tags: parseStringList(row.tags),
    };
  }

  async getAllCustomers(): Promise<TradeCustomer[]> {
    const [rows, extras] = await Promise.all([
      queryRows<Record<string, any>>(
        pool,
        'SELECT * FROM trade_customers ORDER BY created_at DESC, id DESC',
      ),
      this.loadExtras(),
    ]);
    return rows.map((r) => this.rowToCustomer(r, extras.get(String(r.id))));
  }

  async getCustomerById(id: string): Promise<TradeCustomer | undefined> {
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_customers WHERE id = $1',
      [id],
    );
    if (!row) return undefined;
    const extras = await this.loadExtras([id]);
    return this.rowToCustomer(row, extras.get(id));
  }

  async searchCustomers(keyword: string): Promise<TradeCustomer[]> {
    const k = `%${keyword}%`;
    const [rows, extras] = await Promise.all([
      queryRows<Record<string, any>>(
        pool,
        `SELECT * FROM trade_customers
         WHERE name ILIKE $1 OR company ILIKE $1 OR email ILIKE $1 OR industry ILIKE $1 OR country ILIKE $1
         ORDER BY created_at DESC, id DESC`,
        [k],
      ),
      this.loadExtras(),
    ]);
    return rows.map((r) => this.rowToCustomer(r, extras.get(String(r.id))));
  }

  async createCustomer(data: Omit<TradeCustomer, 'id' | 'createdAt'>): Promise<TradeCustomer> {
    const id = this.generateId();
    const createdAt = new Date();

    await withTransaction(async (client) => {
      await execute(
        client,
        `INSERT INTO trade_customers
          (id, name, company, industry, country, email, phone, tier, total_orders, total_amount,
           status, lifecycle_stage, created_at, last_contact, tags)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb)`,
        [
          id,
          data.name ?? '',
          data.company ?? '',
          data.industry ?? '',
          data.country ?? '',
          data.email ?? '',
          data.phone ?? '',
          data.tier ?? 'Standard',
          Math.max(0, Math.trunc(Number(data.totalOrders) || 0)),
          toNumeric(data.totalAmount ?? 0),
          data.status ?? 'active',
          data.lifecycleStage ?? 'customer',
          createdAt,
          data.lastContact ?? null,
          JSON.stringify(data.tags ?? []),
        ],
      );

      const extra: CustomerExtra = {};
      if (data.score !== undefined) extra.score = Number(data.score);
      if (data.source !== undefined) extra.source = String(data.source);
      if (data.notes !== undefined) extra.notes = String(data.notes);
      if (Object.keys(extra).length > 0) await updaterExtra(client, id, extra);
    });

    const created = await this.getCustomerById(id);
    if (!created) throw new Error('客户写入后读取失败');
    logger.debug('客户已创建', { id });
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
      if (data.lifecycleStage !== undefined) push('lifecycle_stage', data.lifecycleStage);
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

      if (data.score !== undefined || data.source !== undefined || data.notes !== undefined) {
        const currentRow = await queryOne<{ payload: unknown }>(
          client,
          'SELECT payload FROM app_state_records WHERE collection = $1 AND record_id = $2',
          [CUSTOMER_EXTRA_COLLECTION, id],
        );
        const next: CustomerExtra = { ...parseExtra(currentRow?.payload) };
        if (data.score !== undefined) next.score = Number(data.score);
        if (data.source !== undefined) next.source = String(data.source);
        if (data.notes !== undefined) next.notes = String(data.notes);
        await updaterExtra(client, id, next);
      }

      return true;
    });

    if (!updated) return undefined;
    return this.getCustomerById(id);
  }

  async deleteCustomer(id: string): Promise<boolean> {
    return withTransaction(async (client) => {
      const changed = await execute(client, 'DELETE FROM trade_customers WHERE id = $1', [id]);
      if (changed > 0) {
        await execute(
          client,
          'DELETE FROM app_state_records WHERE collection = $1 AND record_id = $2',
          [CUSTOMER_EXTRA_COLLECTION, id],
        );
      }
      return changed > 0;
    });
  }

  async batchCreateCustomers(dataList: Omit<TradeCustomer, 'id' | 'createdAt'>[]): Promise<TradeCustomer[]> {
    const created: TradeCustomer[] = [];
    for (const data of dataList) {
      created.push(await this.createCustomer(data));
    }
    return created;
  }

  async getStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    vipCount: number;
    premiumCount: number;
    standardCount: number;
    totalRevenue: number;
  }> {
    const row = await queryOne<Record<string, unknown>>(
      pool,
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status = 'active')::text AS active,
         COUNT(*) FILTER (WHERE status = 'inactive')::text AS inactive,
         COUNT(*) FILTER (WHERE tier = 'VIP')::text AS vip,
         COUNT(*) FILTER (WHERE tier = 'Premium')::text AS premium,
         COUNT(*) FILTER (WHERE tier = 'Standard')::text AS standard,
         COALESCE(SUM(total_amount), 0)::text AS revenue
       FROM trade_customers`,
    );
    return {
      total: fromNumeric(row?.total),
      active: fromNumeric(row?.active),
      inactive: fromNumeric(row?.inactive),
      vipCount: fromNumeric(row?.vip),
      premiumCount: fromNumeric(row?.premium),
      standardCount: fromNumeric(row?.standard),
      totalRevenue: fromNumeric(row?.revenue),
    };
  }
}

export const customerDataManager = new CustomerDataManager();
