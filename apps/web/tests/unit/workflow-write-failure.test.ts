/**
 * 工作流写入的失败语义（回归保护）
 *
 * 背景（真实故障）：此前 createWorkflow / createWorkflowExecution /
 * createWorkflowStepExecution 在数据库不可用时返回 `{ id: "fallback", ... }`，
 * API 层照常返回 201 —— 用户看到"创建成功"，数据却从未落库（静默数据丢失）。
 *
 * 约定：**读取**允许降级为内存种子数据（页面仍可读），
 *       **写入**绝不允许谎报成功，必须抛出 503 让调用方感知。
 */

import { describe, it, expect } from "vitest";
import { AppError, ErrorCodes } from "@/lib/api-utils";
import {
  createWorkflow,
  createWorkflowExecution,
  createWorkflowStepExecution,
} from "@/storage/database/workflowManager";

describe("存储不可用时 AppError.serviceUnavailable 的语义", () => {
  it("状态码为 503，错误码为 STORAGE_UNAVAILABLE", () => {
    const err = AppError.serviceUnavailable("工作流写入失败：数据库不可用");
    expect(err.statusCode).toBe(503);
    expect(err.code).toBe(ErrorCodes.STORAGE_UNAVAILABLE);
    expect(err).toBeInstanceOf(AppError);
    expect(err.message).toContain("数据库不可用");
  });

  it("503 与 500 区分开：存储不可用不应被当成未知内部错误", () => {
    expect(AppError.serviceUnavailable().statusCode).not.toBe(
      AppError.internal().statusCode
    );
  });
});

describe("工作流写入不再返回 fallback 占位对象", () => {
  // 注意：单元测试环境（jsdom + 未初始化 SQLite）中数据库不可用，
  // 这正是要守护的场景——必须抛 503，绝不能返回 id:"fallback" 让调用方误判成功。
  // 数据库可用的正常路径由 T1 工作流 E2E（创建→按 id 查→执行）覆盖。
  const WRITE_CASES: Array<[string, () => Promise<unknown>]> = [
    ["createWorkflow", () => createWorkflow({ name: `unit-test-${Date.now()}`, type: "manual" })],
    ["createWorkflowExecution", () => createWorkflowExecution({ workflowId: "wf_unit", status: "pending" })],
    ["createWorkflowStepExecution", () => createWorkflowStepExecution({ executionId: "wfe_unit", status: "pending" })],
  ];

  for (const [name, invoke] of WRITE_CASES) {
    it(`${name} 在数据库不可用时抛 503，而不是返回 fallback 占位对象`, async () => {
      const result = await invoke().then(
        (v) => ({ ok: true as const, value: v }),
        (e) => ({ ok: false as const, error: e })
      );

      // 关键断言：绝不返回 id:"fallback"
      if (result.ok) {
        expect((result.value as { id?: string } | null)?.id, "数据库写入失败时不得返回 fallback 占位 id").not.toBe("fallback");
        return; // 数据库确实可用且写入成功，同样符合预期
      }

      const err = result.error as { statusCode?: number; code?: string } | undefined;
      expect(err, "写入失败必须抛错，不能静默成功").toBeTruthy();
      expect(err?.statusCode, `错误码应为 503（实际 ${err?.statusCode}）`).toBe(503);
      expect(err?.code).toBe(ErrorCodes.STORAGE_UNAVAILABLE);
    });
  }

  it("源码中不得再出现 id: \"fallback\" 的写入兜底", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const src = await fs.readFile(
      path.resolve(process.cwd(), "src/storage/database/workflowManager.ts"),
      "utf8"
    );
    // 注释里允许提到这个历史写法，但代码里不能再 return 它
    const codeLines = src
      .split("\n")
      .filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//"));
    expect(codeLines.join("\n")).not.toContain('id: "fallback"');
  });
});
