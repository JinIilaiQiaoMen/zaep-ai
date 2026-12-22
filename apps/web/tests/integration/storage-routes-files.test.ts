// @vitest-environment node
/**
 * 存储类文件路由持久化迁移集成测试：marketing / auto-check / openclaw
 *
 * 覆盖范围（严格按迁移验收）：
 *  1. /api/marketing/analytics：生成的 JSON 上传 S3 + storage_objects 记录，getObject 读回一致，GET 从 S3 读回；
 *  2. /api/auto-check：自检报告上传 S3（refType=self-check-report），列表读走 listObjects + getObject；
 *  3. /api/openclaw/execute：瞬时脚本/日志写 os.tmpdir() 并在 finally 清理；
 *  4. S3 上传失败返回 5xx 且不写 storage_objects、不残留对象；
 *  5. 这些路由源码不再用 fs 写 COZE_WORKSPACE_PATH / reports（源码断言）。
 *
 * 假 S3 服务为进程内 node:http 实现（参考 storage-s3.test.ts），支持 ListObjectsV2，不依赖 MinIO 容器。
 */

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Pool } from 'pg';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';

const connectionString = process.env.TEST_DATABASE_URL;
const describeRoutes = connectionString ? describe : describe.skip;

const BUCKET = 'zaep-routes-files-bucket';
const TEMP_DIR_PREFIX = 'zaep-tmp-';
const REPO_ROOT = process.cwd();

interface FakeStoredObject {
  body: Buffer;
  contentType?: string;
  metadata: Record<string, string>;
  etag: string;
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

/** 进程内假 S3 服务：实现 PutObject / HeadObject / GetObject / DeleteObject / ListObjectsV2 与故障注入。 */
class FakeS3Server {
  readonly objects = new Map<string, FakeStoredObject>();
  readonly requests: Array<{ method: string; bucket: string; key: string; query: URLSearchParams }> = [];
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
    this.requests.push({ method: request.method ?? '', bucket, key, query: url.searchParams });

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

