import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('统一业务 Manager 的 PostgreSQL 持久化', () => {
  let migrationPool: Pool;

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    process.env.DATABASE_PATH = ':memory:';
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
  });

  afterEach(async () => {
    const client = await import('../../src/lib/db-client');
    await client.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  it('agentManager 保留调用方提供的 id 并写入 agents', async () => {
    const { agentManager } = await import('../../src/storage/database/index');

    const created = await agentManager.createAgent({
      id: 'postgres-manager-agent',
      name: 'PostgreSQL Agent',
      role: 'integration-test',
    });

    const result = await migrationPool.query(
      'SELECT id, name, role, is_active FROM agents WHERE id = $1',
      [created.id],
    );
    expect(created.id).toBe('postgres-manager-agent');
    expect(result.rows).toEqual([{
      id: 'postgres-manager-agent',
      name: 'PostgreSQL Agent',
      role: 'integration-test',
      is_active: true,
    }]);
  });

  it('taskManager 为兼容旧 API 的可选字段写入默认值', async () => {
    const { taskManager } = await import('../../src/storage/database/index');

    const created = await taskManager.createTask({ title: 'PostgreSQL Task' });

    const result = await migrationPool.query(
      `SELECT id, title, description, status, priority, created_by, metadata
       FROM tasks WHERE id = $1`,
      [created.id],
    );
    expect(result.rows).toEqual([{
      id: created.id,
      title: 'PostgreSQL Task',
      description: '',
      status: 'pending',
      priority: 'medium',
      created_by: 'user',
      metadata: {},
    }]);
  });

  it('knowledgeBaseManager 省略 type 时持久化为 individual', async () => {
    const { knowledgeBaseManager } = await import('../../src/storage/database/index');

    const created = await knowledgeBaseManager.createKnowledgeBase({
      name: 'PostgreSQL Knowledge Base',
    });

    const result = await migrationPool.query(
      `SELECT id, name, type, document_count, is_active
       FROM knowledge_bases WHERE id = $1`,
      [created.id],
    );
    expect(result.rows).toEqual([{
      id: created.id,
      name: 'PostgreSQL Knowledge Base',
      type: 'individual',
      document_count: 0,
      is_active: true,
    }]);
  });

  it('agentManager.getAll 保留 isActive 过滤契约', async () => {
    const { agentManager } = await import('../../src/storage/database/index');
    const active = await agentManager.createAgent({ name: 'Active', role: 'test' });
    await agentManager.createAgent({ name: 'Inactive', role: 'test', isActive: false });

    const result = await agentManager.getAll({ filters: { isActive: true } });

    expect(result.map((agent) => agent.id)).toEqual([active.id]);
  });

  it('agentManager.getStats 返回 PostgreSQL 中的总数和启用数', async () => {
    const { agentManager } = await import('../../src/storage/database/index');
    await agentManager.createAgent({ name: 'Active', role: 'test' });
    await agentManager.createAgent({ name: 'Inactive', role: 'test', isActive: false });

    await expect(agentManager.getStats()).resolves.toEqual({ total: 2, active: 1 });
  });

  it('taskManager.getAll 保留 status 过滤契约', async () => {
    const { taskManager } = await import('../../src/storage/database/index');
    await taskManager.createTask({ title: 'Pending' });
    const running = await taskManager.createTask({ title: 'Running', status: 'in_progress' });

    const result = await taskManager.getAll({ status: 'in_progress' });

    expect(result.map((task) => task.id)).toEqual([running.id]);
  });

  it('taskManager.getTaskStats 保留 running 统计别名', async () => {
    const { taskManager } = await import('../../src/storage/database/index');
    await taskManager.createTask({ title: 'Running', status: 'in_progress' });

    const stats = await taskManager.getTaskStats();

    expect(stats).toMatchObject({ total: 1, inProgress: 1, running: 1 });
  });

  it('knowledgeBaseManager.getAll 读取 PostgreSQL 中的知识库', async () => {
    const { knowledgeBaseManager } = await import('../../src/storage/database/index');
    const created = await knowledgeBaseManager.createKnowledgeBase({ name: 'Persisted KB' });

    const result = await knowledgeBaseManager.getAll();

    expect(result.map((kb) => kb.id)).toEqual([created.id]);
  });

  it('API 配置 POST 路由保留响应契约并写入 PostgreSQL', async () => {
    const { agentManager } = await import('../../src/storage/database/index');
    const agent = await agentManager.createAgent({
      id: 'api-config-route-agent',
      name: 'API Config Route Agent',
      role: 'integration-test',
      capabilities: ['existing-capability'],
    });
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/agents/[id]/api-configs/route');

    const response = await route.POST(new NextRequest(
      `http://localhost/api/agents/${agent.id}/api-configs`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: 'postgres-api-config',
          name: 'Customer API',
          url: 'https://example.test/customers',
          method: 'POST',
          headers: { 'x-test': 'persisted' },
        }),
      },
    ), { params: Promise.resolve({ id: agent.id }) });
    const body = await response.json();
    const rows = await migrationPool.query(
      `SELECT id, agent_id, name, type, url, method, headers, is_active,
              timeout, retry_count, rate_limit
       FROM agent_api_configs WHERE id = $1`,
      ['postgres-api-config'],
    );
    const updatedAgent = await agentManager.getAgentById(agent.id);

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      success: true,
      config: {
        id: 'postgres-api-config',
        agentId: agent.id,
        name: 'Customer API',
        type: 'REST',
        method: 'POST',
      },
      message: 'API 配置已创建，能力已同步',
    });
    expect(rows.rows).toEqual([{
      id: 'postgres-api-config',
      agent_id: agent.id,
      name: 'Customer API',
      type: 'REST',
      url: 'https://example.test/customers',
      method: 'POST',
      headers: { 'x-test': 'persisted' },
      is_active: true,
      timeout: 30000,
      retry_count: 0,
      rate_limit: 60,
    }]);
    expect(updatedAgent?.capabilities).toEqual(['existing-capability', 'Customer API']);
  });

  it('API 配置 GET 路由返回 PostgreSQL 中已存在的配置', async () => {
    const { agentManager } = await import('../../src/storage/database/index');
    const agent = await agentManager.createAgent({
      id: 'api-config-get-agent',
      name: 'API Config Get Agent',
      role: 'integration-test',
    });
    await migrationPool.query(
      `INSERT INTO agent_api_configs
        (id, agent_id, name, url, method, headers, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::timestamptz)`,
      [
        'persisted-api-config', agent.id, 'Persisted API',
        'https://example.test/persisted', 'GET',
        JSON.stringify({ authorization: 'Bearer test' }),
        '2026-01-02T03:04:05.000Z',
      ],
    );
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/agents/[id]/api-configs/route');

    const response = await route.GET(new NextRequest(
      `http://localhost/api/agents/${agent.id}/api-configs`,
    ), { params: Promise.resolve({ id: agent.id }) });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ success: true, count: 1 });
    expect(body.configs).toEqual([expect.objectContaining({
      id: 'persisted-api-config',
      agentId: agent.id,
      name: 'Persisted API',
      type: 'REST',
      url: 'https://example.test/persisted',
      method: 'GET',
      headers: { authorization: 'Bearer test' },
      isActive: true,
      createdAt: '2026-01-02T03:04:05.000Z',
    })]);
  });

  it('API 配置查询失败时 GET 路由返回 500 而非空列表', async () => {
    const { agentManager } = await import('../../src/storage/database/index');
    const agent = await agentManager.createAgent({
      id: 'api-config-error-agent',
      name: 'API Config Error Agent',
      role: 'integration-test',
    });
    await migrationPool.query('DROP TABLE agent_api_configs');
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/agents/[id]/api-configs/route');

    const response = await route.GET(new NextRequest(
      `http://localhost/api/agents/${agent.id}/api-configs`,
    ), { params: Promise.resolve({ id: agent.id }) });
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(body).toEqual({ error: '获取 API 配置失败' });
  });
});
