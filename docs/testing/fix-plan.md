# ZAEP 修复文档（Fix Plan）

> 日期: 2026-07-11 | 依据: `defect-report.md` + `runtime-smoke-result.json`
> **范围**: 排除音乐模块（`src/lib/music/*`）。下列所有修复均为非音乐口径。
> 修复后需重新运行 `node scripts/test-automation/functional-browser-run.cjs` 验证，目标：92 项检查全部通过。

---

## A. P0 — 编译/类型错误（非音乐，17 项）

### A1. `src/app/api/tasks/route.ts:14,26`
- **现象**: `Property 'cleanupStuckTasks' / 'getTaskStats' does not exist on type ...taskManager`。
- **根因**: 路由从 `@/storage/database` 引入的 `taskManager`，实际指向 `mockManager.ts` 的实现，该实现缺少 `cleanupStuckTasks` / `getTaskStats`（这两个方法只存在于 `taskManager.ts` 真实实现）。运行时虽被 try/catch 吞掉，但 TS 编译阻断。
- **修复**: 在 `src/storage/database/mockManager.ts` 的 `taskManager` 对象中补两个方法（与真实实现签名一致）：
  - `cleanupStuckTasks: async () => 0`
  - `getTaskStats: async () => ({ total: mockData.tasks.length, pending: 0, running: 0, completed: 0, failed: 0 })`
- **状态**: ✅ 已修复并验证（`ts-check` 该两行错误消失）。

### A2. `src/app/api/trade/supply-chain/route.ts:334,337,338,533,551`
- **现象**:
  - `Property 'category' / 'avgLeadTime' / 'fulfillmentRate' does not exist on type 'TradeSupplier'`
  - `Cannot find name 'products'. Did you mean 'product'?`
- **根因**:
  - `suppliers` 元素类型为 `TradeSupplier`，而映射时读取了 `supplier.category` / `supplier.avgLeadTime` / `supplier.fulfillmentRate`（这些字段未定义在 `TradeSupplier`）。
  - `updateStock` 分支（line 549）引用了父作用域的 `products` 变量，但该变量仅定义在 `overview` 分支内，此处为未定义。
- **修复**:
  - 给 `TradeSupplier` 类型（`src/storage/database/tradeDataManager.ts` 内定义处）增补可选字段：`category?: string; avgLeadTime?: number; fulfillmentRate?: number;`；并在 `rowToSupplier` 与 `SEED_SUPPLIERS` 中补齐兜底值/种子值。
  - `updateStock` 分支（line 549）原引用父作用域 `products` 变量（仅 `analyze` 分支内定义）。实际修复：在该分支内重新拉取数据 `const products = await tradeDataManager.getProducts();`，再 `products.find((p: any) => p.id === productId)`，避免引用作用域外变量；同时保留 `product.stock = newStock` 的本地更新语义。
- **状态**: ✅ 已修复并验证（`ts-check` 该 5 行错误消失；`/api/trade/supply-chain` 返回 200）。

### A3. `src/app/api/workflows/import/route.ts:144,149`
- **现象**: `Argument of type 'string | null' is not assignable to parameter of type 'string | undefined'`。
- **根因**: `request.nextUrl.searchParams.get("baseUrl")` 返回 `string | null`，而 `fetchCozeWorkflow` / `fetchDifyWorkflow` 的 `baseUrl` 形参类型为 `string | undefined`。`apiKey` 处（138）已经 `apiKey ?? undefined` 处理，真正仍报错的是 `baseUrl`（144、149 两处）。
- **修复**: 传入处改为 `baseUrl ?? undefined`（共 2 处：144、149）。
- **状态**: ✅ 已修复并验证（`ts-check` 该 2 行错误消失）。

### A4. `src/app/api/xiaohongshu/auto-reply/route.ts:151,172,193,195`
- **现象**: `Property 'userId' is missing ... but required in type 'CommentNotification'`。
- **根因**: 构造 `CommentNotification` 对象时未提供必填的 `userId`（实际共 4 处：151/172/193 在 `if` 分支、`195` 在 `else` 兜底分支）。
- **修复**: 每处构造增加 `userId: comment.userId || ''`，使其满足类型。
- **状态**: ✅ 已修复并验证（`ts-check` 该 4 行错误消失）。

