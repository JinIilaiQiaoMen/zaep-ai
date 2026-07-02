/**
 * RPA 执行引擎
 *
 * 封装 Playwright 操作为统一接口，支持脚本执行、智能等待、异常重试
 */

import { Page, BrowserContext } from 'playwright';
import {
  getBrowser,
  getBrowserContext,
  createPage,
  closeBrowser,
  waitAndClick,
  waitAndType,
  waitForNavigation,
  randomDelay,
  takeScreenshot,
} from './browser';

// ==================== 类型定义 ====================

/**
 * RPA 操作类型
 */
export type RPAAction = 'navigate' | 'click' | 'type' | 'scroll' | 'wait' | 'extract' | 'screenshot' | 'hover' | 'select' | 'check' | 'upload' | 'evaluate' | 'close_popup';

/**
 * RPA 步骤
 */
export interface RPAStep {
  /** 操作类型 */
  action: RPAAction;
  /** CSS 选择器 */
  selector?: string;
  /** 备用选择器列表 */
  fallbackSelectors?: string[];
  /** 输入值 */
  value?: string;
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 步骤描述 */
  description?: string;
  /** 提取规则（用于 extract 操作） */
  extractRules?: ExtractRule[];
  /** 等待条件（用于 wait 操作） */
  waitCondition?: 'element' | 'network' | 'navigation' | 'timeout';
  /** 滚动方向和距离（用于 scroll 操作） */
  scrollOptions?: {
    direction?: 'up' | 'down' | 'left' | 'right';
    distance?: number;
    selector?: string;
  };
  /** 截图选项（用于 screenshot 操作） */
  screenshotOptions?: {
    fullPage?: boolean;
    path?: string;
  };
}

/**
 * 提取规则
 */
export interface ExtractRule {
  /** 规则名称 */
  name: string;
  /** CSS 选择器 */
  selector: string;
  /** 提取类型 */
  type: 'text' | 'html' | 'attribute' | 'href' | 'src' | 'value' | 'count';
  /** 属性名（用于 attribute 类型） */
  attribute?: string;
  /** 是否提取多个 */
  multiple?: boolean;
}

/**
 * RPA 脚本
 */
export interface RPAScript {
  /** 脚本 ID */
  id: string;
  /** 脚本名称 */
  name: string;
  /** 步骤列表 */
  steps: RPAStep[];
  /** 变量映射（步骤中可引用 {{variable}}） */
  variables?: Record<string, string>;
  /** 错误处理配置 */
  errorHandling?: {
    /** 最大重试次数 */
    maxRetries: number;
    /** 重试间隔（毫秒） */
    retryDelay: number;
    /** 备用选择器策略 */
    fallbackSelector?: string;
    /** 失败时是否通知 */
    notifyOnFailure?: boolean;
  };
  /** 脚本描述 */
  description?: string;
  /** 创建时间 */
  createdAt?: string;
  /** 更新时间 */
  updatedAt?: string;
}

/**
 * 步骤执行结果
 */
export interface StepResult {
  /** 步骤索引 */
  stepIndex: number;
  /** 操作类型 */
  action: RPAAction;
  /** 是否成功 */
  success: boolean;
  /** 提取的数据 */
  extractedData?: Record<string, unknown>;
  /** 截图路径 */
  screenshotPath?: string;
  /** 错误信息 */
  error?: string;
  /** 重试次数 */
  retryCount: number;
  /** 执行时长（毫秒） */
  duration: number;
  /** 使用的选择器（可能是备用选择器） */
  usedSelector?: string;
}

/**
 * 脚本执行结果
 */
export interface ScriptExecutionResult {
  /** 脚本 ID */
  scriptId: string;
  /** 是否成功 */
  success: boolean;
  /** 各步骤执行结果 */
  stepResults: StepResult[];
  /** 总执行时长（毫秒） */
  totalDuration: number;
  /** 提取的数据汇总 */
  extractedData: Record<string, unknown>;
  /** 截图路径列表 */
  screenshots: string[];
  /** 错误信息 */
  error?: string;
  /** 失败步骤索引 */
  failedStepIndex?: number;
}

/**
 * 异常分类
 */
export type RPAErrorType =
  | 'element_not_found'      // 元素未找到
  | 'element_not_visible'    // 元素不可见
  | 'element_not_interactable' // 元素不可交互
  | 'navigation_timeout'     // 导航超时
  | 'network_error'          // 网络错误
  | 'selector_invalid'       // 选择器无效
  | 'popup_blocked'          // 弹窗阻塞
  | 'permission_denied'      // 权限拒绝
  | 'timeout'                // 操作超时
  | 'unknown';               // 未知错误

