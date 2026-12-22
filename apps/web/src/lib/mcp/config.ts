import { promises as fs } from "node:fs";
import path from "node:path";

import { APP_STATE_COLLECTIONS, getAppState, putAppState } from "@/lib/persistence/app-state";
import { PROTOCOL_VERSION } from "./protocol";
import type {
  McpProtocolModePreference,
  McpRateLimitConfig,
  McpRetryConfig,
  McpServerConfig,
  McpTransportKind,
} from "./types";

/** MCP 服务配置文件默认位置：<cwd>/data/mcp-servers.json */
const DEFAULT_CONFIG_RELATIVE_PATH = path.join("data", "mcp-servers.json");

const VALID_TRANSPORTS: McpTransportKind[] = ["stdio", "http", "sse"];
const VALID_PROTOCOL_MODES: McpProtocolModePreference[] = ["auto", "discover", "initialize"];

/** 配置文件结构：既支持 { "servers": [...] }，也支持直接是数组 */
interface McpConfigFile {
  servers?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * 展开字符串中的 ${ENV_VAR} 占位符。
 *
 * 凭证（AppSecret / Token）只应通过环境变量注入，不落配置仓库；
 * 缺失变量时保留原样并告警，避免把空值当成有效凭证发出请求。
 */
export function interpolateEnv(value: string): string {
  return value.replace(/\$\{([A-Z0-9_]+)\}/gi, (match, name: string) => {
    const resolved = process.env[name];
    if (resolved === undefined) {
      console.warn(`[MCP] 环境变量 ${name} 未设置，占位符保持原样`);
      return match;
    }
    return resolved;
  });
}

function normalizeRateLimit(raw: unknown): McpRateLimitConfig | undefined {
  if (!isRecord(raw)) return undefined;
  const config: McpRateLimitConfig = {};
  if (typeof raw.tokensPerSecond === "number" && raw.tokensPerSecond > 0) {
    config.tokensPerSecond = raw.tokensPerSecond;
  }
  if (typeof raw.burst === "number" && raw.burst > 0) {
    config.burst = raw.burst;
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

function normalizeRetry(raw: unknown): McpRetryConfig | undefined {
  if (!isRecord(raw)) return undefined;
  const config: McpRetryConfig = {};
  if (typeof raw.maxAttempts === "number" && raw.maxAttempts > 0) {
    config.maxAttempts = Math.floor(raw.maxAttempts);
  }
  if (typeof raw.baseDelayMs === "number" && raw.baseDelayMs > 0) {
    config.baseDelayMs = raw.baseDelayMs;
  }
  if (typeof raw.maxDelayMs === "number" && raw.maxDelayMs > 0) {
    config.maxDelayMs = raw.maxDelayMs;
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

/**
 * 校验并规整单个服务配置
 *
 * 非法项返回 null 而非抛错，避免一个坏配置导致全部 MCP 服务不可用。
 */
function normalizeServer(raw: unknown, index: number): McpServerConfig | null {
  if (!isRecord(raw)) {
    console.warn(`[MCP] 第 ${index + 1} 个服务配置不是对象，已跳过`);
    return null;
  }

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) {
    console.warn(`[MCP] 第 ${index + 1} 个服务配置缺少 name，已跳过`);
    return null;
  }

  const transport = raw.transport as McpTransportKind;
  if (!VALID_TRANSPORTS.includes(transport)) {
    console.warn(
      `[MCP:${name}] transport 非法（${String(raw.transport)}），仅支持 stdio/http/sse，已跳过`
    );
    return null;
  }

  if (transport === "stdio" && typeof raw.command !== "string") {
    console.warn(`[MCP:${name}] stdio 传输缺少 command，已跳过`);
    return null;
  }
  if ((transport === "http" || transport === "sse") && typeof raw.url !== "string") {
    console.warn(`[MCP:${name}] ${transport} 传输缺少 url，已跳过`);
    return null;
  }

  const config: McpServerConfig = {
    name,
    transport,
    enabled: raw.enabled !== false,
  };

  if (typeof raw.command === "string") {
    config.command = raw.command;
  }
  if (Array.isArray(raw.args)) {
    config.args = raw.args.filter((arg): arg is string => typeof arg === "string");
  }
  if (isRecord(raw.env)) {
    config.env = raw.env as Record<string, string>;
  }
  if (typeof raw.cwd === "string") {
    config.cwd = raw.cwd;
  }
  if (typeof raw.url === "string") {
    config.url = raw.url;
  }
  if (isRecord(raw.headers)) {
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw.headers)) {
      if (typeof value === "string") headers[key] = interpolateEnv(value);
    }
    config.headers = headers;
  }
  if (typeof raw.timeoutMs === "number" && raw.timeoutMs > 0) {
    config.timeoutMs = raw.timeoutMs;
  }
  if (typeof raw.toolPrefix === "string" && raw.toolPrefix.trim()) {
    config.toolPrefix = raw.toolPrefix.trim();
  }
  if (typeof raw.protocolVersion === "string" && raw.protocolVersion.trim()) {
    config.protocolVersion = raw.protocolVersion.trim();
  }
  if (VALID_PROTOCOL_MODES.includes(raw.protocolMode as McpProtocolModePreference)) {
    config.protocolMode = raw.protocolMode as McpProtocolModePreference;
  }
  if (Array.isArray(raw.allowedTools)) {
    config.allowedTools = raw.allowedTools.filter(
      (tool): tool is string => typeof tool === "string" && tool.trim() !== ""
    );
  }
  const rateLimit = normalizeRateLimit(raw.rateLimit);
  if (rateLimit) config.rateLimit = rateLimit;
  const retry = normalizeRetry(raw.retry);
  if (retry) config.retry = retry;

  return config;
}

/**
 * 从 JSON 文本解析服务配置（供测试与直接调用）
 */
export function parseMcpConfigs(jsonText: string): McpServerConfig[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    throw new Error(
      `MCP 配置文件不是合法 JSON: ${error instanceof Error ? error.message : String(error)}`
    );
  }

  let list: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    list = parsed as unknown[];
  } else if (isRecord(parsed) && Array.isArray((parsed as McpConfigFile).servers)) {
    list = (parsed as McpConfigFile).servers as unknown[];
  }

