/**
 * 第二轮：补齐第一轮遗漏的请求体读取点。
 *
 * 与第一轮的区别：
 *  - 扫描范围 = src/app/api 下所有 route.ts（不再按「是否已有校验」过滤），
 *    因为很多文件只有部分 handler 接入了 parseBody，其余 handler 仍是裸 request.json()。
 *  - 额外覆盖 `await req.json()`（trade 模块用的是 req 变量名）。
 *  - 仍然只认 request / req 两个变量名，绝不碰 response / res / *Response 等出站解析。
 *
 * 用法：
 *   node scripts/apply-body-guard-pass2.cjs --dry
 *   node scripts/apply-body-guard-pass2.cjs
 *   node scripts/apply-body-guard-pass2.cjs --restore
 */
const fs = require("fs");
const path = require("path");

const DRY = process.argv.includes("--dry");
const RESTORE = process.argv.includes("--restore");
const BACKUP_DIR = ".bak-body-guard2";

if (RESTORE) {
  let n = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const rel = path.relative(BACKUP_DIR, p).replace(/\\/g, "/");
        fs.mkdirSync(path.dirname(rel), { recursive: true });
        fs.copyFileSync(p, rel);
        n++;
      }
    }
  };
  if (fs.existsSync(BACKUP_DIR)) walk(BACKUP_DIR);
  console.log(`已回滚 ${n} 个文件`);
  process.exit(0);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts" || e.name === "route.tsx") out.push(p);
  }
  return out;
}

function insertionIndex(lines) {
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (t === "") { i++; continue; }
    if (t.startsWith("//")) { i++; continue; }
    if (t.startsWith("/*")) {
      while (i < lines.length && !lines[i].includes("*/")) i++;
      i++;
      continue;
    }
    if (/^["']use [a-z]+["'];?$/.test(t)) { i++; continue; }
    break;
  }
  return i;
}

const PATTERNS = ["await request.json()", "await req.json()"];

let changedFiles = 0;
let changedCalls = 0;
let importAdded = 0;

for (const file of walk("src/app/api")) {
  const src = fs.readFileSync(file, "utf8");
  if (!PATTERNS.some((p) => src.includes(p))) continue;

  const lines = src.split(/\r?\n/);
  let callCount = 0;
  const out = lines.map((line) => {
    if (line.includes("parseBody")) return line;
    let next = line;
    for (const p of PATTERNS) {
      while (next.includes(p)) {
        callCount++;
        const varName = p.startsWith("await request") ? "request" : "req";
        next = next.replace(p, `await parseBody(${varName})`);
      }
    }
    return next;
  });

  if (callCount === 0) continue;

  if (!/\bparseBody\b/.test(src)) {
    const at = insertionIndex(out);
    out.splice(at, 0, 'import { parseBody } from "@/lib/api-utils";');
    importAdded++;
  }

  changedFiles++;
  changedCalls += callCount;
  if (!DRY) {
    const bak = path.join(BACKUP_DIR, file);
    fs.mkdirSync(path.dirname(bak), { recursive: true });
    fs.copyFileSync(file, bak);
    fs.writeFileSync(file, out.join("\n"), "utf8");
  }
}

console.log(DRY ? "=== PASS2 DRY RUN ===" : "=== PASS2 APPLIED ===");
console.log("改动文件:", changedFiles);
console.log("替换调用:", changedCalls);
console.log("补导入:", importAdded);
