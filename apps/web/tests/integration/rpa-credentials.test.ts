import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isEncrypted } from '../../src/lib/crypto';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describePostgres = connectionString ? describe : describe.skip;

describePostgres('RPA 凭证加密持久化', () => {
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
    const client = await import('../../src/lib/db-client');
    await client.closeDb();
    await migrationPool.end();
    vi.resetModules();
  });

  it('默认迁移创建 rpa_credentials 专用表并带作用域唯一索引', async () => {
    const columns = await migrationPool.query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'rpa_credentials'
      ORDER BY ordinal_position
    `);
    const indexes = await migrationPool.query<{ indexname: string }>(`
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'rpa_credentials'
    `);

    expect(columns.rows).toEqual(expect.arrayContaining([
      { column_name: 'id', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'tenant_id', data_type: 'character varying', is_nullable: 'YES' },
      { column_name: 'owner_id', data_type: 'character varying', is_nullable: 'YES' },
      { column_name: 'platform', data_type: 'character varying', is_nullable: 'NO' },
      { column_name: 'profile_name', data_type: 'character varying', is_nullable: 'NO' },
      { column_name: 'kind', data_type: 'character varying', is_nullable: 'NO' },
      { column_name: 'payload', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'payload_sha256', data_type: 'character varying', is_nullable: 'NO' },
      { column_name: 'version', data_type: 'integer', is_nullable: 'NO' },
    ]));
    expect(indexes.rows.map((row) => row.indexname)).toContain('rpa_credentials_scope_idx');
  });

  it('保存 cookies 时以 AES 密文落库并可原样读回', async () => {
    const { saveRpaCredential, loadRpaCredential } = await import('../../src/lib/rpa/credential-store');
    const cookies = [
      { name: 'web_session', value: 'plaintext-secret-token', domain: '.xiaohongshu.com' },
    ];
    const scope = {
      platform: 'xiaohongshu',
      profileName: 'default',
      ownerId: 'user-a',
      tenantId: 'org-a',
    };

    await saveRpaCredential(scope, cookies);
    const row = await migrationPool.query<{ payload: string; payload_sha256: string; version: number }>(
      `SELECT payload, payload_sha256, version FROM rpa_credentials
       WHERE platform = $1 AND profile_name = $2 AND owner_id = $3 AND tenant_id = $4`,
      ['xiaohongshu', 'default', 'user-a', 'org-a'],
    );

    expect(row.rows).toHaveLength(1);
    expect(row.rows[0].payload).not.toContain('plaintext-secret-token');
    expect(isEncrypted(row.rows[0].payload)).toBe(true);
    expect(row.rows[0].payload_sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(row.rows[0].version).toBe(1);
    await expect(loadRpaCredential(scope)).resolves.toEqual(cookies);
  });

  it('同一作用域重复保存更新同一行并递增版本', async () => {
    const { saveRpaCredential, loadRpaCredential } = await import('../../src/lib/rpa/credential-store');
    const scope = { platform: 'xiaohongshu', profileName: 'default', ownerId: 'user-a' };

    await saveRpaCredential(scope, [{ name: 'a', value: '1' }]);
    await saveRpaCredential(scope, [{ name: 'a', value: '2' }]);

    const rows = await migrationPool.query<{ version: number; payload: string }>(
      `SELECT version, payload FROM rpa_credentials
       WHERE platform = $1 AND profile_name = $2 AND owner_id = $3`,
      ['xiaohongshu', 'default', 'user-a'],
    );
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0].version).toBe(2);
    await expect(loadRpaCredential(scope)).resolves.toEqual([{ name: 'a', value: '2' }]);
  });

  it('不同 owner 的凭证互不可见', async () => {
    const { saveRpaCredential, loadRpaCredential } = await import('../../src/lib/rpa/credential-store');
    const base = { platform: 'xiaohongshu', profileName: 'default' };

    await saveRpaCredential({ ...base, ownerId: 'user-a' }, [{ name: 'token', value: 'a' }]);
    await saveRpaCredential({ ...base, ownerId: 'user-b' }, [{ name: 'token', value: 'b' }]);

    await expect(loadRpaCredential({ ...base, ownerId: 'user-a' })).resolves.toEqual([
      { name: 'token', value: 'a' },
    ]);
    await expect(loadRpaCredential({ ...base, ownerId: 'user-b' })).resolves.toEqual([
      { name: 'token', value: 'b' },
    ]);
  });

  it('凭证不存在时返回 null，查询故障则拒绝 Promise', async () => {
    const { loadRpaCredential } = await import('../../src/lib/rpa/credential-store');
    await expect(
      loadRpaCredential({ platform: 'xiaohongshu', profileName: 'missing', ownerId: 'user-a' }),
    ).resolves.toBeNull();

    await migrationPool.query('DROP TABLE rpa_credentials');
    await expect(
      loadRpaCredential({ platform: 'xiaohongshu', profileName: 'missing', ownerId: 'user-a' }),
    ).rejects.toThrow();
  });
});
