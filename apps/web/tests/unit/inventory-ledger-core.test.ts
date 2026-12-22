/**
 * 库存流水内核（纯逻辑）单元测试
 *
 * 覆盖三块最容易被改坏的地方：
 *   1. 变动规则展开（一次动作 → 多条有符号流水）
 *   2. 余额派生（available = on_hand - reserved）
 *   3. 对账口径（差异判定 / 单边漏记）
 */

import { describe, it, expect } from "vitest";
import {
  BUCKETS,
  MOVEMENT_RULES,
  MOVEMENT_TYPES,
  InventoryError,
  assembleBalance,
  computeBalance,
  computeBalances,
  isMovementType,
  planEntries,
  reconcileBalances,
  roundQty,
  validateNonNegative,
  type InventoryBalance,
} from "@/lib/inventory/ledger-core";

function balance(partial: Partial<InventoryBalance> & { sku: string; warehouseId: string }): InventoryBalance {
  return assembleBalance(partial.sku, partial.warehouseId, {
    on_hand: partial.onHand ?? 0,
    reserved: partial.reserved ?? 0,
    in_transit: partial.inTransit ?? 0,
  });
}

describe("变动规则表", () => {
  it("每个变动类型都定义了至少一个桶，且符号只有 ±1", () => {
    for (const type of MOVEMENT_TYPES) {
      const rule = MOVEMENT_RULES[type];
      expect(Object.keys(rule).length, `${type} 未定义桶规则`).toBeGreaterThan(0);
      for (const sign of Object.values(rule)) {
        expect([1, -1]).toContain(sign);
      }
    }
  });

  it("可用量不是可写入的桶（它只能被派生）", () => {
    expect(BUCKETS).toEqual(["on_hand", "reserved", "in_transit"]);
    expect(BUCKETS as readonly string[]).not.toContain("available");
  });
});

describe("planEntries：一次动作展开为多条有符号流水", () => {
  it("采购入库：单条 +在库，成本计入", () => {
    const entries = planEntries({
      movementType: "purchase_in",
      sku: "SKU-1",
      warehouseId: "wh_main",
      quantity: 10,
      unitCost: 5,
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ bucket: "on_hand", quantity: 10, totalCost: 50 });
  });

  it("销售锁定：只增加锁定，不动在库", () => {
    const entries = planEntries({ movementType: "sale_reserve", sku: "SKU-1", warehouseId: "wh_main", quantity: 3 });
    expect(entries).toEqual([
      expect.objectContaining({ bucket: "reserved", quantity: 3 }),
    ]);
  });

  it("锁定出库：锁定与在库同时扣减（两条流水，同一次动作）", () => {
    const entries = planEntries({ movementType: "ship_reserved", sku: "SKU-1", warehouseId: "wh_main", quantity: 3 });
    const byBucket = Object.fromEntries(entries.map((e) => [e.bucket, e.quantity]));
    expect(byBucket).toEqual({ reserved: -3, on_hand: -3 });
  });

  it("在途到货：在途转在库（一负一正）", () => {
    const entries = planEntries({ movementType: "transit_received", sku: "SKU-1", warehouseId: "wh_main", quantity: 8 });
    const byBucket = Object.fromEntries(entries.map((e) => [e.bucket, e.quantity]));
    expect(byBucket).toEqual({ in_transit: -8, on_hand: 8 });
  });

  it("负数行不重复计成本，避免同一动作成本被算两次", () => {
    const entries = planEntries({
      movementType: "ship_reserved",
      sku: "SKU-1",
      warehouseId: "wh_main",
      quantity: 2,
      unitCost: 9,
    });
    expect(entries.every((e) => e.totalCost === 0)).toBe(true);
  });

  it("数量必须为正数（方向由变动类型决定）", () => {
    expect(() =>
      planEntries({ movementType: "purchase_in", sku: "S", warehouseId: "W", quantity: -1 })
    ).toThrow(InventoryError);
    expect(() =>
      planEntries({ movementType: "purchase_in", sku: "S", warehouseId: "W", quantity: 0 })
    ).toThrow(InventoryError);
  });

  it("未知变动类型 / 缺失 sku 直接拒绝", () => {
    expect(() =>
      planEntries({ movementType: "nope" as any, sku: "S", warehouseId: "W", quantity: 1 })
    ).toThrow(InventoryError);
    expect(() =>
      planEntries({ movementType: "purchase_in", sku: "", warehouseId: "W", quantity: 1 })
    ).toThrow(InventoryError);
  });

  it("isMovementType 只认白名单", () => {
    expect(isMovementType("purchase_in")).toBe(true);
    expect(isMovementType("Purchase_In")).toBe(false);
    expect(isMovementType(undefined)).toBe(false);
  });
});

