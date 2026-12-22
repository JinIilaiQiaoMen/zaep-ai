// @vitest-environment node
/**
 * S3 适配器集成测试
 *
 * 本机 Docker 无法拉取 MinIO 镜像，因此这里用 Node 内置 http 模块实现进程内「假 S3 服务」，
 * 只实现适配器需要的最小 S3 语义（PutObject / GetObject / HeadObject / DeleteObject /
 * ListObjectsV2 以及 404、500 错误码），不依赖任何外部容器。
 */

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runPostgresMigrations } from '../../src/lib/db/postgres-migrations';
import {
  S3ConfigError,
  S3ObjectNotFoundError,
  S3ObjectStorage,
  S3PresignError,
  S3UploadError,
  StorageObjectRepository,
  loadS3ConfigFromEnv,
  type S3Config,
} from '../../src/lib/storage';

const connectionString = process.env.TEST_DATABASE_URL;
const describeS3 = connectionString ? describe : describe.skip;

const BUCKET = 'zaep-test-bucket';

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

/** 进程内假 S3 服务：记录请求、可注入故障状态码，用于验证成功路径与失败路径。 */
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
      for (const [name, value] of Object.entries(stored.metadata)) {
        headers['x-amz-meta-' + name] = value;
      }
      response.writeHead(200, headers);
      response.end(stored.body);
      return;
    }

    if (request.method === 'HEAD') {
      const stored = this.objects.get(objectPath);
      if (!stored) {
        response.writeHead(404, { 'Content-Length': '0' });
        response.end();
        return;
      }
      const headers: Record<string, string> = {
        'Content-Length': String(stored.body.length),
        ETag: stored.etag,
      };
      if (stored.contentType) headers['Content-Type'] = stored.contentType;
      for (const [name, value] of Object.entries(stored.metadata)) {
        headers['x-amz-meta-' + name] = value;
      }
      response.writeHead(200, headers);
      response.end();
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

function buildConfig(fake: FakeS3Server, overrides: Partial<S3Config> = {}): S3Config {
  return {
    endpoint: fake.endpoint,
    presignEndpoint: fake.endpoint,
    region: 'us-east-1',
    bucket: BUCKET,
    accessKey: 'test-access-key',
    secretKey: 'test-secret-key',
    forcePathStyle: true,
    presignExpiresIn: 300,
    ...overrides,
  };
}

async function countStorageObjects(pool: Pool): Promise<number> {
  const result = await pool.query<{ count: number }>(
    'SELECT COUNT(*)::integer AS count FROM storage_objects',
  );
  return result.rows[0].count;
}

describeS3('S3 适配器与 storage_objects 仓库', () => {
  const fake = new FakeS3Server();
  let pool: Pool;

  beforeAll(async () => {
    await fake.start();
  });

  afterAll(async () => {
    await fake.stop();
  });

  beforeEach(async () => {
    fake.objects.clear();
    fake.requests.length = 0;
    fake.failNextStatus = null;
    pool = new Pool({ connectionString, max: 4 });
    await pool.query('DROP SCHEMA public CASCADE');
    await pool.query('CREATE SCHEMA public');
    await runPostgresMigrations({ pool });
  });

  afterEach(async () => {
    await pool.end();
  });

  it('上传后写对象存储并把 SHA-256 等元数据落到 storage_objects', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(buildConfig(fake), repository);
    const data = Buffer.from('ZAEP 持久化迁移：S3 上传内容', 'utf8');
    const expectedSha256 = sha256Hex(data);

    const stored = await storage.uploadObject({
      data,
      originalName: 'report.txt',
      contentType: 'text/plain',
      prefix: 'documents',
      refType: 'document',
      refId: 'doc-001',
    });

    expect(stored.bucket).toBe(BUCKET);
    expect(stored.key).toMatch(/^documents\/[0-9a-f-]{36}\/report\.txt$/);
    expect(stored.sha256).toBe(expectedSha256);
    expect(stored.size).toBe(data.length);

    const record = await repository.getByKey(BUCKET, stored.key);
    expect(record).toMatchObject({
      bucket: BUCKET,
      key: stored.key,
      originalName: 'report.txt',
      contentType: 'text/plain',
      size: data.length,
      sha256: expectedSha256,
      status: 'active',
      businessRef: 'document:doc-001',
    });

    const downloaded = await storage.getObject(stored.key);
    expect(downloaded.body.equals(data)).toBe(true);
    expect(downloaded.contentType).toBe('text/plain');

    const head = await storage.headObject(stored.key);
    expect(head.contentLength).toBe(data.length);
    expect(await storage.objectExists(stored.key)).toBe(true);
    expect(fake.objects.get(BUCKET + '/' + stored.key)?.body.equals(data)).toBe(true);
  });

  it('非 ASCII 文件名只作为元数据，对象 key 由服务端生成且为 ASCII', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(buildConfig(fake), repository);
    const originalName = '季度报告（终稿）.xlsx';

    const stored = await storage.uploadObject({
      data: Buffer.from('xlsx-bytes'),
      originalName,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      prefix: 'documents',
    });

    expect(stored.key).toMatch(/^documents\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/);
    expect(/^[\x20-\x7e]+$/.test(stored.key)).toBe(true);
    expect(stored.key).not.toContain('季度');

    const record = await repository.getByKey(BUCKET, stored.key);
    expect(record?.originalName).toBe(originalName);

    const storedObject = fake.objects.get(BUCKET + '/' + stored.key);
    expect(storedObject?.metadata['original-name']).toBe(encodeURIComponent(originalName));
  });

  it('同一 bucket/key 幂等 upsert，不产生重复记录', async () => {
    const repository = new StorageObjectRepository(pool);
    const first = await repository.upsert({
      bucket: BUCKET,
      key: 'documents/doc-002/file.txt',
      originalName: 'file.txt',
      contentType: 'text/plain',
      size: 3,
      sha256: 'a'.repeat(64),
      status: 'active',
      refType: 'document',
      refId: 'doc-002',
    });
    const second = await repository.upsert({
      bucket: BUCKET,
      key: 'documents/doc-002/file.txt',
      originalName: 'file.txt',
      contentType: 'text/plain',
      size: 4,
      sha256: 'b'.repeat(64),
      status: 'active',
      refType: 'document',
      refId: 'doc-002',
    });

    expect(second.id).toBe(first.id);
    expect(await countStorageObjects(pool)).toBe(1);
    const record = await repository.getByKey(BUCKET, 'documents/doc-002/file.txt');
    expect(record).toMatchObject({ size: 4, sha256: 'b'.repeat(64) });
  });

  it('删除采用 tombstone：对象删除但记录保留为 deleted，并支持 pending_delete 过渡', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(buildConfig(fake), repository);
    const stored = await storage.uploadObject({
      data: Buffer.from('待删除内容'),
      originalName: 'to-delete.txt',
      contentType: 'text/plain',
      prefix: 'documents',
    });

    await repository.markPendingDelete(BUCKET, stored.key);
    expect((await repository.getByKey(BUCKET, stored.key))?.status).toBe('pending_delete');

    await storage.deleteObject(stored.key);

    expect(fake.objects.has(BUCKET + '/' + stored.key)).toBe(false);
    await expect(storage.headObject(stored.key)).rejects.toBeInstanceOf(S3ObjectNotFoundError);
    await expect(storage.getObject(stored.key)).rejects.toBeInstanceOf(S3ObjectNotFoundError);
    expect(await countStorageObjects(pool)).toBe(1);
    expect(await storage.objectExists(stored.key)).toBe(false);
    expect((await repository.getByKey(BUCKET, stored.key))?.status).toBe('deleted');
  });

  it('预签名使用 presign endpoint、默认 300 秒短时效，且不为裸 key', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(
      buildConfig(fake, { presignEndpoint: 'http://presign.zaep.test:9443' }),
      repository,
    );

    const url = await storage.presignGet('documents/doc-003/file.txt');
    expect(
      url.startsWith('http://presign.zaep.test:9443/' + BUCKET + '/documents/doc-003/file.txt?'),
    ).toBe(true);
    expect(url).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256');
    expect(url).toContain('X-Amz-Expires=300');
    expect(url).toMatch(/X-Amz-Signature=[0-9a-f]{64}$/);
    expect(url).not.toBe('documents/doc-003/file.txt');
    expect(url).not.toContain('127.0.0.1');

    const shortUrl = await storage.presignGet('documents/doc-003/file.txt', 60);
    expect(shortUrl).toContain('X-Amz-Expires=60');
  });

  it('预签名失败必须抛错，禁止降级返回裸 key', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(
      buildConfig(fake, { presignEndpoint: '不是合法的 endpoint 地址' }),
      repository,
    );

    await expect(storage.presignGet('documents/doc-004/file.txt')).rejects.toBeInstanceOf(
      S3PresignError,
    );
  });

  it('假 S3 返回 500 时上传必须抛错且不写入 storage_objects', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(buildConfig(fake), repository);
    fake.failNextStatus = 500;

    await expect(
      storage.uploadObject({
        data: Buffer.from('故障注入内容'),
        originalName: 'failure.txt',
        contentType: 'text/plain',
        prefix: 'documents',
      }),
    ).rejects.toBeInstanceOf(S3UploadError);

    expect(await countStorageObjects(pool)).toBe(0);
    expect(fake.objects.size).toBe(0);
  });

  it('storage_objects 写入失败时补偿删除已上传对象并抛错', async () => {
    const brokenRepository = {
      upsert: async () => {
        throw new Error('数据库不可用');
      },
    } as unknown as StorageObjectRepository;
    const storage = new S3ObjectStorage(buildConfig(fake), brokenRepository);

    await expect(
      storage.uploadObject({
        data: Buffer.from('补偿删除内容'),
        originalName: 'compensate.txt',
        contentType: 'text/plain',
        prefix: 'documents',
      }),
    ).rejects.toThrow('数据库不可用');

    expect(fake.objects.size).toBe(0);
  });

  it('listObjects 按业务前缀列出对象', async () => {
    const repository = new StorageObjectRepository(pool);
    const storage = new S3ObjectStorage(buildConfig(fake), repository);

    await storage.uploadObject({ data: Buffer.from('a'), originalName: 'a.txt', prefix: 'documents' });
    await storage.uploadObject({ data: Buffer.from('b'), originalName: 'b.txt', prefix: 'documents' });
    await storage.uploadObject({ data: Buffer.from('c'), originalName: 'c.txt', prefix: 'reports' });

    const listed = await storage.listObjects({ prefix: 'documents/' });
    expect(listed).toHaveLength(2);
    expect(listed.every((item) => item.key.startsWith('documents/'))).toBe(true);
  });

  it('配置从环境变量读取、presign 默认复用内部 endpoint 且校验必填项', () => {
    const resolved = loadS3ConfigFromEnv({
      NODE_ENV: 'test',
      S3_ENDPOINT: 'http://minio:9000',
      S3_BUCKET: 'zaep',
      S3_ACCESS_KEY: 'ak',
      S3_SECRET_KEY: 'sk',
    });
    expect(resolved).toMatchObject({
      endpoint: 'http://minio:9000',
      presignEndpoint: 'http://minio:9000',
      region: 'us-east-1',
      forcePathStyle: true,
      presignExpiresIn: 300,
    });

    const overridden = loadS3ConfigFromEnv({
      NODE_ENV: 'test',
      S3_ENDPOINT: 'http://minio:9000',
      S3_PRESIGN_ENDPOINT: 'http://localhost:9000',
      S3_BUCKET: 'zaep',
      S3_ACCESS_KEY: 'ak',
      S3_SECRET_KEY: 'sk',
      S3_REGION: 'cn-north-1',
      S3_FORCE_PATH_STYLE: 'false',
      S3_PRESIGN_EXPIRES_IN: '120',
    });
    expect(overridden).toMatchObject({
      presignEndpoint: 'http://localhost:9000',
      region: 'cn-north-1',
      forcePathStyle: false,
      presignExpiresIn: 120,
    });

    expect(() => loadS3ConfigFromEnv({ NODE_ENV: 'test', S3_ENDPOINT: 'http://minio:9000' })).toThrow(S3ConfigError);
    expect(() =>
      loadS3ConfigFromEnv({
        NODE_ENV: 'test',
        S3_ENDPOINT: 'http://minio:9000',
        S3_BUCKET: '',
        S3_ACCESS_KEY: 'ak',
        S3_SECRET_KEY: 'sk',
      }),
    ).toThrow(S3ConfigError);
  });

  it('coze-compat 的 S3Storage 直接调用 S3 适配器而非内部 /api/storage 路由', async () => {
    const { S3Storage } = await import('../../src/lib/coze-compat');
    const storage = new S3Storage({
      endpointUrl: fake.endpoint,
      accessKey: 'test-access-key',
      secretKey: 'test-secret-key',
      bucketName: BUCKET,
      region: 'us-east-1',
      presignEndpointUrl: 'http://presign.zaep.test:9443',
    });
    const content = Buffer.from('coze 兼容层文件内容', 'utf8');

    const key = await storage.uploadFile({
      fileContent: content,
      fileName: 'data-sources/测试数据.csv',
      contentType: 'text/csv',
    });
    expect(key.startsWith('data-sources/')).toBe(true);
    expect(/^[\x20-\x7e]+$/.test(key)).toBe(true);

    const read = await storage.readFile({ fileKey: key });
    expect(read.equals(content)).toBe(true);

    const url = await storage.generatePresignedUrl({ key, expireTime: 120 });
    expect(url.startsWith('http://presign.zaep.test:9443/')).toBe(true);
    expect(url).toContain('X-Amz-Expires=120');
    expect(url).not.toBe(key);

    await storage.deleteFile({ fileKey: key });
    expect(fake.objects.has(BUCKET + '/' + key)).toBe(false);

    const brokenStorage = new S3Storage({
      endpointUrl: fake.endpoint,
      presignEndpointUrl: '非法地址',
      accessKey: 'test-access-key',
      secretKey: 'test-secret-key',
      bucketName: BUCKET,
      region: 'us-east-1',
    });
    await expect(brokenStorage.generatePresignedUrl({ key })).rejects.toThrow();
  });
});
