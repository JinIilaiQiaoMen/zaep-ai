import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

/**
 * 本文件验证「普通业务 Manager 已切换为 PostgreSQL」：
 * 1. index.ts 导出的是真实 Drizzle PG 单例（写入后直接 SQL 可见、重建模块后仍可读）；
 * 2. 代表性 API 路由走真实 PostgreSQL 落库；
 * 3. mockManager.ts / mockPersistence.ts 的 SQLite 与内存实现已删除。
 *
 * 使用专属测试库（zaep_test_1），每个用例前 DROP SCHEMA 重建。
 */

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

const databaseDir = path.resolve(process.cwd(), 'src/storage/database');
const readDatabaseSource = (fileName: string) => readFileSync(path.join(databaseDir, fileName), 'utf8');

async function closeSharedDb(): Promise<void> {
  const { closeDb } = await import('../../src/lib/db-client');
  await closeDb();
}

describePostgres('普通业务 Manager 切换 PostgreSQL', () => {
  let migrationPool: Pool;

  beforeEach(async () => {
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;
    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
  });

  afterEach(async () => {
    await closeSharedDb();
    await migrationPool.end();
    vi.resetModules();
  });

  it('index 导出的 conversationManager 是真实 PG 实现，重建模块后仍可读到数据', async () => {
    const { conversationManager } = await import('../../src/storage/database/index');

    const created = await conversationManager.createConversation({
      agentId: 'pg-conversation-agent',
      userMessage: '你好，PostgreSQL',
      agentResponse: '收到',
    });

    const rows = await migrationPool.query(
      'SELECT id, agent_id, user_message FROM conversations WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      agent_id: 'pg-conversation-agent',
      user_message: '你好，PostgreSQL',
    }]);

    // 关闭连接并重建模块（等价于进程重启），数据仍应从 PostgreSQL 读回
    await closeSharedDb();
    vi.resetModules();
    process.env.DATABASE_URL = connectionString;

    const reloaded = await import('../../src/storage/database/index');
    const found = await reloaded.conversationManager.getConversationById(created.id);

    expect(found?.id).toBe(created.id);
    expect(found?.userMessage).toBe('你好，PostgreSQL');
  });

  it('index 导出的 documentManager 写入 documents 表', async () => {
    const { documentManager } = await import('../../src/storage/database/index');

    const created = await documentManager.createDocument({
      fileName: '产品手册.md',
      filePath: 'uploads/product.md',
      fileType: 'md',
      fileSize: 1024,
      uploadedBy: 'integration-test',
      status: 'analyzed',
    });

    const rows = await migrationPool.query(
      'SELECT id, file_name, uploaded_by FROM documents WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      file_name: '产品手册.md',
      uploaded_by: 'integration-test',
    }]);
  });

  it('index 导出的 conversationBoxManager 写入 conversation_boxes 表', async () => {
    const { conversationBoxManager } = await import('../../src/storage/database/index');

    const created = await conversationBoxManager.createConversationBox({
      title: 'PG 协作盒子',
      createdBy: 'integration-test',
    });

    const rows = await migrationPool.query(
      'SELECT id, title, created_by, status FROM conversation_boxes WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      title: 'PG 协作盒子',
      created_by: 'integration-test',
      status: 'active',
    }]);
  });

  it('index 导出的 departmentManager 写入 departments 表', async () => {
    const { departmentManager } = await import('../../src/storage/database/index');

    const created = await departmentManager.create({
      name: '研发中心',
      description: 'PostgreSQL 部门',
    });

    const rows = await migrationPool.query(
      'SELECT id, name, employee_count FROM departments WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      name: '研发中心',
      employee_count: 0,
    }]);
  });

  it('index 导出的 assetManager 写入 assets 表', async () => {
    const { assetManager } = await import('../../src/storage/database/index');

    const created = await assetManager.create({
      assetNo: 'AST-PG-0001',
      name: 'PostgreSQL 测试笔记本',
      category: '办公设备',
      createdBy: 'integration-test',
    });

    const rows = await migrationPool.query(
      'SELECT id, asset_no, category FROM assets WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      asset_no: 'AST-PG-0001',
      category: '办公设备',
    }]);
  });

  it('chatSessionManager 写入 chat_sessions 表且可读回', async () => {
    const { chatSessionManager } = await import('../../src/storage/database/chatSessionManager');

    const created = await chatSessionManager.createSession({
      title: 'PG 会话',
      agentId: 'pg-agent-session',
      agentName: 'PG 助手',
      lastMessage: '你好',
      messages: [{ role: 'user', content: '你好' }],
    });

    const rows = await migrationPool.query(
      'SELECT id, title, agent_id, message_count FROM chat_sessions WHERE id = $1',
      [created.id],
    );
    expect(rows.rows).toEqual([{
      id: created.id,
      title: 'PG 会话',
      agent_id: 'pg-agent-session',
      message_count: 1,
    }]);

    const sessions = await chatSessionManager.getSessions({ limit: 10 });
    expect(sessions.map((session) => session.id)).toContain(created.id);
    expect(sessions[0].messages).toEqual([{ role: 'user', content: '你好' }]);
  });

  it('aiModelCallLogManager 写入 ai_model_call_logs 表并按 PostgreSQL 汇总', async () => {
    const { aiModelCallLogManager } = await import('../../src/storage/database/index');

    await aiModelCallLogManager.createLog({
      modelId: 'deepseek-chat',
      modelName: 'DeepSeek Chat',
      provider: 'deepseek',
      inputTokens: 100,
      outputTokens: 50,
      totalTokens: 150,
      totalCost: '0.002',
      latency: 120,
      requestType: 'chat',
      success: true,
    });

    const rows = await migrationPool.query(
      'SELECT model_id, total_tokens, success FROM ai_model_call_logs WHERE model_id = $1',
      ['deepseek-chat'],
    );
    expect(rows.rows).toEqual([{
      model_id: 'deepseek-chat',
      total_tokens: 150,
      success: true,
    }]);

    const summary = await aiModelCallLogManager.getUsageSummary({});
    expect(summary.totalRequests).toBe(1);
    expect(summary.totalTokens).toBe(150);
    expect(summary.successRequests).toBe(1);
  });

  it('POST/GET /api/enterprise/departments 走真实 PostgreSQL', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/enterprise/departments/route');

    const response = await route.POST(new NextRequest(
      'http://localhost/api/enterprise/departments',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: '路由部门', description: '来自路由' }),
      },
    ));
    const body = await response.json();

    expect(response.status).toBe(200);
    const rows = await migrationPool.query(
      'SELECT name, status FROM departments WHERE id = $1',
      [body.department.id],
    );
    expect(rows.rows).toEqual([{ name: '路由部门', status: 'active' }]);

    const listResponse = await route.GET(new NextRequest('http://localhost/api/enterprise/departments'));
    const listBody = await listResponse.json();
    expect(listBody.departments.map((department: { id: string }) => department.id))
      .toContain(body.department.id);
  });

  it('POST /api/conversation-boxes 走真实 PostgreSQL', async () => {
    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/conversation-boxes/route');

    const response = await route.POST(new NextRequest(
      'http://localhost/api/conversation-boxes',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: '路由盒子', createdBy: 'router-test' }),
      },
    ));
    const body = await response.json();

    expect(response.status).toBe(201);
    const rows = await migrationPool.query(
      'SELECT title, created_by FROM conversation_boxes WHERE id = $1',
      [body.data.id],
    );
    expect(rows.rows).toEqual([{ title: '路由盒子', created_by: 'router-test' }]);
  });

  it('GET /api/documents/upload 读取 PostgreSQL 中已存在的文档', async () => {
    await migrationPool.query(
      `INSERT INTO documents (id, file_name, file_path, file_type, file_size, uploaded_by, status)
       VALUES ('doc-route-pg', '路由文档.txt', 'uploads/route.txt', 'txt', 12, 'router-test', 'analyzed')`,
    );

    const { NextRequest } = await import('next/server');
    const route = await import('../../src/app/api/documents/upload/route');

    const response = await route.GET(new NextRequest('http://localhost/api/documents/upload'));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.map((document: { id: string }) => document.id)).toContain('doc-route-pg');
  });

  it('mockManager.ts 已删除，index.ts 不再引用内存 mock 实现', () => {
    expect(existsSync(path.join(databaseDir, 'mockManager.ts'))).toBe(false);
    expect(readDatabaseSource('index.ts')).not.toMatch(/mockManager/);
  });

  it('mockPersistence.ts 不再包含 better-sqlite3 与 SQLite 内存写实现', () => {
    const source = readDatabaseSource('mockPersistence.ts');

    expect(source).not.toMatch(/better-sqlite3/);
    expect(source).not.toMatch(/INSERT OR REPLACE/);
    expect(source).not.toMatch(/runMigrations/);
    // 保留已切换为 PostgreSQL 的 agent_api_configs 三个异步导出
    expect(source).toMatch(/export async function saveAgentApiConfig/);
    expect(source).toMatch(/export async function deleteAgentApiConfig/);
    expect(source).toMatch(/export async function loadAgentApiConfigs/);
  });

  it('chatSessionManager 与 aiModelCallLogManager 不再使用 SQLite 或内存数组', () => {
    for (const fileName of ['chatSessionManager.ts', 'aiModelCallLogManager.ts']) {
      const source = readDatabaseSource(fileName);
      expect(source, fileName).not.toMatch(/better-sqlite3/);
      expect(source, fileName).not.toMatch(/db\.execute\(/);
    }
    expect(readDatabaseSource('aiModelCallLogManager.ts')).not.toMatch(/mockLogs/);
  });
});
