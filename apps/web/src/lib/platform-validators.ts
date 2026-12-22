/**
 * 平台账号验证工具
 * 提供各平台的账号验证功能
 */

import { getDb } from "@/lib/coze-compat";
import { eq } from "drizzle-orm";
import * as schema from "@/storage/database/shared/schema";
import { decryptIfNeeded } from "@/lib/crypto";

/**
 * 验证结果
 */
export interface ValidationResult {
  valid: boolean;
  message: string;
  details?: {
    userId?: string;
    username?: string;
    nickname?: string;
    avatar?: string;
    expirationTime?: string;
  };
}

/**
 * 平台验证器接口
 */
export interface PlatformValidator {
  validate(cookies: string, accountId: string): Promise<ValidationResult>;
}

/**
 * 小红书账号验证器
 */
class XiaohongshuValidator implements PlatformValidator {
  async validate(cookies: string, accountId: string): Promise<ValidationResult> {
    try {
      // 解密 cookies
      const decryptedCookies = decryptIfNeeded(cookies);
      
      // 构建请求头
      const headers = {
        'Cookie': decryptedCookies,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.xiaohongshu.com/',
        'Accept': 'application/json, text/plain, */*',
      };

      // 调用小红书用户信息接口进行验证
      const response = await fetch('https://edith.xiaohongshu.com/api/sns/web/v2/user/me', {
        method: 'GET',
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.data) {
          return {
            valid: true,
            message: '账号验证通过',
            details: {
              userId: data.data.user_id,
              username: data.data.username,
              nickname: data.data.nickname,
              avatar: data.data.avatar,
            },
          };
        }
      }

      // 如果直接 API 验证失败，尝试通过检查 cookies 格式来判断
      if (this.validateCookiesFormat(decryptedCookies)) {
        return {
          valid: true,
          message: '账号cookies格式有效，建议重新登录以确保账号有效',
        };
      }

      return {
        valid: false,
        message: '账号验证失败，请检查cookies是否有效',
      };
    } catch (error) {
      return {
        valid: false,
        message: `验证过程出错: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }

  /**
   * 验证 cookies 格式是否有效
   */
  private validateCookiesFormat(cookies: string): boolean {
    if (!cookies || typeof cookies !== 'string') {
      return false;
    }

    // 检查是否包含必要的 cookies
    const requiredKeys = ['a1', 'web_session', 'webId'];
    const cookieParts = cookies.split(';');
    const cookieKeys = cookieParts.map(c => c.split('=')[0]?.trim().toLowerCase());
    
    // 至少包含部分关键 cookies
    const foundKeys = requiredKeys.filter(key => 
      cookieKeys.some(k => k?.includes(key.toLowerCase()))
    );
    
    return foundKeys.length >= 1 && cookies.length > 20;
  }
}

/**
 * 通用 HTTP 验证器
 * 适用于有简单 API 验证接口的平台
 */
class GenericHttpValidator implements PlatformValidator {
  constructor(
    private platformName: string,
    private verifyEndpoint: string,
    private method: 'GET' | 'POST' = 'GET',
    private headers: Record<string, string> = {}
  ) {}

  async validate(cookies: string, _accountId: string): Promise<ValidationResult> {
    try {
      const decryptedCookies = decryptIfNeeded(cookies);
      
      const options: RequestInit = {
        method: this.method,
        headers: {
          ...this.headers,
          'Cookie': decryptedCookies,
        },
      };

      const response = await fetch(this.verifyEndpoint, options);

      if (response.ok) {
        return {
          valid: true,
          message: `${this.platformName}账号验证通过`,
        };
      }

      return {
        valid: false,
        message: `${this.platformName}账号验证失败，HTTP状态码: ${response.status}`,
      };
    } catch (error) {
      return {
        valid: false,
        message: `验证过程出错: ${error instanceof Error ? error.message : '未知错误'}`,
      };
    }
  }
}

// 平台验证器映射
const validators: Record<string, PlatformValidator> = {
  xiaohongshu: new XiaohongshuValidator(),
  // 其他平台可以继续添加
  // facebook: new GenericHttpValidator('Facebook', 'https://www.facebook.com/api/...'),
  // twitter: new GenericHttpValidator('Twitter', 'https://api.twitter.com/1.1/account/verify_credentials.json'),
};

/**
 * 获取指定平台的验证器
 */
export function getValidator(platform: string): PlatformValidator | null {
  return validators[platform] || null;
}

/**
 * 验证账号
 * @param accountId 账号ID
 * @returns 验证结果
 */
export async function validateAccount(accountId: string): Promise<ValidationResult> {
  const db = await getDb(schema);
  
  // 查询账号信息
  const accounts = await db
    .select()
    .from(schema.platformAccounts)
    .where(eq(schema.platformAccounts.id, accountId))
    .limit(1);

  if (!accounts[0]) {
    return {
      valid: false,
      message: '账号不存在',
    };
  }

  const account = accounts[0];
  const platform = account.platform as string;

  // 获取对应的验证器
  const validator = getValidator(platform);

  if (!validator) {
    // 如果没有专用验证器，使用通用的 cookies 格式验证
    if (account.cookies) {
      const decryptedCookies = decryptIfNeeded(account.cookies);
      if (decryptedCookies && decryptedCookies.length > 20) {
        return {
          valid: true,
          message: `平台 ${platform} 暂不支持深度验证，cookies格式检查通过`,
        };
      }
    }
    return {
      valid: false,
      message: `不支持的平台类型: ${platform}，且账号未配置cookies`,
    };
  }

  // 使用平台专用验证器
  if (account.cookies) {
    return validator.validate(account.cookies, accountId);
  }

  return {
    valid: false,
    message: '账号未配置cookies，无法验证',
  };
}
