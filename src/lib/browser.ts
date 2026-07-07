/**
 * 浏览器自动化工具模块
 * 封装 Playwright 操作，提供统一的浏览器实例管理
 */

import { chromium, Browser, Page, BrowserContext } from 'playwright';

/**
 * 浏览器配置选项
 */
export interface BrowserOptions {
  /** Cookie 字符串 */
  cookies?: string;
  /** 结构化 Cookie 数组 */
  cookiesJson?: Array<{
    name: string;
    value: string;
    domain?: string;
    path?: string;
  }>;
  /** 用户代理 */
  userAgent?: string;
  /** 目标 URL（用于提取域名） */
  targetUrl?: string;
  /** 视口宽度 */
  viewportWidth?: number;
  /** 视口高度 */
  viewportHeight?: number;
  /** 超时时间 */
  timeout?: number;
}

/**
 * 浏览器实例
 */
export interface BrowserInstance {
  browser: Browser;
  context: BrowserContext;
  page: Page;
  close: () => Promise<void>;
}

/**
 * 创建浏览器实例
 */
export async function createBrowser(options: BrowserOptions = {}): Promise<BrowserInstance> {
  const {
    cookies,
    cookiesJson,
    userAgent,
    targetUrl,
    viewportWidth = 1920,
    viewportHeight = 1080,
    timeout = 60000,
  } = options;

  // 启动浏览器
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      `--window-size=${viewportWidth},${viewportHeight}`,
    ],
  });

  // 创建上下文
  const context = await browser.newContext({
    userAgent: userAgent || getDefaultUserAgent(),
    viewport: { width: viewportWidth, height: viewportHeight },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });

  // 添加 Cookie
  const domain = targetUrl ? extractDomain(targetUrl) : undefined;
  const parsedCookies = parseCookies(cookies, cookiesJson, domain);
  if (parsedCookies.length > 0) {
    await context.addCookies(parsedCookies);
// // console.log(`[Browser] Added ${parsedCookies.length} cookies`);
  }

  // 创建页面
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);

  // 注入反检测脚本
  await injectStealthScripts(page);

  return {
    browser,
    context,
    page,
    close: async () => {
      await browser.close();
    },
  };
}

/**
 * 解析 Cookie
 */
export function parseCookies(
  cookieString?: string,
  cookiesJson?: Array<{ name: string; value: string; domain?: string; path?: string }>,
  defaultDomain?: string
): Array<{ name: string; value: string; domain: string; path: string }> {
  const cookies: Array<{ name: string; value: string; domain: string; path: string }> = [];

  // 优先使用结构化 Cookie
  if (cookiesJson && Array.isArray(cookiesJson) && cookiesJson.length > 0) {
    return cookiesJson.map((c) => ({
      name: c.name || '',
      value: c.value || '',
      domain: c.domain || defaultDomain || '.example.com',
      path: c.path || '/',
    })).filter((c) => c.name && c.value);
  }

  // 解析字符串格式的 Cookie
  if (!cookieString) return cookies;

  // 尝试解析 JSON 格式
  try {
    const parsed = JSON.parse(cookieString);
    if (Array.isArray(parsed)) {
      return parsed.map((c: any) => ({
        name: c.name || c.Name || '',
        value: c.value || c.Value || '',
        domain: c.domain || c.Domain || defaultDomain || '.example.com',
        path: c.path || c.Path || '/',
      })).filter((c) => c.name && c.value);
    }
  } catch {
    // 不是 JSON，继续尝试解析字符串格式
  }

  // 解析 name=value; name2=value2 格式
  const pairs = cookieString.split(';');
  for (const pair of pairs) {
    const trimmed = pair.trim();
    if (!trimmed) continue;

    const [name, ...valueParts] = trimmed.split('=');
    if (name && valueParts.length > 0) {
      cookies.push({
        name: name.trim(),
        value: valueParts.join('=').trim(),
        domain: defaultDomain || '.example.com',
        path: '/',
      });
    }
  }

  return cookies;
}

/**
 * 从 URL 提取域名
 */
