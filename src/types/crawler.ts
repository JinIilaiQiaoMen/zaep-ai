/**
 * 数据采集模块类型定义
 */

// 任务状态
export type CrawlerStatus = 'pending' | 'running' | 'completed' | 'failed';

// 任务类型
export type CrawlerTaskType = 'product' | 'article' | 'social' | 'api';

// 平台类型
export type PlatformCategory = 'domestic_ecom' | 'social_ecom' | 'overseas_ecom' | 'social' | 'news' | 'other';

// 优先级
export type Priority = 'high' | 'medium' | 'low';

/**
 * 采集任务配置
 */
export interface CrawlerConfig {
  /** CSS 选择器配置 */
  selectors?: Record<string, string>;
  /** 分页配置 */
  pagination?: PaginationConfig;
  /** 关联的账号 ID */
  accountId?: string;
  /** 最大采集文章数 */
  maxArticles?: number;
  /** 是否获取详情页 */
  fetchDetails?: boolean;
  /** 采集字段列表 */
  fields?: string[];
  /** 采集策略 */
  strategy?: string;
  /** 优先级 */
  priority?: Priority;
  /** 是否为智能体任务 */
  isAgentTask?: boolean;
  /** 原始提示 */
  originalPrompt?: string;
  /** 请求头 */
  headers?: Record<string, string>;
  /** 延迟时间 */
  delay?: number;
}

/**
 * 分页配置
 */
export interface PaginationConfig {
  enabled: boolean;
  maxPages?: number;
  selector?: string;
}

/**
 * 采集任务
 */
export interface CrawlerTask {
  id: string;
  name: string;
  targetUrl: string;
  taskType: CrawlerTaskType;
  status: CrawlerStatus;
  config: CrawlerConfig;
  resultCount: number;
  error: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
}

/**
 * 采集结果
 */
export interface CrawlerResult {
  id: string;
  taskId: string;
  url: string;
  title: string | null;
  content: string | null;
  data: Record<string, any>;
  images: string[];
  metadata: Record<string, any>;
  crawledAt: Date;
}

/**
 * 平台配置
 */
export interface PlatformConfig {
  name: string;
  icon: string;
  category: PlatformCategory;
  color: string;
}

/**
 * 平台账号
 */
export interface PlatformAccount {
  id: string;
  platform: string;
  accountName: string;
  accountId: string | null;
  avatar: string | null;
  status: 'active' | 'inactive' | 'expired';
  cookies: string;
  cookiesJson: Array<{ name: string; value: string; domain?: string; path?: string }> | null;
  token: string | null;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
  apiKey: string | null;
  apiSecret: string | null;
  permissions: Record<string, any> | null;
  features: Record<string, any> | null;
  lastUsedAt: Date | null;
  lastSyncAt: Date | null;
  autoSync: boolean;
  syncInterval: number;
  metadata: Record<string, any> | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date | null;
}

/**
 * 创建采集任务请求
 */
export interface CreateCrawlerTaskRequest {
  targetUrl: string;
  taskType: CrawlerTaskType;
  name?: string;
  config?: CrawlerConfig;
}

/**
 * 智能采集请求
 */
export interface AgentCrawlerRequest {
  prompt: string;
  accountId?: string;
}

/**
 * 智能采集分析结果
 */
export interface CrawlerAnalysis {
  targetUrl: string;
  originalUrl?: string;
  urlCorrected?: boolean;
  taskType: CrawlerTaskType;
  estimatedFields: string[];
  strategy: string;
  priority: Priority;
  maxArticles: number;
}

/**
 * 采集页面类型
 */
export interface PageInfo {
  isFriendLinksPage: boolean;
  isListPage: boolean;
  isDetailPage: boolean;
  articleCount: number;
}

/**
 * 文章详情信息
 */
export interface ArticleDetail {
  title: string;
  content: string;
  url: string;
  publishTime?: string;
  author?: string;
  comments?: string;
  images?: string[];
}
