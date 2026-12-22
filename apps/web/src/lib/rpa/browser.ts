/**
 * RPA 浏览器自动化服务
 * 使用 Playwright 实现网页自动化操作
 */

import { chromium, Browser, Page, BrowserContext, Cookie } from 'playwright';
import path from 'path';
import fs from 'fs';
import {
  deleteRpaCredential,
  loadRpaCredential,
  saveRpaCredential,
  type RpaCredentialScope,
} from './credential-store';

/** 凭证作用域：登录用户/租户由调用方传入，缺省为空作用域（历史共享 profile） */
export type CookieScope = Partial<Pick<RpaCredentialScope, 'tenantId' | 'ownerId' | 'platform'>>;

// 浏览器数据目录
const BROWSER_DATA_DIR = path.join(
  process.env.COZE_WORKSPACE_PATH || '/workspace/projects',
  'data',
  'browser-profiles'
);

// 确保数据目录存在
function ensureDataDir() {
  if (!fs.existsSync(BROWSER_DATA_DIR)) {
    fs.mkdirSync(BROWSER_DATA_DIR, { recursive: true });
  }
}

// 浏览器实例缓存
let browserInstance: Browser | null = null;
let contextInstance: BrowserContext | null = null;

/**
 * 获取或创建浏览器实例
 */
export async function getBrowser(): Promise<Browser> {
  // 每次都创建新的浏览器实例，避免连接问题
  if (browserInstance) {
    try {
      await browserInstance.close();
    } catch (e) {
      // 忽略关闭错误
    }
    browserInstance = null;
  }

  ensureDataDir();

  browserInstance = await chromium.launch({
    headless: true, // 无头模式，适合服务器环境
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-web-security',
      '--disable-features=IsolateOrigins,site-per-process',
      '--disable-blink-features=AutomationControlled',
    ],
    timeout: 60000, // 增加超时时间
  });

  return browserInstance;
}

/**
 * 获取或创建浏览器上下文（带用户数据）
 */
export async function getBrowserContext(profileName: string = 'default'): Promise<BrowserContext> {
  const browser = await getBrowser();
  
  if (contextInstance) {
    return contextInstance;
  }

  const profileDir = path.join(BROWSER_DATA_DIR, profileName);
  if (!fs.existsSync(profileDir)) {
    fs.mkdirSync(profileDir, { recursive: true });
  }

  contextInstance = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });

  return contextInstance;
}

/**
 * 创建新页面
 */
export async function createPage(profileName: string = 'default'): Promise<Page> {
  const context = await getBrowserContext(profileName);
  const page = await context.newPage();
  
  // 设置默认超时
  page.setDefaultTimeout(30000);
  
  return page;
}

/**
 * 关闭浏览器
 */
