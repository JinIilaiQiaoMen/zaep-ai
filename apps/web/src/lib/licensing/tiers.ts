/**
 * 分层许可结构（《ZAEP ERP 化技术方案》2.4）
 *
 * 三层：
 *   开源层 open_source —— AGPL-3.0，用生态/标准换传播
 *   商业层 commercial  —— 闭源，交易内核与核心算法，只部署在服务端
 *   交付层 delivery    —— 商业授权 + 云端许可校验，缺失即降级为只读
 *
 * 唯一硬纪律：商业层/交付层模块**绝不允许**被浏览器代码引用。
 * 本文件用纯函数把这条纪律变成可执行的静态检查（见 findBoundaryViolations），
 * 由 tests/unit/licensing.test.ts 对全仓做回归，防止后续改动把算法漏进前端包。
 *
 * 本文件属于开源层，可被客户端引用。
 */

export type LicenseTier = "open_source" | "commercial" | "delivery";

export interface TierDefinition {
  id: LicenseTier;
  label: string;
  license: string;
  /** 是否允许进入浏览器包 */
  clientVisible: boolean;
  description: string;
}

export const TIERS: Record<LicenseTier, TierDefinition> = {
  open_source: {
    id: "open_source",
    label: "开源层",
    license: "AGPL-3.0",
    clientVisible: true,
    description: "Agent 编排框架、通用工具、Skill 规范、UI 框架",
  },
  commercial: {
    id: "commercial",
    label: "商业层",
    license: "Commercial（闭源）",
    clientVisible: false,
    description: "ERP 交易内核、成本分摊、对账引擎、行业规则库",
  },
  delivery: {
    id: "delivery",
    label: "交付层",
    license: "Commercial + 许可校验",
    clientVisible: false,
    description: "私有化安装包、离线授权；核心模块云端校验，缺失即降级为只读",
  },
};

export interface ProtectedModule {
  id: string;
  tier: LicenseTier;
  /** 相对 apps/web/src 的路径，统一正斜杠、带扩展名 */
  path: string;
  /** 为什么它不能开源/不能进前端 */
  rationale: string;
}

/**
 * 受保护模块清单。
 * 新增核心算法时在此登记，边界检查会自动覆盖。
 */
export const PROTECTED_MODULES: readonly ProtectedModule[] = [
  {
    id: "inventory-ledger-core",
    tier: "commercial",
    path: "lib/inventory/ledger-core.ts",
    rationale: "库存变动规则、三类库存派生口径与对账算法，直接决定账实是否相符",
  },
  {
    id: "licensing-license",
    tier: "delivery",
    path: "lib/licensing/license.ts",
    rationale: "授权校验与降级判定，若被前端读取等于把许可逻辑交给客户",
  },
] as const;

export function getTier(id: LicenseTier): TierDefinition {
  return TIERS[id];
}

export function isClientVisibleTier(tier: LicenseTier): boolean {
  return TIERS[tier].clientVisible;
}

export function getProtectedModule(id: string): ProtectedModule | undefined {
  return PROTECTED_MODULES.find((m) => m.id === id);
}

// ============================================================
// 客户端边界静态检查（纯函数）
// ============================================================

export interface SourceFile {
  /** 相对 apps/web/src 的路径 */
  path: string;
  content: string;
}

export interface BoundaryViolation {
  clientFile: string;
  importedModule: ProtectedModule;
  specifier: string;
}

/** 文件顶部的 "use client" 指令（允许前面有注释/空行） */
const CLIENT_DIRECTIVE = /^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*["']use client["']/;

/**
 * 判定是否为客户端模块。
 * 只看文件开头的指令区，避免把正文里的字符串误判为指令。
 */
export function isClientModule(content: string): boolean {
  return CLIENT_DIRECTIVE.test(content.slice(0, 600));
}

/**
 * 提取模块说明符：import / export ... from / 动态 import() / require()
 * 只做词法层面的粗提取，足够覆盖边界检查场景。
 */
export function extractModuleSpecifiers(content: string): string[] {
  const found = new Set<string>();
  const pattern =
    /(?:^|[\s;{(])(?:import|export)\s[^;'"`]*?from\s*["']([^"']+)["']|(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/gm;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    const specifier = match[1] || match[2];
    if (specifier) found.add(specifier);
  }
  return [...found];
}

function normalizePosix(input: string): string {
  const parts: string[] = [];
  for (const segment of input.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") parts.pop();
    else parts.push(segment);
  }
  return parts.join("/");
}

function stripExtension(p: string): string {
  return p.replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, "").replace(/\/index$/, "");
}

/**
 * 把 import 说明符解析成「相对 src 的路径（去扩展名）」。
 * 仅处理 `@/` 别名与相对路径；裸包名（node_modules）返回 null。
 */
export function resolveSpecifier(specifier: string, fromFile: string): string | null {
  if (specifier.startsWith("@/")) return stripExtension(specifier.slice(2));

  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const dir = fromFile.includes("/") ? fromFile.slice(0, fromFile.lastIndexOf("/")) : "";
    return stripExtension(normalizePosix(`${dir}/${specifier}`));
  }

  return null;
}

/**
 * 找出所有「客户端模块引用了受保护模块」的违规。
 * 返回空数组即边界干净。
 */
export function findBoundaryViolations(files: readonly SourceFile[]): BoundaryViolation[] {
  const protectedIndex = new Map<string, ProtectedModule>();
  for (const mod of PROTECTED_MODULES) {
    if (isClientVisibleTier(mod.tier)) continue;
    protectedIndex.set(stripExtension(mod.path), mod);
  }

  const violations: BoundaryViolation[] = [];
  for (const file of files) {
    if (!isClientModule(file.content)) continue;
    for (const specifier of extractModuleSpecifiers(file.content)) {
      const resolved = resolveSpecifier(specifier, file.path);
      if (!resolved) continue;
      const hit = protectedIndex.get(resolved);
      if (hit) violations.push({ clientFile: file.path, importedModule: hit, specifier });
    }
  }
  return violations;
}
