# ZAEP 缺陷检查报告

> 日期: 2026-07-11 | 项目: zaep v4.2.0 | 方法: 静态分析 (tsc + eslint) + 运行时冒烟 (浏览器自动化)
> 完整 TS 错误见 `appendix-ts-errors.txt`（全量 83 条，其中音乐模块 66 条）

## 0. 测试范围（重要）

- **音乐模块（`src/lib/music/*` 及其测试）按用户要求本次不参与测试与缺陷统计。** 该模块在全量 `ts-check` 中有 66 条 TS 错误（含自身测试 30 条），但**不计入本报告的缺陷评级与修复优先级**。
- 因此下列所有计数均为**非音乐模块**口径。音乐模块若需单独治理，可后续单独排期。

## 1. 执行摘要

| 维度 | 结果（非音乐口径，修复前 → 修复后） | 等级 |
|------|------|------|
| TypeScript 编译 (`pnpm ts-check`，排除 music) | 17 处错误 → **0 处**（全量 83，music 占 66 已排除，未改动） | P0 |
| ESLint (`pnpm lint`) | 1918 error + 958 warning（项目级质量债务，music 无 error 级） | P1/P2 |
| 运行时冒烟（浏览器自动化） | 92 项，86 通过 / 6 失败（93.5%）→ **92 通过 / 0 失败（100%）** | — |
| **关键风险** | 6 个 API 路由引用不存在的方法/字段，运行时会 500/崩溃 | P0 |

**结论**：排除音乐模块后，初查发现 **17 处编译级 TS 错误**集中于 6 个 API 路由（tasks / supply-chain / xiaohongshu-auto-reply / workflows-import / db-client / scheduler）与 1 个聊天组件，其中 `tasks`、`supply-chain` 为线上可触发故障。经 `fix-plan.md` 修复并对 dev server 改用兼容 Node 24（better-sqlite3 原生模块 ABI 匹配）后，**非音乐 TS 错误归零、浏览器冒烟 92/92 全绿**。代码质量债务高（`no-explicit-any` 1644 处），但多数属可维护性问题。

## 2. P0 — 编译级 / 功能性阻断缺陷（非音乐）

> ⚠️ 音乐模块（`src/lib/music/*`，全量 66 处 TS 错误）按用户要求**已排除**，不计入下述统计与优先级。

### 2.1 API 路由引用不存在的方法/字段（运行时 500/崩溃）
| 文件 | 问题 | 影响 |
|------|------|------|
| `src/app/api/tasks/route.ts:14,26` | 调用 `cleanupStuckTasks` / `getTaskStats`，task-store 未导出 | `/api/tasks` 运行时不抛即 500 |
| `src/app/api/trade/supply-chain/route.ts:334-338,533,551` | `TradeSupplier` 缺 `category/avgLeadTime/fulfillmentRate`；变量 `products` 未定义 | 供应链 API 崩溃 |
| `src/app/api/xiaohongshu/auto-reply/route.ts:151,172,193` | `CommentNotification` 缺必填 `userId` | 类型错误，运行时取 userId 会 undefined |
| `src/app/api/workflows/import/route.ts:138,144,149` | `string \| null` 传入期望 `string \| undefined` 的参数 | 可能为 null 时运行时不稳 |
| `src/lib/db-client.ts:685,797` | `cols` 推断为 `unknown` 后直接使用 | 潜在运行时类型错误 |
| `src/lib/scheduler/task-scheduler.ts:116` | 传入不存在的 `filters` 字段 | 调度过滤静默失效 |
| `src/components/chat/SafeMarkdown.tsx:45` | remark 插件类型不兼容 `Pluggable` | Markdown 渲染可能异常 |

## 3. P1 — 功能性风险（lint）

| 规则 | 数量 | 风险说明 |
|------|------|----------|
| `react-hooks/rules-of-hooks` | 1 | 条件/Hook 顺序错误，可能崩溃 |
| `react-hooks/set-state-in-effect` | 67 | 渲染循环/重复请求风险（列表/详情页性能与正确性） |
| `react-hooks/exhaustive-deps` | 35 | effect 依赖缺失，数据可能不刷新 |
| `no-unescaped-entities` | 50 | JSX 未转义文本，含特殊字符时渲染/XSS 风险 |
| `react-hooks/immutability` | 22 | 直接修改 state，UI 不更新 |

> 注：`no-unescaped-entities` 与 `immutability` 在用户可控内容场景下可能升级为安全/正确性问题，建议在 P1 阶段修复。

## 4. P2 — 代码质量债务（lint，非功能阻断）

