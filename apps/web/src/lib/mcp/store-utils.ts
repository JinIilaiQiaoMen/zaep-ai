/**
 * MCP 侧轻量文件存储工具
 *
 * 审批单与幂等去重表都是「小体量、强一致、需人工可查」的 JSON 数据，
 * 沿用项目现有 data/*.json 的落地方式，保持与 audit-logs 等一致。
 * 写入采用「临时文件 + 原子重命名」，避免进程中断产生半截 JSON。
 */

import fs from "node:fs";
import path from "node:path";

import { createLogger } from "@/lib/logger";

const logger = createLogger("mcp-store");

/** 解析 data 目录下的数据文件路径，允许通过环境变量覆盖根目录 */
export function resolveDataFile(fileName: string): string {
  const dataDir = process.env.ZAEP_DATA_DIR
    ? path.resolve(process.env.ZAEP_DATA_DIR)
    : path.join(process.cwd(), "data");
  return path.join(dataDir, fileName);
}

function ensureDir(file: string): void {
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/** 读取 JSON 数组；文件缺失或损坏时返回空数组并告警（不抛错，保证业务不中断） */
export function readJsonArray<T>(file: string): T[] {
  ensureDir(file);
  try {
    if (!fs.existsSync(file)) return [];
    const raw = fs.readFileSync(file, "utf-8").trim();
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch (error) {
    logger.error("MCP 存储读取失败，返回空集", {
      file,
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/** 原子写入 JSON 数组：先写临时文件再 rename，避免读到半截内容 */
export function writeJsonArray<T>(file: string, rows: readonly T[]): void {
  ensureDir(file);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(rows, null, 2)}\n`, "utf-8");
  fs.renameSync(tmp, file);
}

/** 生成带前缀的短 id */
export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}