/**
 * 弹窗类型
 */
export type PopupType = 'dialog' | 'alert' | 'confirm' | 'prompt' | 'notification' | 'cookie_banner' | 'ad_popup';

// ==================== RPA 执行引擎 ====================

/**
 * 弹窗检测和关闭规则
 */
const POPUP_HANDLING_RULES: Record<PopupType, { selectors: string[]; autoAccept: boolean }> = {
  dialog: {
    selectors: ['[role="dialog"]', '.modal', '.popup', '.overlay', '[class*="dialog"]', '[class*="modal"]'],
    autoAccept: true,
  },
  alert: {
    selectors: [],
    autoAccept: true,
  },
  confirm: {
    selectors: [],
    autoAccept: true,
  },
  prompt: {
    selectors: [],
    autoAccept: true,
  },
  notification: {
    selectors: ['.notification', '.toast', '[class*="notification"]', '[class*="toast"]', '[class*="alert"]'],
    autoAccept: true,
  },
  cookie_banner: {
    selectors: ['.cookie-banner', '[class*="cookie"]', '[class*="consent"]', '[id*="cookie"]', '#onetrust-banner-sdk'],
    autoAccept: false, // 通常需要点击拒绝或自定义
  },
  ad_popup: {
    selectors: ['[class*="ad-popup"]', '[class*="advertisement"]', '.ad-overlay', '[id*="ad-popup"]'],
    autoAccept: false,
  },
};

/**
 * 获取 RPA 执行引擎实例
 */
