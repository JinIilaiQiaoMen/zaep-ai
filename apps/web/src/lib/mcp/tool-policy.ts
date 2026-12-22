/**
 * MCP 工具风险策略
 *
 * 写操作是风险分水岭：智能体可以「生成待审批动作」，但不能直接落库。
 * 本模块负责把一个工具描述判定为只读 / 写操作，并给出是否必须人工审批。
 *
 * 判定优先级：
 *   1. 服务端声明的 annotations（readOnlyHint / destructiveHint）——最权威
 *   2. 工具名与描述的关键词启发式——服务端未声明注解时的兜底
 */

import type { McpToolDescriptor } from "./types";

export type ToolAccess = "read" | "write";
export type ToolRisk = "low" | "medium" | "high";

export interface ToolPolicy {
  access: ToolAccess;
  /** 是否必须经人工审批后才能执行 */
  requiresApproval: boolean;
  risk: ToolRisk;
  /** 判定依据，写入审批单便于审计 */
  reason: string;
}

/**
 * 写操作关键词。命中即视为写工具。
 * 覆盖采购、发货、库存调整、打标等 ERP 常见写动作。
 */
const WRITE_KEYWORDS = [
  "create",
  "update",
  "adjust",
  "confirm",
  "cancel",
  "delete",
  "remove",
  "ship",
  "tag",
  "write",
  "set",
  "submit",
  "approve",
  "reject",
  "modify",
  "insert",
  "patch",
  "refund",
  "purchase_create",
  "inventory_adjust",
  "shipment_confirm",
  "order_tag",
];

/** 高风险写操作：涉及资金或库存数量变更，审批后仍需二次确认 */
const HIGH_RISK_KEYWORDS = [
  "refund",
  "adjust",
  "inventory_adjust",
  "purchase_create",
  "shipment_confirm",
  "delete",
  "cancel",
];

/** 金额类只读工具：无副作用但含敏感财务数据，风险中等 */
const SENSITIVE_READ_KEYWORDS = ["finance", "settlement", "statement", "cost", "profit"];

function matchesAny(text: string, keywords: readonly string[]): string | null {
  const lower = text.toLowerCase();
  for (const keyword of keywords) {
    if (lower.includes(keyword)) return keyword;
  }
  return null;
}

/**
 * 判定单个工具的风险策略。
 *
 * @param descriptor tools/list 返回的工具描述
 */
export function classifyTool(descriptor: McpToolDescriptor): ToolPolicy {
  const name = descriptor?.name || "";
  const description = descriptor?.description || "";
  const annotations = descriptor?.annotations;

  // 1. 服务端注解优先
  if (annotations?.readOnlyHint === true && annotations?.destructiveHint !== true) {
    const sensitive = matchesAny(`${name} ${description}`, SENSITIVE_READ_KEYWORDS);
    return {
      access: "read",
      requiresApproval: false,
      risk: sensitive ? "medium" : "low",
      reason: sensitive
        ? `服务端标注只读，但含敏感字段（命中「${sensitive}」）`
        : "服务端标注 readOnlyHint=true",
    };
  }

  if (annotations?.destructiveHint === true) {
    return {
      access: "write",
      requiresApproval: true,
      risk: "high",
      reason: "服务端标注 destructiveHint=true",
    };
  }

  // 2. 关键词启发式兜底
  const writeHit = matchesAny(`${name} ${description}`, WRITE_KEYWORDS);
  if (writeHit) {
    const highRisk = matchesAny(`${name} ${description}`, HIGH_RISK_KEYWORDS);
    return {
      access: "write",
      requiresApproval: true,
      risk: highRisk ? "high" : "medium",
      reason: `工具名/描述命中写操作关键词「${writeHit}」`,
    };
  }

  const sensitive = matchesAny(`${name} ${description}`, SENSITIVE_READ_KEYWORDS);
  return {
    access: "read",
    requiresApproval: false,
    risk: sensitive ? "medium" : "low",
    reason: sensitive ? `只读，但含敏感字段（命中「${sensitive}」）` : "默认按只读处理",
  };
}

/** 便捷判定：是否写工具 */
export function isWriteTool(descriptor: McpToolDescriptor): boolean {
  return classifyTool(descriptor).access === "write";
}