describe("余额聚合", () => {
  it("available = on_hand - reserved，在途独立", () => {
    const rows = [
      { sku: "A", warehouseId: "W1", bucket: "on_hand" as const, quantity: 100 },
      { sku: "A", warehouseId: "W1", bucket: "reserved" as const, quantity: 30 },
      { sku: "A", warehouseId: "W1", bucket: "in_transit" as const, quantity: 7 },
    ];
    const [b] = computeBalances(rows);
    expect(b).toEqual({ sku: "A", warehouseId: "W1", onHand: 100, reserved: 30, available: 70, inTransit: 7 });
  });

  it("按 SKU × 仓库 分组，且结果顺序稳定", () => {
    const rows = [
      { sku: "B", warehouseId: "W2", bucket: "on_hand" as const, quantity: 1 },
      { sku: "A", warehouseId: "W2", bucket: "on_hand" as const, quantity: 2 },
      { sku: "A", warehouseId: "W1", bucket: "on_hand" as const, quantity: 3 },
    ];
    const result = computeBalances(rows);
    expect(result.map((b) => `${b.sku}@${b.warehouseId}`)).toEqual(["A@W1", "A@W2", "B@W2"]);
  });

  it("浮点累加误差被归一，不产生 1e-16 级假差异", () => {
    const rows = [
      { sku: "A", warehouseId: "W1", bucket: "on_hand" as const, quantity: 0.1 },
      { sku: "A", warehouseId: "W1", bucket: "on_hand" as const, quantity: 0.2 },
    ];
    const [b] = computeBalances(rows);
    expect(b.onHand).toBe(0.3);
    expect(roundQty(0.1 + 0.2)).toBe(0.3);
  });

  it("无流水的单点余额返回全 0，而不是 undefined", () => {
    expect(computeBalance([], "X", "W9")).toEqual({
      sku: "X",
      warehouseId: "W9",
      onHand: 0,
      reserved: 0,
      available: 0,
      inTransit: 0,
    });
  });
});

describe("负库存校验", () => {
  it("超卖（可用为负）会被报出", () => {
    const violations = validateNonNegative(balance({ sku: "A", warehouseId: "W1", onHand: 5, reserved: 8 }));
    expect(violations.map((v) => v.bucket)).toContain("available");
  });

  it("在途为负默认不报（历史补单场景），可通过开关打开", () => {
    const b = balance({ sku: "A", warehouseId: "W1", inTransit: -3 });
    expect(validateNonNegative(b)).toHaveLength(0);
    expect(validateNonNegative(b, { allowNegativeInTransit: false }).map((v) => v.bucket)).toContain("in_transit");
  });

  it("正常余额无告警", () => {
    expect(validateNonNegative(balance({ sku: "A", warehouseId: "W1", onHand: 10, reserved: 2 }))).toEqual([]);
  });
});

describe("对账", () => {
  it("完全一致 → 全部 ok", () => {
    const ledger = [balance({ sku: "A", warehouseId: "W1", onHand: 10, reserved: 2 })];
    const snap = [balance({ sku: "A", warehouseId: "W1", onHand: 10, reserved: 2 })];
    const items = reconcileBalances(ledger, snap);
    expect(items).toHaveLength(1);
    expect(items[0].status).toBe("ok");
    expect(items[0].diff).toBe(0);
  });

  it("数量不一致 → mismatch，diff = 应有 - 实际", () => {
    const ledger = [balance({ sku: "A", warehouseId: "W1", onHand: 15 })];
    const snap = [balance({ sku: "A", warehouseId: "W1", onHand: 10 })];
    const [item] = reconcileBalances(ledger, snap);
    expect(item.status).toBe("mismatch");
    expect(item.diff).toBe(5);
    expect(JSON.parse(item.detail).onHand).toEqual({ expected: 15, actual: 10, diff: 5 });
  });

  it("仅流水有 → 视为对方漏记；仅对方有 → 视为流水漏记", () => {
    const ledger = [balance({ sku: "A", warehouseId: "W1", onHand: 4 })];
    const snap = [balance({ sku: "B", warehouseId: "W1", onHand: 6 })];
    const items = reconcileBalances(ledger, snap);
    expect(items).toHaveLength(2);
    expect(items.every((i) => i.status === "mismatch")).toBe(true);
    expect(items.find((i) => i.sku === "A")).toMatchObject({ expected: 4, actual: 0 });
    expect(items.find((i) => i.sku === "B")).toMatchObject({ expected: 0, actual: 6 });
  });

  it("在途差异也能被识别（不只看在库）", () => {
    const ledger = [balance({ sku: "A", warehouseId: "W1", onHand: 10, inTransit: 5 })];
    const snap = [balance({ sku: "A", warehouseId: "W1", onHand: 10, inTransit: 0 })];
    const [item] = reconcileBalances(ledger, snap);
    expect(item.status).toBe("mismatch");
    expect(item.diff).toBe(0);
    expect(JSON.parse(item.detail).inTransit.diff).toBe(5);
  });
});
