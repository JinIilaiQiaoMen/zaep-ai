---
name: "hidden-bug-hunter"
description: "Deep-scans Next.js/React codebases for hidden bugs including unmapped APIs, incomplete types, mock fallbacks, silent catches, empty implementations, and unused props. Invoke when user suspects invisible bugs, missing features, or wants a systematic codebase audit before writing resume or production release."
---

# Hidden Bug Hunter — 项目隐形缺陷深度排查

> 系统性地扫描项目中的"功能看起来正常，但实际缺少关键实现"的隐形 bug。适用于项目收尾、简历整理、上线前的质量检查。

## 触发场景

- 用户说"功能好像能用，但总感觉少了点什么"
- 用户要求"排查项目中的隐藏问题"
- 项目收尾阶段，准备写简历或上线
- 某个功能点了没反应，但页面正常渲染
- 数据看起来有，但刷新后内容不变

## 排查七维矩阵

执行排查时，必须按以下 7 个维度逐一扫描，每个维度给出问题清单、影响评估和修复建议。

---

### 维度 1: API 前后端映射检查

**目标**: 找出"后端写了接口但前端没调用"的幽灵功能。

**步骤**:
1. 扫描 `src/app/api/**/route.ts`，提取所有 HTTP 方法 + 路由路径
2. 扫描 `src` 下（排除 `app/api`）所有前端代码中的 API 调用
3. 对比两边，列出未被前端调用的 API
4. 对动态路由（`[id]`），使用正则模式匹配检查

**注意陷阱**: 前端可能通过变量间接调用 API（如 `const API_BASE = "/api/tasks"`），Grep 精确匹配会漏掉，需要读取变量定义上下文。

**修复原则**: 如果 API 是核心功能但前端没调用 → 补充前端调用；如果 API 是废弃的 → 删除后端代码避免维护负担。

---

### 维度 2: Mock 数据残留与静默错误

**目标**: 找出"看起来有数据，实际是静态假数据"和"失败时没有任何提示"的问题。

**扫描模式**:
- `MOCK_` / `mock` / `dummy` / `sample` / `fake` 变量定义
- `catch (e) { }` 空 catch 块
- `catch (e) { /* 静默失败 */ }`
- `catch (e) { setData(mockData) }` 直接回退假数据
- `catch { }` 无参数 catch

**修复原则**:
- 删除生产环境的 mock 兜底，改为 toast/alert 错误提示
- 空 catch 必须至少包含 `console.error` + 用户反馈
- 如果必须回退假数据（如演示环境），UI 必须明确标记"模拟数据"

---

### 维度 3: 类型定义完整性检查

**目标**: 找出"TypeScript 类型比实际数据少字段"导致的 UI 展示不全。

**扫描方法**:
1. 对比数据库 Schema（`src/storage/database/schema.ts`）与前端类型定义
2. 检查 API 返回的数据结构是否包含 Schema 中所有关键字段
3. 检查前端 interface 中大量 optional（`?`）字段是否都有空值处理
4. 检查 `any` 类型的使用

**常见症状**:
- 对象有 `description` 字段但 interface 没定义 → 详情面板空白
- API 返回了 `result` / `output` 但前端类型没有 → 产出内容无法展示
- 字段命名不一致（snake_case vs camelCase）→ 数据拿不到

---

### 维度 4: 空实现与占位符

**目标**: 找出"按钮点了没反应"的空函数和 TODO。

**扫描模式**:
- `onClick={() => {}}` / `() => {}` 空函数
- `TODO` / `FIXME` / `HACK` / `XXX` 注释
- `// 待实现` / `// 未完成` 中文注释
- 被注释掉的 `router.push` 等导航操作
- Modal/Dialog 打开后没有加载数据

---

### 维度 5: Props 接收但未使用

**目标**: 找出"父组件传了数据但子组件不渲染"的数据流断裂。

**扫描方法**:
1. 检查组件函数参数中解构的 props
2. 检查这些 props 是否在 JSX 中被引用
3. 检查 Context Provider 提供的值是否被 Consumer 消费
4. 检查 `useSearchParams()` 获取的参数是否被使用

---

### 维度 6: 状态与副作用问题

**目标**: 找出 useState/useEffect 中的隐藏问题。

