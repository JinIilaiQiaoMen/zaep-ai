import type { Tool } from "../agent-collab/types";
import type { McpClient } from "./McpClient";
import {
  runReadTool,
  submitWriteTool,
  type McpExecutionContext,
  type ToolInvoker,
} from "./gateway";
import { classifyTool, type ToolPolicy } from "./tool-policy";
import type {
  JsonSchemaObject,
  JsonSchemaProperty,
  McpContentBlock,
  McpToolDescriptor,
  McpToolResult,
} from "./types";

/** AgentCollab Tool 支持的参数类型 */
type ToolParamType = "string" | "number" | "boolean" | "object";

/**
 * JSON Schema 类型映射到 AgentCollab 参数类型
 *
 * AgentCollab 的参数类型集合较窄（无 array），数组等复杂结构
 * 统一降级为 object，仅用于生成提示词，不影响实际传参。
 */
function mapSchemaType(type: unknown): ToolParamType {
  switch (type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    default:
      return "object";
  }
}

/** 将工具名规整为 LLM 友好的标识符（仅保留字母数字下划线） */
export function sanitizeToolName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_{2,}/g, "_");
  const trimmed = cleaned.replace(/^_+|_+$/g, "");
  return trimmed || "tool";
}

/** 生成注册到 ToolRegistry 的完整工具名 */
export function buildNamespacedToolName(
  prefix: string,
  serverName: string,
  toolName: string
): string {
  return [prefix, sanitizeToolName(serverName), sanitizeToolName(toolName)]
    .filter(Boolean)
    .join("_");
}

/** 将 JSON Schema 转为 AgentCollab 工具参数描述 */
function buildToolParameters(schema?: JsonSchemaObject): Tool["parameters"] {
  const properties = schema?.properties;
  if (!properties || typeof properties !== "object") {
    return {};
  }

  const required = new Set(
    Array.isArray(schema?.required) ? schema!.required! : []
  );

  const parameters: Tool["parameters"] = {};
  for (const [name, rawProp] of Object.entries(properties)) {
    const prop: JsonSchemaProperty =
      rawProp && typeof rawProp === "object" ? rawProp : {};
    const param: Tool["parameters"][string] = {
      type: mapSchemaType(prop.type),
      description: typeof prop.description === "string" ? prop.description : name,
      required: required.has(name),
    };
    if (prop.default !== undefined) {
      param.default = prop.default;
    }
    parameters[name] = param;
  }

  return parameters;
}

/** 提取 MCP 工具返回结果中的可读文本 */
export function extractResultText(result: McpToolResult): string {
  const blocks = Array.isArray(result?.content) ? result!.content! : [];
  const parts: string[] = [];

  for (const block of blocks) {
    if (!block || typeof block !== "object") continue;
    const typed = block as McpContentBlock;
    if (typeof typed.text === "string") {
      parts.push(typed.text);
    } else if (typed.type && typed.type !== "text") {
      parts.push(`[${typed.type}] ${JSON.stringify(typed)}`);
    }
  }

  if (parts.length > 0) {
    return parts.join("\n");
  }

  // 无 content 时兜底返回原始结构，避免丢失信息
  const { content: _content, ...rest } = result || {};
  return Object.keys(rest).length > 0 ? JSON.stringify(rest) : "";
}

/**
 * 把 MCP 工具描述适配为 AgentCollab 的 Tool
 *
 * 调用语义按风险分流：
 *   - 只读工具：直接经网关执行（限流 + 审计）
 *   - 写工具：不执行，改为登记「待审批动作」，人工确认后才真正调用
 *
 * 这样智能体即便被诱导去「下单 / 调整库存」，也无法绕过人工闸门。
 */
export interface McpToolAdapterOptions {
  /** 覆盖自动判定的风险策略 */
  policy?: ToolPolicy;
  /** 调用上下文（用户、组织、IP），用于审计 */
  context?: McpExecutionContext;
}

export function adaptMcpTool(
  client: McpClient,
  descriptor: McpToolDescriptor,
  toolPrefix: string,
  options: McpToolAdapterOptions = {}
): Tool {
  const fullName = buildNamespacedToolName(
    toolPrefix,
    client.name,
    descriptor.name
  );
  const policy = options.policy ?? classifyTool(descriptor);

  const invoker: ToolInvoker = {
    call: async (toolName, args): Promise<{ success: boolean; content: string; error?: string }> => {
      const result = await client.callTool(toolName, args);
      const text = extractResultText(result);
      const isError = result?.isError === true;
      return {
        success: !isError,
        content: text,
        ...(isError ? { error: text || "MCP 工具返回错误" } : {}),
      };
    },
  };

  return {
    name: fullName,
    description:
      descriptor.description?.trim() ||
      `MCP 工具 ${descriptor.name}（来自服务 ${client.name}）`,
    type: "api",
    parameters: buildToolParameters(descriptor.inputSchema),
    execute: async (params: Record<string, unknown>) => {
      const args = params ?? {};

      if (policy.access === "write") {
        return {
          server: client.name,
          tool: descriptor.name,
          ...(await submitWriteTool({
            server: client.name,
            tool: descriptor.name,
            namespacedTool: fullName,
            args,
            policy,
            context: options.context,
          })),
        };
      }

      const result = await runReadTool({
        invoker,
        server: client.name,
        tool: descriptor.name,
        namespacedTool: fullName,
        args,
        context: options.context,
      });

      return {
        success: result.success,
        server: client.name,
        tool: descriptor.name,
        content: result.content,
        ...(result.error ? { error: result.error } : {}),
      };
    },
  };
}