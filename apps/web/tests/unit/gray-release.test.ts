/**
 * 灰度上线领域逻辑单测（纯函数，无 IO）
 *
 * 覆盖四类控制：功能开关分桶、指标判据、影子比对、回滚窗口。
 */

import { describe, it, expect } from "vitest";

import {
  FLAG_REGISTRY,
  GRAY_STAGES,
  GrayFlagError,
  clampPercent,
  isWithinRollbackWindow,
  requireFlag,
  resolveFlag,
  stableBucket,
  summarizeResolutions,
  type FlagDefinition,
  type FlagRule,
} from "@/lib/gray/feature-flags";
import {
  decideStageAction,
  evaluateGate,
  nextStage,
  previousStage,
  safeRate,
  type GrayMetricsInput,
} from "@/lib/gray/metrics";
import {
  aggregateShadowDiffRate,
  classifyDualWriteError,
  compareShadowRecords,
  criticalDiffs,
  type ShadowRecord,
} from "@/lib/gray/shadow";

// ------------------------------------------------------------
// 功能开关
// ------------------------------------------------------------

describe("灰度开关：稳定分桶", () => {
  it("同一租户多次分桶结果一致，且落在 0-99", () => {
    for (const tenantId of ["t-1", "t-2", "tenant-abc", "租户-中文"]) {
      const a = stableBucket(tenantId);
      const b = stableBucket(tenantId);
      expect(a).toBe(b);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(100);
    }
  });

  it("不同租户分桶有差异（不是常量函数）", () => {
    const buckets = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(stableBucket));
    expect(buckets.size).toBeGreaterThan(1);
  });
});