    if (request.method === 'GET' && key === '') {
      const prefix = url.searchParams.get('prefix') ?? '';
      const contents = [...this.objects.entries()]
        .filter(([path]) => path.startsWith(bucket + '/'))
        .map(([path, stored]) => ({ key: path.slice(bucket.length + 1), stored }))
        .filter((entry) => entry.key.startsWith(prefix))
        .map(
          (entry) =>
            '<Contents><Key>' +
            escapeXml(entry.key) +
            '</Key><Size>' +
            entry.stored.body.length +
            '</Size><LastModified>2024-01-01T00:00:00.000Z</LastModified><ETag>' +
            escapeXml(entry.stored.etag) +
            '</ETag><StorageClass>STANDARD</StorageClass></Contents>',
        )
        .join('');
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>' +
        escapeXml(bucket) +
        '</Name><Prefix>' +
        escapeXml(prefix) +
        '</Prefix><KeyCount>' +
        contents.length +
        '</KeyCount><MaxKeys>1000</MaxKeys><IsTruncated>false</IsTruncated>' +
        contents +
        '</ListBucketResult>';
      response.writeHead(200, {
        'Content-Type': 'application/xml',
        'Content-Length': String(Buffer.byteLength(xml)),
      });
      response.end(xml);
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

function installEnv(): void {
  process.env.DATABASE_URL = connectionString as string;
  process.env.S3_ENDPOINT = fake.endpoint;
  process.env.S3_PRESIGN_ENDPOINT = fake.endpoint;
  process.env.S3_BUCKET = BUCKET;
  process.env.S3_ACCESS_KEY = 'test-access-key';
  process.env.S3_SECRET_KEY = 'test-secret-key';
  process.env.S3_REGION = 'us-east-1';
  process.env.S3_FORCE_PATH_STYLE = 'true';
}

function buildConfig(endpoint: string) {
  return {
    endpoint,
    presignEndpoint: endpoint,
    region: 'us-east-1',
    bucket: BUCKET,
    accessKey: 'test-access-key',
    secretKey: 'test-secret-key',
    forcePathStyle: true,
    presignExpiresIn: 300,
  };
}

function listTempDirs(): string[] {
  try {
    return readdirSync(tmpdir()).filter((name) => name.startsWith(TEMP_DIR_PREFIX));
  } catch {
    return [];
  }
}

function jsonRequest(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function countStorageObjects(pool: Pool): Promise<number> {
  const result = await pool.query<{ count: number }>(
    'SELECT COUNT(*)::integer AS count FROM storage_objects',
  );
  return result.rows[0].count;
}

describeRoutes('存储类文件路由接入 S3 与临时文件', () => {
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
    vi.doUnmock('@/lib/self-check-engine');
    vi.unstubAllGlobals();
    process.chdir(REPO_ROOT);
    rmSync(testCwd, { recursive: true, force: true });
    await pool.end();
  });

  it('analytics POST 将 JSON 上传到 S3 并写 storage_objects，getObject 读回一致，GET 从 S3 读回', async () => {
    const route = await import('../../src/app/api/marketing/analytics/route');
    process.chdir(testCwd);

    const response = await route.POST(
      jsonRequest('http://localhost/api/marketing/analytics', { event: 'exposure', count: 5 }),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.success).toBe(true);

    const records = await pool.query<{
      bucket: string;
      key: string;
      original_name: string;
      content_type: string;
      status: string;
      business_ref: string | null;
    }>(
      'SELECT bucket, key, original_name, content_type, status, business_ref FROM storage_objects',
    );
    expect(records.rowCount).toBe(1);
    const record = records.rows[0];
    expect(record.bucket).toBe(BUCKET);
    expect(record.key.startsWith('marketing/')).toBe(true);
    expect(record.original_name).toBe('marketing_analytics.json');
    expect(record.content_type).toBe('application/json');
    expect(record.status).toBe('active');
    expect(record.business_ref).toBe('marketing-data:marketing-analytics');

    // getObject 读回一致
    const { S3ObjectStorage, StorageObjectRepository } = await import('../../src/lib/storage');
    const verifyStorage = new S3ObjectStorage(
      buildConfig(fake.endpoint),
      new StorageObjectRepository(pool),
    );
    const downloaded = await verifyStorage.getObject(record.key);
    const parsed = JSON.parse(downloaded.body.toString('utf8'));
    expect(parsed.realtime.todayExposure).toBe(4235);

    // 路由 GET 从 S3 读回同一数据（不重新生成默认值）
    const getResponse = await route.GET(
      new NextRequest('http://localhost/api/marketing/analytics?type=all'),
    );
    const getBody = await getResponse.json();
    expect(getResponse.status).toBe(200);
    expect(getBody.success).toBe(true);
    expect(getBody.data.realtime.todayExposure).toBe(4235);
  });

  it('auto-check POST 将自检报告上传到 S3（refType=self-check-report）', async () => {
    vi.doMock('@/lib/self-check-engine', () => ({
      runFullCheck: async () => ({
        timestamp: '2024-01-01T00:00:00.000Z',
        projectPath: '/tmp/mock-project',
        duration: 1,
        summary: { total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0, autoFixed: 0 },
        results: [],
        fixResults: [],
      }),
    }));

    const route = await import('../../src/app/api/auto-check/route');
    process.chdir(testCwd);

    const response = await route.POST(
      jsonRequest('http://localhost/api/auto-check', { projectPath: testCwd, autoFix: false }),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.success).toBe(true);

    const records = await pool.query<{ key: string; business_ref: string | null; status: string }>(
      'SELECT key, business_ref, status FROM storage_objects',
    );
    expect(records.rowCount).toBe(1);
    const record = records.rows[0];
    expect(record.key.startsWith('self-check/')).toBe(true);
    expect(record.business_ref).toBe('self-check-report:2024-01-01T00:00:00.000Z');
    expect(record.status).toBe('active');

    const storedObject = fake.objects.get(BUCKET + '/' + record.key);
    expect(storedObject).toBeDefined();
    const parsed = JSON.parse(storedObject!.body.toString('utf8'));
    expect(parsed.timestamp).toBe('2024-01-01T00:00:00.000Z');
  });

  it('openclaw CREATE_FILE 瞬时文件写 os.tmpdir 并在 finally 清理', async () => {
    const route = await import('../../src/app/api/openclaw/execute/route');
    process.chdir(testCwd);

    const tempDirsBefore = listTempDirs();
    const response = await route.POST(
      jsonRequest('http://localhost/api/openclaw/execute', {
        apiKey: 'test-key',
        commands: [
          { type: 'CREATE_FILE', params: { path: 'scripts/run.sh', content: 'echo hello' } },
        ],
      }),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.results).toHaveLength(1);
    expect(body.results[0].success).toBe(true);

    // 瞬时文件落在系统临时目录
    const tempPath = body.results[0].data?.tempPath as string | undefined;
    expect(typeof tempPath).toBe('string');
    expect((tempPath as string).startsWith(tmpdir())).toBe(true);

    // finally 清理：请求结束后无残留 zaep-tmp- 目录
    expect(listTempDirs()).toEqual(tempDirsBefore);
  });

  it('S3 上传失败时 analytics 返回 5xx 且不写 storage_objects、不残留对象', async () => {
    fake.failNextStatus = 500;
    const route = await import('../../src/app/api/marketing/analytics/route');
    process.chdir(testCwd);

    const response = await route.POST(
      jsonRequest('http://localhost/api/marketing/analytics', { event: 'click', count: 1 }),
    );
    const body = await response.json();
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(body.success).not.toBe(true);
    expect(await countStorageObjects(pool)).toBe(0);
    expect(fake.objects.size).toBe(0);
  });

  it('这些路由源码不再把本地文件写入 COZE_WORKSPACE_PATH / reports', () => {
    const marketingFiles = [
      'src/app/api/marketing/analytics/route.ts',
      'src/app/api/marketing/supply-chain/route.ts',
      'src/app/api/marketing/cross-border/route.ts',
      'src/app/api/marketing/cross-border/video/route.ts',
    ];
    for (const rel of marketingFiles) {
      const source = readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(source).not.toMatch(/from ['"]fs['"]/);
      expect(source).not.toMatch(/writeFileSync|readFileSync|mkdirSync|existsSync/);
      expect(source).not.toMatch(/COZE_WORKSPACE_PATH/);
    }

    const autoCheckSource = readFileSync(
      path.join(REPO_ROOT, 'src/app/api/auto-check/route.ts'),
      'utf8',
    );
    expect(autoCheckSource).not.toMatch(/from ['"]fs['"]/);
    expect(autoCheckSource).not.toMatch(/writeFileSync|readFileSync|readdirSync|mkdirSync|existsSync/);
    expect(autoCheckSource).not.toMatch(/REPORTS_DIR/);

    const openclawSource = readFileSync(
      path.join(REPO_ROOT, 'src/app/api/openclaw/execute/route.ts'),
      'utf8',
    );
    expect(openclawSource).not.toMatch(/writeFileSync|mkdirSync|unlinkSync/);
    expect(openclawSource).toMatch(/tmpdir|os.tmpdir/);
  });
});
