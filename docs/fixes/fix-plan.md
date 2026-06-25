[已实现]

# 项目修复计划

## 修复优先级定义

| 级别 | 定义 | 处理时限 |
|------|------|---------|
| P0 | 紧急安全漏洞，数据泄露风险 | 立即修复 |
| P1 | 重要功能缺陷，影响系统稳定性 | 24小时内 |
| P2 | 代码质量问题，影响可维护性 | 3天内 |
| P3 | 优化改进，提升用户体验 | 1周内 |

---

## P0 级别修复 - 安全相关

### FIX-001: 敏感数据加密存储

**问题描述**：
平台账号表中的 `cookies`、`api_key`、`api_secret` 等敏感字段明文存储。

**影响范围**：
- `src/storage/database/shared/schema.ts` - platform_accounts 表
- `src/app/api/accounts/route.ts` - 账号 API
- `src/app/api/crawler/route.ts` - 采集 API

**修复方案**：

1. 创建加密工具模块 `src/lib/crypto.ts`
```typescript
// src/lib/crypto.ts
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY = Buffer.from(process.env.ENCRYPTION_KEY || 'default-32-byte-encryption-k', 'utf8').slice(0, 32);
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

export function decrypt(encryptedData: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedData.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function isEncrypted(value: string): boolean {
  return value.includes(':') && value.split(':').length === 3;
}
```

2. 修改账号 API 的写入和读取逻辑

**涉及文件**：
- 新建：`src/lib/crypto.ts`
- 修改：`src/app/api/accounts/route.ts`
- 修改：`src/app/api/crawler/route.ts`
- 修改：`src/app/api/crawler/agent/route.ts`

---

### FIX-002: 添加认证中间件

**问题描述**：
所有 API 都没有身份验证，任何人都可以访问。

**影响范围**：
- 所有 `/api/*` 路由

**修复方案**：

1. 创建认证中间件 `src/middleware.ts`
```typescript
// src/middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// 白名单路径
const PUBLIC_PATHS = [
  '/api/health',
  '/api/auth/login',
  '/api/auth/register',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // 白名单路径直接放行
  if (PUBLIC_PATHS.some(path => pathname.startsWith(path))) {
    return NextResponse.next();
  }
  
  // 检查 Authorization header
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  
  if (!token) {
    return NextResponse.json(
      { success: false, error: '未授权访问' },
      { status: 401 }
    );
  }
  
  // TODO: 验证 token 有效性
  // const user = verifyToken(token);
  
  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
```

**涉及文件**：
- 新建：`src/middleware.ts`
- 新建：`src/lib/auth.ts`

---

## P1 级别修复 - 架构相关

### FIX-003: 统一数据持久化策略

**问题描述**：
智能体数据使用文件存储，其他模块使用数据库，不一致。

**影响范围**：
- `src/app/api/agents/route.ts` - 文件存储
- `src/storage/database/shared/schema.ts` - agents 表已定义但未使用

**修复方案**：

1. 修改智能体 API，使用数据库存储
2. 迁移现有文件数据到数据库
3. 删除文件存储代码

**涉及文件**：
- 修改：`src/app/api/agents/route.ts`
- 新增：迁移脚本

---

### FIX-004: 统一错误处理机制

**问题描述**：
各 API 的错误响应格式不一致。

**修复方案**：

1. 创建统一错误处理工具 `src/lib/api-utils.ts`
```typescript
// src/lib/api-utils.ts
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, any>;
}

export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 500,
    public details?: Record<string, any>
  ) {
    super(message);
  }
}

export function successResponse<T>(data: T, message?: string) {
  return NextResponse.json({
    success: true,
    data,
    ...(message && { message }),
  });
}

export function errorResponse(error: unknown) {
  console.error('[API Error]', error);
  
  if (error instanceof AppError) {
    return NextResponse.json(
      { success: false, error: error.message, code: error.code },
      { status: error.statusCode }
    );
  }
  
  if (error instanceof ZodError) {
    return NextResponse.json(
      { 
        success: false, 
        error: '参数验证失败', 
        code: 'VALIDATION_ERROR',
        details: error.issues 
      },
      { status: 400 }
    );
  }
  
  return NextResponse.json(
    { success: false, error: '服务器内部错误', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
```

**涉及文件**：
- 新建：`src/lib/api-utils.ts`
- 修改：所有 API 路由文件

---

### FIX-005: 添加输入验证

**问题描述**：
部分 API 缺少严格的输入验证。

**修复方案**：

1. 创建请求验证模式
2. 使用 Zod 进行验证

```typescript
// src/lib/validators/crawler.ts
import { z } from 'zod';

export const createCrawlerTaskSchema = z.object({
  targetUrl: z.string().url('无效的URL格式'),
  taskType: z.enum(['product', 'article', 'social', 'api']),
  name: z.string().max(256).optional(),
  config: z.object({
    selectors: z.record(z.string()).optional(),
    pagination: z.object({
      enabled: z.boolean(),
      maxPages: z.number().max(100).optional(),
      selector: z.string().optional(),
    }).optional(),
    accountId: z.string().uuid().optional(),
    maxArticles: z.number().max(500).optional(),
  }).optional(),
});
```

**涉及文件**：
- 新建：`src/lib/validators/*.ts`
- 修改：各 API 路由

---

## P2 级别修复 - 代码质量

