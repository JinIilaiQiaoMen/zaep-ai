/**
 * 加密工具模块
 * 用于敏感数据的加密和解密
 */

import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const MIN_KEY_LENGTH = 32;

let KEY: Buffer | null = null;

function generateDevKey(): Buffer {
  const devKey = "zaep-dev-enc-key-do-not-use-in-production-only";
  return Buffer.from(devKey.padEnd(MIN_KEY_LENGTH, 'x').slice(0, MIN_KEY_LENGTH), 'utf8');
}

function getEncryptionKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  
  if (!key || key.length < MIN_KEY_LENGTH) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        `生产环境必须配置 ENCRYPTION_KEY 环境变量，且长度至少 ${MIN_KEY_LENGTH} 字符。` +
        '请使用 crypto.randomBytes(32).toString("hex") 生成强密钥。'
      );
    }
    console.warn(
      '[Crypto] 警告: ENCRYPTION_KEY 未配置或强度不足，使用临时开发密钥。' +
      '生产环境请立即配置至少32字符的强密钥！'
    );
    return generateDevKey();
  }

  // 兼容性约束：历史上只用前 MIN_KEY_LENGTH 个字符作为密钥字节，已落库的密文全部
  // 依赖这一派生方式，改变取字节方式会让旧数据无法解密。因此超长密钥只能显式告警，
  // 不能静默丢弃——否则轮换时只改后半段会看起来成功、实际密钥未变。
  if (key.length > MIN_KEY_LENGTH) {
    console.warn(
      `[Crypto] 警告: ENCRYPTION_KEY 长度为 ${key.length}，实际只有前 ${MIN_KEY_LENGTH} 个字符参与加密。` +
      `轮换密钥时必须确保前 ${MIN_KEY_LENGTH} 个字符发生变化，否则等同于未轮换。`
    );
  }

  return Buffer.from(key.slice(0, MIN_KEY_LENGTH), 'utf8');
}

// 获取密钥（延迟初始化）
function getKey(): Buffer {
  if (!KEY) {
    KEY = getEncryptionKey();
  }
  return KEY;
}

/**
 * 加密文本
 * @param text 要加密的文本
 * @returns 加密后的字符串，格式为 iv:authTag:encrypted
 */
