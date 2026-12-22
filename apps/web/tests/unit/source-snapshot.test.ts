import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { classifySourcePath, createSourceSnapshot } from '../../scripts/migration-source.mjs';

const cleanup: string[] = [];

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function workspace() {
  const root = await mkdtemp(path.join(tmpdir(), 'zaep-source-test-'));
  cleanup.push(root);
  const sourceDir = path.join(root, 'data');
  const targetDir = path.join(root, 'snapshot');
  await mkdir(sourceDir, { recursive: true });
  return { sourceDir, targetDir };
}

describe('源文件分类', () => {
  it('识别权威数据、归档项和未知文件', () => {
    expect(classifySourcePath('users.json')).toMatchObject({ action: 'import', target: 'postgresql' });
    expect(classifySourcePath('uploads/kb_default/a.txt')).toMatchObject({ action: 'import', target: 's3' });
    expect(classifySourcePath('metrics.json')).toMatchObject({ action: 'exclude' });
    expect(classifySourcePath('_backup_before_restore_20261003/users.json')).toMatchObject({ action: 'exclude' });
    expect(() => classifySourcePath('unexpected.json')).toThrow(/UNKNOWN_SOURCE/);
  });
});

describe('一致性源快照', () => {
  it('备份包含未 checkpoint 的 WAL 数据，并复制持久文件及哈希清单', async () => {
    const { sourceDir, targetDir } = await workspace();
    const mainPath = path.join(sourceDir, 'zaep.db');
    const db = new Database(mainPath);
    db.pragma('journal_mode = WAL');
    db.exec('CREATE TABLE agents (id TEXT PRIMARY KEY, name TEXT)');
    db.prepare('INSERT INTO agents VALUES (?, ?)').run('agent-wal', '来自 WAL');
    const sourceJson = JSON.stringify({ users: [{ id: 'u1' }] });
    await writeFile(path.join(sourceDir, 'users.json'), sourceJson);
    await mkdir(path.join(sourceDir, 'uploads', 'kb_default'), { recursive: true });
    await writeFile(path.join(sourceDir, 'uploads', 'kb_default', 'a.txt'), '持久文件');
    await writeFile(path.join(sourceDir, 'metrics.json'), '{"cache":true}');
    await mkdir(path.join(sourceDir, '_backup_before_restore_20261003'), { recursive: true });
    await writeFile(path.join(sourceDir, '_backup_before_restore_20261003', 'users.json'), '不得导入');

    try {
      const manifest = await createSourceSnapshot({ sourceDir, targetDir });
      db.close();

      const snapshotDb = new Database(path.join(targetDir, 'zaep.db'), { readonly: true });
      expect(snapshotDb.prepare('SELECT name FROM agents WHERE id = ?').get('agent-wal')).toEqual({ name: '来自 WAL' });
      snapshotDb.close();
      expect(await readFile(path.join(targetDir, 'users.json'), 'utf8')).toBe(sourceJson);
      expect(await readFile(path.join(targetDir, 'uploads', 'kb_default', 'a.txt'), 'utf8')).toBe('持久文件');
      expect(manifest.entries).toEqual(expect.arrayContaining([
        expect.objectContaining({ path: 'zaep.db', target: 'postgresql', sha256: expect.stringMatching(/^[a-f0-9]{64}$/) }),
        expect.objectContaining({ path: 'users.json', target: 'postgresql' }),
        expect.objectContaining({ path: 'uploads/kb_default/a.txt', target: 's3' }),
      ]));
      expect(manifest.entries.some((entry: { path: string }) => entry.path.includes('_backup_before_restore'))).toBe(false);
      expect(manifest.entries.some((entry: { path: string }) => entry.path === 'metrics.json')).toBe(false);
    } finally {
      if (db.open) db.close();
    }
  });

  it('遇到未登记文件时失败且不生成可执行快照清单', async () => {
    const { sourceDir, targetDir } = await workspace();
    await writeFile(path.join(sourceDir, 'unknown.json'), '[]');

    await expect(createSourceSnapshot({ sourceDir, targetDir })).rejects.toThrow(/UNKNOWN_SOURCE.*unknown\.json/);
    await expect(readFile(path.join(targetDir, 'manifest.json'), 'utf8')).rejects.toThrow();
  });
});