describe("灰度开关：解析优先级", () => {
  const def: FlagDefinition = {
    key: "erp.trade.closure",
    name: "交易闭环",
    description: "test",
    minStage: "S2",
    write: true,
  };

  const enabledRule: FlagRule = { enabled: true, percent: 100 };

  it("未落库规则按关闭处理（fail-closed）", () => {
    const r = resolveFlag(def, undefined, { tenantId: "t-1", stage: "S4" });
    expect(r.enabled).toBe(false);
    expect(r.source).toBe("registry-default");
  });

  it("阶段不足时即使命中白名单也不放开", () => {
    const r = resolveFlag(
      def,
      { enabled: true, tenantAllowlist: ["t-1"] },
      { tenantId: "t-1", stage: "S1" }
    );
    expect(r.enabled).toBe(false);
    expect(r.source).toBe("stage-gate");
  });

  it("黑名单优先级高于白名单", () => {
    const r = resolveFlag(
      def,
      { enabled: true, tenantAllowlist: ["t-1"], tenantBlocklist: ["t-1"] },
      { tenantId: "t-1", stage: "S2" }
    );
    expect(r.enabled).toBe(false);
    expect(r.source).toBe("blocklist");
  });

  it("命中租户白名单即放行", () => {
    const r = resolveFlag(def, { enabled: true, tenantAllowlist: ["t-1"] }, { tenantId: "t-1", stage: "S2" });
    expect(r.enabled).toBe(true);
    expect(r.source).toBe("allowlist");
  });

  it("命中店铺 / 仓库白名单即放行（按业务对象放量）", () => {
    const byShop = resolveFlag(
      def,
      { enabled: true, shopAllowlist: ["shop-9"] },
      { tenantId: "t-1", stage: "S2", shopIds: ["shop-9"] }
    );
    expect(byShop.enabled).toBe(true);

    const byWarehouse = resolveFlag(
      def,
      { enabled: true, warehouseAllowlist: ["wh_main"] },
      { tenantId: "t-1", stage: "S2", warehouseIds: ["wh_main"] }
    );
    expect(byWarehouse.enabled).toBe(true);
  });

  it("缺少租户上下文时按关闭处理", () => {
    const r = resolveFlag(def, enabledRule, { stage: "S4" });
    expect(r.enabled).toBe(false);
    expect(r.source).toBe("no-context");
  });

  it("放量 0% 关闭、100% 全开", () => {
    expect(resolveFlag(def, { enabled: true, percent: 0 }, { tenantId: "t-1", stage: "S2" }).enabled).toBe(false);
    expect(resolveFlag(def, { enabled: true, percent: 100 }, { tenantId: "t-1", stage: "S2" }).enabled).toBe(true);
  });

  it("中间档放量对同一租户结果稳定", () => {
    const rule: FlagRule = { enabled: true, percent: 50 };
    const first = resolveFlag(def, rule, { tenantId: "tenant-stable", stage: "S3" });
    const second = resolveFlag(def, rule, { tenantId: "tenant-stable", stage: "S3" });
    expect(first.enabled).toBe(second.enabled);
    expect(first.reason).toBe(second.reason);
  });

  it("非法百分比一律归 0，不会意外打开开关", () => {
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(-10)).toBe(0);
    expect(clampPercent(1000)).toBe(100);
    expect(clampPercent("abc")).toBe(0);
  });

  it("requireFlag 在关闭时抛出显式错误", () => {
    const closed = resolveFlag(def, undefined, { tenantId: "t-1", stage: "S4" });
    expect(() => requireFlag(closed)).toThrow(GrayFlagError);
  });

  it("登记表覆盖四个阶段能力，写开关最低阶段不早于 S2", () => {
    const writes = Object.values(FLAG_REGISTRY).filter((d) => d.write);
    expect(writes.length).toBeGreaterThan(0);
    for (const d of writes) {
      expect(GRAY_STAGES.indexOf(d.minStage)).toBeGreaterThanOrEqual(GRAY_STAGES.indexOf("S1"));
    }
  });

  it("summarizeResolutions 汇总启用/禁用与写能力", () => {
    const summary = summarizeResolutions([
      resolveFlag(FLAG_REGISTRY["erp.shadow.read"], { enabled: true, percent: 100 }, { tenantId: "t", stage: "S1" }),
      resolveFlag(FLAG_REGISTRY["erp.trade.closure"], undefined, { tenantId: "t", stage: "S1" }),
    ]);
    expect(summary.enabled).toEqual(["erp.shadow.read"]);
    expect(summary.disabled).toEqual(["erp.trade.closure"]);
    expect(summary.writeEnabled).toBe(false);
  });

  it("writeEnabled 表示写能力全开：任一写开关关闭即为 false", () => {
    const partiallyOpen = summarizeResolutions([
      // 已开放：库存流水（S1 写开关）
      resolveFlag(FLAG_REGISTRY["erp.inventory.ledger"], { enabled: true, percent: 100 }, { tenantId: "t", stage: "S1" }),
      // 未开放：交易闭环（minStage=S2，当前 S1 被阶段闸门拦下）
      resolveFlag(FLAG_REGISTRY["erp.trade.closure"], { enabled: true, percent: 100 }, { tenantId: "t", stage: "S1" }),
    ]);
    expect(partiallyOpen.writeEnabled).toBe(false);

    const fullyOpen = summarizeResolutions([
      resolveFlag(FLAG_REGISTRY["erp.inventory.ledger"], { enabled: true, percent: 100 }, { tenantId: "t", stage: "S2" }),
      resolveFlag(FLAG_REGISTRY["erp.trade.closure"], { enabled: true, percent: 100 }, { tenantId: "t", stage: "S2" }),
    ]);
    expect(fullyOpen.writeEnabled).toBe(true);
  });
});

// ------------------------------------------------------------
// 指标判据
// ------------------------------------------------------------

const healthyMetrics: GrayMetricsInput = {
  orderTotal: 1000,
  orderSucceeded: 998,
  inventoryTotalSku: 100,
  inventoryMismatchSku: 0,
  settlementTotalAmount: 100000,
  settlementUnmatchedAmount: 10,
  duplicateDocuments: 0,
  interfaceCalls: 5000,
  interfaceErrors: 20,
  ordersNeedingManual: 10,
  backfillDocuments: 0,
};

