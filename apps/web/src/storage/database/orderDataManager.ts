/**
 * 订单数据管理器 —— PostgreSQL 持久化（trade_orders）
 *
 * 该 Manager 是 /api/orders 的轻量订单视图；权威交易单据在 salesOrderDataManager。
 * 本文件只做参数化读写，统一 numeric 六位小数与 timestamptz → ISO 的对外契约。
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

const logger = createLogger('OrderDataManager');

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
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  paymentStatus: 'unpaid' | 'paid' | 'partial' | 'refunded';
  shippingAddress: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/** jsonb 列读回即数组/对象；兼容历史文本 */
function parseItems(raw: unknown): OrderItem[] {
  if (Array.isArray(raw)) return raw as OrderItem[];
  if (typeof raw !== 'string' || raw.trim() === '') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderItem[]) : [];
  } catch {
    return [];
  }
}

class OrderDataManager {
  private generateId(): string {
    return 'ORD' + Date.now().toString().slice(-8);
  }

  private generateOrderNumber(): string {
    const now = new Date();
    const year = now.getFullYear();
    const seq = Date.now().toString().slice(-4);
    return `ORD-${year}-${seq}`;
  }

  private rowToOrder(row: Record<string, any>): Order {
    return {
      id: row.id,
      orderNumber: row.order_number || '',
      customerId: row.customer_id || '',
      customerName: row.customer_name || '',
      items: parseItems(row.items),
      totalAmount: fromNumeric(row.total_amount),
      status: row.status || 'pending',
      paymentStatus: row.payment_status || 'unpaid',
      shippingAddress: row.shipping_address || '',
      notes: row.notes || '',
      createdAt: timestampToIso(row.created_at),
      updatedAt: timestampToIso(row.updated_at),
    };
  }

  async getAllOrders(): Promise<Order[]> {
    const rows = await queryRows<Record<string, any>>(
      pool,
      'SELECT * FROM trade_orders ORDER BY created_at DESC, id DESC',
    );
    return rows.map((r) => this.rowToOrder(r));
  }

  async getOrderById(id: string): Promise<Order | undefined> {
    const row = await queryOne<Record<string, any>>(
      pool,
      'SELECT * FROM trade_orders WHERE id = $1',
      [id],
    );
    return row ? this.rowToOrder(row) : undefined;
  }

  async createOrder(data: Omit<Order, 'id' | 'orderNumber' | 'createdAt' | 'updatedAt'>): Promise<Order> {
    const id = this.generateId();
    const now = new Date();
    await execute(
      pool,
      `INSERT INTO trade_orders
        (id, order_number, customer_id, customer_name, items, total_amount, status,
         payment_status, shipping_address, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, $11, $11)`,
      [
        id,
        this.generateOrderNumber(),
        data.customerId ?? '',
        data.customerName ?? '',
        JSON.stringify(data.items ?? []),
        toNumeric(data.totalAmount ?? 0),
        data.status ?? 'pending',
        data.paymentStatus ?? 'unpaid',
        data.shippingAddress ?? '',
        data.notes ?? '',
        now,
      ],
    );
    const created = await this.getOrderById(id);
    if (!created) throw new Error('订单写入后读取失败');
    logger.debug('订单已创建', { id });
    return created;
  }

  async updateOrder(id: string, data: Partial<Order>): Promise<Order | undefined> {
    const existing = await this.getOrderById(id);
    if (!existing) return undefined;

    const sets: string[] = [];
    const values: unknown[] = [];
    const push = (column: string, value: unknown) => {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    };

    if (data.customerName !== undefined) push('customer_name', data.customerName);
    if (data.totalAmount !== undefined) push('total_amount', toNumeric(data.totalAmount));
    if (data.status !== undefined) push('status', data.status);
    if (data.paymentStatus !== undefined) push('payment_status', data.paymentStatus);
    if (data.shippingAddress !== undefined) push('shipping_address', data.shippingAddress);
    if (data.notes !== undefined) push('notes', data.notes);
    if (data.items !== undefined) push('items', JSON.stringify(data.items));

    if (sets.length === 0) return existing;

    values.push(new Date());
    push('updated_at', values.pop());
    values.push(id);
    await execute(
      pool,
      `UPDATE trade_orders SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
    return this.getOrderById(id);
  }

  async updateOrderStatus(id: string, status: Order['status']): Promise<Order | undefined> {
    return this.updateOrder(id, { status });
  }

  async updatePaymentStatus(id: string, paymentStatus: Order['paymentStatus']): Promise<Order | undefined> {
    return this.updateOrder(id, { paymentStatus });
  }

  async deleteOrder(id: string): Promise<boolean> {
    const changed = await execute(pool, 'DELETE FROM trade_orders WHERE id = $1', [id]);
    return changed > 0;
  }

  async getStats(): Promise<{
    totalOrders: number;
    pendingOrders: number;
    totalRevenue: number;
    shippedOrders: number;
  }> {
    const row = await queryOne<Record<string, unknown>>(
      pool,
      `SELECT
         COUNT(*)::text AS total,
         COUNT(*) FILTER (WHERE status = 'pending')::text AS pending,
         COUNT(*) FILTER (WHERE status = 'shipped')::text AS shipped,
         COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid' AND status != 'cancelled'), 0)::text AS revenue
       FROM trade_orders`,
    );
    return {
      totalOrders: fromNumeric(row?.total),
      pendingOrders: fromNumeric(row?.pending),
      totalRevenue: fromNumeric(row?.revenue),
      shippedOrders: fromNumeric(row?.shipped),
    };
  }
}

export const orderDataManager = new OrderDataManager();
