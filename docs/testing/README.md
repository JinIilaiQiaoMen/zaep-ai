# ZAEP 功能测试体系

> 项目: zaep v4.2.0 (智元企业AI中台) | 方法: 页面/路由粒度，路由类型驱动生成器
> 生成日期: 2026-07-11

## 1. 交付物总览

| 文档 / 资产 | 路径 | 说明 |
|------|------|------|
| 缺陷检查报告 | `docs/testing/defect-report.md` | 静态(tsc+eslint)+运行时缺陷，P0/P1/P2 分级 |
| TS 错误附录 | `docs/testing/appendix-ts-errors.txt` | 83 条 TS 错误原文 |
| 功能关联图 | `docs/testing/functional-relationship.md` | 15 功能域 + 跨功能依赖 + Mermaid 图 |
| 首批测试案例 | `docs/testing/test-cases/batch-1.md` | 109 路由 × 10 = **1090** 条案例 |
| 运行时冒烟结果 | `docs/testing/runtime-smoke-result.json` | Playwright 浏览器自动化实测结果 |
| 测试框架 | `tests/functional/` | catalog / schema / generator / runner |
| 自动化脚本 | `scripts/test-automation/` | 浏览器运行器 + 案例导出 |

## 2. 核心方法论：路由类型驱动生成器

每个路由标注「类型」(`list/detail/form/chat/dashboard/wizard/api/auth/settings`) 与「功能域」。
生成器为每个路由产出 **10 条** 固定分类案例：

| # | 分类 | 含义 |
|---|------|------|
| 01 | normal | 正常主流程 (P0) |
| 02 | boundary | 边界值 |
| 03 | error | 异常/错误处理 |
| 04 | auth | 鉴权/权限 |
| 05 | empty | 空数据态 |
| 06 | loading | 加载/超时态 |
| 07 | validation | 输入校验 |
| 08 | concurrency | 并发/重复提交 |
| 09 | filter | 排序/筛选/分页 |
| 10 | regression | 回归/跨功能联动 |

关键模块（登录/对话/知识库/外贸客户/工作流）另有**手写深度场景**，落地为可执行浏览器脚本。

## 3. 如何运行

### 3.1 静态缺陷检查
```bash
pnpm ts-check        # TypeScript 编译检查（83 错误）
pnpm lint            # ESLint（1918 error + 958 warning）
```

### 3.2 单元测试（生成器）
```bash
pnpm exec vitest run tests/functional/generator.test.ts
```

### 3.3 浏览器自动化（Playwright）
> 需先启动 dev server：`pnpm dev`（端口 5002）。
> 本项目已安装 `playwright` 包；若使用 `@playwright/test` 规范，请先 `pnpm add -D @playwright/test` 并安装浏览器 `pnpm exec playwright install chromium`。

**独立运行器（已验证可用，无需额外依赖）：**
```bash
# 1) 编译纯 TS 测试库为 CommonJS
node_modules/.bin/tsc tests/functional/catalog.ts tests/functional/generator.ts tests/functional/schema.ts \
  --outDir .tmp-funcjs --module commonjs --target es2020 --moduleResolution node --skipLibCheck --esModuleInterop
# 2) 运行浏览器冒烟（复用真实 CATALOG，遍历全部页面路由 + 抽样 API + 5 个深度场景）
node scripts/test-automation/functional-browser-run.cjs
```
结果写入 `docs/testing/runtime-smoke-result.json`。

**可选 — Playwright Test 规范（需安装 @playwright/test）：**
```bash
pnpm exec playwright test tests/functional --project=chromium
```

### 3.4 导出案例文档
```bash
node scripts/test-automation/export-cases.cjs   # 生成 docs/testing/test-cases/batch-1.md
```

## 4. 覆盖矩阵（Batch 1）

| 功能域 | 路由 | 案例 |
|--------|------|------|
| API | 34 | 340 |
| 外贸 | 12 | 120 |
| 支持 | 9 | 90 |
| 工具 | 9 | 90 |
| 企业HR | 7 | 70 |
| AI Hub | 6 | 60 |
| 营销 | 6 | 60 |
| 总览 | 4 | 40 |
| 智能体 | 4 | 40 |
| 数据 | 4 | 40 |
| OpenClaw | 4 | 40 |
| 鉴权 | 3 | 30 |
| 知识库 | 3 | 30 |
| 工作流 | 2 | 20 |
| 运维 | 2 | 20 |
| **合计** | **109** | **1090** |

> 项目实际共 280 个 page/route 文件。本批覆盖 109 个高价值路由；剩余路由可按同模板在 **Batch 2…N** 扩展（只需向 `tests/functional/catalog.ts` 追加条目并重新导出）。

## 5. 缺陷摘要（详见 defect-report.md）

> **范围说明**：音乐模块（`src/lib/music/*`）按用户要求**不参与本次测试与缺陷统计**。下列口径均为非音乐。

- **P0（编译/功能阻断，非音乐）**：17 处 TS 错误，集中于 6 个 API 路由引用不存在的方法/字段（tasks / trade-supply-chain / xiaohongshu-auto-reply / workflows-import / db-client / scheduler），运行时会 500/崩溃；其中 `tasks`、`supply-chain` 为线上可触发故障。
- **P0（运行时，浏览器实测）**：92 项检查 86 通过（93.5%）。6 项失败均为真实缺陷——`/api/customers` 500（根因）、`/trade/leads`、`/trade/products`、`/trade/dashboard` 受 500 波及、`/support/subscription` 与 `/support/pricing` 前端 `undefined` 崩溃。
- **P1（功能风险）**：`rules-of-hooks`(1)、`no-unescaped-entities`(50)、`immutability`(22) 等。
- **P2（质量债务）**：`no-explicit-any`(1644)、`no-unused-vars`(889)。

## 6. 扩展指引（扩展到全部 280 路由）

1. 向 `tests/functional/catalog.ts` 的 `CATALOG` 追加剩余路由条目（标注 `type` 与 `domain`）。
2. 重新执行 §3.1 编译 + §3.4 导出 → 案例数与覆盖矩阵自动更新。
3. 对业务关键路由，在 `tests/functional/handcrafted/` 增加深度场景，提升 `automated=true` 比例。
4. 将浏览器运行器的深度场景迁移为 `@playwright/test` 规范，纳入 CI（`pnpm test:e2e`）。

## 7. 与其他测试资产的关系

项目既有：`tests/unit`、`tests/e2e`、`tests/integration`、`tests/security`、`src/tests`、`scripts/test-automation/*`。
本体系新增 `tests/functional/` 与之互补：**数据驱动 + 页面/路由粒度 + 10 分类案例**，聚焦"每功能 10 案例"的系统性覆盖与缺陷审计。
