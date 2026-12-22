// @vitest-environment node
/**
 * app_state_records 白名单仓库 + 配置 stores 的 PG 集成测试（RED → GREEN）
 *
 * 验收重点：
 * 1. getAppState / putAppState / deleteAppState / listAppState 全部落 PostgreSQL；
 * 2. 记录级 sha256 校验和：payload 被篡改时读取必须失败；
 * 3. 乐观锁：version 不匹配必须抛出冲突；
 * 4. 白名单：身份/权限/凭证/库存/订单/财务/幂等/审批集合必须拒绝；
 * 5. AI 模型配置、数据源配置改存 app_state_records，不再写 data/*.json。
 */
import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('p3 app_state_records 白名单仓库与配置 stores', () => {
  let migrationPool: Pool;
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    vi.resetModules();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaep-app-state-'));
    originalCwd = fs.realpathSync(process.cwd());
    process.env.DATABASE_URL = connectionString;
    process.env.TEST_DATABASE_URL = connectionString;

    migrationPool = new Pool({ connectionString, max: 2 });
    await migrationPool.query('DROP SCHEMA public CASCADE');
    await migrationPool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool: migrationPool });
    // 迁移文件从 process.cwd() 读取，迁移完成后切换 cwd，用于捕获旧实现的本地 JSON 写
    process.chdir(tmpDir);
  });

  afterEach(async () => {
    try {
      const client = await import('../../src/lib/db-client');
      await client.closeDb();
    } catch {
      // 忽略：部分 RED 用例尚未触发数据库连接
    }
    await migrationPool.end();
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    vi.resetModules();
  });

  it('put/get/list/delete 全链路写入 PostgreSQL，并保存校验和与版本', async () => {
    const state = await import('../../src/lib/persistence/app-state');
    const collection = state.APP_STATE_COLLECTIONS.UI_PREFERENCES;

    const created = await state.putAppState(collection, 'layout', { theme: 'dark', sidebar: 240 });
    expect(created).toMatchObject({ collection, recordId: 'layout', version: 1 });
    expect(created.payload).toEqual({ theme: 'dark', sidebar: 240 });
    expect(created.checksum).toMatch(/^[0-9a-f]{64}$/);

    const rows = await migrationPool.query(
      'SELECT collection, record_id, version, payload, created_at, updated_at FROM app_state_records WHERE collection = $1 AND record_id = $2',
      [collection, 'layout'],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].version).toBe(1);
    expect(rows.rows[0].payload.sha256).toBe(created.checksum);
    expect(rows.rows[0].payload.data).toEqual({ theme: 'dark', sidebar: 240 });

    const fetched = await state.getAppState(collection, 'layout');
    expect(fetched?.payload).toEqual({ theme: 'dark', sidebar: 240 });
    expect(fetched?.version).toBe(1);

    await state.putAppState(collection, 'language', { locale: 'zh-CN' });
    const list = await state.listAppState(collection);
    expect(list.map((record: any) => record.recordId)).toEqual(['language', 'layout']);

    const removed = await state.deleteAppState(collection, 'layout');
    expect(removed).toBe(true);
    expect(await state.getAppState(collection, 'layout')).toBeNull();
  });

  it('白名单拒绝身份/权限/凭证/库存/订单/财务/幂等/审批集合', async () => {
    const state = await import('../../src/lib/persistence/app-state');
    const forbiddenCollections = [
      'identity.users',
      'auth.sessions',
      'rbac.permissions',
      'inventory.ledger',
      'trade.orders',
      'finance.settlements',
      'trade.idempotency',
      'mcp.approvals',
    ];

    for (const collection of forbiddenCollections) {
      await expect(state.putAppState(collection, 'x', { any: true })).rejects.toThrow(/白名单|禁止/);
      await expect(state.getAppState(collection, 'x')).rejects.toThrow(/白名单|禁止/);
      await expect(state.listAppState(collection)).rejects.toThrow(/白名单|禁止/);
      await expect(state.deleteAppState(collection, 'x')).rejects.toThrow(/白名单|禁止/);
    }

    const rows = await migrationPool.query('SELECT count(*)::int AS cnt FROM app_state_records');
    expect(rows.rows[0].cnt).toBe(0);
  });

  it('乐观锁：version 不匹配时抛冲突且不覆盖新版本', async () => {
    const state = await import('../../src/lib/persistence/app-state');
    const collection = state.APP_STATE_COLLECTIONS.AI_MODEL_CONFIGS;

    await state.putAppState(collection, 'catalog', { models: ['a'] });
    const second = await state.putAppState(collection, 'catalog', { models: ['a', 'b'] }, { expectedVersion: 1 });
    expect(second.version).toBe(2);

    await expect(
      state.putAppState(collection, 'catalog', { models: ['stale'] }, { expectedVersion: 1 }),
    ).rejects.toMatchObject({ name: 'AppStateVersionConflictError' });

    const current = await state.getAppState(collection, 'catalog');
    expect(current?.version).toBe(2);
    expect(current?.payload).toEqual({ models: ['a', 'b'] });

    await expect(state.deleteAppState(collection, 'catalog', { expectedVersion: 1 })).rejects.toMatchObject({
      name: 'AppStateVersionConflictError',
    });
  });

  it('记录级 sha256 校验和：payload 被篡改后读取必须失败', async () => {
    const state = await import('../../src/lib/persistence/app-state');
    const collection = state.APP_STATE_COLLECTIONS.DATASOURCE_CONFIGS;

    await state.putAppState(collection, 'configs', { datasources: ['aiqicha'] });
    await migrationPool.query(
      'UPDATE app_state_records SET payload = $3::jsonb WHERE collection = $1 AND record_id = $2',
      [collection, 'configs', JSON.stringify({ sha256: '0'.repeat(64), data: { datasources: ['amap'] } })],
    );

    await expect(state.getAppState(collection, 'configs')).rejects.toMatchObject({ name: 'AppStateChecksumError' });
    await expect(state.listAppState(collection)).rejects.toMatchObject({ name: 'AppStateChecksumError' });
  });

  it('AI 模型配置改存 app_state_records，不再创建 data/ai-models.json', async () => {
    const modelStore = await import('../../src/lib/ai-model-store');

    const hydrated = await modelStore.hydrateAiModelStore();
    expect(hydrated.length).toBeGreaterThan(0);

    const added = await modelStore.addModel({
      id: 'model-integration-test',
      name: '集成测试模型',
      provider: 'deepseek',
      providerName: 'DeepSeek',
      type: 'chat',
      modelName: 'deepseek-chat',
      speed: 'fast',
      costPer1kInput: 0,
      costPer1kOutput: 0,
      maxTokens: 4096,
      contextWindow: 32000,
      status: 'standby',
      capabilities: {
        chat: true, streaming: true, functionCalling: false, vision: false,
        codeGeneration: false, longContext: false, reasoning: false, jsonMode: false,
      },
      endpoint: 'https://api.deepseek.com',
      authType: 'bearer_token',
      authHeader: 'Authorization',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(added.id).toBe('model-integration-test');

    const rows = await migrationPool.query(
      'SELECT payload FROM app_state_records WHERE collection = $1 AND record_id = $2',
      ['ai.model.configs', 'catalog'],
    );
    expect(rows.rows).toHaveLength(1);
    const modelIds = rows.rows[0].payload.data.models.map((model: any) => model.id);
    expect(modelIds).toContain('model-integration-test');

    const reloaded = await modelStore.hydrateAiModelStore();
    expect(reloaded.map((model: any) => model.id)).toContain('model-integration-test');
    expect(fs.existsSync(path.join(tmpDir, 'data', 'ai-models.json'))).toBe(false);
  });

  it('数据源配置改存 app_state_records，读取仍支持脱敏与启用判断', async () => {
    const datasourceStore = await import('../../src/lib/datasource-store');

    const configs = await datasourceStore.hydrateDataSourceStore();
    expect(configs.length).toBeGreaterThan(0);

    const updated = await datasourceStore.updateDataSourceConfig('ds-amap', {
      config: { apiKey: 'abcdefgh12345678' },
      enabled: true,
    });
    expect(updated?.enabled).toBe(true);

    const rows = await migrationPool.query(
      'SELECT payload FROM app_state_records WHERE collection = $1 AND record_id = $2',
      ['datasource.configs', 'configs'],
    );
    expect(rows.rows).toHaveLength(1);
    const persisted = rows.rows[0].payload.data.configs as any[];
    const amap = persisted.find((config) => config.id === 'ds-amap');
    expect(amap.config.apiKey).toBe('abcdefgh12345678');

    await datasourceStore.hydrateDataSourceStore();
    const masked = datasourceStore.getDataSourceConfigsWithMaskedKeys();
    const maskedAmap = masked.find((config) => config.id === 'ds-amap');
    expect(maskedAmap?.config.apiKey).toBe('abcd****5678');
    expect(datasourceStore.getEnabledConfigByName('amap')?.id).toBe('ds-amap');
    expect(fs.existsSync(path.join(tmpDir, 'data', 'datasource-configs.json'))).toBe(false);
  });
});