### A5. `src/components/chat/SafeMarkdown.tsx:45`
- **现象**: `Type '...' is not assignable to type 'Pluggable'`。
- **根因**: `remark` 插件函数类型与 `Pluggable` 不完全兼容（remark 版本差异）。
- **修复**: 在插件传入处断言类型，如 `remarkPlugin as unknown as Pluggable` 或 `as any`。
- **状态**: ✅ 已修复并验证（`ts-check` 该行错误消失）。

### A6. `src/lib/db-client.ts:685,797`
- **现象**: `'cols' is of type 'unknown'`（`database.pragma("table_info(x)")` 返回值被推断为 `unknown`）。
- **根因**: `better-sqlite3` 的 `pragma` 在严格 TS 下返回 `unknown`，`.map` 不可用。
- **修复**: 将 `const cols = database.pragma(...)` 改为 `const cols = database.pragma(...) as any[];`（2 处：685、797）。
- **状态**: ✅ 已修复并验证（`ts-check` 该 2 行错误消失）。

### A7. `src/lib/scheduler/task-scheduler.ts:116`
- **现象**: `Object literal may only specify known properties, and 'filters' does not exist in type {...}`。
- **根因**: 向 `taskManager.getTasks({ filters: ... })` 传入了类型不支持的 `filters` 字段。
- **修复**: 删除 `filters` 键，或改为类型支持的过滤字段（如 `status`/`type`/`search`）；若需保留 filter 语义，先在类型中增补 `filters?` 字段。
- **状态**: ✅ 已修复并验证（`ts-check` 该行错误消失）。

> **预期效果（A 组全部完成后）**: `pnpm ts-check` 非音乐口径 **17 → 0** 编译错误。✅ 已达成（重跑 `ts-check` 非音乐口径 = 0）。

---

## B. P0 — 运行时缺陷（浏览器实测，6 项）

### B1. `/api/customers` → 500（根因）
- **现象**: `GET /api/customers` 直接返回 500，body `{"error":"获取客户列表失败"}`。
- **真实根因（经 logs/app.log 确认）**: `better-sqlite3` 原生模块在 dev server 的 Node 下加载失败：
  ```
  [customers-route] 获取客户列表失败: {"code":"ERR_DLOPEN_FAILED"}
  [mockPersistence] SQLite 连接失败: better_sqlite3.node ... NODE_MODULE_VERSION 不匹配
  [TradeDataManager] 贸易数据 seed 失败: {"code":"ERR_DLOPEN_FAILED"}
  ```
  `node_modules` 内的 `better-sqlite3@12.10.0` 预编译二进制是针对 **Node 24（NODE_MODULE_VERSION 137）**；而 `pnpm dev` 默认使用的托管 Node 22 无法加载它 → 所有走 SQLite 的 API/页面全部 500。
  **注意**：`trade_customers` 表本身存在且有 88 行数据（由 TradeDataManager 在兼容 Node 下 seed）；表结构缺少 `score/source/notes` 列但 `rowToCustomer` 有兜底默认值，不是 500 主因。
- **修复（环境层，关键）**:
  1. 用**兼容 Node**（`D:\Work\node\node.exe`，v24，可正常 `require('better-sqlite3')`）启动 dev server：
     `PATH="D:/Work/node:$PATH" pnpm dev`（或 `D:/Work/node/node.exe node_modules/next/dist/bin/next dev --turbo --port 5002`）。
  2. （可选，健壮性）在 `initTables` 的 `trade_customers` 建表补 `score INTEGER DEFAULT 5`、`source TEXT DEFAULT ''`、`notes TEXT DEFAULT ''` 三列，并对存量库做 `ALTER TABLE ... ADD COLUMN`（当列不存在时），避免 `createCustomer` 写入时因缺列失败。