  if (!list) {
    throw new Error('MCP 配置需为数组，或形如 { "servers": [ ... ] } 的对象');
  }

  return list
    .map((item: unknown, index: number) => normalizeServer(item, index))
    .filter((item): item is McpServerConfig => item !== null);
}

/** MCP 服务配置在 PostgreSQL app_state_records 中的记录键（白名单集合） */
const MCP_SERVERS_COLLECTION = APP_STATE_COLLECTIONS.MCP_SERVER_CONFIGS;
const MCP_SERVERS_RECORD_ID = "servers";

/**
 * 把 MCP 服务配置写入 PostgreSQL（app_state_records 白名单集合）。
 * 历史实现只有 data/mcp-servers.json 只读入口，没有权威写；新增该函数供后续管理接口使用。
 */
export async function saveMcpServerConfigs(servers: McpServerConfig[]): Promise<void> {
  await putAppState(MCP_SERVERS_COLLECTION, MCP_SERVERS_RECORD_ID, { servers });
}

async function loadMcpServerConfigsFromDatabase(): Promise<McpServerConfig[]> {
  // 未配置 DATABASE_URL 时不访问数据库（单元测试/工具脚本可能只依赖文件或环境变量）
  if (!process.env.DATABASE_URL) return [];
  const stored = await getAppState<{ servers: McpServerConfig[] }>(MCP_SERVERS_COLLECTION, MCP_SERVERS_RECORD_ID);
  if (!stored || !Array.isArray(stored.payload?.servers)) return [];
  return stored.payload.servers;
}

export interface LoadMcpConfigOptions {
  /** 配置文件绝对路径，默认 <cwd>/data/mcp-servers.json */
  configPath?: string;
  /** 直接传入配置（优先于配置文件），便于测试注入 */
  servers?: McpServerConfig[];
  /** 是否读取环境变量 MCP_SERVERS，默认 true */
  useEnv?: boolean;
}

/**
 * 加载 MCP 服务配置
 *
 * 优先级：显式传入 servers > 环境变量 MCP_SERVERS > 配置文件。
 * 任何来源缺失都返回空数组，不抛错——MCP 是可选能力，
 * 未配置时框架应照常运行。
 */
export async function loadMcpServerConfigs(
  options: LoadMcpConfigOptions = {}
): Promise<McpServerConfig[]> {
  if (options.servers && options.servers.length > 0) {
    return options.servers;
  }

  const useEnv = options.useEnv !== false;
  if (useEnv && process.env.MCP_SERVERS) {
    try {
      const servers = parseMcpConfigs(process.env.MCP_SERVERS);
      if (servers.length > 0) {
        return servers;
      }
    } catch (error) {
      console.warn(
        `[MCP] 环境变量 MCP_SERVERS 解析失败，回退到配置文件: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
  }

  // PostgreSQL app_state_records 优先于本地配置文件（配置文件仅保留为一次性导入种子）
  try {
    const dbServers = await loadMcpServerConfigsFromDatabase();
    if (dbServers.length > 0) return dbServers;
  } catch (error) {
    console.warn(
      `[MCP] 从 PostgreSQL 读取服务配置失败，回退到配置文件: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const configPath =
    options.configPath || path.join(process.cwd(), DEFAULT_CONFIG_RELATIVE_PATH);

  let content: string;
  try {
    content = await fs.readFile(configPath, "utf-8");
  } catch {
    return [];
  }

  try {
    return parseMcpConfigs(content);
  } catch (error) {
    console.warn(
      `[MCP] 配置文件解析失败（${configPath}）: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return [];
  }
}

/** 生成示例配置，便于首次部署时生成模板文件 */
export function getSampleMcpConfig(): string {
  const sample = {
    servers: [
      {
        name: "filesystem",
        transport: "stdio",
        enabled: false,
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem", "/tmp"],
        toolPrefix: "mcp",
        timeoutMs: 30000,
        protocolVersion: PROTOCOL_VERSION,
      },
      {
        // ERP MCP Server：ZAEP 侧只认统一命名工具，换 ERP 只换这一条配置
        name: "lingxing",
        transport: "http",
        enabled: false,
        url: "https://erp-mcp.internal/mcp",
        headers: { Authorization: "Bearer ${ERP_MCP_TOKEN}" },
        toolPrefix: "erp",
        timeoutMs: 30000,
        protocolVersion: PROTOCOL_VERSION,
        protocolMode: "auto",
        // 平台 API 限流严格，客户端侧先主动限速，再做退避重试
        rateLimit: { tokensPerSecond: 2, burst: 5 },
        retry: { maxAttempts: 3, baseDelayMs: 300, maxDelayMs: 5000 },
      },
    ],
  };
  return `${JSON.stringify(sample, null, 2)}\n`;
}