**扫描模式**:
- 定义了但从未读取的 state
- useEffect 依赖数组为空但内部使用外部变量 → stale closure
- useEffect 中 setState 触发重新渲染 → 无限循环风险
- 表单提交了但数据没发送到后端

---

### 维度 7: 数据流与上下文断裂

**目标**: 找出跨组件数据传递中的断点。

**扫描方法**:
1. 检查 URL 路由参数是否被正确读取和使用
2. 检查页面级数据获取（`useEffect` + `fetch`）是否在子组件中重复获取
3. 检查全局状态（Zustand/Context）的写操作是否同步到读操作
4. 检查服务端组件（Server Component）和客户端组件（Client Component）的数据传递是否正确

---

## 自动化扫描脚本

在项目根目录创建 `scripts/audit-hidden-bugs.mjs`，运行 `node scripts/audit-hidden-bugs.mjs`:

```javascript
#!/usr/bin/env node
import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");

function walk(dir, pattern) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith(".") && entry.name !== "node_modules") {
      results.push(...walk(full, pattern));
    } else if (entry.isFile() && pattern.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function rel(p) { return relative(ROOT, p); }

// 1. 扫描后端 API
const apiRoutes = walk(join(SRC, "app", "api"), /route\.ts$/);
const endpoints = [];
for (const file of apiRoutes) {
  const content = readFileSync(file, "utf-8");
  const methods = ["GET","POST","PUT","PATCH","DELETE"].filter(m =>
    content.includes(`export async function ${m}`) || content.includes(`export function ${m}`)
  );
  const routePath = rel(file).replace(/\\route\.ts$/, "").replace(/\\/g, "/").replace("src/app/api", "/api");
  if (methods.length) endpoints.push({ path: routePath, methods });
}

// 2. 扫描前端调用
const frontendFiles = walk(SRC, /\.(tsx|ts|jsx|js)$/);
const frontendCalls = [];
for (const file of frontendFiles) {
  if (file.includes("\\api\\")) continue;
  const content = readFileSync(file, "utf-8");
  const matches = content.matchAll(/fetch\s*\(\s*["']?\s*(\/api\/[^"')\s]+)/g);
  for (const m of matches) frontendCalls.push(m[1]);
}

// 3. 对比（简化版，动态路由需要更复杂的匹配）
const frontendUrls = new Set(frontendCalls.map(u => u.replace(/\/$/, "")));
const uncovered = endpoints.filter(ep => {
  const base = ep.path.replace(/\/\[.*?\]/g, "");
  return ![...frontendUrls].some(u => u.startsWith(base));
});

// 4. 扫描静默 catch
const silentCatches = [];
for (const file of frontendFiles) {
  const content = readFileSync(file, "utf-8");
  if (/catch\s*\(\s*\w*\s*\)\s*\{\s*(?:\/\/.*)?\s*\}/.test(content)) {
    silentCatches.push(rel(file));
  }
}

// 5. 扫描 TODO
const todos = [];
for (const file of frontendFiles) {
  const lines = readFileSync(file, "utf-8").split("\n");
  lines.forEach((line, i) => {
    if (/TODO|FIXME|HACK|XXX/.test(line)) todos.push(`${rel(file)}:${i+1}`);
  });
}

console.log("=== 隐藏 Bug 扫描报告 ===");
console.log(`API 端点: ${endpoints.length}, 前端调用: ${frontendCalls.length}, 未调用: ${uncovered.length}`);
console.log(`静默 catch: ${silentCatches.length}, TODO: ${todos.length}`);
```

---

## 输出格式

排查完成后，按以下格式输出报告：

```
## 扫描报告 — 共发现 N 个隐形问题

### 高优先级（功能缺失/数据错误）
| # | 文件 | 问题 | 影响 | 修复方案 |

### 中优先级（体验缺陷）
| # | 文件 | 问题 | 影响 | 修复方案 |

### 低优先级（代码债务）
| # | 文件 | 问题 | 影响 | 修复方案 |
```

然后询问用户："是否立即修复高优先级问题？"

---

## 修复优先级判定

| 优先级 | 判定标准 |
|--------|---------|
| **高** | 核心功能不可用（如创建任务后看不到结果）、数据静默丢失、安全相关 |
| **中** | 功能可用但体验差（如mock数据没标记、错误没提示）、性能问题 |
| **低** | 代码冗余、未使用的导入、类型不精确但不影响运行 |
