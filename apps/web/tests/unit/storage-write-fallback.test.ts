/**
 * 存储层「写入失败兜底」回归保护（PostgreSQL 迁移后）
 *
 * 约定（全项目统一）：
 *   读取失败 → 不得返回空结果/占位数据冒充成功（查询失败向上抛错，由 API 返回 5xx）；
 *   写入失败 → **必须抛错**（AppError.serviceUnavailable 或数据库错误），
 *              绝不返回占位对象、null、false 或空操作桩，否则 API 会谎报成功而数据并未落库。
 *
 * 本文件用「源码级断言 + 行为测试」守住这条约定，防止后续改动把 mock/内存实现加回来。
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const DB = path.resolve(process.cwd(), "src/storage/database");

function read(file: string): string {
  return readFileSync(path.join(DB, file), "utf8");
}

/** 去掉注释行，只看真实代码 */
function codeOnly(src: string): string {
  return src
    .split("\n")
    .filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//") && !l.trim().startsWith("/*"))
    .join("\n");
}

/** 提取顶层导出函数的函数体文本（约定函数以 "}\n" 结束） */
function exportedFunctionBody(src: string, fn: string): string {
  const start = src.indexOf(`export async function ${fn}(`);
  expect(start, `未找到 export async function ${fn}`).toBeGreaterThan(-1);
  const end = src.indexOf("\n}\n", start);
  expect(end, `未找到 ${fn} 的函数体结尾`).toBeGreaterThan(start);
  return src.slice(start, end);
}