export function extractDomain(url: string): string {
  try {
    const urlObj = new URL(url);
    const parts = urlObj.hostname.split('.');
    if (parts.length >= 2) {
      return '.' + parts.slice(-2).join('.');
    }
    return '.' + urlObj.hostname;
  } catch {
    return '.example.com';
  }
}

/**
 * 获取默认 User-Agent
 */
function getDefaultUserAgent(): string {
  return 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
}

/**
 * 注入反检测脚本
 */
async function injectStealthScripts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });

    (window as any).chrome = { runtime: {} };

    const originalQuery = window.navigator.permissions.query;
    (window.navigator.permissions as any).query = (parameters: any) =>
      parameters.name === 'notifications'
        ? Promise.resolve({ state: Notification.permission } as PermissionStatus)
        : originalQuery(parameters);

    Object.defineProperty(navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });

    Object.defineProperty(navigator, 'languages', {
      get: () => ['zh-CN', 'zh', 'en'],
    });

    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 });

    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 });

    Object.defineProperty(screen, 'width', { get: () => 1920 });
    Object.defineProperty(screen, 'height', { get: () => 1080 });
    Object.defineProperty(screen, 'availWidth', { get: () => 1920 });
    Object.defineProperty(screen, 'availHeight', { get: () => 1040 });

    delete (window as any).__proto__['chrome'];
    (window as any).chrome = {
      runtime: {
        connect: () => ({}),
        sendMessage: () => ({}),
        onMessage: { addListener: () => {}, removeListener: () => {} },
        onConnect: { addListener: () => {}, removeListener: () => {} },
        id: 'test-id',
      },
      storage: {
        local: { get: () => Promise.resolve({}), set: () => Promise.resolve() },
      },
    };

    const originalAddEventListener = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type: string, listener: any, options?: any) {
      if (type === 'beforeunload' || type === 'unload') return;
      return originalAddEventListener.call(this, type, listener, options);
    };
  });

  await page.evaluate(() => {
    const originalFunction = Function.prototype.toString;
    Function.prototype.toString = function () {
      if (this.name === 'bound ' || this.name === 'asyncBound ') {
        return originalFunction.call(this);
      }
      const str = originalFunction.call(this);
      if (str.includes('native code')) {
        return str;
      }
      return str;
    };
  });
}

/**
 * 检测是否为验证页面
 */
export async function isVerificationPage(page: Page): Promise<{ isVerify: boolean; type: string }> {
  const title = await page.title();
  const url = page.url();
  const content = await page.content();

  // 检测京东验证页面
  if (
    title.includes('京东验证') ||
    content.includes('京东安全验证') ||
    content.includes('jdfw.js') ||
    content.includes('slider-verify') ||
    content.includes('验证码')
  ) {
    return { isVerify: true, type: 'jd_verify' };
  }

  // 检测滑块验证
  if (content.includes('slide-verify') || content.includes('slider') || content.includes('滑块验证')) {
    return { isVerify: true, type: 'slider' };
  }

  // 检测通用验证
  if (content.includes('人机验证') || content.includes('安全验证') || content.includes('请完成安全验证')) {
    return { isVerify: true, type: 'general' };
  }

  return { isVerify: false, type: '' };
}

/**
 * 滚动页面加载更多内容
 */
export async function scrollPage(
  page: Page,
  options: {
    distance?: number;
    maxScroll?: number;
    delay?: number;
  } = {}
): Promise<void> {
  const { distance = 100, maxScroll = 3000, delay = 100 } = options;

  await page.evaluate(
    async ({ dist, max, dly }) => {
      await new Promise<void>((resolve) => {
        let totalHeight = 0;
        const timer = setInterval(() => {
          const scrollHeight = document.body.scrollHeight;
          window.scrollBy(0, dist);
          totalHeight += dist;
          if (totalHeight >= scrollHeight || totalHeight >= max) {
            clearInterval(timer);
            resolve();
          }
        }, dly);
      });
    },
    { dist: distance, max: maxScroll, dly: delay }
  );
}

/**
 * 随机延迟
 */
export async function randomDelay(min: number = 500, max: number = 1500): Promise<void> {
  const delay = min + Math.random() * (max - min);
  await new Promise((resolve) => setTimeout(resolve, delay));
}
