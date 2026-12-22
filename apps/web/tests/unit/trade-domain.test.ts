/**
 * 交易闭环领域逻辑单测（纯函数，零 IO）
 *
 * 覆盖：通用状态机、订单/采购/发货状态机、金额与多币种、
 * 成本分摊（最大余数法）、利润口径、结算对账差异分类。
 */

import { describe, it, expect } from "vitest";

import {
  assertTransition,
  canTransition,
  nextStates,
  isTerminal,
  StateTransitionError,
  type StateMachine,
} from "@/lib/trade/state-machine";
import {
  ORDER_STATE_MACHINE,
  occupiesStock,
  orderInventoryEffects,
  isOrderStatus,
} from "@/lib/trade/order-status";
import { PURCHASE_STATE_MACHINE, canReceive, isPurchaseStatus } from "@/lib/trade/purchase-status";
import { SHIPMENT_STATE_MACHINE, isOutboundDone, isShipmentStatus } from "@/lib/trade/shipment-status";
import { roundMoney, sumMoney, convertToBase, assertPositiveRate, MoneyError } from "@/lib/trade/money";
import { allocateCost } from "@/lib/trade/cost-allocation";
import { computeProfit, computeSkuProfit } from "@/lib/trade/profit";
import { reconcileSettlements } from "@/lib/trade/settlement";

// ------------------------------------------------------------
// 通用状态机
// ------------------------------------------------------------

const demo: StateMachine<"a" | "b" | "c"> = {
  name: "示例",
  states: ["a", "b", "c"],
  initial: "a",
  terminal: ["c"],
  transitions: { a: ["b"], b: ["c"], c: [] },
};

describe("通用状态机", () => {
  it("合法迁移不抛错", () => {
    expect(() => assertTransition(demo, "a", "b")).not.toThrow();
    expect(canTransition(demo, "a", "b")).toBe(true);
  });

  it("非法迁移抛 STATE_TRANSITION_INVALID，并给出合法去向提示", () => {
    try {
      assertTransition(demo, "a", "c");
      throw new Error("应当抛错");
    } catch (error) {
      expect(error).toBeInstanceOf(StateTransitionError);
      expect((error as StateTransitionError).code).toBe("STATE_TRANSITION_INVALID");
      expect((error as Error).message).toContain("合法去向");
    }
  });

  it("原状态等于目标状态视为 NOOP", () => {
    try {
      assertTransition(demo, "a", "a");
      throw new Error("应当抛错");
    } catch (error) {
      expect((error as StateTransitionError).code).toBe("STATE_NOOP");
    }
  });

  it("未知状态抛 STATE_UNKNOWN", () => {
    try {
      assertTransition(demo, "x" as any, "b");
      throw new Error("应当抛错");
    } catch (error) {
      expect((error as StateTransitionError).code).toBe("STATE_UNKNOWN");
    }
  });

  it("终态不可迁出", () => {
    expect(nextStates(demo, "c")).toHaveLength(0);
    expect(isTerminal(demo, "c")).toBe(true);
    expect(canTransition(demo, "c", "a")).toBe(false);
  });
});

// ------------------------------------------------------------
// 业务状态机
// ------------------------------------------------------------

describe("订单状态机", () => {
  it("主链合法、跨状态直改被拒", () => {
    expect(() => assertTransition(ORDER_STATE_MACHINE, "pending_review", "pending_process")).not.toThrow();
    expect(() => assertTransition(ORDER_STATE_MACHINE, "pending_review", "shipped")).toThrow();
  });

  it("审核通过锁库存、取消释放锁定、发货后不再动锁定", () => {
    expect(orderInventoryEffects("pending_review", "pending_process")).toEqual(["sale_reserve"]);
    expect(orderInventoryEffects("picking", "cancelled")).toEqual(["sale_release"]);
    expect(orderInventoryEffects("shipped", "completed")).toEqual([]);
  });

  it("occupiesStock 覆盖已占用库存的状态", () => {
    expect(occupiesStock("pending_process")).toBe(true);
    expect(occupiesStock("picking")).toBe(true);
    expect(occupiesStock("pending_review")).toBe(false);
  });

  it("isOrderStatus 识别合法值", () => {
    expect(isOrderStatus("refunded")).toBe(true);
    expect(isOrderStatus("nope")).toBe(false);
  });
});

