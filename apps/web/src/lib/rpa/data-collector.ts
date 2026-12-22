/**
 * 网页数据采集场景
 *
 * 配置化采集规则、自动翻页、数据清洗和导出
 */

import { Page } from 'playwright';
import type { RPAScript, ExtractRule } from './executor';
import { getRPAExecutor } from './executor';
import { createPage, closeBrowser } from './browser';

// ==================== 类型定义 ====================

/**
 * 数据采集规则
 */
export interface CollectionRule {
  /** 规则 ID */
  id: string;
  /** 规则名称 */
  name: string;
  /** 目标网站 URL 模式 */
  urlPattern: string;
  /** 采集字段列表 */
  fields: CollectionField[];
  /** 翻页配置 */
  pagination?: PaginationConfig;
  /** 数据清洗规则 */
  cleaningRules?: CleaningRule[];
  /** 采集限制 */
  limits?: {
    /** 最大页数 */
    maxPages?: number;
    /** 最大采集条数 */
    maxItems?: number;
    /** 采集超时（毫秒） */
    timeout?: number;
  };
  /** 采集间隔（毫秒，防被封） */
  requestDelay?: number;
  /** 描述 */
  description?: string;
}

/**
 * 采集字段
 */
export interface CollectionField {
  /** 字段名 */
  name: string;
  /** CSS 选择器 */
  selector: string;
  /** 备用选择器 */
  fallbackSelectors?: string[];
  /** 提取类型 */
  type: 'text' | 'html' | 'attribute' | 'href' | 'src' | 'value' | 'regex';
  /** 属性名（attribute 类型） */
  attribute?: string;
  /** 正则表达式（regex 类型） */
  regexPattern?: string;
  /** 正则替换组 */
  regexGroup?: number;
  /** 是否必填 */
  required?: boolean;
  /** 默认值（当提取失败时） */
  defaultValue?: string;
  /** 后处理（提取后的简单转换） */
  postProcess?: 'trim' | 'strip_html' | 'lowercase' | 'uppercase' | 'number' | 'date' | 'url';
}

/**
 * 翻页配置
 */
export interface PaginationConfig {
  /** 翻页类型 */
  type: 'click_next' | 'click_number' | 'scroll_infinite' | 'url_parameter' | 'api';
  /** 下一页选择器（click 类型） */
  nextSelector?: string;
  /** 页码选择器（click_number 类型） */
  pageNumberSelector?: string;
  /** URL 参数名（url_parameter 类型） */
  urlParameter?: string;
  /** 起始页码 */
  startPage?: number;
  /** 是否有加载更多按钮（scroll_infinite） */
  loadMoreSelector?: string;
  /** 等待加载完成的条件 */
  waitForLoad?: 'element' | 'network' | 'timeout';
  /** 等待选择器 */
  waitForSelector?: string;
  /** 结束条件 */
  stopCondition?: 'no_next_button' | 'no_new_items' | 'max_pages' | 'selector_absent';
  /** 结束选择器 */
  stopSelector?: string;
}

/**
 * 数据清洗规则
 */
export interface CleaningRule {
  /** 目标字段名 */
  field: string;
  /** 清洗操作 */
  operation: 'remove_html' | 'trim' | 'remove_duplicates' | 'fill_missing' | 'normalize_whitespace' | 'remove_emoji' | 'extract_number' | 'format_date';
  /** 参数 */
  params?: Record<string, string>;
}

/**
 * 采集结果
 */
export interface CollectionResult {
  /** 规则 ID */
  ruleId: string;
  /** 是否成功 */
  success: boolean;
  /** 采集到的数据 */
  data: Record<string, unknown>[];
  /** 总条数 */
  totalItems: number;
  /** 已翻页数 */
  pagesCollected: number;
  /** 采集耗时（毫秒） */
  duration: number;
  /** 错误信息 */
  error?: string;
  /** 每页采集条数 */
  itemsPerPage?: number[];
  /** 采集时间 */
  collectedAt: string;
}

/**
 * 导出格式
 */
export type ExportFormat = 'json' | 'csv' | 'markdown' | 'sql';

// ==================== 网页数据采集器 ====================

/**
 * 获取数据采集器实例
 */
