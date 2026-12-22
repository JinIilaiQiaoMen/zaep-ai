/**
 * 操作录制器
 *
 * 记录用户操作序列，自动生成 CSS 选择器，支持编辑和导出为 RPAScript
 */

import { Page } from 'playwright';
import type { RPAScript, RPAStep, RPAAction } from './executor';

// ==================== 类型定义 ====================

/**
 * 录制操作记录
 */
export interface RecordedAction {
  /** 操作索引 */
  index: number;
  /** 操作类型 */
  action: RPAAction;
  /** CSS 选择器 */
  selector: string;
  /** 备用选择器 */
  fallbackSelectors: string[];
  /** 输入值 */
  value?: string;
  /** URL（用于 navigate 操作） */
  url?: string;
  /** 截图路径 */
  screenshotPath?: string;
  /** 时间戳 */
  timestamp: string;
  /** 步骤描述 */
  description?: string;
  /** 元素信息（辅助定位） */
  elementInfo?: ElementInfo;
}

/**
 * 元素信息（用于生成选择器和编辑）
 */
export interface ElementInfo {
  /** 标签名 */
  tagName: string;
  /** 元素 ID */
  id?: string;
  /** CSS 类名 */
  className?: string;
  /** 元素文本内容摘要 */
  textContent?: string;
  /** 元素属性 */
  attributes: Record<string, string>;
  /** XPath */
  xpath?: string;
  /** 在同类元素中的索引 */
  indexAmongSiblings?: number;
}

/**
 * 录制状态
 */
export type RecordingState = 'idle' | 'recording' | 'paused' | 'stopped';

/**
 * 录制配置
 */
export interface RecorderConfig {
  /** 是否自动截图 */
  autoScreenshot: boolean;
  /** 截图间隔（操作次数） */
  screenshotInterval: number;
  /** 是否记录鼠标位置 */
  recordMousePosition: boolean;
  /** 是否合并相似操作 */
  mergeSimilarActions: boolean;
  /** 合合间隔（毫秒） */
  mergeInterval: number;
  /** 是否自动生成备用选择器 */
  autoGenerateFallbacks: boolean;
}

// ==================== 操作录制器 ====================

/**
 * 默认录制配置
 */
const DEFAULT_RECORDER_CONFIG: RecorderConfig = {
  autoScreenshot: true,
  screenshotInterval: 5,
  recordMousePosition: false,
  mergeSimilarActions: true,
  mergeInterval: 500,
  autoGenerateFallbacks: true,
};

/**
 * 获取操作录制器实例
 */