### FIX-006: 提取公共模块消除重复代码

**问题描述**：
`parseCookies`、`createStealthBrowser` 等函数在多个文件中重复。

**修复方案**：

1. 创建浏览器自动化工具模块
```typescript
// src/lib/browser.ts
import { chromium, Browser, Page, BrowserContext } from 'playwright';

export interface BrowserOptions {
  cookies?: string;
  cookiesJson?: Array<{name: string; value: string; domain?: string; path?: string}>;
  userAgent?: string;
}

export async function createBrowser(options: BrowserOptions = {}): Promise<{
  browser: Browser;
  context: BrowserContext;
  page: Page;
}> {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled',
    ],
  });
  
  const context = await browser.newContext({
    userAgent: options.userAgent || 'Mozilla/5.0 ...',
    viewport: { width: 1920, height: 1080 },
  });
  
  // 添加 Cookie
  if (options.cookies || options.cookiesJson) {
    const cookies = parseCookies(options.cookies, options.cookiesJson);
    await context.addCookies(cookies);
  }
  
  const page = await context.newPage();
  
  // 注入反检测脚本
  await injectStealthScripts(page);
  
  return { browser, context, page };
}

export function parseCookies(
  cookieString?: string, 
  cookiesJson?: Array<any>
): Array<{name: string; value: string; domain: string; path: string}> {
  // 统一的 Cookie 解析逻辑
  // ...
}

async function injectStealthScripts(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    (window as any).chrome = { runtime: {} };
  });
}
```

**涉及文件**：
- 新建：`src/lib/browser.ts`
- 新建：`src/lib/crawler.ts`
- 修改：`src/app/api/crawler/route.ts`
- 修改：`src/app/api/crawler/agent/route.ts`

---

### FIX-007: 补充 TypeScript 类型定义

**问题描述**：
大量使用 `any` 类型，类型定义不完整。

**修复方案**：

1. 创建类型定义文件
```typescript
// src/types/crawler.ts
export type CrawlerStatus = 'pending' | 'running' | 'completed' | 'failed';
export type CrawlerTaskType = 'product' | 'article' | 'social' | 'api';

export interface CrawlerTask {
  id: string;
  name: string;
  targetUrl: string;
  taskType: CrawlerTaskType;
  status: CrawlerStatus;
  config: CrawlerConfig;
  resultCount: number;
  error: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface CrawlerConfig {
  selectors?: Record<string, string>;
  pagination?: PaginationConfig;
  accountId?: string;
  maxArticles?: number;
  fetchDetails?: boolean;
}

export interface CrawlerResult {
  id: string;
  taskId: string;
  url: string;
  title: string | null;
  content: string | null;
  data: Record<string, any>;
  images: string[];
  crawledAt: Date;
}
```

**涉及文件**：
- 新建：`src/types/*.ts`
- 修改：相关业务文件

---

### FIX-008: 添加任务队列和并发控制

**问题描述**：
采集任务没有并发控制，可能导致资源耗尽。

**修复方案**：

1. 创建任务队列
```typescript
// src/lib/queue.ts
import { v4 as uuidv4 } from 'uuid';

interface QueueTask {
  id: string;
  handler: () => Promise<any>;
  priority: number;
  createdAt: Date;
}

export class TaskQueue {
  private queue: QueueTask[] = [];
  private running: number = 0;
  private maxConcurrent: number;
  
  constructor(maxConcurrent: number = 3) {
    this.maxConcurrent = maxConcurrent;
  }
  
  async add<T>(handler: () => Promise<T>, priority: number = 0): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push({
        id: uuidv4(),
        handler: async () => {
          try {
            const result = await handler();
            resolve(result);
            return result;
          } catch (error) {
            reject(error);
            throw error;
          }
        },
        priority,
        createdAt: new Date(),
      });
      
      this.queue.sort((a, b) => b.priority - a.priority);
      this.process();
    });
  }
  
  private async process() {
    if (this.running >= this.maxConcurrent || this.queue.length === 0) {
      return;
    }
    
    this.running++;
    const task = this.queue.shift()!;
    
    try {
      await task.handler();
    } finally {
      this.running--;
      this.process();
    }
  }
}

export const crawlerQueue = new TaskQueue(3);
```

**涉及文件**：
- 新建：`src/lib/queue.ts`
- 修改：采集相关 API

---

## 修复执行顺序

```
Phase 1: P0 安全修复 (立即执行)
├── FIX-001: 敏感数据加密
└── FIX-002: 认证中间件

Phase 2: P1 架构修复 (24小时内)
├── FIX-003: 统一数据持久化
├── FIX-004: 统一错误处理
└── FIX-005: 输入验证

Phase 3: P2 代码质量 (3天内)
├── FIX-006: 提取公共模块
├── FIX-007: 类型定义
└── FIX-008: 任务队列
```

---

## 验证检查清单

### P0 验证
- [ ] 敏感数据加密后存储
- [ ] 读取时正确解密
- [ ] API 未经认证返回 401
- [ ] 认证后可正常访问

### P1 验证
- [ ] 智能体数据存入数据库
- [ ] 所有 API 返回格式一致
- [ ] 无效输入返回验证错误

### P2 验证
- [ ] 无重复代码
- [ ] TypeScript 编译无错误
- [ ] 并发采集不会资源耗尽
