/**
 * 模块一 逻辑保护 —— 单元测试
 *
 * 覆盖三件事：
 *   1. 分层许可清单与「客户端边界」静态检查（防止商业层算法漏进浏览器包）
 *   2. 服务端专属守卫
 *   3. 交付层授权校验与只读降级（含 strict/lenient 两种口径）
 *
 * 最后一项会对**真实 src 目录**做全仓扫描，属于可长期保留的回归闸门。
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  PROTECTED_MODULES,
  TIERS,
  extractModuleSpecifiers,
  findBoundaryViolations,
  isClientModule,
  isClientVisibleTier,
  resolveSpecifier,
  type SourceFile,
} from "@/lib/licensing/tiers";
import { LicensingError, assertServerOnly, isServerRuntime } from "@/lib/licensing/server-only";
import {
  assertFeature,
  assertWritable,
  clearLicenseCache,
  createLicenseToken,
  getLicenseInfo,
  isReadOnly,
  verifyLicenseToken,
  type LicensePayload,
} from "@/lib/licensing/license";

const SECRET = "unit-test-secret";

function payload(overrides: Partial<LicensePayload> = {}): LicensePayload {
  return {
    licensee: "ACME",
    plan: "enterprise",
    features: ["*"],
    issuedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("分层许可结构", () => {
  it("三层齐全，且只有开源层允许进入浏览器包", () => {
    expect(Object.keys(TIERS).sort()).toEqual(["commercial", "delivery", "open_source"]);
    expect(isClientVisibleTier("open_source")).toBe(true);
    expect(isClientVisibleTier("commercial")).toBe(false);
    expect(isClientVisibleTier("delivery")).toBe(false);
  });

  it("受保护模块一律不在开源层", () => {
    expect(PROTECTED_MODULES.length).toBeGreaterThan(0);
    for (const mod of PROTECTED_MODULES) {
      expect(mod.tier, `${mod.id} 不应登记为开源层`).not.toBe("open_source");
      expect(mod.rationale.length).toBeGreaterThan(0);
      expect(mod.path.startsWith("/")).toBe(false);
    }
  });
});

describe("客户端边界识别", () => {
  it('识别 "use client" 指令（允许前置注释与空行）', () => {
    expect(isClientModule(`"use client";\nimport x from "y";`)).toBe(true);
    expect(isClientModule(`'use client'\nexport default 1;`)).toBe(true);
    expect(isClientModule(`// 说明注释\n/* 块注释 */\n"use client";\n`)).toBe(true);
  });

  it("不误判：无指令、或指令不在文件头部", () => {
    expect(isClientModule(`import x from "y";`)).toBe(false);
    expect(isClientModule(`const a = '"use client"';`)).toBe(false);
    expect(isClientModule(`${"const pad = 1;\n".repeat(60)}"use client";`)).toBe(false);
  });

  it("提取静态/动态/require 各类模块说明符", () => {
    const src = `
      import a from "@/a";
      import { b } from './b';
      export { c } from "../c";
      const d = await import("@/d");
      const e = require("./e");
    `;
    const specs = extractModuleSpecifiers(src);
    expect(specs).toContain("@/a");
    expect(specs).toContain("./b");
    expect(specs).toContain("../c");
    expect(specs).toContain("@/d");
    expect(specs).toContain("./e");
  });

  it("说明符解析：别名、相对路径、裸包名", () => {
    expect(resolveSpecifier("@/lib/inventory/ledger-core", "app/page.tsx")).toBe("lib/inventory/ledger-core");
    expect(resolveSpecifier("@/lib/inventory/ledger-core.ts", "app/page.tsx")).toBe("lib/inventory/ledger-core");
    expect(resolveSpecifier("./sibling", "lib/a/b.ts")).toBe("lib/a/sibling");
    expect(resolveSpecifier("../c/d", "lib/a/b.ts")).toBe("lib/c/d");
    expect(resolveSpecifier("react", "lib/a/b.ts")).toBeNull();
  });

  it("客户端模块引用受保护模块 → 报违规", () => {
    const files: SourceFile[] = [
      { path: "components/StockPanel.tsx", content: `"use client";\nimport { planEntries } from "@/lib/inventory/ledger-core";` },
      { path: "components/CostPanel.tsx", content: `"use client";\nconst m = await import("@/lib/licensing/license");` },
    ];
    const violations = findBoundaryViolations(files);
    expect(violations).toHaveLength(2);
    expect(violations.map((v) => v.importedModule.id).sort()).toEqual(["inventory-ledger-core", "licensing-license"]);
  });

  it("服务端模块引用、或引用开源层 → 不报违规", () => {
    const files: SourceFile[] = [
      { path: "app/api/x/route.ts", content: `import { planEntries } from "@/lib/inventory/ledger-core";` },
      { path: "components/Ok.tsx", content: `"use client";\nimport { TIERS } from "@/lib/licensing/tiers";` },
    ];
    expect(findBoundaryViolations(files)).toEqual([]);
  });
});

describe("全仓边界回归（真实 src 扫描）", () => {
  it("src 下不存在「客户端引用商业层/交付层」的违规", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const files: SourceFile[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(entry.name)) continue;
        files.push({
          path: path.relative(srcRoot, full).split(path.sep).join("/"),
          content: fs.readFileSync(full, "utf8"),
        });
      }
    };
    walk(srcRoot);

    expect(files.length).toBeGreaterThan(100);
    const violations = findBoundaryViolations(files);
    expect(
      violations.map((v) => `${v.clientFile} -> ${v.specifier}`),
      "客户端组件不得引用商业层/交付层模块（方案 2.4 工程纪律）"
    ).toEqual([]);
  });
});

describe("服务端专属守卫", () => {
  it("jsdom 环境下 isServerRuntime() 为 false（测试环境即浏览器语义）", () => {
    expect(isServerRuntime()).toBe(false);
  });

  it("非服务端调用 assertServerOnly 抛 LicensingError", () => {
    expect(() => assertServerOnly("ledger-core")).toThrow(LicensingError);
    try {
      assertServerOnly("ledger-core");
    } catch (error) {
      expect((error as LicensingError).code).toBe("LICENSE_CLIENT_ACCESS");
    }
  });
});

describe("交付层授权校验", () => {
  const saved: Record<string, string | undefined> = {};
  const KEYS = ["ZAEP_LICENSE_ENFORCEMENT", "ZAEP_LICENSE_SECRET", "ZAEP_LICENSE_KEY", "ZAEP_LICENSE_FILE"];

  beforeEach(() => {
    for (const key of KEYS) saved[key] = process.env[key];
    // 指向不存在的文件，隔离真实 data/license.json
    process.env.ZAEP_LICENSE_FILE = path.join(process.cwd(), "data", "__no_such_license__.json");
    delete process.env.ZAEP_LICENSE_ENFORCEMENT;
    delete process.env.ZAEP_LICENSE_SECRET;
    delete process.env.ZAEP_LICENSE_KEY;
    clearLicenseCache();
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    clearLicenseCache();
  });

  it("令牌签发与校验可往返", () => {
    const token = createLicenseToken(payload({ licensee: "ACME" }), SECRET);
    const parsed = verifyLicenseToken(token, SECRET);
    expect(parsed?.licensee).toBe("ACME");
    expect(parsed?.plan).toBe("enterprise");
  });

  it("签名不符 / 载荷被篡改 / 格式非法 → 校验失败", () => {
    const token = createLicenseToken(payload(), SECRET);
    expect(verifyLicenseToken(token, "wrong-secret")).toBeNull();
    expect(verifyLicenseToken("garbage", SECRET)).toBeNull();
    expect(verifyLicenseToken("zaep1.only.two", SECRET)).toBeNull();

    const [prefix, , sig] = token.split(".");
    const tampered = createLicenseToken(payload({ plan: "community" }), SECRET);
    const tamperedPayload = tampered.split(".")[1];
    expect(verifyLicenseToken(`${prefix}.${tamperedPayload}.${sig}`, SECRET)).toBeNull();
  });

  it("lenient（默认）：未配置授权 → 功能全开，行为与升级前一致", () => {
    const info = getLicenseInfo();
    expect(info.enforcement).toBe("lenient");
    expect(info.mode).toBe("full");
    expect(info.source).toBe("none");
    expect(isReadOnly()).toBe(false);
    expect(() => assertWritable("inventory")).not.toThrow();
  });

  it("strict + 未提供授权 → 降级为只读", () => {
    process.env.ZAEP_LICENSE_ENFORCEMENT = "strict";
    clearLicenseCache();
    expect(getLicenseInfo().mode).toBe("readonly");
    expect(isReadOnly()).toBe(true);
    expect(() => assertWritable("inventory")).toThrow(LicensingError);
  });

  it("strict + 有效授权 → 全量可用", () => {
    process.env.ZAEP_LICENSE_ENFORCEMENT = "strict";
    process.env.ZAEP_LICENSE_SECRET = SECRET;
    process.env.ZAEP_LICENSE_KEY = createLicenseToken(payload({ licensee: "ACME" }), SECRET);
    clearLicenseCache();

    const info = getLicenseInfo();
    expect(info.mode).toBe("full");
    expect(info.payload?.licensee).toBe("ACME");
    expect(() => assertWritable("inventory")).not.toThrow();
  });

  it("strict + 授权过期 → 只读，且原因可读", () => {
    process.env.ZAEP_LICENSE_ENFORCEMENT = "strict";
    process.env.ZAEP_LICENSE_SECRET = SECRET;
    process.env.ZAEP_LICENSE_KEY = createLicenseToken(
      payload({ expiresAt: "2020-01-01T00:00:00.000Z" }),
      SECRET
    );
    clearLicenseCache();

    const info = getLicenseInfo();
    expect(info.mode).toBe("readonly");
    expect(info.reason).toContain("过期");
  });

  it("strict + 缺少校验密钥 → 只读（不允许绕过校验）", () => {
    process.env.ZAEP_LICENSE_ENFORCEMENT = "strict";
    process.env.ZAEP_LICENSE_KEY = "zaep1.abc.def";
    clearLicenseCache();
    expect(getLicenseInfo().mode).toBe("readonly");
  });

  it("能力闸门：未覆盖的能力被拒绝，通配 * 放行", () => {
    process.env.ZAEP_LICENSE_ENFORCEMENT = "strict";
    process.env.ZAEP_LICENSE_SECRET = SECRET;
    process.env.ZAEP_LICENSE_KEY = createLicenseToken(payload({ features: ["inventory"] }), SECRET);
    clearLicenseCache();

    expect(() => assertFeature("inventory")).not.toThrow();
    expect(() => assertFeature("finance")).toThrow(LicensingError);

    process.env.ZAEP_LICENSE_KEY = createLicenseToken(payload({ features: ["*"] }), SECRET);
    clearLicenseCache();
    expect(() => assertFeature("finance")).not.toThrow();
  });
});
