# ZAEP 功能测试与缺陷审计 — 设计规格

> 日期: 2026-07-11 | 项目: zaep v4.2.0 (智元企业AI中台)
> 方法: 页面/路由粒度，路由类型驱动生成器（每路由 10 条功能测试案例）

## 1. 背景与目标

项目当前有 **280 个 page/route 文件**，覆盖企业 AI 中台的全链路能力（智能体、知识库、工作流、外贸、企业 HR、AI Hub、监控等）。现有测试资产：
- 单元测试 (vitest): `src/lib/*`, `src/tests/unit/*`
- E2E (Playwright): `tests/e2e/*`, `tests/e2e/scenarios/*`
- 集成测试: `tests/integration/*`
- 安全测试: `tests/security/*`
- 自动化脚本: `scripts/test-automation/*`

本次目标：
1. **缺陷检查** — 静态 + 运行时审计，分级输出。
2. **功能关联** — 把 280 路由聚成功能域，画出跨功能依赖。
3. **功能测试** — 每路由 10 条案例（正常/边界/异常/鉴权/空态/加载态），数据驱动、可扩展。
4. **浏览器自动化** — Playwright 实际跑通核心流程。
5. **文档** — 缺陷报告、关联图、测试案例、运行与扩展指引。

## 2. 范围与分批

- **粒度**: 以页面/路由为最小单元。
- **案例生成**: 路由类型驱动生成器。路由类型:
  - `list` (列表页)、`detail` (详情页)、`form` (创建/编辑表单)
  - `chat` (对话流)、`dashboard` (仪表盘/图表)、`wizard` (引导/分步)
  - `api` (API 端点)、`auth` (鉴权页)、`settings` (配置页)
- **每路由 10 条案例分类**: 1 正常主流程、2 边界值、3 异常/错误处理、4 鉴权/权限、5 空数据态、6 加载/超时态、7 输入校验、8 并发/重复提交、9 排序/筛选/分页、10 回归/跨功能联动。
- **分批**:
  - Batch 1 (本轮): 缺陷报告 + 关联图 + 框架/模板 + 15 个高价值路由 ×10 案例 + 总文档 + 可运行 Playwright 核心流程。
  - Batch 2..N: 同模板扩展剩余路由（生成器自动产出结构化案例，人工/半自动填充前置与断言）。

## 3. 交付物

| # | 交付物 | 路径 |
|---|--------|------|
| 1 | 缺陷检查报告 | `docs/testing/defect-report.md` |
| 2 | 功能关联图 | `docs/testing/functional-relationship.md` (+ Mermaid 图) |
| 3 | 测试框架 + 生成器 + 模板 | `tests/functional/*` |
| 4 | 首批测试案例 (Batch 1) | `docs/testing/test-cases/*.md` + `tests/functional/*.spec.ts` |
| 5 | 总文档 | `docs/testing/README.md` |

## 4. 测试案例 Schema

```ts
interface TestCase {
  id: string;            // FUNC-<route>-<nn>
  route: string;         // 目标路由/页面
  title: string;
  category: 'normal'|'boundary'|'error'|'auth'|'empty'|'loading'|'validation'|'concurrency'|'filter'|'regression';
  priority: 'P0'|'P1'|'P2';
  type: 'e2e'|'integration'|'unit';
  preconditions: string[];
  steps: string[];
  expected: string[];
  automated: boolean;    // 是否已落地为可执行脚本
}
```

## 5. 架构

- `tests/functional/catalog.ts` — 路由清单与类型标注（数据驱动源）。
- `tests/functional/generator.ts` — 按路由类型产出 10 条结构化案例。
- `tests/functional/runner.spec.ts` — Playwright 数据驱动运行器，读取 catalog 执行。
- `tests/functional/handcrafted/` — 关键模块手写深度场景（auth、chat、knowledge、workflow、trade）。
- `docs/testing/test-cases/` — 人类可读案例文档（由 generator 导出 + 手写补充）。

## 6. 缺陷审计方法

1. 静态: `pnpm ts-check` (tsc)、`pnpm lint` (eslint)。
2. 结构: 扫描断链 import、未使用导出、死路由（无引用页面/API）。
3. 运行时: 启动 `pnpm dev` (端口 5002)，Playwright 冒烟扫描关键路由 HTTP 状态与 console 错误。
4. 分级: P0(阻断/崩溃) / P1(功能错误) / P2(体验/一致性)。

## 7. 成功标准

- 缺陷报告覆盖静态+运行时，含可复现步骤。
- 关联图覆盖全部 ~30 功能域及其依赖。
- Batch 1 的 15 路由每路由 ≥10 条案例，其中关键流程有可运行 Playwright 脚本且通过。
- 文档可被团队直接用于扩展 Batch 2..N。

## 8. 风险与权衡

- 280 路由全量手写 10 案例不现实 → 用生成器产出结构化骨架，关键模块手写深度断言。
- ts-check/lint 在大型项目可能耗时/报错多 → 后台运行，先出结果再处理。
- 依赖 dev server 可启动（Turbopack 端口 5002）。