describe("灰度判据：阈值与硬闸门", () => {
  it("全部达标时 pass，并推进阶段", () => {
    const gate = evaluateGate(healthyMetrics);
    expect(gate.verdict).toBe("pass");
    expect(gate.breaches).toHaveLength(0);

    const decision = decideStageAction("S2", gate);
    expect(decision.action).toBe("advance");
    expect(decision.target).toBe("S3");
  });

  it("库存差异率非 0 直接回滚（硬闸门，无容差）", () => {
    const gate = evaluateGate({ ...healthyMetrics, inventoryMismatchSku: 1 });
    expect(gate.verdict).toBe("rollback");
    expect(gate.breaches.map((b) => b.key)).toContain("inventoryDiffRate");
    expect(decideStageAction("S3", gate)).toMatchObject({ action: "rollback", target: "S2" });
  });

  it("出现重复单据直接回滚（硬闸门）", () => {
    const gate = evaluateGate({ ...healthyMetrics, duplicateDocuments: 2 });
    expect(gate.verdict).toBe("rollback");
    expect(gate.breaches.map((b) => b.key)).toContain("duplicateDocuments");
  });

  it("订单成功率 99.2% 进入观察档而非回滚", () => {
    const gate = evaluateGate({ ...healthyMetrics, orderSucceeded: 992 });
    expect(gate.verdict).toBe("warn");
    expect(decideStageAction("S2", gate).action).toBe("hold");
  });

  it("订单成功率低于 99% 触发回滚", () => {
    const gate = evaluateGate({ ...healthyMetrics, orderSucceeded: 980 });
    expect(gate.verdict).toBe("rollback");
  });

  it("财务对账差异率 0.3% 警告、0.8% 回滚", () => {
    const warn = evaluateGate({ ...healthyMetrics, settlementUnmatchedAmount: 300 });
    expect(warn.verdict).toBe("warn");

    const rollback = evaluateGate({ ...healthyMetrics, settlementUnmatchedAmount: 800 });
    expect(rollback.verdict).toBe("rollback");
  });

  it("人工介入率上升只告警不单独回滚", () => {
    const gate = evaluateGate({ ...healthyMetrics, ordersNeedingManual: 30 }, { previousManualRate: 1 });
    expect(gate.readings.find((r) => r.key === "manualRate")?.verdict).toBe("warn");
    expect(gate.verdict).toBe("warn");
  });

  it("分母为 0 时比率归 0，不会算出 Infinity 造成误回滚", () => {
    expect(safeRate(1, 0)).toBe(0);
    expect(safeRate(0, 0)).toBe(0);
    const gate = evaluateGate({
      ...healthyMetrics,
      orderTotal: 0,
      orderSucceeded: 0,
      inventoryTotalSku: 0,
      inventoryMismatchSku: 0,
      interfaceCalls: 0,
      interfaceErrors: 0,
    });
    expect(gate.verdict).toBe("pass");
  });
});

describe("灰度判据：阶段推进边界", () => {
  it("S0 命中回滚判据时无处可退，原地停住并提示人工介入", () => {
    const gate = evaluateGate({ ...healthyMetrics, duplicateDocuments: 1 });
    const decision = decideStageAction("S0", gate);
    expect(decision.action).toBe("hold");
    expect(decision.target).toBeNull();
    expect(decision.reason).toContain("人工介入");
  });

  it("S4 达标时保持全量，不再推进", () => {
    const gate = evaluateGate(healthyMetrics);
    const decision = decideStageAction("S4", gate);
    expect(decision.action).toBe("hold");
    expect(decision.target).toBeNull();
  });

  it("阶段推进/回退序列正确", () => {
    expect(nextStage("S0")).toBe("S1");
    expect(nextStage("S4")).toBeNull();
    expect(previousStage("S1")).toBe("S0");
    expect(previousStage("S0")).toBeNull();
  });
});

// ------------------------------------------------------------
// 影子双跑
// ------------------------------------------------------------

