/**
 * 解析用临时文件工具
 *
 * 迁移约束（来自持久化迁移方案）：
 *  - 解析器需要文件路径时，只允许写系统临时目录（os.tmpdir()），不得写进程工作目录或 data/；
 *  - 每次调用创建随机目录，解析结束（含异常）必须在 finally 中递归清理；
 *  - 目录前缀统一，便于对账任务识别残留。
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** 临时目录统一前缀（测试与清理任务据此识别） */
export const ZAEP_TEMP_DIR_PREFIX = "zaep-tmp-";

/** 把用户文件名安全化为单段临时文件名（只保留 ASCII 安全字符，避免路径遍历） */
export function sanitizeTempFileName(originalName: string): string {
  const baseName = (originalName.split(/[\\/]/).pop() ?? originalName).trim();
  const sanitized = baseName.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "");
  return sanitized.slice(0, 120) || "temp-file";
}

export interface TempFileHandle {
  dir: string;
  filePath: string;
}

/**
 * 在 os.tmpdir() 下创建随机目录并写入临时文件。
 * 写入失败时自行清理目录，避免留下空目录。
 */
export async function createTempFile(
  data: Buffer | Uint8Array,
  originalName: string,
): Promise<TempFileHandle> {
  const dir = await mkdtemp(path.join(tmpdir(), ZAEP_TEMP_DIR_PREFIX));
  const filePath = path.join(dir, sanitizeTempFileName(originalName));
  try {
    await writeFile(filePath, Buffer.isBuffer(data) ? data : Buffer.from(data));
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return { dir, filePath };
}

/** 递归删除临时目录（幂等） */
export async function removeTempDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

/**
 * 使用系统临时文件执行解析，并在 finally 中清理目录。
 * 任何解析/处理错误原样向上抛出，由路由转换成 5xx，不在此处吞错。
 */
export async function withTempFileFromBuffer<T>(
  data: Buffer | Uint8Array,
  originalName: string,
  work: (filePath: string, dir: string) => Promise<T>,
): Promise<T> {
  const handle = await createTempFile(data, originalName);
  try {
    return await work(handle.filePath, handle.dir);
  } finally {
    await removeTempDir(handle.dir);
  }
}