export function getActionRecorder(config?: Partial<RecorderConfig>) {
  const recorderConfig = { ...DEFAULT_RECORDER_CONFIG, ...config };
  const recordedActions: RecordedAction[] = [];
  let state: RecordingState = 'idle';
  let actionCounter = 0;
  let lastActionTime = 0;

  return {
    // ==================== 录制控制 ====================

    /**
     * 开始录制
     */
    startRecording(): void {
      state = 'recording';
      actionCounter = 0;
      recordedActions.length = 0;
      lastActionTime = 0;
    },

    /**
     * 暂停录制
     */
    pauseRecording(): void {
      state = 'paused';
    },

    /**
     * 继续录制
     */
    resumeRecording(): void {
      state = 'recording';
    },

    /**
     * 停止录制
     */
    stopRecording(): void {
      state = 'stopped';
    },

    /**
     * 获取录制状态
     */
    getState(): RecordingState {
      return state;
    },

    /**
     * 获取录制配置
     */
    getConfig(): RecorderConfig {
      return recorderConfig;
    },

    // ==================== 记录操作 ====================

    /**
     * 记录导航操作
     */
    recordNavigate(url: string, description?: string): RecordedAction {
      const action = this.createAction('navigate', '', url, url, description);
      return action;
    },

    /**
     * 记录点击操作
     */
    recordClick(selector: string, elementInfo?: ElementInfo, description?: string): RecordedAction {
      const fallbacks = elementInfo ? this.generateFallbackSelectors(elementInfo) : [];
      const action = this.createAction('click', selector, undefined, undefined, description, elementInfo, fallbacks);
      return action;
    },

    /**
     * 记录输入操作
     */
    recordType(selector: string, value: string, elementInfo?: ElementInfo, description?: string): RecordedAction {
      const fallbacks = elementInfo ? this.generateFallbackSelectors(elementInfo) : [];
      const action = this.createAction('type', selector, value, undefined, description, elementInfo, fallbacks);
      return action;
    },

    /**
     * 记录滚动操作
     */
    recordScroll(direction: 'up' | 'down' | 'left' | 'right', distance: number, selector?: string, description?: string): RecordedAction {
      const action = this.createAction('scroll', selector || '', undefined, undefined, description, undefined, [], {
        direction,
        distance,
        selector,
      });
      return action;
    },

    /**
     * 记录等待操作
     */
    recordWait(condition: 'element' | 'network' | 'navigation' | 'timeout', selector?: string, timeout?: number, description?: string): RecordedAction {
      const action: RecordedAction = {
        index: actionCounter++,
        action: 'wait',
        selector: selector || '',
        fallbackSelectors: [],
        timestamp: new Date().toISOString(),
        description: description || `等待 ${condition}`,
      };

      if (state === 'recording') {
        recordedActions.push(action);
      }

      return action;
    },

    /**
     * 记录选择操作
     */
    recordSelect(selector: string, value: string, elementInfo?: ElementInfo, description?: string): RecordedAction {
      const fallbacks = elementInfo ? this.generateFallbackSelectors(elementInfo) : [];
      const action = this.createAction('select', selector, value, undefined, description, elementInfo, fallbacks);
      return action;
    },

    /**
     * 记录 hover 操作
     */
    recordHover(selector: string, elementInfo?: ElementInfo, description?: string): RecordedAction {
      const fallbacks = elementInfo ? this.generateFallbackSelectors(elementInfo) : [];
      const action = this.createAction('hover', selector, undefined, undefined, description, elementInfo, fallbacks);
      return action;
    },

    // ==================== 创建操作记录 ====================

    /**
     * 创建操作记录
     */
    createAction(
      action: RPAAction,
      selector: string,
      value?: string,
      url?: string,
      description?: string,
      elementInfo?: ElementInfo,
      fallbackSelectors?: string[],
      scrollOptions?: Record<string, unknown>
    ): RecordedAction {
      const now = Date.now();
      const actionRecord: RecordedAction = {
        index: actionCounter++,
        action,
        selector,
        fallbackSelectors: fallbackSelectors || [],
        value,
        url,
        timestamp: new Date().toISOString(),
        description: description || this.generateDescription(action, selector, value),
        elementInfo,
      };

      lastActionTime = now;

      if (state === 'recording') {
        recordedActions.push(actionRecord);
      }

      return actionRecord;
    },

    // ==================== 选择器生成 ====================

    /**
     * 根据元素信息自动生成 CSS 选择器
     */
    generateSelector(elementInfo: ElementInfo): string {
      // 优先级：id > unique class > tag+class > tag+attribute > nth-child

      // 1. ID 选择器（最可靠）
      if (elementInfo.id) {
        return `#${elementInfo.id}`;
      }

      // 2. 语义化属性选择器
      const semanticAttrs = ['aria-label', 'data-testid', 'data-id', 'role', 'name', 'type', 'placeholder'];
      for (const attr of semanticAttrs) {
        const value = elementInfo.attributes[attr];
        if (value) {
          return `[${attr}="${value}"]`;
        }
      }

      // 3. 类名选择器（选择最独特的类名）
      if (elementInfo.className) {
        const classes = elementInfo.className.split(/\s+/).filter(c => c && !c.startsWith('__'));
        // 选择看起来最独特的类名（长的、不含通用词的）
        const uniqueClasses = classes.filter(c =>
          c.length > 5 &&
          !['active', 'disabled', 'hidden', 'visible', 'hover', 'focus', 'selected', 'current'].includes(c)
        );

        if (uniqueClasses.length > 0) {
          const bestClass = uniqueClasses.sort((a, b) => b.length - a.length)[0];
          return `.${bestClass}`;
        }

        // 使用 tag + class 组合
        if (classes.length > 0) {
          return `${elementInfo.tagName}.${classes[0]}`;
        }
      }

      // 4. 标签 + 文本内容
      if (elementInfo.textContent && elementInfo.textContent.length < 50) {
        // 注意：含文本的选择器可能在其他环境中不稳定
        // 仅作为备用选择器
      }

      // 5. nth-child
      if (elementInfo.indexAmongSiblings !== undefined) {
        return `${elementInfo.tagName}:nth-child(${elementInfo.indexAmongSiblings + 1})`;
      }

      // 6. 退回到标签名
      return elementInfo.tagName;
    },

    /**
     * 生成备用选择器列表
     */
    generateFallbackSelectors(elementInfo: ElementInfo): string[] {
      const fallbacks: string[] = [];

      // ID
      if (elementInfo.id) {
        fallbacks.push(`#${elementInfo.id}`);
      }

      // 语义化属性
      const semanticAttrs = ['aria-label', 'data-testid', 'data-id', 'role', 'name', 'placeholder'];
      for (const attr of semanticAttrs) {
        const value = elementInfo.attributes[attr];
        if (value) {
          fallbacks.push(`[${attr}="${value}"]`);
        }
      }

      // 类名组合
      if (elementInfo.className) {
        const classes = elementInfo.className.split(/\s+/).filter(c => c);
        for (const cls of classes.slice(0, 3)) {
          fallbacks.push(`.${cls}`);
        }
        // tag + first class
        if (classes.length > 0) {
          fallbacks.push(`${elementInfo.tagName}.${classes[0]}`);
        }
      }

      // 包含文本的按钮/链接
      if (elementInfo.textContent) {
        const shortText = elementInfo.textContent.trim().substring(0, 30);
        if (elementInfo.tagName === 'button' || elementInfo.tagName === 'a') {
          fallbacks.push(`${elementInfo.tagName}:has-text("${shortText}")`);
        }
      }

      // nth-child
      if (elementInfo.indexAmongSiblings !== undefined) {
        fallbacks.push(`${elementInfo.tagName}:nth-child(${elementInfo.indexAmongSiblings + 1})`);
      }

      // 去重，排除与主选择器相同的
      return [...new Set(fallbacks)];
    },

    // ==================== 步骤编辑 ====================

    /**
     * 修改步骤的选择器
     */
    editStepSelector(index: number, newSelector: string): boolean {
      const action = recordedActions.find(a => a.index === index);
      if (!action) return false;

      action.selector = newSelector;
      return true;
    },

    /**
     * 修改步骤的值
     */
    editStepValue(index: number, newValue: string): boolean {
      const action = recordedActions.find(a => a.index === index);
      if (!action) return false;

      action.value = newValue;
      return true;
    },

    /**
     * 修改步骤描述
     */
    editStepDescription(index: number, description: string): boolean {
      const action = recordedActions.find(a => a.index === index);
      if (!action) return false;

      action.description = description;
      return true;
    },

    /**
     * 删除步骤
     */
    deleteStep(index: number): boolean {
      const actionIndex = recordedActions.findIndex(a => a.index === index);
      if (actionIndex === -1) return false;

      recordedActions.splice(actionIndex, 1);
      return true;
    },

    /**
     * 移动步骤（改变顺序）
     */
    moveStep(fromIndex: number, toIndex: number): boolean {
      if (fromIndex < 0 || fromIndex >= recordedActions.length ||
          toIndex < 0 || toIndex >= recordedActions.length) {
        return false;
      }

      const [moved] = recordedActions.splice(fromIndex, 1);
      recordedActions.splice(toIndex, 0, moved);
      return true;
    },

    /**
     * 在指定位置插入步骤
     */
    insertStep(insertIndex: number, action: RecordedAction): boolean {
      if (insertIndex < 0 || insertIndex > recordedActions.length) {
        return false;
      }

      recordedActions.splice(insertIndex, 0, action);
      return true;
    },

    // ==================== 导出为 RPAScript ====================

    /**
     * 导出录制结果为 RPAScript
     */
    exportToRPAScript(name: string, description?: string, variables?: Record<string, string>): RPAScript {
      const steps: RPAStep[] = recordedActions.map(action => {
        const step: RPAStep = {
          action: action.action,
          selector: action.selector,
          value: action.value || action.url,
          description: action.description,
        };

        if (action.fallbackSelectors.length > 0) {
          step.fallbackSelectors = action.fallbackSelectors;
        }

        // 滚动选项
        if (action.action === 'scroll') {
          step.scrollOptions = {
            direction: 'down',
            distance: 500,
          };
        }

        return step;
      });

      return {
        id: `script-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name,
        steps,
        variables,
        description: description || `自动录制的脚本：${name}`,
        errorHandling: {
          maxRetries: 2,
          retryDelay: 1000,
          notifyOnFailure: true,
        },
        createdAt: new Date().toISOString(),
      };
    },

    // ==================== 查询 ====================

    /**
     * 获取所有录制的操作
     */
    getRecordedActions(): RecordedAction[] {
      return [...recordedActions];
    },

    /**
     * 获取录制操作数量
     */
    getActionCount(): number {
      return recordedActions.length;
    },

    /**
     * 查找操作
     */
    findAction(index: number): RecordedAction | undefined {
      return recordedActions.find(a => a.index === index);
    },

    // ==================== 辅助方法 ====================

    /**
     * 自动生成步骤描述
     */
    generateDescription(action: RPAAction, selector?: string, value?: string): string {
      switch (action) {
        case 'navigate': return `导航到 ${value || 'URL'}`;
        case 'click': return `点击 ${selector || '元素'}`;
        case 'type': return `在 ${selector || '元素'} 输入 "${value || ''}"`;
        case 'scroll': return `滚动页面`;
        case 'wait': return `等待条件满足`;
        case 'extract': return `提取数据`;
        case 'screenshot': return `截图`;
        case 'hover': return `悬停在 ${selector || '元素'}`;
        case 'select': return `选择 ${value || '选项'} (${selector || '元素'})`;
        case 'check': return `勾选 ${selector || '元素'}`;
        default: return `执行 ${action} 操作`;
      }
    },

    /**
     * 从页面中提取元素信息（用于录制时的元素识别）
     */
    async extractElementInfoFromPage(page: Page, selector: string): Promise<ElementInfo | null> {
      try {
        const locator = page.locator(selector).first();
        const isVisible = await locator.isVisible().catch(() => false);

        if (!isVisible) return null;

        const elementInfo = await locator.evaluate((el: Element) => {
          const attrs: Record<string, string> = {};
          for (const attr of el.attributes) {
            if (attr.name && attr.value) {
              attrs[attr.name] = attr.value;
            }
          }

          // 计算在同类兄弟元素中的索引
          const parent = el.parentElement;
          let indexAmongSiblings = 0;
          if (parent) {
            const siblings = Array.from(parent.children).filter(
              child => child.tagName === el.tagName
            );
            indexAmongSiblings = siblings.indexOf(el);
          }

          return {
            tagName: el.tagName.toLowerCase(),
            id: el.id || undefined,
            className: el.className || undefined,
            textContent: el.textContent?.trim().substring(0, 100) || undefined,
            attributes: attrs,
            xpath: '', // XPath 计算需要复杂逻辑，此处省略
            indexAmongSiblings,
          };
        });

        return elementInfo;
      } catch {
        return null;
      }
    },
  };
}

export default {
  getActionRecorder,
};