describe("采购 / 发货状态机", () => {
  it("采购单只有已确认后允许收货", () => {
    expect(canReceive("confirmed")).toBe(true);
    expect(canReceive("partially_received")).toBe(true);
    expect(canReceive("draft")).toBe(false);
    expect(canReceive("pending_approval")).toBe(false);
    expect(isPurchaseStatus("received")).toBe(true);
  });

  it("采购单草稿不能直接确认（须先待审）", () => {
    expect(() => assertTransition(PURCHASE_STATE_MACHINE, "draft", "confirmed")).toThrow();
  });

  it("发货单发货后视为已出库", () => {
    expect(isOutboundDone("shipped")).toBe(true);
    expect(isOutboundDone("returned")).toBe(true);
    expect(isOutboundDone("packed")).toBe(false);
    expect(isShipmentStatus("picking")).toBe(true);
    expect(() => assertTransition(SHIPMENT_STATE_MACHINE, "pending", "shipped")).toThrow();
  });
});

// ------------------------------------------------------------
// 金额
// ------------------------------------------------------------

describe("金额处理", () => {
  it("roundMoney 归一到分，非有限数归 0", () => {
    expect(roundMoney(1.239)).toBe(1.24);
    expect(roundMoney(1.004)).toBe(1);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(Number.NaN)).toBe(0);
    expect(roundMoney(Infinity)).toBe(0);
  });

  it("sumMoney 消除浮点累加尾差", () => {
    expect(sumMoney([0.1, 0.2, 0.3])).toBe(0.6);
  });

  it("convertToBase 折算并拒绝非正汇率", () => {
    expect(convertToBase(100, 7.2)).toBe(720);
    expect(() => assertPositiveRate(0)).toThrow(MoneyError);
    expect(() => assertPositiveRate(-1)).toThrow(MoneyError);
    expect(() => assertPositiveRate(Number.NaN)).toThrow(MoneyError);
  });
});

// ------------------------------------------------------------
// 成本分摊
// ------------------------------------------------------------

describe("成本分摊（最大余数法）", () => {
  it("按重量分摊，明细之和严格等于总额", () => {
    const out = allocateCost(100, [
      { sku: "A", weight: 1 },
      { sku: "B", weight: 1 },
      { sku: "C", weight: 1 },
    ], "weight");
    const sum = out.items.reduce((s, i) => s + i.allocated, 0);
    expect(Number(sum.toFixed(2))).toBe(100);
    // 100 / 3 = 33.33...，最大余数法把多出的 1 分给其中一个
    expect(out.items.map((i) => i.allocated).sort()).toEqual([33.33, 33.33, 33.34]);
  });

  it("同一 SKU 多行先聚合再分摊", () => {
    const out = allocateCost(30, [
      { sku: "A", quantity: 1 },
      { sku: "A", quantity: 2 },
      { sku: "B", quantity: 3 },
    ], "quantity");
    expect(out.items).toHaveLength(2);
    expect(out.items.find((i) => i.sku === "A")!.allocated).toBe(15);
    expect(out.items.find((i) => i.sku === "B")!.allocated).toBe(15);
  });

  it("基准全为 0 时退化为均摊并标记 fallback", () => {
    const out = allocateCost(10, [{ sku: "A" }, { sku: "B" }], "weight");
    expect(out.fallback).toBe(true);
    expect(out.items.reduce((s, i) => s + i.allocated, 0)).toBe(10);
  });

  it("onZeroBasis=error 时零基准直接报错", () => {
    expect(() => allocateCost(10, [{ sku: "A" }], "weight", { onZeroBasis: "error" })).toThrow();
  });
});

