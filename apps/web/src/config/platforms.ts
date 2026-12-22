/**
 * 平台配置
 * 定义各平台的基本信息
 */

export interface PlatformConfig {
  name: string;
  icon: string;
  category: string;
  color: string;
}

export const PLATFORMS: Record<string, PlatformConfig> = {
  // 国内电商
  taobao: { name: "淘宝", icon: "🛒", category: "domestic_ecom", color: "text-orange-500" },
  tmall: { name: "天猫", icon: "🛍️", category: "domestic_ecom", color: "text-red-500" },
  jd: { name: "京东", icon: "📦", category: "domestic_ecom", color: "text-red-600" },
  pdd: { name: "拼多多", icon: "🎁", category: "domestic_ecom", color: "text-red-500" },
  // 社交电商
  xiaohongshu: { name: "小红书", icon: "📕", category: "social_ecom", color: "text-red-500" },
  douyin: { name: "抖音", icon: "🎵", category: "social_ecom", color: "text-black" },
  // 海外电商
  amazon: { name: "Amazon", icon: "📦", category: "overseas_ecom", color: "text-orange-500" },
  ebay: { name: "eBay", icon: "🏷️", category: "overseas_ecom", color: "text-blue-500" },
  shopify: { name: "Shopify", icon: "🛒", category: "overseas_ecom", color: "text-green-500" },
  aliexpress: { name: "AliExpress", icon: "🌍", category: "overseas_ecom", color: "text-orange-500" },
  lazada: { name: "Lazada", icon: "🏬", category: "overseas_ecom", color: "text-blue-500" },
  shopee: { name: "Shopee", icon: "🛍️", category: "overseas_ecom", color: "text-orange-500" },
  // 社交媒体
  facebook: { name: "Facebook", icon: "📘", category: "social", color: "text-blue-600" },
  twitter: { name: "Twitter/X", icon: "🐦", category: "social", color: "text-black" },
  instagram: { name: "Instagram", icon: "📷", category: "social", color: "text-pink-500" },
  linkedin: { name: "LinkedIn", icon: "💼", category: "social", color: "text-blue-700" },
  weibo: { name: "微博", icon: "📱", category: "social", color: "text-red-500" },
  // 内容平台
  toutiao: { name: "今日头条", icon: "📰", category: "content", color: "text-red-500" },
  zhihu: { name: "知乎", icon: "💡", category: "content", color: "text-blue-500" },
  bilibili: { name: "B站", icon: "📺", category: "content", color: "text-pink-500" },
  // 其他
  wechat: { name: "微信", icon: "💬", category: "other", color: "text-green-500" },
  email: { name: "邮箱", icon: "📧", category: "other", color: "text-blue-500" },
};

/**
 * 获取平台列表
 */
export function getPlatformList(): Array<{ id: string; name: string; icon: string; category: string; color: string }> {
  return Object.entries(PLATFORMS).map(([id, config]) => ({
    id,
    ...config,
  }));
}

/**
 * 获取平台配置
 */
export function getPlatformConfig(platformId: string): PlatformConfig | undefined {
  return PLATFORMS[platformId];
}
