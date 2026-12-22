/**
 * 企业数据源配置持久化存储
 *
 * 权威存储：PostgreSQL app_state_records（collection = datasource.configs, record = configs）。
 * 历史实现以 data/datasource-configs.json 为权威存储并同步 fs 读写，已移除；
 * 进程内只保留只读缓存，由 hydrateDataSourceStore 从 PG 水合。
 *
 * 兼容性：适配器等同步调用方继续使用 getEnabledConfigByName / loadDataSourceConfigs 读缓存；
 * 写操作（saveDataSourceConfigs / updateDataSourceConfig）已异步化。
 */

import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";

export interface DataSourceConfig {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: "enterprise" | "legal" | "compliance" | "ip" | "location" | "finance";
  fields: DataSourceField[];
  enabled: boolean;
  config: Record<string, string>;
  applyUrl: string;
  docsUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataSourceField {
  key: string;
  label: string;
  type: "apiKey" | "url" | "text";
  required: boolean;
  placeholder?: string;
  helpText?: string;
}

const COLLECTION = APP_STATE_COLLECTIONS.DATASOURCE_CONFIGS;
const RECORD_ID = "configs";

let cache: DataSourceConfig[] | null = null;
let hydratePromise: Promise<DataSourceConfig[]> | null = null;

// 默认预置数据源配置模板（库中无记录时作为初始值，不写文件）
const DEFAULT_CONFIGS: DataSourceConfig[] = [
  {
    id: "ds-aiqicha",
    name: "aiqicha",
    displayName: "爱企查",
    description: "百度旗下企业信息查询平台，提供企业工商信息、法人、注册资本、经营范围、股东信息等",
    category: "enterprise",
    fields: [
      {
        key: "apiKey",
        label: "API Key",
        type: "apiKey",
        required: true,
        placeholder: "请输入爱企查 API Key",
        helpText: "在爱企查开放平台申请",
      },
      {
        key: "apiBase",
        label: "API 地址",
        type: "url",
        required: true,
        placeholder: "https://api.aiqicha.baidu.com",
        helpText: "爱企查 API 基础地址",
      },
    ],
    enabled: false,
    config: {},
    applyUrl: "https://aiqicha.baidu.com/open",
    docsUrl: "https://aiqicha.baidu.com/open/doc",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "ds-amap",
    name: "amap",
    displayName: "高德地图",
    description: "高德开放平台，提供地址验证、POI 搜索、地理编码等服务",
    category: "location",
    fields: [
      {
        key: "apiKey",
        label: "API Key",
        type: "apiKey",
        required: true,
        placeholder: "请输入高德地图 Web 服务 API Key",
        helpText: "在高德开放平台控制台创建应用获取",
      },
    ],
    enabled: false,
    config: {},
    applyUrl: "https://lbs.amap.com/dev/key/app",
    docsUrl: "https://lbs.amap.com/api/webservice/guide/create-project/get-key",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "ds-wenshu",
    name: "wenshu",
    displayName: "中国裁判文书网",
    description: "最高人民法院裁判文书网，提供司法案件、诉讼记录查询（需对接或爬虫）",
    category: "legal",
    fields: [
      {
        key: "apiKey",
        label: "API Key",
        type: "apiKey",
        required: false,
        placeholder: "如有第三方代理服务请填写",
        helpText: "裁判文书网暂无开放API，可通过第三方数据服务接入",
      },
    ],
    enabled: false,
    config: {},
    applyUrl: "https://wenshu.court.gov.cn/",
    docsUrl: "https://wenshu.court.gov.cn/",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "ds-creditchina",
    name: "creditchina",
    displayName: "信用中国",
    description: "国家公共信用信息中心，提供行政处罚、失信记录查询",
    category: "compliance",
    fields: [
      {
        key: "apiKey",
        label: "API Key",
        type: "apiKey",
        required: false,
        placeholder: "如有第三方代理服务请填写",
        helpText: "信用中国 API 需申请授权",
      },
    ],
    enabled: false,
    config: {},
    applyUrl: "https://www.creditchina.gov.cn/",
    docsUrl: "https://www.creditchina.gov.cn/",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "ds-cnipa",
    name: "cnipa",
    displayName: "国家知识产权局",
    description: "提供专利、商标、软件著作权等知识产权信息查询",
    category: "ip",
    fields: [
      {
        key: "apiKey",
        label: "API Key",
        type: "apiKey",
        required: false,
        placeholder: "如有第三方代理服务请填写",
        helpText: "可通过第三方知识产权数据服务接入",
      },
    ],
    enabled: false,
    config: {},
    applyUrl: "https://www.cnipa.gov.cn/",
    docsUrl: "https://www.cnipa.gov.cn/",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function cloneConfigs(configs: DataSourceConfig[]): DataSourceConfig[] {
  return configs.map((config) => ({
    ...config,
    fields: config.fields.map((field) => ({ ...field })),
    config: { ...config.config },
  }));
}

/** 从 PostgreSQL 水合数据源配置；库中无记录时返回默认模板（不写库、不写文件） */
export async function hydrateDataSourceStore(force = false): Promise<DataSourceConfig[]> {
  if (cache && !force) return cache;
  if (hydratePromise && !force) return hydratePromise;

  hydratePromise = (async () => {
    const stored = await getAppState<{ configs: DataSourceConfig[] }>(COLLECTION, RECORD_ID);
    if (!stored || !Array.isArray(stored.payload?.configs)) {
      cache = cloneConfigs(DEFAULT_CONFIGS);
      return cache;
    }
    cache = cloneConfigs(stored.payload.configs);
    return cache;
  })();

  try {
    return await hydratePromise;
  } finally {
    hydratePromise = null;
  }
}

/** 保存配置列表到 PostgreSQL（唯一权威写入口） */
export async function saveDataSourceConfigs(configs: DataSourceConfig[]): Promise<void> {
  await putAppState(COLLECTION, RECORD_ID, { configs });
  cache = cloneConfigs(configs);
}

/** 从缓存加载所有数据源配置（同步；首次调用触发异步水合） */
export function loadDataSourceConfigs(): DataSourceConfig[] {
  if (cache !== null) return cache;
  void hydrateDataSourceStore().catch((error) => {
    console.error("[datasource-store] 从 PostgreSQL 水合配置失败:", error);
  });
  return cloneConfigs(DEFAULT_CONFIGS);
}

/** 更新单个数据源配置 */
export async function updateDataSourceConfig(
  id: string,
  updates: Partial<Pick<DataSourceConfig, "config" | "enabled">>,
): Promise<DataSourceConfig | null> {
  const configs = await hydrateDataSourceStore();
  const index = configs.findIndex((config) => config.id === id);
  if (index === -1) return null;

  const updated: DataSourceConfig = {
    ...configs[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  const next = configs.map((config, position) => (position === index ? updated : config));
  await saveDataSourceConfigs(next);
  return updated;
}

/** 根据 name 获取已启用且配置完整的配置 */
export function getEnabledConfigByName(name: string): DataSourceConfig | null {
  const configs = loadDataSourceConfigs();
  const config = configs.find((entry) => entry.name === name && entry.enabled);
  if (!config) return null;

  const requiredFields = config.fields.filter((field) => field.required);
  for (const field of requiredFields) {
    if (!config.config[field.key]) return null;
  }
  return config;
}

/** 获取所有数据源配置（脱敏，不返回 apiKey 明文） */
export function getDataSourceConfigsWithMaskedKeys(): DataSourceConfig[] {
  const configs = loadDataSourceConfigs();
  return configs.map((config) => ({
    ...config,
    config: Object.fromEntries(
      Object.entries(config.config).map(([key, value]) => {
        if (value && value.length > 8) {
          return [key, value.substring(0, 4) + "****" + value.substring(value.length - 4)];
        }
        return [key, value ? "****" : ""];
      }),
    ),
  }));
}

/** 获取数据源统计信息 */
export function getDataSourceStats() {
  const configs = loadDataSourceConfigs();
  return {
    total: configs.length,
    enabled: configs.filter((config) => config.enabled).length,
    disabled: configs.filter((config) => !config.enabled).length,
  };
}