// ------------------------------------------------------------
// 利润口径
// ------------------------------------------------------------

describe("利润口径", () => {
  it("毛利与净利按固定公式计算，明细之和等于汇总", () => {
    const r = computeProfit({
      revenue: 1000,
      productCost: 400,
      firstLegFreight: 100,
      platformFee: 80,
      adSpend: 50,
      storageFee: 20,
      refund: 10,
    });
    expect(r.grossProfit).toBe(500);
    expect(r.netProfit).toBe(340);
    expect(r.grossMargin).toBe(0.5);
    expect(r.netMargin).toBe(0.34);
  });

  it("收入为 0 时利润率返回 null，不产生除零", () => {
    const r = computeProfit({
      revenue: 0,
      productCost: 0,
      firstLegFreight: 0,
      platformFee: 0,
      adSpend: 0,
      storageFee: 0,
      refund: 0,
    });
    expect(r.grossMargin).toBeNull();
    expect(r.netMargin).toBeNull();
  });

  it("computeSkuProfit 按 SKU 汇总", () => {
    const rows = computeSkuProfit([
      { sku: "A", revenue: 100, productCost: 40, firstLegFreight: 10 },
      { sku: "A", revenue: 100, productCost: 40, firstLegFreight: 10 },
      { sku: "B", revenue: 50, productCost: 50, firstLegFreight: 0 },
    ]);
    const a = rows.find((r) => r.sku === "A")!;
    expect(a.revenue).toBe(200);
    expect(a.grossProfit).toBe(100);
    const b = rows.find((r) => r.sku === "B")!;
    expect(b.grossProfit).toBe(0);
  });
});

// ------------------------------------------------------------
// 结算对账
// ------------------------------------------------------------

describe("结算对账", () => {
  const asOf = new Date("2026-10-01T00:00:00Z");

  it("金额一致判为 matched", () => {
    const { items, stats } = reconcileSettlements(
      [{ orderNumber: "SO-1", amount: 100, occurredAt: "2026-09-20T00:00:00Z" }],
      [{ orderNumber: "SO-1", amount: 100, settledAt: "2026-09-25T00:00:00Z" }],
      { asOf }
    );
    expect(items[0].matched).toBe(true);
    expect(stats.diffCount).toBe(0);
    expect(stats.diffRate).toBe(0);
  });

  it("金额不符归为 amount_diff", () => {
    const { items } = reconcileSettlements(
      [{ orderNumber: "SO-2", amount: 100, occurredAt: "2026-09-20T00:00:00Z" }],
      [{ orderNumber: "SO-2", amount: 90, settledAt: "2026-09-25T00:00:00Z" }],
      { asOf }
    );
    expect(items[0].diffType).toBe("amount_diff");
    expect(items[0].diff).toBe(10);
  });

  it("超出结算窗口仍无回款归为 missing_settlement，未超期归为 time_lag", () => {
    const overdue = reconcileSettlements(
      [{ orderNumber: "SO-3", amount: 100, occurredAt: "2026-06-01T00:00:00Z" }],
      [],
      { asOf, lagDays: 30 }
    );
    expect(overdue.items[0].diffType).toBe("missing_settlement");

    const lagging = reconcileSettlements(
      [{ orderNumber: "SO-4", amount: 100, occurredAt: "2026-09-29T00:00:00Z" }],
      [],
      { asOf, lagDays: 30 }
    );
    expect(lagging.items[0].diffType).toBe("time_lag");
  });

  it("有回款无订单归为 missing_order，并计入差异率", () => {
    const { items, stats } = reconcileSettlements(
      [],
      [{ orderNumber: "SO-5", amount: 200, settledAt: "2026-09-25T00:00:00Z" }],
      { asOf }
    );
    expect(items[0].diffType).toBe("missing_order");
    expect(stats.totalSettledAmount).toBe(200);
    expect(stats.diffRate).toBe(1);
  });
});
