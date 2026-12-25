# ZAEP 功能测试与缺陷审计 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 对 zaep v4.2.0 做缺陷审计、功能关联梳理，并以页面/路由粒度产出每路由 10 条功能测试案例（含可运行 Playwright 浏览器自动化），配套完整文档。

**Architecture:** 路由类型驱动的数据驱动测试 — `catalog.ts` 标注 280 路由的类型，`generator.ts` 按类型产出 10 条结构化案例，`runner.spec.ts` 用 Playwright 实际执行关键流程；文档由生成器导出 + 手写深度场景补充。

**Tech Stack:** Next.js 16 (Turbopack), TypeScript, Playwright (e2e), Vitest (unit), Mermaid (关联图), Markdown 文档。

## Global Constraints
- 包管理使用 **pnpm**（preinstall 限制，禁止 npm）。
- dev server 端口 **5002**，Turbopack 模式。
- 沙箱访问用 127.0.0.1；curl 需 `--noproxy '*'`。
- 现有测试资产位于 `tests/` 与 `src/tests/`，新增功能测试放入 `tests/functional/` 与 `docs/testing/`。
- 案例 schema 见设计规格 §4。

---

## Task 1: 缺陷静态审计（ts-check + lint）
**Files:** `docs/testing/defect-report.md` (生成)
**Interfaces:** 无依赖，产出原始缺陷清单供 Task 5 整理。
- [ ] **Step 1: 后台运行 TypeScript 类型检查**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && pnpm ts-check > /tmp/tscheck.log 2>&1; echo done
```
- [ ] **Step 2: 后台运行 ESLint**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && pnpm lint > /tmp/lint.log 2>&1; echo done
```
- [ ] **Step 3: 收集结果行数**
```bash
wc -l /tmp/tscheck.log /tmp/lint.log
```
Expected: 输出两份日志行数，供后续分级。

## Task 2: 路由清单与类型标注（catalog）
**Files:** Create `tests/functional/catalog.ts`
**Interfaces:** 导出 `RouteEntry[]` 供 generator 消费。
- [ ] **Step 1: 编写 catalog（路由 + 类型 + 功能域）**
```ts
export type RouteType = 'list'|'detail'|'form'|'chat'|'dashboard'|'wizard'|'api'|'auth'|'settings';
export interface RouteEntry {
  id: string; route: string; type: RouteType; domain: string; title: string;
}
export const CATALOG: RouteEntry[] = [
  { id: 'auth-signin', route: '/login', type: 'auth', domain: '鉴权', title: '登录' },
  { id: 'dashboard', route: '/dashboard', type: 'dashboard', domain: '总览', title: '仪表盘' },
  { id: 'agent-chat', route: '/agent-console/chat', type: 'chat', domain: '智能体', title: '智能体对话' },
  { id: 'knowledge', route: '/agent-console/knowledge', type: 'list', domain: '知识库', title: '知识库列表' },
  { id: 'workflows', route: '/agent-console/workflows', type: 'list', domain: '工作流', title: '工作流列表' },
  { id: 'trade-customers', route: '/trade/customers', type: 'list', domain: '外贸', title: '外贸客户' },
  { id: 'trade-orders', route: '/trade/orders', type: 'list', domain: '外贸', title: '外贸订单' },
  { id: 'trade-products', route: '/trade/products', type: 'list', domain: '外贸', title: '外贸产品' },
  { id: 'aihub-models', route: '/ai-hub/models', type: 'list', domain: 'AI Hub', title: '模型管理' },
  { id: 'system-monitor', route: '/system-monitor', type: 'dashboard', domain: '运维', title: '系统监控' },
  // ... 其余路由同结构标注
];
```
- [ ] **Step 2: 类型检查 catalog**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && npx tsc --noEmit tests/functional/catalog.ts 2>&1 | head
```

## Task 3: 路由类型驱动案例生成器
**Files:** Create `tests/functional/generator.ts`
**Interfaces:** 导出 `generateCases(entry: RouteEntry): TestCase[]`，每条 10 例。
- [ ] **Step 1: 编写 generator（按类型产出 10 分类案例）**
```ts
import { RouteEntry } from './catalog';
import { TestCase } from './schema';
const CATS = ['normal','boundary','error','auth','empty','loading','validation','concurrency','filter','regression'] as const;
export function generateCases(e: RouteEntry): TestCase[] {
  return CATS.map((cat, i) => ({
    id: `FUNC-${e.id}-${String(i+1).padStart(2,'0')}`,
    route: e.route, title: `${e.title} - ${cat}`,
    category: cat, priority: i===0?'P0':(i<4?'P1':'P2'),
    type: e.type==='api'?'integration':'e2e',
    preconditions: [`进入 ${e.route}`],
    steps: [`操作 ${e.title} 的 ${cat} 场景`],
    expected: [`${cat} 场景符合预期`],
    automated: false,
  }));
}
```
- [ ] **Step 2: 单测验证生成器产出 10 条**
```ts
import { generateCases } from './generator';
import { CATALOG } from './catalog';
test('each route yields 10 cases', () => {
  for (const e of CATALOG) expect(generateCases(e)).toHaveLength(10);
});
```

## Task 4: 功能关联图
**Files:** Create `docs/testing/functional-relationship.md`
**Interfaces:** 无；基于 catalog 的 domain 聚类 + 共享 API/lib 依赖。
- [ ] **Step 1: 统计各 domain 路由数并写 Mermaid 图**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && grep -rl "useRouter\|fetch('/api" src/app | wc -l
```
- [ ] **Step 2: 撰写关联文档（域依赖 + 共享组件/API 表）**

## Task 5: 缺陷报告整理
**Files:** Create `docs/testing/defect-report.md`
**Interfaces:** 汇总 Task 1 日志 + 运行时冒烟（Task 6）。
- [ ] **Step 1: 解析 ts-check/lint 日志，按 P0/P1/P2 分级**
- [ ] **Step 2: 写入 defect-report.md（含复现步骤/建议）**

## Task 6: 浏览器自动化（Playwright 运行器 + 手写关键场景）
**Files:** Create `tests/functional/runner.spec.ts`, `tests/functional/handcrafted/*.spec.ts`
**Interfaces:** 消费 `CATALOG` + `generateCases`。
- [ ] **Step 1: 启动 dev server（后台）**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && pnpm dev > /tmp/dev.log 2>&1 &
```
- [ ] **Step 2: 编写数据驱动冒烟 runner（访问 catalog 中关键路由，断言 200/无致命 console）**
- [ ] **Step 3: 编写手写深度场景（auth 登录、agent-chat 发送消息、knowledge 列表、trade 客户 CRUD、workflows 列表）**
- [ ] **Step 4: 运行**
```bash
cd "C:/Users/rcg16/Downloads/新项目" && pnpm exec playwright test tests/functional --reporter=list 2>&1 | tail -40
```

## Task 7: 首批案例文档导出
**Files:** `docs/testing/test-cases/batch-1.md`, `docs/testing/README.md`
**Interfaces:** 由 generator 产出 + 手写补充。
- [ ] **Step 1: 用 node 脚本把 Batch 1 的 CATALOG 案例导出为 Markdown**
- [ ] **Step 2: 撰写总文档（运行方式/方法论/覆盖矩阵/扩展指引）**

## Task 8: 收尾与提交
- [ ] **Step 1: 汇总交付物，更新 `docs/testing/README.md` 覆盖矩阵**
- [ ] **Step 2: git 提交（若仓库可提交）**