describe("mockPersistence：只保留 PostgreSQL 写入且失败必须抛 503", () => {
  const src = read("mockPersistence.ts");

  it("保留的 agent_api_configs 写入函数失败时抛 AppError.serviceUnavailable", () => {
    for (const fn of ["saveAgentApiConfig", "deleteAgentApiConfig"]) {
      expect(exportedFunctionBody(src, fn), `${fn} 写入失败必须抛 503`).toContain(
        "throw AppError.serviceUnavailable",
      );
    }
  });

  it("历史 SQLite 驱动、同步 mock 写函数与迁移 DDL 调用均已删除", () => {
    const code = codeOnly(src);
    expect(code).not.toMatch(/better-sqlite3|INSERT OR REPLACE|runMigrations|prepare\(/);
    for (const fn of [
      "saveAgent",
      "deleteAgent",
      "saveTask",
      "deleteTask",
      "saveKnowledgeBase",
      "deleteKnowledgeBase",
    ]) {
      expect(src, `不应再导出 ${fn}`).not.toContain(`export function ${fn}(`);
    }
  });
});

describe("index.ts：只导出真实 PostgreSQL Manager", () => {
  const src = read("index.ts");

  it("不再导出 mockManager / mockData 等内存实现", () => {
    expect(src).not.toMatch(/mockManager/);
    expect(src).not.toMatch(/mockData/);
  });

  it("普通业务 Manager 均来自真实实现文件并依赖 getDb", () => {
    const singleExportManagers: Array<[string, string]> = [
      ["agentManager", "agentManager"],
      ["knowledgeBaseManager", "knowledgeBaseManager"],
      ["taskManager", "taskManager"],
      ["conversationManager", "conversationManager"],
      ["conversationSessionManager", "conversationSessionManager"],
      ["documentManager", "documentManager"],
      ["taskDeliverableManager", "taskDeliverableManager"],
      ["conversationBoxManager", "conversationBoxManager"],
      ["aiModelCallLogManager", "aiModelCallLogManager"],
      ["chatSessionManager", "chatSessionManager"],
    ];

    for (const [manager, file] of singleExportManagers) {
      expect(src, manager).toMatch(new RegExp(`export \\{ ${manager} \\} from "\\./${file}"`));
      const managerSrc = read(`${file}.ts`);
      expect(managerSrc, `${file} 必须使用 getDb`).toMatch(/getDb/);
      // 真实 PG Manager 不得持有内存数据数组（重启即丢）或直接构造 SQLite 连接
      expect(managerSrc, `${file} 不得包含内存数组 mock`).not.toMatch(/mockLogs|mockData/);
      expect(managerSrc, `${file} 不得直接使用 SQLite 驱动`).not.toMatch(/new Database\(/);
    }
  });

  it("9 个企业 Manager 来自 enterpriseManager 真实类单例", () => {
    expect(src).toMatch(/from "\.\/enterpriseManager"/);
    const enterpriseSrc = read("enterpriseManager.ts");
    expect(enterpriseSrc).toMatch(/getDb/);
    for (const manager of [
      "departmentManager",
      "employeeManager",
      "jobPositionManager",
      "jobApplicationManager",
      "attendanceManager",
      "leaveRequestManager",
      "performanceReviewManager",
      "salaryRecordManager",
      "assetManager",
    ]) {
      expect(src, manager).toContain(manager);
      expect(enterpriseSrc, manager).toContain(`export const ${manager} = new `);
    }
  });

  it("mockManager.ts 确实已删除", () => {
    expect(() => read("mockManager.ts")).toThrow();
  });
});

describe("真实 PostgreSQL Manager：数据库不可用时写入必须抛错（不回退内存）", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalConnectionTimeout = process.env.PGPOOL_CONNECTION_TIMEOUT_MS;

  afterEach(async () => {
    try {
      const { closeDb } = await import("@/lib/db-client");
      await closeDb();
    } catch {
      // 连接本就不可用时关闭可能抛错，忽略
    }
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
    if (originalConnectionTimeout === undefined) delete process.env.PGPOOL_CONNECTION_TIMEOUT_MS;
    else process.env.PGPOOL_CONNECTION_TIMEOUT_MS = originalConnectionTimeout;
    vi.resetModules();
  });

  it("agentManager / taskManager / knowledgeBaseManager 的创建写入会被拒绝", async () => {
    vi.resetModules();
    // 指向一个必然连不上的地址，验证写入失败不会被内存或占位对象吞掉
    process.env.DATABASE_URL = "postgresql://zaep_invalid:zaep_invalid@127.0.0.1:1/zaep_missing";
    process.env.PGPOOL_CONNECTION_TIMEOUT_MS = "300";

    const { agentManager } = await import("@/storage/database/agentManager");
    const { taskManager } = await import("@/storage/database/taskManager");
    const { knowledgeBaseManager } = await import("@/storage/database/knowledgeBaseManager");

    await expect(agentManager.createAgent({ name: "不可用", role: "test" })).rejects.toThrow();
    await expect(taskManager.createTask({ title: "不可用" })).rejects.toThrow();
    await expect(knowledgeBaseManager.createKnowledgeBase({ name: "不可用" })).rejects.toThrow();
  });
});

describe("workflowManager：写入失败一律抛 503", () => {
  const src = read("workflowManager.ts");

  it("所有写入路径都抛错，不再用 null / false 表示失败", () => {
    const throwCount = (codeOnly(src).match(/throw AppError\.serviceUnavailable/g) || []).length;
    // create×3 + updateWorkflow + deleteWorkflow + updateWorkflowExecution + updateWorkflowStepExecution
    expect(throwCount).toBeGreaterThanOrEqual(7);
  });

  it("updateWorkflow / deleteWorkflow 不再静默返回 null / false", () => {
    const upd = src.slice(src.indexOf("export async function updateWorkflow("), src.indexOf("export async function deleteWorkflow("));
    expect(upd).toContain("throw AppError.serviceUnavailable");
    expect(upd).not.toMatch(/catch \(e\) \{ _dbReady = false; \}\s*\n\s*return null;/);

    const del = src.slice(src.indexOf("export async function deleteWorkflow("), src.indexOf("export async function updateWorkflowStats("));
    expect(del).toContain("throw AppError.serviceUnavailable");
    expect(del).not.toMatch(/catch \(e\) \{ _dbReady = false; \}\s*\n\s*return false;/);
  });
});

describe("userManager：写入失败不再返回 false", () => {
  it("updateUser 抛 503，而不是 return false", () => {
    const src = read("userManager.ts");
    const start = src.indexOf("async updateUser(");
    const end = src.indexOf("async updateLastLogin(");
    const body = src.slice(start, end);
    expect(body).toContain("throw AppError.serviceUnavailable");
    expect(body).not.toContain("return false;");
  });

  it("updateLastLogin 作为旁路数据保留降级，但必须打出错误日志", () => {
    const src = read("userManager.ts");
    const start = src.indexOf("async updateLastLogin(");
    const body = src.slice(start, start + 800);
    // 旁路数据允许不抛错，但不允许静默吞掉
    expect(body).toContain("logger.error");
    expect(body).toContain("登录时间未持久化");
  });
});