export async function closeBrowser(): Promise<void> {
  if (contextInstance) {
    await contextInstance.close();
    contextInstance = null;
  }
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

/**
 * 获取页面截图
 */
export async function takeScreenshot(page: Page, options?: {
  fullPage?: boolean;
  path?: string;
}): Promise<Buffer> {
  return await page.screenshot({
    fullPage: options?.fullPage || false,
    path: options?.path,
  });
}

/**
 * 保存 cookies。
 *
 * 安全要求：凭证必须以 AES 密文写入 PostgreSQL 的 rpa_credentials，
 * 不再写入外部工作区的 browser-profiles/*-cookies.json。
 */
export async function saveCookies(
  profileName: string,
  cookies: Cookie[],
  scope: CookieScope = {},
): Promise<void> {
  await saveRpaCredential(
    {
      tenantId: scope.tenantId,
      ownerId: scope.ownerId,
      platform: scope.platform || profileName,
      profileName,
    },
    cookies,
  );
}

/**
 * 加载 cookies。
 *
 * 读取失败会抛错（由调用方决定是否中止），不返回空数组冒充「未登录」。
 */
export async function loadCookies(
  profileName: string,
  scope: CookieScope = {},
): Promise<Cookie[]> {
  const stored = await loadRpaCredential({
    tenantId: scope.tenantId,
    ownerId: scope.ownerId,
    platform: scope.platform || profileName,
    profileName,
  });
  return (stored ?? []) as Cookie[];
}

/** 清除已保存的 cookies（幂等）。 */
export async function clearCookies(
  profileName: string,
  scope: CookieScope = {},
): Promise<void> {
  await deleteRpaCredential({
    tenantId: scope.tenantId,
    ownerId: scope.ownerId,
    platform: scope.platform || profileName,
    profileName,
  });
}

/**
 * 等待元素并点击
 */
export async function waitAndClick(page: Page, selector: string, timeout: number = 10000): Promise<boolean> {
  try {
    await page.waitForSelector(selector, { timeout });
    await page.click(selector);
    return true;
  } catch (error) {
    console.error(`[RPA] Click failed for selector: ${selector}`, error);
    return false;
  }
}

/**
 * 等待元素并输入文本
 */
export async function waitAndType(page: Page, selector: string, text: string, timeout: number = 10000): Promise<boolean> {
  try {
    await page.waitForSelector(selector, { timeout });
    await page.fill(selector, text);
    return true;
  } catch (error) {
    console.error(`[RPA] Type failed for selector: ${selector}`, error);
    return false;
  }
}

/**
 * 等待页面导航完成
 */
export async function waitForNavigation(page: Page, timeout: number = 30000): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout });
}

/**
 * 执行 JavaScript
 */
export async function evaluateJS<T>(page: Page, fn: () => T): Promise<T> {
  return await page.evaluate(fn);
}

/**
 * 等待随机时间（模拟人类行为）
 */
export async function randomDelay(min: number = 500, max: number = 2000): Promise<void> {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  await new Promise(resolve => setTimeout(resolve, delay));
}

// 平台配置
export const PLATFORM_CONFIGS = {
  xiaohongshu: {
    name: '小红书',
    loginUrl: 'https://www.xiaohongshu.com',
    publishUrl: 'https://creator.xiaohongshu.com/publish/publish',
    selectors: {
      // 登录相关
      loginButton: '.login-btn, [class*="login"]',
      qrCode: '.qrcode-container, [class*="qrcode"]',
      
      // 发布相关
      contentInput: '.c-input__inner, [contenteditable="true"], textarea[class*="content"]',
      titleInput: '[class*="title"] input, input[placeholder*="标题"]',
      publishButton: '[class*="publish"], button[class*="submit"]',
      imageUpload: 'input[type="file"][accept*="image"]',
      videoUpload: 'input[type="file"][accept*="video"]',
      
      // 状态
      successIndicator: '[class*="success"], [class*="published"]',
    },
  },
  douyin: {
    name: '抖音',
    loginUrl: 'https://www.douyin.com',
    publishUrl: 'https://creator.douyin.com/creator-micro/content/publish',
    selectors: {
      contentInput: '.editor-wrapper textarea, [contenteditable="true"]',
      publishButton: '.submit-btn, button[class*="publish"]',
      videoUpload: 'input[type="file"][accept*="video"]',
    },
  },
  weibo: {
    name: '微博',
    loginUrl: 'https://weibo.com',
    publishUrl: 'https://weibo.com',
    selectors: {
      contentInput: '.W_input, textarea[name="content"]',
      publishButton: '.W_btn_a, button[type="submit"]',
      imageUpload: 'input[type="file"]',
    },
  },
  tiktok: {
    name: 'TikTok',
    loginUrl: 'https://www.tiktok.com',
    publishUrl: 'https://www.tiktok.com/creator-center/upload',
    selectors: {
      contentInput: '[contenteditable="true"], textarea',
      publishButton: 'button[type="submit"]',
      videoUpload: 'input[type="file"]',
    },
  },
};

export type PlatformName = keyof typeof PLATFORM_CONFIGS;