export function getRPAExecutor() {
  let activePage: Page | null = null;
  let activeContext: BrowserContext | null = null;

  return {
    // ==================== 页面管理 ====================

    /**
     * 创建新页面
     */
    async createNewPage(profileName: string = 'rpa-executor'): Promise<Page> {
      activePage = await createPage(profileName);
      activeContext = await getBrowserContext(profileName);

      // 设置弹窗自动处理
      activePage.on('dialog', async (dialog) => {
        console.log(`[RPA] Auto handling dialog: ${dialog.type()} - ${dialog.message()}`);
        await dialog.accept();
      });

      return activePage;
    },

    /**
     * 获取当前活动页面
     */
    getActivePage(): Page | null {
      return activePage;
    },

    /**
     * 关闭当前页面
     */
    async closePage(): Promise<void> {
      if (activePage) {
        await activePage.close();
        activePage = null;
      }
    },

    /**
     * 关闭浏览器
     */
    async close(): Promise<void> {
      await closeBrowser();
      activePage = null;
      activeContext = null;
    },

    // ==================== 脚本执行 ====================

    /**
     * 执行 RPA 脚本
     */
    async executeScript(script: RPAScript): Promise<ScriptExecutionResult> {
      const startTime = Date.now();
      const stepResults: StepResult[] = [];
      const extractedData: Record<string, unknown> = {};
      const screenshots: string[] = [];

      // 确保有可用页面
      if (!activePage) {
        await this.createNewPage();
      }

      const maxRetries = script.errorHandling?.maxRetries ?? 2;
      const retryDelay = script.errorHandling?.retryDelay ?? 1000;

      for (let i = 0; i < script.steps.length; i++) {
        const step = script.steps[i];
        const resolvedStep = this.resolveVariables(step, script.variables || {});

        let stepResult: StepResult | null = null;
        let retryCount = 0;

        // 重试逻辑
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            // 执行前检测并关闭弹窗
            await this.detectAndClosePopups(activePage!);

            stepResult = await this.executeStep(activePage!, resolvedStep, i);
            stepResult.retryCount = attempt;

            if (stepResult.success) {
              break;
            }

            // 失败时等待并重试（指数退避）
            if (attempt < maxRetries) {
              const delay = retryDelay * Math.pow(2, attempt);
              console.log(`[RPA] Step ${i} failed (attempt ${attempt + 1}), retrying after ${delay}ms...`);
              await new Promise(resolve => setTimeout(resolve, delay));
            }
          } catch (error) {
            const errorType = this.classifyError(error as Error);
            stepResult = {
              stepIndex: i,
              action: step.action,
              success: false,
              error: `${errorType}: ${(error as Error).message}`,
              retryCount: attempt,
              duration: 0,
            };

            if (attempt < maxRetries) {
              const delay = retryDelay * Math.pow(2, attempt);
              await new Promise(resolve => setTimeout(resolve, delay));
            }
          }
        }

        if (!stepResult) {
          stepResult = {
            stepIndex: i,
            action: step.action,
            success: false,
            error: 'No result obtained',
            retryCount: maxRetries,
            duration: 0,
          };
        }

        stepResults.push(stepResult);

        // 收集提取数据
        if (stepResult.extractedData) {
          Object.assign(extractedData, stepResult.extractedData);
        }

        // 收集截图
        if (stepResult.screenshotPath) {
          screenshots.push(stepResult.screenshotPath);
        }

        // 如果步骤彻底失败，终止脚本执行
        if (!stepResult.success && step.action !== 'wait') {
          return {
            scriptId: script.id,
            success: false,
            stepResults,
            totalDuration: Date.now() - startTime,
            extractedData,
            screenshots,
            error: `Step ${i} (${step.action}) failed after ${maxRetries} retries: ${stepResult.error}`,
            failedStepIndex: i,
          };
        }

        // 模拟人类操作间隔
        if (i < script.steps.length - 1) {
          await randomDelay(300, 800);
        }
      }

      return {
        scriptId: script.id,
        success: true,
        stepResults,
        totalDuration: Date.now() - startTime,
        extractedData,
        screenshots,
      };
    },

    // ==================== 单步执行 ====================

    /**
     * 执行单个步骤
     */
    async executeStep(page: Page, step: RPAStep, index: number): Promise<StepResult> {
      const startTime = Date.now();
      const timeout = step.timeout ?? 10000;

      try {
        let success = false;
        let extractedData: Record<string, unknown> | undefined;
        let screenshotPath: string | undefined;
        let usedSelector: string | undefined;

        switch (step.action) {
          case 'navigate':
            success = await this.executeNavigate(page, step.value || '', timeout);
            break;

          case 'click':
            const clickResult = await this.executeClickWithFallback(page, step, timeout);
            success = clickResult.success;
            usedSelector = clickResult.usedSelector;
            break;

          case 'type':
            const typeResult = await this.executeTypeWithFallback(page, step, timeout);
            success = typeResult.success;
            usedSelector = typeResult.usedSelector;
            break;

          case 'scroll':
            success = await this.executeScroll(page, step);
            break;

          case 'wait':
            success = await this.executeWait(page, step, timeout);
            break;

          case 'extract':
            extractedData = await this.executeExtract(page, step.extractRules || [], timeout);
            success = true;
            break;

          case 'screenshot':
            screenshotPath = step.screenshotOptions?.path || `/tmp/rpa-screenshot-${Date.now()}.png`;
            await takeScreenshot(page, {
              fullPage: step.screenshotOptions?.fullPage,
              path: screenshotPath,
            });
            success = true;
            break;

          case 'hover':
            if (step.selector) {
              await page.hover(step.selector, { timeout });
              success = true;
            }
            break;

          case 'select':
            if (step.selector && step.value) {
              await page.selectOption(step.selector, step.value, { timeout });
              success = true;
            }
            break;

          case 'check':
            if (step.selector) {
              await page.check(step.selector, { timeout });
              success = true;
            }
            break;

          case 'upload':
            if (step.selector && step.value) {
              await page.setInputFiles(step.selector, step.value);
              success = true;
            }
            break;

          case 'evaluate':
            if (step.value) {
              await page.evaluate(step.value);
              success = true;
            }
            break;

          case 'close_popup':
            await this.detectAndClosePopups(page);
            success = true;
            break;

          default:
            return {
              stepIndex: index,
              action: step.action,
              success: false,
              error: `Unknown action: ${step.action}`,
              retryCount: 0,
              duration: Date.now() - startTime,
            };
        }

        return {
          stepIndex: index,
          action: step.action,
          success,
          extractedData,
          screenshotPath,
          retryCount: 0,
          duration: Date.now() - startTime,
          usedSelector,
        };
      } catch (error) {
        return {
          stepIndex: index,
          action: step.action,
          success: false,
          error: (error as Error).message,
          retryCount: 0,
          duration: Date.now() - startTime,
        };
      }
    },

    // ==================== 操作实现 ====================

    /**
     * 导航到指定 URL
     */
    async executeNavigate(page: Page, url: string, timeout: number): Promise<boolean> {
      try {
        await page.goto(url, { timeout, waitUntil: 'networkidle' });
        return true;
      } catch {
        // 降级为 domcontentloaded
        try {
          await page.goto(url, { timeout, waitUntil: 'domcontentloaded' });
          return true;
        } catch {
          return false;
        }
      }
    },

    /**
     * 点击（含备用选择器策略）
     */
    async executeClickWithFallback(
      page: Page,
      step: RPAStep,
      timeout: number
    ): Promise<{ success: boolean; usedSelector?: string }> {
      const selectors = [
        step.selector,
        ...(step.fallbackSelectors || []),
      ].filter(Boolean) as string[];

      for (const selector of selectors) {
        try {
          // 智能等待元素可交互
          await page.waitForSelector(selector, { timeout, state: 'visible' });
          await page.click(selector, { timeout: 5000 });
          return { success: true, usedSelector: selector };
        } catch {
          continue;
        }
      }

      return { success: false };
    },

    /**
     * 输入文本（含备用选择器策略）
     */
    async executeTypeWithFallback(
      page: Page,
      step: RPAStep,
      timeout: number
    ): Promise<{ success: boolean; usedSelector?: string }> {
      const selectors = [
        step.selector,
        ...(step.fallbackSelectors || []),
      ].filter(Boolean) as string[];

      for (const selector of selectors) {
        try {
          await page.waitForSelector(selector, { timeout, state: 'visible' });
          // 先清空再输入
          await page.fill(selector, '');
          await page.fill(selector, step.value || '');
          return { success: true, usedSelector: selector };
        } catch {
          continue;
        }
      }

      return { success: false };
    },

    /**
     * 滚动操作
     */
    async executeScroll(page: Page, step: RPAStep): Promise<boolean> {
      try {
        const opts = step.scrollOptions || { direction: 'down', distance: 500 };

        if (opts.selector) {
          // 滚动到指定元素
          await page.locator(opts.selector).scrollIntoViewIfNeeded();
          return true;
        }

        // 按方向滚动
        const distance = opts.distance || 500;
        const direction = opts.direction || 'down';

        await page.evaluate((params) => {
          const { direction, distance } = params;
          switch (direction) {
            case 'down': window.scrollBy(0, distance); break;
            case 'up': window.scrollBy(0, -distance); break;
            case 'right': window.scrollBy(distance, 0); break;
            case 'left': window.scrollBy(-distance, 0); break;
          }
        }, { direction, distance });

        return true;
      } catch {
        return false;
      }
    },

    /**
     * 智能等待
     */
    async executeWait(page: Page, step: RPAStep, timeout: number): Promise<boolean> {
      try {
        const condition = step.waitCondition || 'network';

        switch (condition) {
          case 'element':
            if (step.selector) {
              await page.waitForSelector(step.selector, { timeout });
            }
            break;

          case 'network':
            await page.waitForLoadState('networkidle', { timeout });
            break;

          case 'navigation':
            await page.waitForURL(step.value || '**', { timeout });
            break;

          case 'timeout':
            await new Promise(resolve => setTimeout(resolve, step.value ? parseInt(step.value) : 1000));
            break;
        }

        return true;
      } catch {
        return false;
      }
    },

    /**
     * 数据提取
     */
    async executeExtract(
      page: Page,
      rules: ExtractRule[],
      timeout: number
    ): Promise<Record<string, unknown>> {
      const data: Record<string, unknown> = {};

      for (const rule of rules) {
        try {
          await page.waitForSelector(rule.selector, { timeout: Math.min(timeout, 5000) });

          if (rule.multiple) {
            // 提取多个元素
            const elements = await page.locator(rule.selector).all();
            const values = await Promise.all(
              elements.map(async (el) => {
                switch (rule.type) {
                  case 'text': return await el.textContent();
                  case 'html': return await el.evaluate(el => el.innerHTML);
                  case 'attribute': return await el.getAttribute(rule.attribute || '');
                  case 'href': return await el.getAttribute('href');
                  case 'src': return await el.getAttribute('src');
                  case 'value': return await el.inputValue();
                  case 'count': return elements.length;
                  default: return await el.textContent();
                }
              })
            );
            data[rule.name] = values.filter(v => v !== null);
          } else {
            // 提取单个元素
            const locator = page.locator(rule.selector).first();
            switch (rule.type) {
              case 'text':
                data[rule.name] = await locator.textContent() || '';
                break;
              case 'html':
                data[rule.name] = await locator.evaluate(el => el.innerHTML);
                break;
              case 'attribute':
                data[rule.name] = await locator.getAttribute(rule.attribute || '') || '';
                break;
              case 'href':
                data[rule.name] = await locator.getAttribute('href') || '';
                break;
              case 'src':
                data[rule.name] = await locator.getAttribute('src') || '';
                break;
              case 'value':
                data[rule.name] = await locator.inputValue();
                break;
              case 'count':
                data[rule.name] = await page.locator(rule.selector).count();
                break;
              default:
                data[rule.name] = await locator.textContent() || '';
            }
          }
        } catch (error) {
          data[rule.name] = null;
          console.error(`[RPA] Extract failed for rule "${rule.name}": ${(error as Error).message}`);
        }
      }

      return data;
    },

    // ==================== 弹窗处理 ====================

    /**
     * 检测并关闭弹窗
     */
    async detectAndClosePopups(page: Page): Promise<boolean> {
      let handled = false;

      // 处理 JavaScript 原生弹窗（dialog 事件已在页面创建时设置）
      // 处理 HTML 弹窗元素
      for (const [popupType, rule] of Object.entries(POPUP_HANDLING_RULES)) {
        for (const selector of rule.selectors) {
          try {
            const popupElement = page.locator(selector);
            const isVisible = await popupElement.isVisible().catch(() => false);

            if (isVisible) {
              console.log(`[RPA] Detected popup: ${popupType} (${selector})`);

              // 尝试关闭
              const closeSelectors = [
                `${selector} [class*="close"]`,
                `${selector} button[class*="dismiss"]`,
                `${selector} [aria-label="Close"]`,
                `${selector} [aria-label="关闭"]`,
                `${selector} .close-btn`,
              ];

              for (const closeSelector of closeSelectors) {
                try {
                  const closeBtn = page.locator(closeSelector).first();
                  if (await closeBtn.isVisible().catch(() => false)) {
                    await closeBtn.click({ timeout: 3000 });
                    handled = true;
                    console.log(`[RPA] Closed popup: ${popupType}`);
                    break;
                  }
                } catch {
                  continue;
                }
              }

              // 如果没有关闭按钮，尝试 ESC 键
              if (!handled) {
                await page.keyboard.press('Escape');
                handled = true;
              }
            }
          } catch {
            continue;
          }
        }
      }

      return handled;
    },

    // ==================== 异常分类 ====================

    /**
     * 分类异常类型
     */
    classifyError(error: Error): RPAErrorType {
      const message = error.message.toLowerCase();

      if (message.includes('waiting for selector') || message.includes('no element')) {
        return 'element_not_found';
      }
      if (message.includes('not visible') || message.includes('hidden')) {
        return 'element_not_visible';
      }
      if (message.includes('not interactable') || message.includes('intercepted')) {
        return 'element_not_interactable';
      }
      if (message.includes('navigation') || message.includes('goto')) {
        return 'navigation_timeout';
      }
      if (message.includes('network') || message.includes('net') || message.includes('err_')) {
        return 'network_error';
      }
      if (message.includes('selector') || message.includes('invalid selector')) {
        return 'selector_invalid';
      }
      if (message.includes('popup') || message.includes('dialog') || message.includes('modal')) {
        return 'popup_blocked';
      }
      if (message.includes('permission') || message.includes('denied')) {
        return 'permission_denied';
      }
      if (message.includes('timeout') || message.includes('timed out')) {
        return 'timeout';
      }

      return 'unknown';
    },

    // ==================== 变量替换 ====================

    /**
     * 替换步骤中的变量引用 {{variable}}
     */
    resolveVariables(step: RPAStep, variables: Record<string, string>): RPAStep {
      const resolve = (str: string | undefined): string | undefined => {
        if (!str) return str;
        return Object.entries(variables).reduce(
          (result, [key, value]) => result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value),
          str
        );
      };

      return {
        ...step,
        selector: resolve(step.selector),
        value: resolve(step.value),
        description: resolve(step.description),
      };
    },

    // ==================== 快捷操作 ====================

    /**
     * 快速导航并提取数据
     */
    async quickExtract(
      url: string,
      extractRules: ExtractRule[],
      options?: { waitFor?: 'network' | 'element'; timeout?: number }
    ): Promise<Record<string, unknown>> {
      if (!activePage) {
        await this.createNewPage();
      }

      await activePage!.goto(url, {
        timeout: options?.timeout ?? 30000,
        waitUntil: options?.waitFor === 'element' ? 'domcontentloaded' : 'networkidle',
      });

      return await this.executeExtract(activePage!, extractRules, options?.timeout ?? 10000);
    },

    /**
     * 快速截图
     */
    async quickScreenshot(url: string, options?: { fullPage?: boolean; path?: string }): Promise<string> {
      if (!activePage) {
        await this.createNewPage();
      }

      await activePage!.goto(url, { timeout: 30000, waitUntil: 'networkidle' });

      const screenshotPath = options?.path || `/tmp/rpa-screenshot-${Date.now()}.png`;
      await takeScreenshot(activePage!, { fullPage: options?.fullPage, path: screenshotPath });

      return screenshotPath;
    },
  };
}

export default {
  getRPAExecutor,
};