export function encrypt(text: string): string {
  if (!text) return '';
  
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * 解密文本
 * @param encryptedData 加密的字符串，格式为 iv:authTag:encrypted
 * @returns 解密后的原文
 */
export function decrypt(encryptedData: string): string {
  if (!encryptedData) return '';
  
  // 如果不是加密格式，直接返回（兼容旧数据）
  if (!isEncrypted(encryptedData)) {
    return encryptedData;
  }
  
  const parts = encryptedData.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }
  
  const [ivHex, authTagHex, encrypted] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * 检查字符串是否已加密
 * @param value 要检查的字符串
 * @returns 是否为加密格式
 */
export function isEncrypted(value: string): boolean {
  if (!value || typeof value !== 'string') return false;
  const parts = value.split(':');
  if (parts.length !== 3) return false;
  
  // 检查各部分是否为有效的十六进制
  const hexRegex = /^[0-9a-f]+$/i;
  return hexRegex.test(parts[0]) && hexRegex.test(parts[1]) && hexRegex.test(parts[2]);
}

/**
 * 安全地加密敏感字段
 * 如果字段为空或已经是加密格式，不做处理
 */
export function encryptIfNeeded(value: string | null | undefined): string {
  if (!value) return '';
  if (isEncrypted(value)) return value;
  return encrypt(value);
}

/**
 * 解密失败错误
 * 用于替代"解密失败就把密文当明文返回"的静默降级
 */
export class DecryptError extends Error {
  constructor(message = '敏感字段解密失败：ENCRYPTION_KEY 可能与写入时不一致') {
    super(message);
    this.name = 'DecryptError';
  }
}

/**
 * 安全地解密敏感字段
 * 如果字段为空或不是加密格式，直接返回原值；解密失败则显式抛错
 */
export function decryptIfNeeded(value: string | null | undefined): string {
  if (!value) return '';
  if (!isEncrypted(value)) return value;
  try {
    return decrypt(value);
  } catch (error) {
    console.error('[Crypto] Decrypt failed:', error);
    // 不返回密文：否则上层无法区分"解不开"与"本来就是这个值"
    throw new DecryptError();
  }
}

/**
 * 对象敏感字段加密
 * @param obj 要处理的对象
 * @param fields 需要加密的字段名数组
 */
export function encryptObject<T extends Record<string, any>>(
  obj: T, 
  fields: (keyof T)[]
): T {
  const result = { ...obj };
  for (const field of fields) {
    if (result[field] && typeof result[field] === 'string') {
      result[field] = encryptIfNeeded(result[field] as string) as any;
    }
  }
  return result;
}

/**
 * 对象敏感字段解密
 * @param obj 要处理的对象
 * @param fields 需要解密的字段名数组
 */
export function decryptObject<T extends Record<string, any>>(
  obj: T, 
  fields: (keyof T)[]
): T {
  const result = { ...obj };
  for (const field of fields) {
    if (result[field] && typeof result[field] === 'string') {
      result[field] = decryptIfNeeded(result[field] as string) as any;
    }
  }
  return result;
}

// 导出敏感字段定义，供各模块使用
export const SENSITIVE_FIELDS = {
  platformAccount: ['cookies', 'token', 'refreshToken', 'apiKey', 'apiSecret'] as const,
  agentApiConfig: ['authConfig'] as const,
};

/**
 * 密码哈希配置
 * 
 * 安全说明：
 * - PBKDF2 迭代次数：生产环境建议 100,000+ 次
 * - 使用 SHA-512 哈希算法
 * - 盐长度至少 16 字节，推荐 32 字节
 * - 密钥长度至少 32 字节，推荐 64 字节
 */
const PASSWORD_HASH_CONFIG = {
  algorithm: 'sha512',
  iterations: 100000,
  keyLength: 64,
  saltLength: 32,
  version: 'v2',
};

function getPasswordIterations(): number {
  const envIterations = process.env.PASSWORD_ITERATIONS;
  if (envIterations) {
    const parsed = parseInt(envIterations, 10);
    if (!isNaN(parsed) && parsed >= 10000) {
      return parsed;
    }
  }
  return PASSWORD_HASH_CONFIG.iterations;
}

/**
 * 哈希密码
 * @param password 明文密码
 * @returns 哈希后的密码，格式为 version:salt:iterations:hash
 */
export function hashPassword(password: string): string {
  const iterations = getPasswordIterations();
  const salt = crypto.randomBytes(PASSWORD_HASH_CONFIG.saltLength).toString('hex');
  const hash = crypto.pbkdf2Sync(
    password,
    salt,
    iterations,
    PASSWORD_HASH_CONFIG.keyLength,
    PASSWORD_HASH_CONFIG.algorithm
  ).toString('hex');
  return `${PASSWORD_HASH_CONFIG.version}:${salt}:${iterations}:${hash}`;
}

/**
 * 验证密码
 * @param password 明文密码
 * @param storedPassword 存储的哈希密码，格式为 version:salt:iterations:hash 或旧格式 salt:hash
 * @returns 是否匹配
 */
export function verifyPassword(password: string, storedPassword: string): boolean {
  try {
    const parts = storedPassword.split(':');
    
    let salt: string;
    let hash: string;
    let iterations: number;
    let algorithm: string;

    if (parts.length === 4 && parts[0] === 'v2') {
      salt = parts[1];
      iterations = parseInt(parts[2], 10);
      hash = parts[3];
      algorithm = PASSWORD_HASH_CONFIG.algorithm;
    } else if (parts.length === 2) {
      [salt, hash] = parts;
      iterations = 10000;
      algorithm = 'sha256';
    } else {
      return false;
    }

    if (!salt || !hash || !iterations) return false;

    const verifyHash = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      PASSWORD_HASH_CONFIG.keyLength,
      algorithm
    ).toString('hex');

    // 常量时间比较：字符串全等会在首个不同字符处提前返回，泄漏哈希前缀信息
    const actual = Buffer.from(hash, 'hex');
    const expected = Buffer.from(verifyHash, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * 检查密码哈希是否需要升级（旧版本或迭代次数不足）
 */
export function needsPasswordUpgrade(storedPassword: string): boolean {
  try {
    const parts = storedPassword.split(':');
    const currentIterations = getPasswordIterations();
    
    if (parts.length === 2) {
      return true;
    }
    
    if (parts.length === 4 && parts[0] === 'v2') {
      const iterations = parseInt(parts[2], 10);
      return iterations < currentIterations;
    }
    
    return true;
  } catch {
    return true;
  }
}