- **验证**: ✅ 用 Node24 启动后 `curl /api/customers` → 200 且返回数组；dev 日志显示 `[db-client] 数据库连接成功`；浏览器冒烟 `/api/customers` 不再 500。B2/B3/B4 同源 500 一并消除。

### B2. `/trade/leads` → 页面报错 "加载客户数据失败: HTTP 500"
- **根因**: 该页拉取客户数据调用的 API 返回 500，**与 B1 同源**（better-sqlite3 在 dev server 的 Node 下加载失败，客户数据 API 不可达）。非独立应用 bug。
- **修复**: 随 B1 的 Node 版本修复自动解决（客户 API 恢复正常）。
- **验证**: `/trade/leads` 控制台不再出现 500，列表正常渲染。

### B3. `/trade/products` → 页面报错 "加载产品数据失败: HTTP 500"
- **根因**: 产品数据 API 同样走 SQLite，受 B1 同源的 better-sqlite3 加载失败影响返回 500。
- **修复**: 随 B1 修复自动解决；如需健壮性，可参照 B1 可选项给 `trade_products` 表补列。
- **验证**: `/trade/products` 控制台无 500，产品列表渲染。

### B4. `/trade/dashboard` → 资源 500
- **根因**: 仪表盘依赖的客户/产品/订单等后端 API 受 B1 同源影响返回 500。
- **修复**: 随 B1 修复自动收敛。
- **验证**: `/trade/dashboard` 控制台无 500。

### B5. `/support/subscription` → `TypeError: Cannot read properties of undefined (reading 'find')`
- **根因**: `loadPlans` 中 `setPlans(data.plans)`——当 `/api/subscriptions?action=plans` 返回的 `data.plans` 为 `undefined` 时，`plans` 状态变为 `undefined`，渲染时 `plans.find(...)`（line 254）崩溃。
- **修复**: 守卫赋值：
  ```ts
  if (data.success) setPlans(Array.isArray(data.plans) ? data.plans : []);
  ```
  （两文件：`subscription/page.tsx:149`、`pricing/page.tsx:75`）
- **验证**: ✅ `/support/subscription` 浏览器冒烟通过，控制台无 `find` 错误（第二轮 92/92 含此项）。

### B6. `/support/pricing` → `TypeError: Cannot read properties of undefined (reading 'map')`
- **根因**: 同上 `setPlans(data.plans)` 当 `data.plans` 为 `undefined` → 渲染 `plans.map(...)`（line 176）崩溃。
- **修复**: 同 B5 守卫：`setPlans(Array.isArray(data.plans) ? data.plans : [])`（`pricing/page.tsx:75`）。
- **验证**: ✅ `/support/pricing` 浏览器冒烟通过，控制台无 `map` 错误（第二轮 92/92 含此项）。

> **预期效果（B 组全部完成后）**: 浏览器自动化 92 项检查 **86 → 92 全部通过**。✅ **已达成** — 应用本计划并以 Node 24 启动 dev server 后，重跑 `functional-browser-run.cjs` 结果 **92/92 全绿**（见 `defect-report.md` §5.1、`runtime-smoke-result.json`）。

---

## C. P1 — 功能风险（建议同期治理，非本次阻断项）
- `react-hooks/rules-of-hooks`(1)、`react-hooks/exhaustive-deps`(35)：检查 Hook 顺序与依赖。
- `no-unescaped-entities`(50)：JSX 特殊字符转义（潜在 XSS）。
- `react-hooks/immutability`(22)：避免直接 mutate state。

## D. 修复顺序建议
1. 先 A6/A7（db-client / scheduler 类型，最安全）→ A3/A4/A5（路由/组件类型）→ A1/A2（需改 mock/类型）。
2. 再 B1（customers 根因）→ B3（products）→ B5/B6（support 守卫）。
3. 每完成一组跑 `pnpm ts-check` / `pnpm lint` 与浏览器冒烟，确保不回归。
4. 最后扩展用例至 15 类/路由并重新导出 `batch-1.md`，重跑浏览器自动化复核。
