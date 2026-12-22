// 内容发布Agent类型定义

/** 内容风格 */
export type ContentStyle = 
  | "professional"  // 专业严谨
  | "casual"        // 轻松活泼
  | "emotional"     // 情感共鸣
  | "humorous"      // 幽默风趣
  | "educational"   // 科普教育
  | "promotional";  // 营销促销

/** 内容长度 */
export type ContentLength = 
  | "short"    // 短文 50-100字
  | "medium"   // 中文 100-300字
  | "long"     // 长文 300-800字
  | "extended"; // 超长 800+字

/** 泛化程度 */
export type GeneralizationLevel = 
  | "conservative"  // 保守 - 高一致性
  | "balanced"      // 适中
  | "aggressive";   // 激进 - 高多样性

/** 发布时段 */
export interface PublishWindow {
  start: string;  // HH:mm
  end: string;    // HH:mm
  weight: number; // 权重 1-10
}

/** 渠道配置 */
export interface ChannelConfig {
  platform: string;
  enabled: boolean;
  accountId?: string;
  accountName?: string;
  authorized: boolean;
  dailyLimit: number;
}

/** 内容Agent配置 */
export interface ContentAgentConfig {
  id: string;
  name: string;
  
  // 基础配置
  dailyLimit: number;           // 每日发布条数
  contentStyle: ContentStyle;   // 内容风格
  contentLength: ContentLength; // 内容长度
  generalization: GeneralizationLevel; // 泛化程度
  
  // 受众与关键词
  targetAudience: string[];
  keywords: string[];
  
  // 发布时段
  publishWindows: PublishWindow[];
  
  // 渠道配置
  channels: ChannelConfig[];
  
  // 审核模式
  reviewMode: "auto" | "manual" | "hybrid";
  
  // 状态
  isActive: boolean;
  lastRunAt?: string;
  
  createdAt: string;
  updatedAt: string;
}

/** 内容状态 */
export type ContentStatus = 
  | "pending"     // 待审核
  | "approved"    // 已批准
  | "publishing"  // 发布中
  | "published"   // 已发布
  | "failed"      // 发布失败
  | "rejected";   // 已拒绝

/** 内容项 */
export interface ContentItem {
  id: string;
  configId: string;
  
  // 内容信息
  title: string;
  content: string;
  tags: string[];
  
  // 生成配置快照
  style: ContentStyle;
  length: ContentLength;
  channels: string[];
  
  // 数据来源
  dataSourceType?: string;
  dataSourceId?: string;
  
  // 状态
  status: ContentStatus;
  qualityScore?: number;
  
  // 发布信息
  scheduledAt?: string;
  publishedAt?: string;
  publishResults?: Record<string, { success: boolean; url?: string; error?: string }>;
  
  createdAt: string;
  updatedAt: string;
}

/** 内容生成请求 */
export interface GenerateContentRequest {
  configId: string;
  count?: number;
  dataSource?: {
    type: "report" | "trend" | "product" | "custom";
    id?: string;
  };
}

/** 内容生成响应（流式） */
export interface GenerateContentEvent {
  step: "analysis" | "generation" | "content" | "complete" | "error";
  progress: number;
  message?: string;
  content?: ContentItem;
  error?: string;
}

/** 风格配置 */
export const CONTENT_STYLES: Record<ContentStyle, { name: string; description: string; tone: string }> = {
  professional: {
    name: "专业严谨",
    description: "客观、专业、权威的表达风格",
    tone: "使用行业术语，数据支撑观点",
  },
  casual: {
    name: "轻松活泼",
    description: "亲切、幽默、接地气的风格",
    tone: "使用网络流行语，适当添加表情",
  },
  emotional: {
    name: "情感共鸣",
    description: "温暖、感性、走心的风格",
    tone: "故事化表达，引发情感共鸣",
  },
  humorous: {
    name: "幽默风趣",
    description: "风趣、机智、娱乐的风格",
    tone: "使用梗和段子，制造笑点",
  },
  educational: {
    name: "科普教育",
    description: "知识性强、通俗易懂的风格",
    tone: "深入浅出，举例子说明",
  },
  promotional: {
    name: "营销促销",
    description: "吸引购买、促销导向的风格",
    tone: "强调优惠和紧迫感",
  },
};

/** 长度配置 */
export const CONTENT_LENGTHS: Record<ContentLength, { name: string; minWords: number; maxWords: number }> = {
  short: { name: "短文", minWords: 50, maxWords: 100 },
  medium: { name: "中文", minWords: 100, maxWords: 300 },
  long: { name: "长文", minWords: 300, maxWords: 800 },
  extended: { name: "超长", minWords: 800, maxWords: 2000 },
};

