#!/usr/bin/env node

/**
 * 环境变量验证脚本（Node.js 20 + PostgreSQL + S3/MinIO）
 *
 * 功能:
 * - 检查必填环境变量（DATABASE_URL + 认证密钥）是否已配置
 * - 校验 PostgreSQL 连接池/SSL、S3/MinIO、HOSTNAME/PORT 格式
 * - 生产环境额外检查弱密钥、默认口令、明文 HTTP 端点等风险
 * - Coze 兼容变量改为可选：仅在使用时提示，不再阻塞启动
 * - 生成中文配置报告（敏感值脱敏）
 *
 * 用法:
 *   node scripts/validate-env.mjs          # 校验 .env
 *   node scripts/validate-env.mjs --prod   # 校验 .env.production
 */

import fs from 'fs';
import path from 'path';

// 必填的环境变量：数据库连接 + 认证/加密密钥
// 注意：COZE_* 不再是必填项（仅使用 Coze 兼容通道时才需要）
const REQUIRED_ENV_VARS = [
  'DATABASE_URL',
  'JWT_SECRET',
  'API_SECRET_KEY',
  'SESSION_SECRET',
  'PASSWORD_SALT',
];

const PG_SSL_MODES = ['disable', 'prefer', 'require', 'verify-ca', 'verify-full'];
const S3_BUCKET_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const COZE_VARS = [
  'COZE_API_KEY',
  'COZE_LLM_API_KEY',
  'COZE_LLM_BASE_URL',
  'COZE_WEB_SEARCH_API_KEY',
  'COZE_BUCKET_ENDPOINT_URL',
  'COZE_BUCKET_NAME',
  'COZE_BUCKET_REGION',
];

function isValidInteger(value, min, max) {
  if (!/^\d+$/.test(value)) return false;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max;
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isTrueFalse(value) {
  return value === 'true' || value === 'false';
}

function isValidHostname(value) {
  if (value === '0.0.0.0' || value === '::' || value === 'localhost') return true;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) {
    return value.split('.').every((part) => Number(part) <= 255);
  }
  return /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(value);
}

function isPlaceholder(value) {
  if (!value) return false;
  return /your[_-]|change[_-]?me|placeholder|example|CHANGE_ME/i.test(value);
}

function isLocalDatabase(databaseUrl) {
  return /@(localhost|127\.0\.0\.1|postgres)[:/]/.test(databaseUrl);
}

function isLocalEndpoint(endpoint) {
  return /localhost|127\.0\.0\.1|minio/.test(endpoint);
}

// 需要验证格式的环境变量（仅在已配置时校验；未配置由应用默认值兜底）
const FORMAT_VALIDATORS = {
  DATABASE_URL: (value) => value.startsWith('postgresql://') || value.startsWith('postgres://'),
  PGPOOL_MAX: (value) => isValidInteger(value, 1, 1000),
  PGPOOL_IDLE_TIMEOUT_MS: (value) => isValidInteger(value, 1000, 3600000),
  PGPOOL_CONNECTION_TIMEOUT_MS: (value) => isValidInteger(value, 100, 600000),
  PGSSLMODE: (value) => PG_SSL_MODES.includes(value),
  PGSSL_REJECT_UNAUTHORIZED: (value) => isTrueFalse(value),
  S3_ENDPOINT: (value) => isHttpUrl(value),
  S3_PRESIGN_ENDPOINT: (value) => isHttpUrl(value),
  S3_REGION: (value) => value.length > 0,
  S3_BUCKET: (value) => S3_BUCKET_PATTERN.test(value),
  S3_ACCESS_KEY: (value) => value.length > 0,
  S3_SECRET_KEY: (value) => value.length > 0,
  S3_FORCE_PATH_STYLE: (value) => isTrueFalse(value),
  HOSTNAME: (value) => isValidHostname(value),
  PORT: (value) => isValidInteger(value, 1, 65535),
  JWT_SECRET: (value) => value.length >= 32,
  ENCRYPTION_KEY: (value) => value.length >= 32,
  ALLOWED_ORIGINS: (value) => value.length > 0,
};

// 推荐的生产环境配置
const RECOMMENDED_PROD_CONFIGS = {
  NODE_ENV: 'production',
  LOG_LEVEL: ['warn', 'error'],
  BACKUP_ENABLED: 'true',
  ENABLE_RATE_LIMIT: 'true',
  ENABLE_ERROR_REPORTING: 'true',
  DEVTOOLS_ENABLED: 'false',
  SHOW_DETAILED_ERRORS: 'false',
};

