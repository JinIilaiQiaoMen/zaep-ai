/**
 * 企业数据源配置持久化存储
 *
 * 使用 JSON 文件存储数据源 API Key 配置，确保服务器重启后数据不丢失。
 * 存储路径: data/datasource-configs.json
 *
 * 支持的数据源：
 * - 爱企查（企业工商信息）
 * - 高德地图（地址/POI）
 * - 未来可扩展：裁判文书网、信用中国、国家知识产权局等
 */

import fs from 'fs';
import path from 'path';

export interface DataSourceConfig {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: 'enterprise' | 'legal' | 'compliance' | 'ip' | 'location' | 'finance';
  // 配置项：每个数据源可以有多个配置项（如 apiKey、apiBase）
  fields: DataSourceField[];
  // 当前是否启用
  enabled: boolean;
  // 配置值（apiKey 等敏感信息）
  config: Record<string, string>;
  // 申请地址
  applyUrl: string;
  // 文档地址
  docsUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataSourceField {
  key: string;
  label: string;
  type: 'apiKey' | 'url' | 'text';
  required: boolean;
  placeholder?: string;
  helpText?: string;
}

// 存储文件路径
const STORE_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(STORE_DIR, 'datasource-configs.json');

// 内存缓存
let cache: DataSourceConfig[] | null = null;

// 默认预置数据源配置模板
const DEFAULT_CONFIGS: DataSourceConfig[] = [
  {
    id: 'ds-aiqicha',
    name: 'aiqicha',
    displayName: '爱企查',
    description: '百度旗下企业信息查询平台，提供企业工商信息、法人、注册资本、经营范围、股东信息等',
    category: 'enterprise',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'apiKey',
        required: true,
        placeholder: '请输入爱企查 API Key',
        helpText: '在爱企查开放平台申请',
      },
      {
        key: 'apiBase',
        label: 'API 地址',
        type: 'url',
        required: true,
        placeholder: 'https://api.aiqicha.baidu.com',
        helpText: '爱企查 API 基础地址',
      },
    ],
    enabled: false,
    config: {},
    applyUrl: 'https://aiqicha.baidu.com/open',
    docsUrl: 'https://aiqicha.baidu.com/open/doc',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'ds-amap',
    name: 'amap',
    displayName: '高德地图',
    description: '高德开放平台，提供地址验证、POI 搜索、地理编码等服务',
    category: 'location',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'apiKey',
        required: true,
        placeholder: '请输入高德地图 Web 服务 API Key',
        helpText: '在高德开放平台控制台创建应用获取',
      },
    ],
    enabled: false,
    config: {},
    applyUrl: 'https://lbs.amap.com/dev/key/app',
    docsUrl: 'https://lbs.amap.com/api/webservice/guide/create-project/get-key',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'ds-wenshu',
    name: 'wenshu',
    displayName: '中国裁判文书网',
    description: '最高人民法院裁判文书网，提供司法案件、诉讼记录查询（需对接或爬虫）',
    category: 'legal',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'apiKey',
        required: false,
        placeholder: '如有第三方代理服务请填写',
        helpText: '裁判文书网暂无开放API，可通过第三方数据服务接入',
      },
    ],
    enabled: false,
    config: {},
    applyUrl: 'https://wenshu.court.gov.cn/',
    docsUrl: 'https://wenshu.court.gov.cn/',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'ds-creditchina',
    name: 'creditchina',
    displayName: '信用中国',
    description: '国家公共信用信息中心，提供行政处罚、失信记录查询',
    category: 'compliance',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'apiKey',
        required: false,
        placeholder: '如有第三方代理服务请填写',
        helpText: '信用中国 API 需申请授权',
      },
    ],
    enabled: false,
    config: {},
    applyUrl: 'https://www.creditchina.gov.cn/',
    docsUrl: 'https://www.creditchina.gov.cn/',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'ds-cnipa',
    name: 'cnipa',
    displayName: '国家知识产权局',
    description: '提供专利、商标、软件著作权等知识产权信息查询',
    category: 'ip',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        type: 'apiKey',
        required: false,
        placeholder: '如有第三方代理服务请填写',
        helpText: '可通过第三方知识产权数据服务接入',
      },
    ],
    enabled: false,
    config: {},
    applyUrl: 'https://www.cnipa.gov.cn/',
    docsUrl: 'https://www.cnipa.gov.cn/',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

/**
 * 确保存储目录和文件存在
 */
function ensureStore(): void {
  if (!fs.existsSync(STORE_DIR)) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_FILE)) {
    fs.writeFileSync(STORE_FILE, JSON.stringify(DEFAULT_CONFIGS, null, 2), 'utf-8');
    cache = [...DEFAULT_CONFIGS];
  }
}

/**
 * 从文件加载所有数据源配置
 */
export function loadDataSourceConfigs(): DataSourceConfig[] {
  if (cache !== null) return cache;

  ensureStore();

  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    cache = JSON.parse(raw);
    return cache!;
  } catch (error) {
    console.error('[datasource-store] 加载配置失败，使用默认配置:', error);
    cache = [...DEFAULT_CONFIGS];
    fs.writeFileSync(STORE_FILE, JSON.stringify(cache, null, 2), 'utf-8');
    return cache;
  }
}

/**
 * 保存配置列表到文件
 */
export function saveDataSourceConfigs(configs: DataSourceConfig[]): void {
  ensureStore();
  fs.writeFileSync(STORE_FILE, JSON.stringify(configs, null, 2), 'utf-8');
  cache = [...configs];
}

/**
 * 更新单个数据源配置
 */
export function updateDataSourceConfig(
  id: string,
  updates: Partial<Pick<DataSourceConfig, 'config' | 'enabled'>>
): DataSourceConfig | null {
  const configs = loadDataSourceConfigs();
  const index = configs.findIndex(c => c.id === id);
  if (index === -1) return null;

  configs[index] = {
    ...configs[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  saveDataSourceConfigs(configs);
  return configs[index];
}

/**
 * 根据 name 获取已启用且配置完整的配置
 */
export function getEnabledConfigByName(name: string): DataSourceConfig | null {
  const configs = loadDataSourceConfigs();
  const config = configs.find(c => c.name === name && c.enabled);
  if (!config) return null;

  // 检查必填字段是否已填写
  const requiredFields = config.fields.filter(f => f.required);
  for (const field of requiredFields) {
    if (!config.config[field.key]) return null;
  }
  return config;
}

/**
 * 获取所有数据源配置（脱敏，不返回 apiKey 明文）
 */
export function getDataSourceConfigsWithMaskedKeys(): DataSourceConfig[] {
  const configs = loadDataSourceConfigs();
  return configs.map(c => ({
    ...c,
    config: Object.fromEntries(
      Object.entries(c.config).map(([key, value]) => {
        if (value && value.length > 8) {
          return [key, value.substring(0, 4) + '****' + value.substring(value.length - 4)];
        }
        return [key, value ? '****' : ''];
      })
    ),
  }));
}

/**
 * 获取数据源统计信息
 */
export function getDataSourceStats() {
  const configs = loadDataSourceConfigs();
  return {
    total: configs.length,
    enabled: configs.filter(c => c.enabled).length,
    disabled: configs.filter(c => !c.enabled).length,
  };
}
