/**
 * 产品数据管理器 —— PostgreSQL 持久化（trade_products）
 *
 * 参数化读写；价格/成本/库存以 numeric(20,6) 字符串落库，读回转 number。
 */

import { pool } from '@/lib/db/connection';
import { createLogger } from '@/lib/logger';
import {
  execute,
  fromNumeric,
  queryOne,
  queryRows,
  timestampToIso,
  toNumeric,
} from './ledger-writer';

const logger = createLogger('ProductDataManager');

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  status: 'active' | 'inactive' | 'out_of_stock';
  description: string;
  images: string[];
  createdAt: string;
  updatedAt: string;
}

function parseImages(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v));
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

class ProductDataManager {
  private generateId(): string {
    return 'P' + Date.now().toString().slice(-8);
  }

  private rowToProduct(row: Record<string, any>): Product {
    return {
      id: row.id,
      name: row.name,
      sku: row.sku || '',
      category: row.category || '',
      price: fromNumeric(row.price),
      cost: fromNumeric(row.cost),
      stock: fromNumeric(row.stock),
      status: row.status || 'active',
      description: row.description || '',
      images: parseImages(row.images),
      createdAt: timestampToIso(row.created_at),
      updatedAt: timestampToIso(row.updated_at),
    };
  }

  async getAllProducts(): Promise<Product[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM trade_products ORDER BY created_at DESC, id DESC',
    );
    return rows.map((r) => this.rowToProduct(r));
  }

  async getProductById(id: string): Promise<Product | undefined> {
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_products WHERE id = $1',
      [id],
    );
    return row ? this.rowToProduct(row) : undefined;
  }

  async createProduct(data: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>): Promise<Product> {
    const id = this.generateId();
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO trade_products
        (id, name, sku, category, price, cost, stock, status, description, images, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $11)`,
      [
        id,
        data.name ?? '',
        data.sku ?? '',
        data.category ?? '',
        toNumeric(data.price ?? 0),
        toNumeric(data.cost ?? 0),
        toNumeric(data.stock ?? 0),
        data.status ?? 'active',
        data.description ?? '',
        JSON.stringify(data.images ?? []),
        now,
      ],
    );
    const created = await this.getProductById(id);
    if (!created) throw new Error('产品写入后读取失败');
    logger.debug('产品已创建', { id });
    return created;
  }

  async updateProduct(id: string, data: Partial<Product>): Promise<Product | undefined> {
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
    if (data.images !== undefined) push('images', JSON.stringify(data.images));

    if (sets.length === 0) return existing;

    values.push(new Date());
    push('updated_at', values.pop());
    values.push(id);
    await execute(
      pool,
      `UPDATE trade_products SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    return this.getProductById(id);
  }

  async updateStock(id: string, newStock: number): Promise<Product | undefined> {
    let product = await this.updateProduct(id, { stock: newStock });
    if (product) {
      if (newStock === 0 && product.status === 'active') {
        product = await this.updateProduct(id, { status: 'out_of_stock' });
      } else if (newStock > 0 && product.status === 'out_of_stock') {
        product = await this.updateProduct(id, { status: 'active' });
      }
    }
    return product;
  }

  async deleteProduct(id: string): Promise<boolean> {
    const changed = await execute(pool, 'DELETE FROM trade_products WHERE id = $1', [id]);
    return changed > 0;
  }

  async getStats(): Promise<{
    totalProducts: number;
    activeProducts: number;
    totalValue: number;
    outOfStock: number;
  }> {
    const row = await queryOne<Record<string, unknown>>(
      pool,
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status = 'active')::text AS active,
         COUNT(*) FILTER (WHERE status = 'out_of_stock')::text AS oos,
         COALESCE(SUM(price * stock) FILTER (WHERE status = 'active'), 0)::text AS value
       FROM trade_products`,
    );
    return {
      totalProducts: fromNumeric(row?.total),
      activeProducts: fromNumeric(row?.active),
      totalValue: fromNumeric(row?.value),
      outOfStock: fromNumeric(row?.oos),
    };
  }
}

export const productDataManager = new ProductDataManager();