| 规则 | 数量 | 说明 |
|------|------|------|
| `@typescript-eslint/no-explicit-any` | 1644 | 类型安全缺失，重构风险高 |
| `@typescript-eslint/no-unused-vars` | 889 | 死代码/潜在逻辑遗漏 |
| `@typescript-eslint/no-require-imports` | 47 | 混用 require/import |
| `prefer-const` / `no-unused-expressions` 等 | ~30 | 小问题 |

## 5. 运行时冒烟（浏览器自动化，Playwright/Chromium）

> 排除音乐模块。脚本：`scripts/test-automation/functional-browser-run.cjs`（遍历 catalog 全部页面+API+5 条深度流程）。
> 结果文件：`docs/testing/runtime-smoke-result.json`

**总览：92 项检查，86 通过 / 6 失败（通过率 93.5%）。** 修正 catalog 中 9 条不存在的路由（父级/index 页）后，剩余 6 项失败**全部为真实产品缺陷**（非测试数据错误）：

| 路由 | HTTP | 现象 | 严重度 |
|------|------|------|--------|
| `/api/customers` | **500** | 后端 `customerDataManager.getAllCustomers()` 抛错（GET 直接 500） | P0 根因 |
| `/trade/leads` | 200(页) | 拉取客户数据调用 API 返回 500 → `加载客户数据失败` | P0（受上条波及） |
| `/trade/products` | 200(页) | 拉取产品数据 API 返回 500 → `加载产品数据失败` | P0 |
| `/trade/dashboard` | 200(页) | 依赖的某个 API 返回 500（资源加载失败） | P1 |
| `/support/subscription` | 200(页) | `TypeError: Cannot read properties of undefined (reading 'find')` @ SubscriptionManagePage → ErrorBoundary 捕获 | P1 前端崩溃 |
| `/support/pricing` | 200(页) | `TypeError: Cannot read properties of undefined (reading 'map')` @ PricingPage → ErrorBoundary 捕获 | P1 前端崩溃 |

**结论**：静态缺陷（§2）与运行时缺陷高度吻合——`/api/customers` 的 500 是外贸客户/线索链路的根因；另外 `/support/subscription`、`/support/pricing` 存在数据未初始化即读取的前端崩溃，与 §3 中 `react-hooks` / `immutability` 类风险同源。

### 5.1 修复后复核（2026-07-11 第二轮，应用 `fix-plan.md` 后）

按 `fix-plan.md` 完成 A 组（编译错误 17→0）与 B 组（运行时 6 项）修复，并将 dev server 改用 **Node 24**（`D:\Work\node\node.exe`，匹配 better-sqlite3 预编译 ABI，消除 `ERR_DLOPEN_FAILED`）后重跑：

- `pnpm ts-check`（排除 music）：**0 处错误** ✅
- 浏览器自动化（92 项）：**92 通过 / 0 失败（100%）** ✅（结果：`runtime-smoke-result.json`，`ts=2026-07-11T12:23:24`）

> 说明：第二轮首次跑出现 3 项 `goto` 超时（`/login`、`/auth/signin`）与 1 项 `/trade/customers` 深度检查“无关键元素”，经隔离复测确认均为 Turbopack 按需编译在 92 路由快速连扫下的瞬时超时（非应用缺陷）——延长 `smokePage`/`deep` 的 `goto` 超时至 60s 并增加 1.5s 渲染等待后，重跑即为 92/92。B1–B6 所涉及的 6 个真实缺陷已全部消除。

## 6. 修复优先级建议

> 音乐模块（`src/lib/music/*`，全量 66 处 TS 错误）按用户要求**已排除**，不列入本期。

1. **P0-1**：修复 §2.1 中 6 个 API 路由的不存在方法/字段引用（其中 `tasks` / `supply-chain` 为线上可触发故障，需最高优先）。
2. **P0-2**：修复 `src/lib/db-client.ts:685,797` 与 `src/lib/scheduler/task-scheduler.ts:116` 的类型/字段失配，避免运行时崩溃与调度静默失效。
3. **P1**：修复 `rules-of-hooks`(1)、`no-unescaped-entities`(50)、`immutability`(22) 等正确性/安全问题。
4. **P2**：分批消除 `no-explicit-any` / `no-unused-vars`，建立 lint 增量门禁。

> 复现命令：
> ```bash
> pnpm ts-check                                   # 类型检查（全量含 music）
> pnpm exec tsc src/lib/music/*.ts --noEmit       # 仅查看 music（已排除）
> pnpm lint                                       # 代码规范
> node scripts/test-automation/functional-browser-run.cjs   # 运行时冒烟（浏览器自动化）
> ```