/** 泛化配置 */
export const GENERALIZATION_LEVELS: Record<GeneralizationLevel, { name: string; description: string; temperature: number }> = {
  conservative: { 
    name: "保守", 
    description: "高度一致，保持品牌调性统一",
    temperature: 0.3 
  },
  balanced: { 
    name: "适中", 
    description: "适度变化，平衡一致性与多样性",
    temperature: 0.6 
  },
  aggressive: { 
    name: "激进", 
    description: "高度多样化，探索新方向",
    temperature: 0.9 
  },
};

/** 支持的发布平台 */
export const PUBLISH_PLATFORMS = [
  { id: "xiaohongshu", name: "小红书", icon: "📕", dailyLimit: 3, features: ["图文", "视频笔记"] },
  { id: "douyin", name: "抖音", icon: "🎵", dailyLimit: 5, features: ["短视频", "直播"] },
  { id: "wechat", name: "微信公众号", icon: "💬", dailyLimit: 1, features: ["图文推送"] },
  { id: "tiktok", name: "TikTok", icon: "🎵", dailyLimit: 3, features: ["Short Video"] },
  { id: "amazon", name: "亚马逊", icon: "📦", dailyLimit: 0, features: ["商品描述", "A+内容"] },
  { id: "weibo", name: "微博", icon: "📱", dailyLimit: 10, features: ["图文", "话题"] },
];

/** 授权方式 */
export type AuthMethod = 
  | "password"      // 账号密码
  | "oauth"         // OAuth授权
  | "apikey"        // API Key
  | "qrcode";       // 扫码授权

/** 平台授权信息 */
export interface PlatformAuthorization {
  id: string;
  platform: string;           // 平台ID
  platformName: string;       // 平台名称
  
  // 账号信息
  accountName: string;        // 账号名称/昵称
  accountId: string;          // 账号ID
  avatar?: string;            // 头像
  
  // 授权信息（加密存储）
  authMethod: AuthMethod;     // 授权方式
  accessToken?: string;       // 访问令牌
  refreshToken?: string;      // 刷新令牌
  tokenExpiresAt?: string;    // 令牌过期时间
  
  // 平台特定字段
  platformData?: Record<string, any>; // 如店铺ID、粉丝数等
  
  // 状态
  status: "active" | "expired" | "error";
  lastUsedAt?: string;
  errorMessage?: string;
  
  // 发布统计
  publishCount: number;
  successCount: number;
  failCount: number;
  
  createdAt: string;
  updatedAt: string;
}

/** 授权登录表单 */
export interface AuthLoginForm {
  platform: string;
  authMethod: AuthMethod;
  
  // 账号密码方式
  username?: string;
  password?: string;
  
  // 手机验证码方式
  phone?: string;
  verifyCode?: string;
  
  // API Key方式
  apiKey?: string;
  apiSecret?: string;
  
  // OAuth方式（跳转URL）
  redirectUrl?: string;
}

/** 平台授权配置 */
export const PLATFORM_AUTH_CONFIG: Record<string, {
  name: string;
  authMethods: { method: AuthMethod; label: string; fields: string[] }[];
  helpUrl?: string;
}> = {
  xiaohongshu: {
    name: "小红书",
    authMethods: [
      { method: "password", label: "账号密码登录", fields: ["username", "password"] },
      { method: "qrcode", label: "扫码登录", fields: [] },
    ],
    helpUrl: "https://www.xiaohongshu.com",
  },
  douyin: {
    name: "抖音",
    authMethods: [
      { method: "password", label: "手机号登录", fields: ["phone", "verifyCode"] },
      { method: "qrcode", label: "抖音APP扫码", fields: [] },
    ],
    helpUrl: "https://www.douyin.com",
  },
  wechat: {
    name: "微信公众号",
    authMethods: [
      { method: "apikey", label: "AppID/AppSecret", fields: ["apiKey", "apiSecret"] },
    ],
    helpUrl: "https://mp.weixin.qq.com",
  },
  tiktok: {
    name: "TikTok",
    authMethods: [
      { method: "oauth", label: "OAuth授权", fields: [] },
      { method: "password", label: "账号密码", fields: ["username", "password"] },
    ],
    helpUrl: "https://www.tiktok.com",
  },
  amazon: {
    name: "亚马逊",
    authMethods: [
      { method: "apikey", label: "API凭证", fields: ["apiKey", "apiSecret"] },
    ],
    helpUrl: "https://sellercentral.amazon.com",
  },
  weibo: {
    name: "微博",
    authMethods: [
      { method: "password", label: "账号密码登录", fields: ["username", "password"] },
      { method: "qrcode", label: "扫码登录", fields: [] },
    ],
    helpUrl: "https://weibo.com",
  },
};