describe("影子双跑：逐笔比对", () => {
  const primary: ShadowRecord[] = [
    { key: "SKU-A::wh_main", dimension: "inventory", quantity: 100 },
    { key: "SKU-B::wh_main", dimension: "inventory", quantity: 50 },
    { key: "SKU-C::wh_main", dimension: "inventory", quantity: 20 },
  ];

  it("完全一致时差异率为 0", () => {
    const result = compareShadowRecords(primary, primary);
    expect(result.diffCount).toBe(0);
    expect(result.diffRate).toBe(0);
    expect(result.matchedCount).toBe(3);
  });

  it("能识别新系统漏记 / 多记 / 数值不一致", () => {
    const shadow: ShadowRecord[] = [
      { key: "SKU-A::wh_main", dimension: "inventory", quantity: 100 },
      { key: "SKU-B::wh_main", dimension: "inventory", quantity: 45 },
      { key: "SKU-D::wh_main", dimension: "inventory", quantity: 7 },
    ];
    const result = compareShadowRecords(primary, shadow);
    const byType = new Map(result.diffs.map((d) => [d.key, d.type]));

    expect(byType.get("SKU-B::wh_main")).toBe("value_mismatch");
    expect(byType.get("SKU-C::wh_main")).toBe("missing_in_shadow");
    expect(byType.get("SKU-D::wh_main")).toBe("missing_in_primary");
    expect(result.matchedCount).toBe(1);
    expect(result.diffRate).toBe(75);
  });

  it("浮点尾差在容差内不算差异", () => {
    const result = compareShadowRecords(
      [{ key: "K", dimension: "finance", amount: 0.1 + 0.2 }],
      [{ key: "K", dimension: "finance", amount: 0.3 }]
    );
    expect(result.diffCount).toBe(0);
  });

  it("「新系统多记」被单独标出（会导致超卖，需优先核对）", () => {
    const result = compareShadowRecords(
      [{ key: "K1", dimension: "inventory", quantity: 1 }],
      [
        { key: "K1", dimension: "inventory", quantity: 1 },
        { key: "K2", dimension: "inventory", quantity: 5 },
      ]
    );
    expect(criticalDiffs(result).map((d) => d.key)).toEqual(["K2"]);
  });

  it("空集合不产生除零差异率", () => {
    expect(compareShadowRecords([], []).diffRate).toBe(0);
  });

  it("多维度差异率按并集笔数加权合并", () => {
    const a = compareShadowRecords(
      [{ key: "1", dimension: "inventory", quantity: 1 }],
      [{ key: "1", dimension: "inventory", quantity: 1 }]
    );
    const b = compareShadowRecords(
      [
        { key: "2", dimension: "order", amount: 1 },
        { key: "3", dimension: "order", amount: 1 },
      ],
      [{ key: "2", dimension: "order", amount: 1 }]
    );
    expect(aggregateShadowDiffRate([a, b])).toBe(33.3333);
  });

  it("含数值不一致时合并差异率仍按真实并集加权", () => {
    // K1 两边都有但数值不同：并集 1 笔、差异 1 笔。
    // 若误用 primaryCount + shadowCount - matchedCount，并集会算成 2，差异率被稀释为 33.3333。
    const mismatch = compareShadowRecords(
      [{ key: "K1", dimension: "inventory", quantity: 10 }],
      [{ key: "K1", dimension: "inventory", quantity: 8 }]
    );
    const matched = compareShadowRecords(
      [{ key: "K2", dimension: "order", amount: 1 }],
      [{ key: "K2", dimension: "order", amount: 1 }]
    );
    expect(aggregateShadowDiffRate([mismatch, matched])).toBe(50);
  });
});

describe("影子双跑：双写失败处置", () => {
  it("业务性拒绝不进死信（重放无意义）", () => {
    const outcome = classifyDualWriteError({ status: 409, message: "状态冲突" });
    expect(outcome.status).toBe("rejected");
    expect(outcome.retryable).toBe(false);
  });

  it("系统性失败进死信等待重放", () => {
    const outcome = classifyDualWriteError({ status: 503, message: "DB 不可用" });
    expect(outcome.status).toBe("deferred");
    expect(outcome.retryable).toBe(true);
  });

  it("限流 429 视为可重试", () => {
    expect(classifyDualWriteError({ status: 429 }).retryable).toBe(true);
  });

  it("无错误即视为写入成功", () => {
    expect(classifyDualWriteError(null).status).toBe("applied");
  });
});

// ------------------------------------------------------------
// 回滚窗口
// ------------------------------------------------------------

describe("回滚窗口", () => {
  const now = Date.parse("2026-10-01T12:00:00.000Z");

  it("窗口内允许回滚", () => {
    expect(isWithinRollbackWindow("2026-10-01T06:00:00.000Z", 72, now)).toBe(true);
  });

  it("超出窗口不允许回滚", () => {
    expect(isWithinRollbackWindow("2026-09-20T00:00:00.000Z", 72, now)).toBe(false);
  });

  it("时间戳缺失按超窗处理（宁可要人工确认）", () => {
    expect(isWithinRollbackWindow(null, 72, now)).toBe(false);
    expect(isWithinRollbackWindow("", 72, now)).toBe(false);
  });
});