// 加载环境变量
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) {
    return null;
  }

  const envContent = fs.readFileSync(envPath, 'utf-8');
  const envVars = {};

  envContent.split('\n').forEach((line) => {
    const trimmedLine = line.trim();
    if (trimmedLine && !trimmedLine.startsWith('#') && trimmedLine.includes('=')) {
      const index = trimmedLine.indexOf('=');
      const key = trimmedLine.slice(0, index).trim();
      const value = trimmedLine.slice(index + 1).trim();
      // 移除引号
      const cleanValue = value.replace(/^['"]|['"]$/g, '');
      envVars[key] = cleanValue;
    }
  });

  return envVars;
}

// 验证环境变量
function validateEnvVars(envVars, isProduction = false) {
  const errors = [];
  const warnings = [];

  // 检查必填变量
  REQUIRED_ENV_VARS.forEach((varName) => {
    if (!envVars[varName] || envVars[varName].trim() === '') {
      errors.push('❌ 缺少必填环境变量: ' + varName);
    }
  });

  // 验证格式（仅在已配置时校验）
  Object.entries(FORMAT_VALIDATORS).forEach(([varName, validator]) => {
    const value = envVars[varName];
    if (value !== undefined && value !== '' && !validator(value)) {
      errors.push('❌ ' + varName + ' 格式不正确: ' + value);
    }
  });

  // S3 配置一致性：部分配置时提示文件持久化可能不可用
  const s3Required = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY'];
  const s3Present = s3Required.filter((key) => !!envVars[key]);
  if (s3Present.length > 0 && s3Present.length < s3Required.length) {
    warnings.push('⚠️  S3 配置不完整（已配置: ' + s3Present.join('、') + '），文件持久化可能不可用');
  }

  // Coze 兼容通道为可选集成：仅在使用时提示
  const cozePresent = COZE_VARS.filter((key) => !!envVars[key]);
  if (cozePresent.length > 0) {
    warnings.push('⚠️  检测到 COZE_* 配置（' + cozePresent.join('、') + '）：Coze 为可选兼容通道，持久化已改为 PostgreSQL + S3/MinIO，不再强制要求。');
  }

  // 生产环境检查
  if (isProduction) {
    if (envVars.NODE_ENV !== 'production') {
      warnings.push('⚠️  生产环境建议设置 NODE_ENV=production');
    }

    // 数据库：禁止默认/示例口令
    const databaseUrl = envVars.DATABASE_URL || '';
    if (/CHANGE_ME/i.test(databaseUrl) || /:\/\/[^:/]+:postgres@/.test(databaseUrl)) {
      errors.push('❌ 生产环境 DATABASE_URL 使用了默认/示例密码，请修改！');
    }
    if (envVars.PGSSLMODE !== 'require' && databaseUrl && !isLocalDatabase(databaseUrl)) {
      warnings.push('⚠️  生产环境外部 PostgreSQL 建议设置 PGSSLMODE=require');
    }

    // 认证与加密密钥
    if (isPlaceholder(envVars.JWT_SECRET)) {
      errors.push('❌ JWT_SECRET 使用了示例密钥，请修改！');
    }
    if (!envVars.ENCRYPTION_KEY || envVars.ENCRYPTION_KEY.length < 32) {
      errors.push('❌ 生产环境必须配置至少 32 字符的 ENCRYPTION_KEY（否则加密模块拒绝工作）');
    } else if (isPlaceholder(envVars.ENCRYPTION_KEY)) {
      errors.push('❌ ENCRYPTION_KEY 使用了示例密钥，请修改！');
    }

    // S3 凭据与传输安全
    if (isPlaceholder(envVars.S3_ACCESS_KEY)) {
      errors.push('❌ S3_ACCESS_KEY 使用了示例密钥，请修改！');
    }
    if (isPlaceholder(envVars.S3_SECRET_KEY)) {
      errors.push('❌ S3_SECRET_KEY 使用了示例密钥，请修改！');
    }
    if (envVars.S3_ENDPOINT && envVars.S3_ENDPOINT.startsWith('http://') && !isLocalEndpoint(envVars.S3_ENDPOINT)) {
      warnings.push('⚠️  生产环境 S3_ENDPOINT 使用明文 HTTP，建议启用 TLS');
    }

    // 监听参数需符合部署契约（容器统一 0.0.0.0:8000）
    if (envVars.HOSTNAME && envVars.HOSTNAME !== '0.0.0.0') {
      warnings.push('⚠️  生产环境建议 HOSTNAME=0.0.0.0（当前 ' + envVars.HOSTNAME + '）');
    }
    if (envVars.PORT && envVars.PORT !== '8000') {
      warnings.push('⚠️  部署契约默认 PORT=8000（当前 ' + envVars.PORT + '）');
    }

    // CORS
    if (!envVars.ALLOWED_ORIGINS) {
      warnings.push('⚠️  生产环境建议显式设置 ALLOWED_ORIGINS');
    } else if (envVars.ALLOWED_ORIGINS.includes('*')) {
      errors.push('❌ ALLOWED_ORIGINS 不允许使用通配符 *');
    }

    // 推荐的配置（仅在显式配置时检查，避免噪声）
    Object.entries(RECOMMENDED_PROD_CONFIGS).forEach(([key, expected]) => {
      const actual = envVars[key];
      if (actual === undefined) return;
      const matched = Array.isArray(expected) ? expected.includes(actual) : expected === actual;
      if (!matched) {
        const expectedText = Array.isArray(expected) ? expected.join('/') : expected;
        warnings.push('⚠️  生产环境建议设置 ' + key + '=' + expectedText);
      }
    });
  }

  return { errors, warnings };
}

// 生成报告
function generateReport(envVars, errors, warnings, isProduction) {
  console.log('\n========================================');
  console.log('环境变量配置验证报告');
  console.log('========================================\n');

  console.log('📋 环境: ' + (isProduction ? '生产环境' : '开发环境'));
  console.log('📝 配置文件: .env' + (isProduction ? '.production' : ''));
  console.log('✅ 已配置变量数: ' + Object.keys(envVars).length);
  console.log('❌ 错误数: ' + errors.length);
  console.log('⚠️  警告数: ' + warnings.length + '\n');

  // 显示错误
  if (errors.length > 0) {
    console.log('❌ 错误:');
    errors.forEach((error) => console.log('  ' + error));
    console.log('');
  }

  // 显示警告
  if (warnings.length > 0) {
    console.log('⚠️  警告:');
    warnings.forEach((warning) => console.log('  ' + warning));
    console.log('');
  }

  // 显示已配置的变量（隐藏敏感信息）
  console.log('📦 已配置的环境变量:');
  const sensitiveVars = [
    'SECRET', 'PASSWORD', 'TOKEN', 'KEY', 'AUTH', 'SALT', 'DATABASE_URL',
  ];

  Object.entries(envVars).forEach(([key, value]) => {
    if (value) {
      const isSensitive = sensitiveVars.some((sensitive) =>
        key.toUpperCase().includes(sensitive)
      );
      const displayValue = isSensitive ? '***已配置***' : value;
      console.log('  ' + key + ' = ' + displayValue);
    }
  });

  console.log('\n========================================');

  // 显示结果
  if (errors.length > 0) {
    console.log('❌ 验证失败！请修复错误后重试。');
    return false;
  } else if (warnings.length > 0) {
    console.log('⚠️  验证通过，但存在警告，建议修复。');
    return true;
  } else {
    console.log('✅ 所有配置项验证通过！');
    return true;
  }
}

// 主函数
function main() {
  const args = process.argv.slice(2);
  const isProduction = args.includes('--prod') || args.includes('-p');
  const envFileName = isProduction ? '.env.production' : '.env';
  const envPath = path.join(process.cwd(), envFileName);

  console.log('🔍 正在检查 ' + envFileName + ' 文件...');

  const envVars = loadEnvFile(envPath);

  if (!envVars) {
    console.error('❌ 找不到 ' + envFileName + ' 文件！');
    console.log('\n💡 提示: 请先复制示例文件：');
    console.log('   cp ' + envFileName + '.example ' + envFileName);
    process.exit(1);
  }

  console.log('✅ 找到 ' + envFileName + ' 文件\n');

  const { errors, warnings } = validateEnvVars(envVars, isProduction);
  const success = generateReport(envVars, errors, warnings, isProduction);

  process.exit(success ? 0 : 1);
}

// 运行
main();
