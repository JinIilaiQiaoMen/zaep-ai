// @vitest-environment node
/**
 * 存储类路由持久化集成测试：S3 对象存储 + PostgreSQL 业务引用/向量
 *
 * 覆盖范围（严格按迁移方案 p5 验收）：
 *  1. /api/documents/upload：文件进 S3，storage_objects 记录 sha256/业务引用，解析临时目录在 os.tmpdir 且被清理；
 *  2. S3 故障时上传返回 5xx，且不得留下 storage_objects / documents 半截记录；
 *  3. /api/knowledge：向量写入 rag_vectors + rag_keyword_index（collection=knowledge），并能按 query 检索；
 *  4. /api/knowledge/upload：原始文件进 S3、解析临时文件清理、向量落 PG；
 *  5. /api/knowledge/bases：不再写本地 JSON（源码断言 + 行为断言），写入失败返回 5xx 不假成功；
 *  6. /api/knowledge/ocr：saveToFile 时文件进 S3，而不是 public/uploads。
 *
 * 假 S3 服务为进程内 node:http 实现（参考 storage-s3.test.ts），不依赖 MinIO 容器。
 */

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Pool } from 'pg';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describeRoutes = connectionString ? describe : describe.skip;

const BUCKET = 'zaep-routes-bucket';
const TEMP_DIR_PREFIX = 'zaep-tmp-';
const REPO_ROOT = process.cwd();

interface FakeStoredObject {
  body: Buffer;
  contentType?: string;
  metadata: Record<string, string>;
  etag: string;
}

function sha256Hex(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function md5Hex(data: Buffer): string {
  return createHash('md5').update(data).digest('hex');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 进程内假 S3 服务：实现 PutObject / HeadObject / GetObject / DeleteObject 与故障注入。 */
class FakeS3Server {
  readonly objects = new Map<string, FakeStoredObject>();
  readonly requests: Array<{ method: string; bucket: string; key: string }> = [];
  failNextStatus: number | null = null;

  private server: Server | null = null;
  private port = 0;

  get endpoint(): string {
    return 'http://127.0.0.1:' + this.port;
  }

  async start(): Promise<void> {
    this.server = createServer((request, response) => {
      void this.handle(request, response);
    });
    await new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject);
      this.server?.listen(0, '127.0.0.1', () => resolve());
    });
    const address = this.server.address();
    if (!address || typeof address === 'string') {
      throw new Error('假 S3 服务未获得监听端口');
    }
    this.port = address.port;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    this.server = null;
  }

  reset(): void {
    this.objects.clear();
    this.requests.length = 0;
    this.failNextStatus = null;
  }

  private async handle(
    request: import('node:http').IncomingMessage,
    response: import('node:http').ServerResponse,
  ): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk as Buffer));
    const body = Buffer.concat(chunks);

    const url = new URL(request.url ?? '/', 'http://fake-s3.local');
    const segments = url.pathname
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => decodeURIComponent(segment));
    const bucket = segments[0] ?? '';
    const key = segments.slice(1).join('/');
    this.requests.push({ method: request.method ?? '', bucket, key });

    if (this.failNextStatus !== null) {
      const status = this.failNextStatus;
      this.failNextStatus = null;
      this.writeError(response, status, 'InternalError', '模拟 S3 内部故障');
      return;
    }

    const objectPath = bucket + '/' + key;

    if (request.method === 'PUT') {
      const metadata: Record<string, string> = {};
      for (const [header, value] of Object.entries(request.headers)) {
        if (typeof value === 'string' && header.toLowerCase().startsWith('x-amz-meta-')) {
          metadata[header.toLowerCase().slice('x-amz-meta-'.length)] = value;
        }
      }
      const etag = '"' + md5Hex(body) + '"';
      this.objects.set(objectPath, {
        body,
        contentType:
          typeof request.headers['content-type'] === 'string'
            ? request.headers['content-type']
            : undefined,
        metadata,
        etag,
      });
      response.writeHead(200, { ETag: etag, 'Content-Length': '0' });
      response.end();
      return;
    }

    if (request.method === 'HEAD') {
      const stored = this.objects.get(objectPath);
      if (!stored) {
        response.writeHead(404, { 'Content-Length': '0' });
        response.end();
        return;
      }
      response.writeHead(200, {
        'Content-Length': String(stored.body.length),
        ETag: stored.etag,
      });
      response.end();
      return;
    }

    if (request.method === 'GET') {
      const stored = this.objects.get(objectPath);
      if (!stored) {
        this.writeError(response, 404, 'NoSuchKey', '对象不存在');
        return;
      }
      const headers: Record<string, string> = {
        'Content-Length': String(stored.body.length),
        ETag: stored.etag,
      };
      if (stored.contentType) headers['Content-Type'] = stored.contentType;
      response.writeHead(200, headers);
      response.end(stored.body);
      return;
    }

    if (request.method === 'DELETE') {
      this.objects.delete(objectPath);
      response.writeHead(204, { 'Content-Length': '0' });
      response.end();
      return;
    }

    this.writeError(response, 400, 'InvalidRequest', '假 S3 服务不支持该请求');
  }

  private writeError(
    response: import('node:http').ServerResponse,
    status: number,
    code: string,
    message: string,
  ): void {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?><Error><Code>' +
      code +
      '</Code><Message>' +
      escapeXml(message) +
      '</Message><RequestId>fake-request</RequestId></Error>';
    response.writeHead(status, {
      'Content-Type': 'application/xml',
      'Content-Length': String(Buffer.byteLength(xml)),
    });
    response.end(xml);
  }
}