export function getDataCollector() {
  return {
    // ==================== 执行采集 ====================

    /**
     * 执行数据采集
     */
    async collect(rule: CollectionRule): Promise<CollectionResult> {
      const startTime = Date.now();
      const allData: Record<string, unknown>[] = [];
      let pagesCollected = 0;
      const maxPages = rule.limits?.maxPages ?? 10;
      const maxItems = rule.limits?.maxItems ?? 1000;
      const timeout = rule.limits?.timeout ?? 60000;
      const delay = rule.requestDelay ?? 1000;

      const executor = getRPAExecutor();
      let page: Page;

      try {
        page = await executor.createNewPage('data-collector');
      } catch (error) {
        return {
          ruleId: rule.id,
          success: false,
          data: [],
          totalItems: 0,
          pagesCollected: 0,
          duration: Date.now() - startTime,
          error: `浏览器启动失败: ${(error as Error).message}`,
          collectedAt: new Date().toISOString(),
        };
      }

      try {
        // 导航到起始 URL
        const startUrl = rule.pagination?.type === 'url_parameter' && rule.pagination?.urlParameter
          ? this.buildPaginatedUrl(rule.urlPattern, rule.pagination.startPage || 1, rule.pagination.urlParameter)
          : rule.urlPattern;

        await page.goto(startUrl, { timeout: 30000, waitUntil: 'networkidle' });

        // 采集循环
        let shouldContinue = true;

        while (shouldContinue && pagesCollected < maxPages && allData.length < maxItems) {
          // 等待页面加载
          if (rule.pagination?.waitForLoad === 'element' && rule.pagination.waitForSelector) {
            await page.waitForSelector(rule.pagination.waitForSelector, { timeout: 5000 }).catch(() => {});
          } else {
            await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
          }

          // 提取当前页数据
          const pageData = await this.extractPageData(page, rule.fields);
          allData.push(...pageData);

          pagesCollected++;

          // 检查是否继续翻页
          shouldContinue = await this.shouldContinuePagination(page, rule, pagesCollected, allData.length);

          if (shouldContinue) {
            // 翻页
            const paginated = await this.goToNextPage(page, rule, pagesCollected);
            if (!paginated) {
              shouldContinue = false;
            }

            // 延迟（防被封）
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }

        // 数据清洗
        let cleanedData = allData;
        if (rule.cleaningRules) {
          cleanedData = this.cleanData(cleanedData, rule.cleaningRules);
        }

        return {
          ruleId: rule.id,
          success: true,
          data: cleanedData,
          totalItems: cleanedData.length,
          pagesCollected,
          duration: Date.now() - startTime,
          collectedAt: new Date().toISOString(),
        };
      } catch (error) {
        return {
          ruleId: rule.id,
          success: false,
          data: allData,
          totalItems: allData.length,
          pagesCollected,
          duration: Date.now() - startTime,
          error: (error as Error).message,
          collectedAt: new Date().toISOString(),
        };
      } finally {
        await executor.closePage();
      }
    },

    // ==================== 数据提取 ====================

    /**
     * 提取单页数据
     */
    async extractPageData(page: Page, fields: CollectionField[]): Promise<Record<string, unknown>[]> {
      // 先确定列表容器的行数
      // 使用第一个字段的 selector 来定位每一行
      const firstField = fields[0];
      if (!firstField) return [];

      try {
        // 查找列表项数量
        const rowCount = await page.locator(firstField.selector).count();

        if (rowCount === 0) {
          // 可能是单条数据页面
          const singleItem = await this.extractSingleItem(page, fields);
          return singleItem ? [singleItem] : [];
        }

        // 逐行提取
        const items: Record<string, unknown>[] = [];
        for (let i = 0; i < rowCount; i++) {
          const item = await this.extractRowItem(page, fields, i);
          if (item) {
            items.push(item);
          }
        }

        return items;
      } catch {
        // 尝试整体提取
        const singleItem = await this.extractSingleItem(page, fields);
        return singleItem ? [singleItem] : [];
      }
    },

    /**
     * 提取单行数据
     */
    async extractRowItem(page: Page, fields: CollectionField[], rowIndex: number): Promise<Record<string, unknown> | null> {
      const item: Record<string, unknown> = {};

      for (const field of fields) {
        try {
          const locator = page.locator(field.selector).nth(rowIndex);
          let value: string | null = null;

          // 尝试主选择器
          value = await this.extractFieldValue(locator, field);

          // 如果主选择器失败，尝试备用选择器
          if (value === null && field.fallbackSelectors) {
            for (const fallback of field.fallbackSelectors) {
              const fallbackLocator = page.locator(fallback).nth(rowIndex);
              value = await this.extractFieldValue(fallbackLocator, field);
              if (value !== null) break;
            }
          }

          // 应用后处理
          if (value !== null) {
            value = this.applyPostProcess(value, field.postProcess);
          }

          // 使用默认值
          item[field.name] = value ?? field.defaultValue ?? null;

          // 检查必填字段
          if (field.required && item[field.name] === null) {
            return null; // 必填字段缺失，跳过此条
          }
        } catch {
          item[field.name] = field.defaultValue ?? null;
          if (field.required && item[field.name] === null) {
            return null;
          }
        }
      }

      return item;
    },

    /**
     * 提取单条数据（非列表页面）
     */
    async extractSingleItem(page: Page, fields: CollectionField[]): Promise<Record<string, unknown> | null> {
      const item: Record<string, unknown> = {};

      for (const field of fields) {
        try {
          const locator = page.locator(field.selector).first();
          let value = await this.extractFieldValue(locator, field);

          if (value === null && field.fallbackSelectors) {
            for (const fallback of field.fallbackSelectors) {
              const fallbackLocator = page.locator(fallback).first();
              value = await this.extractFieldValue(fallbackLocator, field);
              if (value !== null) break;
            }
          }

          if (value !== null) {
            value = this.applyPostProcess(value, field.postProcess);
          }

          item[field.name] = value ?? field.defaultValue ?? null;

          if (field.required && item[field.name] === null) {
            return null;
          }
        } catch {
          item[field.name] = field.defaultValue ?? null;
          if (field.required && item[field.name] === null) {
            return null;
          }
        }
      }

      return item;
    },

    /**
     * 提取字段值
     */
    async extractFieldValue(locator: any, field: CollectionField): Promise<string | null> {
      try {
        switch (field.type) {
          case 'text':
            return await locator.textContent();
          case 'html':
            return await locator.evaluate((el: Element) => el.innerHTML);
          case 'attribute':
            return await locator.getAttribute(field.attribute || '');
          case 'href':
            return await locator.getAttribute('href');
          case 'src':
            return await locator.getAttribute('src');
          case 'value':
            return await locator.inputValue();
          case 'regex':
            const text = await locator.textContent() || '';
            if (field.regexPattern) {
              const match = text.match(new RegExp(field.regexPattern));
              return match ? match[field.regexGroup ?? 0] : null;
            }
            return text;
          default:
            return await locator.textContent();
        }
      } catch {
        return null;
      }
    },

    // ==================== 后处理 ====================

    /**
     * 应用后处理
     */
    applyPostProcess(value: string, process?: CollectionField['postProcess']): string {
      if (!process || !value) return value;

      switch (process) {
        case 'trim':
          return value.trim();
        case 'strip_html':
          return value.replace(/<[^>]+>/g, '').trim();
        case 'lowercase':
          return value.toLowerCase();
        case 'uppercase':
          return value.toUpperCase();
        case 'number':
          const numMatch = value.match(/[\d,.]+/);
          return numMatch ? numMatch[0].replace(',', '') : value;
        case 'date':
          // 尝试解析中文日期
          const cnDate = value.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
          if (cnDate) return `${cnDate[1]}-${cnDate[2].padStart(2, '0')}-${cnDate[3].padStart(2, '0')}`;
          return value;
        case 'url':
          // 确保是完整 URL
          if (value.startsWith('http')) return value;
          if (value.startsWith('/')) return value;
          return value;
        default:
          return value;
      }
    },

    // ==================== 翻页 ====================

    /**
     * 判断是否继续翻页
     */
    async shouldContinuePagination(
      page: Page,
      rule: CollectionRule,
      currentPage: number,
      totalItems: number
    ): Promise<boolean> {
      const pagination = rule.pagination;
      if (!pagination) return false;

      // 检查条数限制
      if (rule.limits?.maxItems && totalItems >= rule.limits.maxItems) {
        return false;
      }

      // 检查页数限制
      if (rule.limits?.maxPages && currentPage >= rule.limits.maxPages) {
        return false;
      }

      // 检查停止条件
      switch (pagination.stopCondition) {
        case 'no_next_button':
          if (pagination.nextSelector) {
            const nextBtn = page.locator(pagination.nextSelector);
            const isVisible = await nextBtn.isVisible().catch(() => false);
            return isVisible;
          }
          return false;

        case 'selector_absent':
          if (pagination.stopSelector) {
            const stopEl = page.locator(pagination.stopSelector);
            const isVisible = await stopEl.isVisible().catch(() => false);
            return !isVisible; // 如果出现停止选择器，则停止
          }
          return true;

        case 'no_new_items':
          // 需要对比上一页和当前页的数据量
          return true; // 简化处理

        case 'max_pages':
          return currentPage < (rule.limits?.maxPages ?? 10);

        default:
          return true;
      }
    },

    /**
     * 翻到下一页
     */
    async goToNextPage(page: Page, rule: CollectionRule, currentPage: number): Promise<boolean> {
      const pagination = rule.pagination;
      if (!pagination) return false;

      switch (pagination.type) {
        case 'click_next':
          if (pagination.nextSelector) {
            try {
              await page.click(pagination.nextSelector, { timeout: 5000 });
              await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
              return true;
            } catch {
              return false;
            }
          }
          return false;

        case 'click_number':
          if (pagination.pageNumberSelector) {
            try {
              const nextPageSelector = `${pagination.pageNumberSelector}[text="${currentPage + 1}"]`;
              // 尝试点击下一页码
              const pageLinks = await page.locator(pagination.pageNumberSelector).all();
              for (const link of pageLinks) {
                const text = await link.textContent();
                if (text?.trim() === String(currentPage + 1)) {
                  await link.click({ timeout: 5000 });
                  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
                  return true;
                }
              }
              return false;
            } catch {
              return false;
            }
          }
          return false;

        case 'scroll_infinite':
          // 滚动到底部触发加载更多
          await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
          if (pagination.loadMoreSelector) {
            try {
              await page.click(pagination.loadMoreSelector, { timeout: 5000 }).catch(() => {});
            } catch {
              // 没有加载更多按钮，直接滚动
            }
          }
          await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
          await new Promise(resolve => setTimeout(resolve, 2000));
          return true;

        case 'url_parameter':
          const nextUrl = this.buildPaginatedUrl(
            rule.urlPattern,
            currentPage + 1,
            pagination.urlParameter || 'page'
          );
          try {
            await page.goto(nextUrl, { timeout: 30000, waitUntil: 'networkidle' });
            return true;
          } catch {
            return false;
          }

        default:
          return false;
      }
    },

    /**
     * 构建带页码参数的 URL
     */
    buildPaginatedUrl(baseUrl: string, page: number, param: string): string {
      const separator = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${separator}${param}=${page}`;
    },

    // ==================== 数据清洗 ====================

    /**
     * 数据清洗
     */
    cleanData(data: Record<string, unknown>[], rules: CleaningRule[]): Record<string, unknown>[] {
      let cleaned = [...data];

      for (const rule of rules) {
        switch (rule.operation) {
          case 'remove_html':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? (item[rule.field] as string).replace(/<[^>]+>/g, '').trim()
                : item[rule.field],
            }));
            break;

          case 'trim':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? (item[rule.field] as string).trim()
                : item[rule.field],
            }));
            break;

          case 'remove_duplicates':
            const seen = new Set<string>();
            cleaned = cleaned.filter(item => {
              const key = String(item[rule.field]);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
            break;

          case 'fill_missing':
            const fillValue = rule.params?.value ?? '';
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: item[rule.field] ?? fillValue,
            }));
            break;

          case 'normalize_whitespace':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? (item[rule.field] as string).replace(/\s+/g, ' ').trim()
                : item[rule.field],
            }));
            break;

          case 'remove_emoji':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? (item[rule.field] as string).replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
                : item[rule.field],
            }));
            break;

          case 'extract_number':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? (item[rule.field] as string).match(/[\d,.]+/)?.[0]?.replace(',', '') ?? item[rule.field]
                : item[rule.field],
            }));
            break;

          case 'format_date':
            cleaned = cleaned.map(item => ({
              ...item,
              [rule.field]: typeof item[rule.field] === 'string'
                ? this.formatDateString(item[rule.field] as string)
                : item[rule.field],
            }));
            break;
        }
      }

      return cleaned;
    },

    /**
     * 格式化日期字符串
     */
    formatDateString(dateStr: string): string {
      // 中文日期
      const cnMatch = dateStr.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
      if (cnMatch) {
        return `${cnMatch[1]}-${cnMatch[2].padStart(2, '0')}-${cnMatch[3].padStart(2, '0')}`;
      }

      // 斜杠日期
      const slashMatch = dateStr.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
      if (slashMatch) {
        return `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
      }

      return dateStr;
    },

    // ==================== 数据导出 ====================

    /**
     * 导出数据为 JSON
     */
    exportToJson(data: Record<string, unknown>[], pretty?: boolean): string {
      return pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    },

    /**
     * 导出数据为 CSV
     */
    exportToCsv(data: Record<string, unknown>[]): string {
      if (data.length === 0) return '';

      const headers = Object.keys(data[0]);
      const lines: string[] = [headers.join(',')];

      for (const item of data) {
        const values = headers.map(header => {
          const value = String(item[header] ?? '');
          // CSV 转义：包含逗号、引号、换行的值需要用引号包裹
          if (value.includes(',') || value.includes('"') || value.includes('\n')) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        });
        lines.push(values.join(','));
      }

      return lines.join('\n');
    },

    /**
     * 导出数据为 Markdown 表格
     */
    exportToMarkdown(data: Record<string, unknown>[]): string {
      if (data.length === 0) return '';

      const headers = Object.keys(data[0]);
      const lines: string[] = [];

      // 表头
      lines.push(`| ${headers.join(' | ')} |`);
      lines.push(`| ${headers.map(() => '---').join(' | ')} |`);

      // 数据行
      for (const item of data) {
        const values = headers.map(header => String(item[header] ?? '').replace(/\n/g, ' '));
        lines.push(`| ${values.join(' | ')} |`);
      }

      return lines.join('\n');
    },

    /**
     * 导出数据为 SQL INSERT 语句
     */
    exportToSql(data: Record<string, unknown>[], tableName: string): string {
      if (data.length === 0) return '';

      const headers = Object.keys(data[0]);
      const lines: string[] = [];

      for (const item of data) {
        const values = headers.map(header => {
          const value = item[header];
          if (value === null || value === undefined) return 'NULL';
          if (typeof value === 'number') return String(value);
          return `'${String(value).replace(/'/g, "''")}'`;
        });
        lines.push(`INSERT INTO ${tableName} (${headers.join(', ')}) VALUES (${values.join(', ')});`);
      }

      return lines.join('\n');
    },

    /**
     * 导出数据（通用方法）
     */
    exportData(data: Record<string, unknown>[], format: ExportFormat, tableName?: string): string {
      switch (format) {
        case 'json': return this.exportToJson(data, true);
        case 'csv': return this.exportToCsv(data);
        case 'markdown': return this.exportToMarkdown(data);
        case 'sql': return this.exportToSql(data, tableName || 'collected_data');
        default: return this.exportToJson(data);
      }
    },

    // ==================== 预置采集规则 ====================

    /**
     * 获取预置的常见采集规则模板
     */
    getPresetRules(): CollectionRule[] {
      return [
        {
          id: 'preset-news-list',
          name: '新闻列表采集',
          urlPattern: '',
          fields: [
            { name: 'title', selector: 'h2, h3, .title, [class*="title"]', type: 'text', required: true },
            { name: 'url', selector: 'h2 a, h3 a, .title a, a[class*="title"]', type: 'href', required: true },
            { name: 'summary', selector: '.summary, .desc, p[class*="summary"]', type: 'text' },
            { name: 'date', selector: '.date, .time, [class*="date"]', type: 'text', postProcess: 'date' },
          ],
          pagination: {
            type: 'click_next',
            nextSelector: '.next, a[rel="next"], [class*="next"]',
            waitForLoad: 'network',
            stopCondition: 'no_next_button',
          },
          cleaningRules: [
            { field: 'title', operation: 'trim' },
            { field: 'summary', operation: 'remove_html' },
            { field: 'title', operation: 'remove_duplicates' },
          ],
          limits: { maxPages: 5, maxItems: 100 },
          requestDelay: 2000,
          description: '适用于大多数新闻网站的列表采集',
        },
        {
          id: 'preset-product-list',
          name: '商品列表采集',
          urlPattern: '',
          fields: [
            { name: 'name', selector: '.product-name, .item-title, [class*="name"]', type: 'text', required: true },
            { name: 'price', selector: '.price, [class*="price"]', type: 'text', postProcess: 'number' },
            { name: 'image', selector: '.product-image img, .item-img img', type: 'src' },
            { name: 'url', selector: '.product-name a, .item-title a', type: 'href' },
          ],
          pagination: {
            type: 'click_next',
            nextSelector: '.next, a[rel="next"]',
            waitForLoad: 'network',
            stopCondition: 'no_next_button',
          },
          cleaningRules: [
            { field: 'name', operation: 'trim' },
            { field: 'price', operation: 'extract_number' },
          ],
          limits: { maxPages: 10, maxItems: 200 },
          requestDelay: 3000,
          description: '适用于电商网站的商品列表采集',
        },
      ];
    },
  };
}

export default {
  getDataCollector,
};
