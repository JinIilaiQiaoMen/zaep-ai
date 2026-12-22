/**
 * PostgreSQL 向量存储集成测试
 *
 * 验证 rag_vectors（Float32 写入 bytea）与 rag_keyword_index 替代 SQLite 动态表后的行为：
 * 写入 / 读取 / 相似度检索 / 混合检索 / collection 隔离 / 维度校验 / 失败抛错。
 */

import { Pool } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';
import { createVectorStore, getVectorStoreType } from '../../src/lib/rag/stores';
import { PostgresVectorStore } from '../../src/lib/rag/stores/postgres-store';
import type { Vector } from '../../src/lib/rag/types';

const connectionString = process.env.TEST_DATABASE_URL;
const describeRag = connectionString ? describe : describe.skip;

const COLLECTION = 'test_collection';

function makeVector(
  id: string,
  values: number[],
  content: string,
  extra: Record<string, unknown> = {},
): Vector {
  return {
    id,
    values,
    content,
    metadata: {
      documentId: (extra.documentId as string) ?? 'doc-1',
      documentName: (extra.documentName as string) ?? '测试文档',
      chunkIndex: (extra.chunkIndex as number) ?? 0,
      startPosition: 0,
      endPosition: content.length,
      ...extra,
    },
  };
}

describeRag('PostgreSQL RAG 向量存储', () => {
  let pool: Pool;
  let store: PostgresVectorStore;

  beforeEach(async () => {
    pool = new Pool({ connectionString, max: 4 });
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool });
    store = new PostgresVectorStore({
      dimension: 4,
      similarityMetric: 'cosine',
      collectionName: COLLECTION,
      pool,
    });
  });

  afterEach(async () => {
    await pool.end();
  });

  it('向量以 Float32 字节写入 bytea，读取无损且元数据完整', async () => {
    const vector = makeVector('v1', [0.5, -0.25, 1, -0.75], 'durable storage engine', {
      documentId: 'doc-1',
      chunkIndex: 2,
    });

    await store.add(vector);

    const loaded = await store.get('v1');
    expect(loaded?.id).toBe('v1');
    expect(loaded?.values).toEqual([0.5, -0.25, 1, -0.75]);
    expect(loaded?.content).toBe('durable storage engine');
    expect(loaded?.metadata.documentId).toBe('doc-1');
    expect(loaded?.metadata.documentName).toBe('测试文档');
    expect(loaded?.metadata.chunkIndex).toBe(2);

    const raw = await pool.query<{ length: number }>(
      'SELECT octet_length(vector) AS length FROM rag_vectors WHERE collection = $1 AND id = $2',
      [COLLECTION, 'v1'],
    );
    expect(raw.rows[0].length).toBe(4 * 4);

    const storedKeywords = await pool.query<{ count: number }>(
      'SELECT COUNT(*)::integer AS count FROM rag_keyword_index WHERE collection = $1 AND vector_id = $2',
      [COLLECTION, 'v1'],
    );
    expect(storedKeywords.rows[0].count).toBeGreaterThan(0);
  });

  it('按余弦相似度返回 topK，得分降序且携带向量', async () => {
    await store.addAll([
      makeVector('a', [1, 0, 0, 0], 'alpha'),
      makeVector('b', [0, 1, 0, 0], 'beta'),
      makeVector('c', [0.7071, 0.7071, 0, 0], 'gamma'),
    ]);

    const results = await store.search([1, 0, 0, 0], 2, 0);
    expect(results).toHaveLength(2);
    expect(results[0].chunk.id).toBe('a');
    expect(results[0].score).toBeGreaterThan(results[1].score);
    expect(results.every((item) => Array.isArray(item.vector) && item.vector.length === 4)).toBe(true);
    expect(results[0].chunk.content).toBe('alpha');

    const limited = await store.search([1, 0, 0, 0], 1, 0.99);
    expect(limited).toHaveLength(1);
    expect(limited[0].chunk.id).toBe('a');
  });

  it('不同 collection 相互隔离，相同 id 不互相覆盖', async () => {
    const other = new PostgresVectorStore({
      dimension: 4,
      collectionName: 'other_collection',
      pool,
    });

    await store.add(makeVector('same-id', [1, 0, 0, 0], '集合 A 内容'));
    await other.add(makeVector('same-id', [0, 1, 0, 0], '集合 B 内容'));

    expect((await store.get('same-id'))?.content).toBe('集合 A 内容');
    expect((await other.get('same-id'))?.content).toBe('集合 B 内容');
    expect(await store.size()).toBe(1);
    expect(await other.size()).toBe(1);

    const results = await store.search([1, 0, 0, 0], 5, 0);
    expect(results.map((item) => item.chunk.id)).toEqual(['same-id']);

    await store.clear();
    expect(await store.size()).toBe(0);
    expect(await other.size()).toBe(1);
    expect((await store.getAll()).length).toBe(0);
  });

  it('混合检索使用 rag_keyword_index 做关键词初筛', async () => {
    await store.addAll([
      makeVector('kw-hit', [0, 1, 0, 0], 'alpha durable storage engine'),
      makeVector('kw-miss', [1, 0, 0, 0], 'gamma delta unrelated'),
    ]);

    const keywords = await pool.query<{ keyword: string; vector_id: string; frequency: number }>(
      'SELECT keyword, vector_id, frequency FROM rag_keyword_index WHERE collection = $1 ORDER BY keyword',
      [COLLECTION],
    );
    expect(keywords.rows.length).toBeGreaterThan(0);
    expect(
      keywords.rows.some((row) => row.keyword === 'durable' && row.vector_id === 'kw-hit'),
    ).toBe(true);
    expect(
      keywords.rows.some(
        (row) => row.vector_id === 'kw-miss' && (row.keyword === 'alpha' || row.keyword === 'durable'),
      ),
    ).toBe(false);

    // 查询向量更接近 kw-miss，但关键词初筛只保留 kw-hit，证明初筛生效
    const results = await store.hybridSearch('alpha durable', [1, 0, 0, 0], 5, 0.3, 0.7);
    expect(results.map((item) => item.chunk.id)).toEqual(['kw-hit']);
    expect(results[0].score).toBeGreaterThan(0);
  });

  it('按 documentId 过滤，删除文档时同步清理关键词索引', async () => {
    await store.addAll([
      makeVector('d1-v1', [1, 0, 0, 0], 'alpha document one', { documentId: 'doc-1' }),
      makeVector('d1-v2', [0, 1, 0, 0], 'beta document one', { documentId: 'doc-1', chunkIndex: 1 }),
      makeVector('d2-v1', [0, 0, 1, 0], 'gamma document two', { documentId: 'doc-2' }),
    ]);

    const filtered = await store.search([1, 0, 0, 0], 10, 0, { documentId: 'doc-1' });
    expect(filtered.map((item) => item.chunk.id).sort()).toEqual(['d1-v1', 'd1-v2']);

    const filteredByKnowledgeBase = await store.search([1, 0, 0, 0], 10, 0, {
      knowledgeBaseId: 'kb-1',
    });
    expect(filteredByKnowledgeBase).toHaveLength(0);

    const removed = await store.deleteByDocumentId('doc-1');
    expect(removed).toBe(2);
    expect(await store.size()).toBe(1);
    expect(await store.get('d1-v1')).toBeUndefined();

    const remainingKeywords = await pool.query<{ count: number }>(
      "SELECT COUNT(*)::integer AS count FROM rag_keyword_index WHERE collection = $1 AND vector_id LIKE 'd1-%'",
      [COLLECTION],
    );
    expect(remainingKeywords.rows[0].count).toBe(0);
  });

  it('查询失败时抛错，而不是返回空结果冒充成功', async () => {
    const brokenPool = {
      query: async () => {
        throw new Error('数据库连接不可用');
      },
      connect: async () => {
        throw new Error('数据库连接不可用');
      },
    } as unknown as Pool;
    const brokenStore = new PostgresVectorStore({
      dimension: 4,
      collectionName: 'broken_collection',
      pool: brokenPool,
    });

    await expect(brokenStore.search([1, 0, 0, 0])).rejects.toThrow('数据库连接不可用');
    await expect(brokenStore.size()).rejects.toThrow('数据库连接不可用');
    await expect(brokenStore.getAll()).rejects.toThrow('数据库连接不可用');
    await expect(brokenStore.hybridSearch('alpha', [1, 0, 0, 0])).rejects.toThrow(
      '数据库连接不可用',
    );
    await expect(brokenStore.get('missing')).rejects.toThrow('数据库连接不可用');
  });

  it('向量维度校验：写入与查询维度不匹配时抛错', async () => {
    await expect(store.add(makeVector('bad', [1, 0, 0], 'too short'))).rejects.toThrow(/维度/);
    await expect(store.search([1, 0, 0])).rejects.toThrow(/维度/);
    await expect(store.hybridSearch('alpha', [1, 0], 5, 0.3, 0.7)).rejects.toThrow(/维度/);

    await store.add(makeVector('ok', [1, 0, 0, 0], 'fine'));
    expect(await store.size()).toBe(1);
  });

  it('同一向量 id 重复写入为幂等 upsert，关键词索引不重复', async () => {
    await store.add(makeVector('repeat', [1, 0, 0, 0], 'alpha beta storage'));
    await store.add(makeVector('repeat', [0, 1, 0, 0], 'alpha beta storage updated'));

    expect(await store.size()).toBe(1);
    const loaded = await store.get('repeat');
    expect(loaded?.values).toEqual([0, 1, 0, 0]);
    expect(loaded?.content).toBe('alpha beta storage updated');

    const keywordRows = await pool.query<{ keyword: string; frequency: number }>(
      'SELECT keyword, frequency FROM rag_keyword_index WHERE collection = $1 AND vector_id = $2 ORDER BY keyword',
      [COLLECTION, 'repeat'],
    );
    expect(keywordRows.rows.map((row) => row.keyword)).toEqual([
      'alpha',
      'beta',
      'storage',
      'updated',
    ]);
  });

  it('向量存储工厂把 sqlite/database 类型切换为 PostgreSQL 实现', async () => {
    const created = createVectorStore({
      type: 'sqlite',
      dimension: 4,
      collectionName: 'factory_collection',
      pool,
    });
    expect(created).toBeInstanceOf(PostgresVectorStore);

    const pgvectorType = createVectorStore({
      type: 'pgvector',
      dimension: 4,
      collectionName: 'factory_collection_db',
      pool,
    });
    expect(pgvectorType).toBeInstanceOf(PostgresVectorStore);

    expect(
      getVectorStoreType({ storageType: 'database', dimension: 4, similarityMetric: 'cosine' }),
    ).toBe('sqlite');

    const memory = createVectorStore({ type: 'memory', dimension: 4 });
    expect(memory.constructor.name).toBe('MemoryVectorStore');
  });

  it('delete 单条向量返回是否存在，并清理关键词索引', async () => {
    await store.add(makeVector('to-delete', [1, 0, 0, 0], 'alpha beta'));
    expect(await store.delete('to-delete')).toBe(true);
    expect(await store.delete('not-exists')).toBe(false);
    expect(await store.size()).toBe(0);

    const keywords = await pool.query<{ count: number }>(
      'SELECT COUNT(*)::integer AS count FROM rag_keyword_index WHERE collection = $1',
      [COLLECTION],
    );
    expect(keywords.rows[0].count).toBe(0);
  });
});