const fake = new FakeS3Server();

/** 依据 token 哈希生成确定性 embedding，避免依赖外部 Ollama/OpenAI 服务。 */
function embeddingForText(text: string, dimension = 8): number[] {
  const vector = new Array<number>(dimension).fill(0);
  const tokens = text
    .toLowerCase()
    .split(/[\s,，。！？.!?;:；：、\n\r\t]+/)
    .filter((token) => token.length > 0);
  for (const token of tokens) {
    let hash = 0;
    for (const character of token) {
      hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
    }
    vector[hash % dimension] += 1;
  }
  return vector;
}

/** 真实 embedding stub：从请求体里的 prompt 生成确定性向量。 */
function stubEmbeddingFetch(dimension = 8): void {
  vi.stubGlobal('fetch', async (_input: unknown, init?: { body?: unknown }) => {
    let prompt = '';
    try {
      const parsed = JSON.parse(String(init?.body ?? '{}')) as { prompt?: string };
      prompt = parsed.prompt ?? '';
    } catch {
      prompt = '';
    }
    return new Response(
      JSON.stringify({ embedding: embeddingForText(prompt, dimension) }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  });
}

function installEnv(): void {
  process.env.DATABASE_URL = connectionString as string;
  process.env.S3_ENDPOINT = fake.endpoint;
  process.env.S3_PRESIGN_ENDPOINT = fake.endpoint;
  process.env.S3_BUCKET = BUCKET;
  process.env.S3_ACCESS_KEY = 'test-access-key';
  process.env.S3_SECRET_KEY = 'test-secret-key';
  process.env.S3_REGION = 'us-east-1';
  process.env.S3_FORCE_PATH_STYLE = 'true';
  process.env.EMBEDDING_API_URL = 'http://embedding.invalid';
  process.env.EMBEDDING_MODEL = 'test-embedding';
  process.env.EMBEDDING_DIMENSION = '8';
}

function listTempDirs(): string[] {
  try {
    return readdirSync(tmpdir()).filter((name) => name.startsWith(TEMP_DIR_PREFIX));
  } catch {
    return [];
  }
}

function formRequest(url: string, formData: FormData): NextRequest {
  return new NextRequest(url, { method: 'POST', body: formData });
}

function jsonRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function countRows(pool: Pool, table: string): Promise<number> {
  const result = await pool.query<{ count: number }>(
    'SELECT COUNT(*)::integer AS count FROM ' + table,
  );
  return result.rows[0].count;
}

describeRoutes('存储类路由接线 S3 与 PostgreSQL', () => {
  let pool: Pool;
  let testCwd: string;

  beforeAll(async () => {
    await fake.start();
  });

  afterAll(async () => {
    await fake.stop();
  });

  beforeEach(async () => {
    vi.resetModules();
    installEnv();
    fake.reset();

    pool = new Pool({ connectionString, max: 4 });
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool });

    testCwd = mkdtempSync(path.join(tmpdir(), 'zaep-test-cwd-'));
  });

  afterEach(async () => {
    try {
      const { closeDb } = await import('../../src/lib/db-client');
      await closeDb();
    } catch {
      // 测试未加载数据库模块时忽略
    }
    vi.unstubAllGlobals();
    process.chdir(REPO_ROOT);
    rmSync(testCwd, { recursive: true, force: true });
    await pool.end();
  });

  it('documents/upload 把文件写入 S3，storage_objects 的 sha256 与业务引用一致，临时目录被清理', async () => {
    const content = 'ZAEP 持久化迁移：文档上传内容，解析临时文件必须落在系统临时目录。';
    const bytes = Buffer.from(content, 'utf8');
    const tempDirsBefore = listTempDirs();

    const route = await import('../../src/app/api/documents/upload/route');
    process.chdir(testCwd);
    const formData = new FormData();
    formData.append('files', new File([new Uint8Array(bytes)], '迁移说明.txt', { type: 'text/plain' }));
    formData.append('uploadedBy', 'storage-route-test');

    const response = await route.POST(
      formRequest('http://localhost/api/documents/upload', formData),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.uploaded).toBe(1);
    expect(body.data.failed).toBe(0);

    const records = await pool.query<{
      bucket: string;
      key: string;
      original_name: string;
      size: number;
      sha256: string;
      status: string;
      business_ref: string | null;
    }>('SELECT bucket, key, original_name, size, sha256, status, business_ref FROM storage_objects');
    expect(records.rowCount).toBe(1);
    const record = records.rows[0];
    const document = body.data.results[0].document;

    expect(record.bucket).toBe(BUCKET);
    expect(record.original_name).toBe('迁移说明.txt');
    expect(record.sha256).toBe(sha256Hex(bytes));
    expect(Number(record.size)).toBe(bytes.length);
    expect(record.status).toBe('active');
    expect(record.business_ref).toBe('document:' + document.id);
    expect(record.key.startsWith('documents/')).toBe(true);

    // 对象内容与业务记录引用同一份数据
    const storedObject = fake.objects.get(BUCKET + '/' + record.key);
    expect(storedObject?.body.equals(bytes)).toBe(true);

    // 文档记录以 PostgreSQL 为权威，filePath 指向 S3 对象而不是本地路径
    expect(document.filePath).toContain(record.key);
    expect(document.content).toContain('持久化迁移');
    expect(await countRows(pool, 'documents')).toBe(1);

    // 解析用的临时目录落在 os.tmpdir 且请求结束后被清理
    expect(listTempDirs()).toEqual(tempDirsBefore);
    expect(existsSync(path.join(testCwd, 'tmp', 'uploads'))).toBe(false);
  });

  it('S3 上传失败时上传路由返回 5xx，且不留下 storage_objects / documents 半截记录', async () => {
    fake.failNextStatus = 500;

    const route = await import('../../src/app/api/documents/upload/route');
    process.chdir(testCwd);
    const formData = new FormData();
    formData.append(
      'files',
      new File([Buffer.from('故障注入内容', 'utf8')], '故障.txt', { type: 'text/plain' }),
    );

    const response = await route.POST(
      formRequest('http://localhost/api/documents/upload', formData),
    );

    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(await countRows(pool, 'storage_objects')).toBe(0);
    expect(await countRows(pool, 'documents')).toBe(0);
    expect(fake.objects.size).toBe(0);
    expect(existsSync(path.join(testCwd, 'tmp', 'uploads'))).toBe(false);
  });

  it('knowledge 向量写入 rag_vectors / rag_keyword_index，并能按 query 检索', async () => {
    stubEmbeddingFetch(8);
    const route = await import('../../src/app/api/knowledge/route');
    process.chdir(testCwd);

    const postResponse = await route.POST(
      jsonRequest('http://localhost/api/knowledge', {
        content: 'ZAEP durable storage engine 持久化 迁移 向量 存储',
        documentName: '迁移说明',
      }),
    );
    const postBody = await postResponse.json();

    expect(postResponse.status).toBe(200);
    expect(postBody.success).toBe(true);
    expect(Array.isArray(postBody.docIds)).toBe(true);
    expect(postBody.docIds.length).toBeGreaterThan(0);

    const vectors = await pool.query<{ id: string; content: string }>(
      "SELECT id, content FROM rag_vectors WHERE collection = 'knowledge'",
    );
    expect(vectors.rowCount).toBeGreaterThan(0);
    expect(vectors.rows.some((row) => row.content.includes('durable'))).toBe(true);

    const keywordRows = await pool.query<{ count: number }>(
      "SELECT COUNT(*)::integer AS count FROM rag_keyword_index WHERE collection = 'knowledge'",
    );
    expect(keywordRows.rows[0].count).toBeGreaterThan(0);
    expect(await countRows(pool, 'documents')).toBe(1);

    // 向量检索走 PostgreSQL，不读 data/knowledge_vectors.json
    const searchResponse = await route.GET(
      new NextRequest('http://localhost/api/knowledge?query=durable%20storage&topK=3'),
    );
    const searchBody = await searchResponse.json();
    expect(searchResponse.status).toBe(200);
    expect(searchBody.results.length).toBeGreaterThan(0);
    expect(searchBody.results[0].content).toContain('durable');
    expect(existsSync(path.join(testCwd, 'data', 'knowledge_vectors.json'))).toBe(false);
  });

  it('knowledge/upload 将原始文件写入 S3，解析临时文件清理，向量写入 PostgreSQL', async () => {
    stubEmbeddingFetch(8);
    const bytes = Buffer.from('ZAEP 知识库 上传 durable 临时目录 清理 内容', 'utf8');
    const tempDirsBefore = listTempDirs();

    const route = await import('../../src/app/api/knowledge/upload/route');
    process.chdir(testCwd);
    const formData = new FormData();
    formData.append('files', new File([new Uint8Array(bytes)], '知识库资料.txt', { type: 'text/plain' }));
    formData.append('knowledgeBaseId', 'kb-route-test');
    formData.append('uploadedBy', 'storage-route-test');

    const response = await route.POST(
      formRequest('http://localhost/api/knowledge/upload', formData),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.successCount).toBe(1);
    const document = body.data.results[0].document;

    const records = await pool.query<{ key: string; sha256: string; business_ref: string | null }>(
      'SELECT key, sha256, business_ref FROM storage_objects',
    );
    expect(records.rowCount).toBe(1);
    expect(records.rows[0].sha256).toBe(sha256Hex(bytes));
    expect(records.rows[0].business_ref).toBe('knowledge-document:' + document.id);
    expect(records.rows[0].key.startsWith('knowledge/')).toBe(true);
    expect(fake.objects.get(BUCKET + '/' + records.rows[0].key)?.body.equals(bytes)).toBe(true);

    const vectors = await pool.query<{ count: number }>(
      "SELECT COUNT(*)::integer AS count FROM rag_vectors WHERE collection = 'knowledge'",
    );
    expect(vectors.rows[0].count).toBeGreaterThan(0);
    expect(await countRows(pool, 'documents')).toBe(1);

    expect(listTempDirs()).toEqual(tempDirsBefore);
    expect(existsSync(path.join(testCwd, 'tmp', 'uploads'))).toBe(false);
  });

  it('knowledge/bases 不再写本地 JSON，知识库以 PostgreSQL 为权威来源', async () => {
    const source = readFileSync(
      path.join(REPO_ROOT, 'src/app/api/knowledge/bases/route.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/knowledge_bases\.json/);
    expect(source).not.toMatch(/writeFileSync|readFileSync/);
    expect(source).not.toMatch(/from ['"]fs['"]/);

    const route = await import('../../src/app/api/knowledge/bases/route');
    process.chdir(testCwd);
    const createResponse = await route.POST(
      jsonRequest('http://localhost/api/knowledge/bases', {
        name: '路由知识库',
        description: 'PostgreSQL 权威',
      }),
    );
    const createBody = await createResponse.json();
    expect(createResponse.status).toBe(200);
    expect(createBody.success).toBe(true);
    const knowledgeBaseId = createBody.knowledgeBase.id;

    const rows = await pool.query<{ name: string }>(
      'SELECT name FROM knowledge_bases WHERE id = $1',
      [knowledgeBaseId],
    );
    expect(rows.rows[0]?.name).toBe('路由知识库');
    expect(existsSync(path.join(testCwd, 'data', 'knowledge_bases.json'))).toBe(false);

    const listResponse = await route.GET();
    const listBody = await listResponse.json();
    expect(listResponse.status).toBe(200);
    expect(listBody.knowledgeBases.map((item: { id: string }) => item.id)).toContain(
      knowledgeBaseId,
    );
  });

  it('knowledge/bases 数据库写入失败时返回 5xx 而不是假成功', async () => {
    await pool.query('DROP TABLE knowledge_bases CASCADE');

    const route = await import('../../src/app/api/knowledge/bases/route');
    process.chdir(testCwd);
    const response = await route.POST(
      jsonRequest('http://localhost/api/knowledge/bases', { name: '写入失败知识库' }),
    );
    const body = await response.json();

    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(body.success).not.toBe(true);
    expect(existsSync(path.join(testCwd, 'data', 'knowledge_bases.json'))).toBe(false);
  });

  it('knowledge/ocr 在 saveToFile 时把文件写入 S3 而不是 public/uploads', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 1, 2, 3]);

    const route = await import('../../src/app/api/knowledge/ocr/route');
    process.chdir(testCwd);
    const formData = new FormData();
    formData.append('file', new File([new Uint8Array(pngBytes)], '识别.png', { type: 'image/png' }));
    formData.append('saveToFile', 'true');

    const response = await route.POST(
      formRequest('http://localhost/api/knowledge/ocr', formData),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);

    const records = await pool.query<{ key: string; sha256: string }>(
      'SELECT key, sha256 FROM storage_objects',
    );
    expect(records.rowCount).toBe(1);
    expect(records.rows[0].sha256).toBe(sha256Hex(pngBytes));
    expect(records.rows[0].key.startsWith('ocr/')).toBe(true);
    expect(body.data.fileKey).toBe(records.rows[0].key);
    expect(fake.objects.get(BUCKET + '/' + records.rows[0].key)?.body.equals(pngBytes)).toBe(true);
    expect(existsSync(path.join(testCwd, 'public', 'uploads', 'ocr'))).toBe(false);
  });
});