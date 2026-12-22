import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('长尾 JSON 路由迁移到 app_state_records', () => {
  let pool: Pool;

  beforeEach(async () => {
    process.env.DATABASE_URL = connectionString;
    pool = new Pool({ connectionString, max: 4 });
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool });
  });

  afterEach(async () => {
    await pool.end();
  });

  it('bills 路由把账单写入 app_state_records，而非本地 JSON', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/bills/route');

    const response = await route.POST(new NextRequest('http://localhost/api/bills', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ organizationId: 'org-1', type: 'subscription', planId: 'free', amount: 0 }),
    }));
    const body = await response.json();
    expect(response.status).toBe(201);

    const rows = await pool.query(
      "SELECT collection, record_id, payload FROM app_state_records WHERE collection = $1",
      ['billing.bills'],
    );
    expect(rows.rowCount).toBe(1);
    const payload = rows.rows[0].payload;
    expect(payload.data.bills).toHaveLength(1);
    expect(payload.data.bills[0].id).toBe(body.data?.id ?? body.id);
    expect(payload.data.bills[0].organizationId).toBe('org-1');
  });

  it('conversations/feedback 路由把反馈写入 app_state_records', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/conversations/feedback/route');

    const response = await route.POST(new NextRequest('http://localhost/api/conversations/feedback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conversationId: 'conv-1', messageId: 'msg-1', rating: 'positive' }),
    }));
    expect(response.status).toBe(201);

    const rows = await pool.query(
      "SELECT payload FROM app_state_records WHERE collection = $1",
      ['conversations.feedback'],
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].payload.data).toHaveLength(1);
    expect(rows.rows[0].payload.data[0].conversationId).toBe('conv-1');
  });

  it('support/tickets 路由把工单写入 app_state_records', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/support/tickets/route');

    const response = await route.POST(new NextRequest('http://localhost/api/support/tickets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'create', subject: '验收工单', description: '测试', userId: 'u-1' }),
    }));
    expect(response.status).toBe(201);

    const rows = await pool.query(
      "SELECT payload FROM app_state_records WHERE collection = $1",
      ['support.tickets'],
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].payload.data.tickets).toHaveLength(1);
    expect(rows.rows[0].payload.data.tickets[0].subject).toBe('验收工单');
  });

  it('subscriptions 路由把订阅写 app_state 并更新 organizations 表套餐', async () => {
    await pool.query(
      "INSERT INTO organizations (id, name, slug, plan, max_users, max_agents, features, is_active, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())",
      ['org-sub-1', '测试组织', 'test-org-sub', 'free', 3, 2, JSON.stringify([]), true],
    );

    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/subscriptions/route');
    const response = await route.POST(new NextRequest('http://localhost/api/subscriptions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'subscribe', organizationId: 'org-sub-1', planId: 'basic' }),
    }));
    expect(response.status).toBe(201);

    const rows = await pool.query(
      "SELECT payload FROM app_state_records WHERE collection = $1",
      ['billing.subscriptions'],
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].payload.data.subscriptions).toHaveLength(1);

    const org = await pool.query(
      "SELECT plan, max_users, max_agents FROM organizations WHERE id = $1",
      ['org-sub-1'],
    );
    expect(org.rows[0]).toMatchObject({ plan: 'basic', max_users: 10, max_agents: 10 });
  });

  it('dashboard/stats 路由把最近使用活动写入 app_state_records', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/dashboard/stats/route');

    const response = await route.POST(new NextRequest('http://localhost/api/dashboard/stats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: '智能体', href: '/agents', type: 'feature' }),
    }));
    expect(response.status).toBe(200);

    const rows = await pool.query(
      "SELECT payload FROM app_state_records WHERE collection = $1",
      ['dashboard.activities'],
    );
    expect(rows.rowCount).toBe(1);
    expect(rows.rows[0].payload.data).toHaveLength(1);
    expect(rows.rows[0].payload.data[0].href).toBe('/agents');

    const getResp = await route.GET(new NextRequest('http://localhost/api/dashboard/stats'));
    const body = await getResp.json();
    expect(body.success).toBe(true);
    expect(body.recentUsed).toHaveLength(1);
    expect(body.recentUsed[0].href).toBe('/agents');
  });
});
