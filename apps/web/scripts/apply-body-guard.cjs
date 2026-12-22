/**
 * 批量为写路由接入请求体基线校验。
 *
 * 规则（刻意收窄，避免误伤）：
 *  1. 仅替换 `await request.json()` —— 出站响应解析（response.json() 等）一律不动。
 *  2. 替换为 `await parseBody(request)`（无 schema → 走基线安全校验）。
 *  3. 文件内若未出现 parseBody，则在「文件头部注释/指令之后」插入导入语句。
 *     （不用「最后一条 import 之后」是因为多行 import 语句会把导入插进花括号中间）
 *
 * 用法：
 *   node scripts/apply-body-guard.cjs --dry       空跑，只报告
 *   node scripts/apply-body-guard.cjs             实际写入（写入前自动备份）
 *   node scripts/apply-body-guard.cjs --restore   从备份回滚
 */
const fs = require("fs");
const path = require("path");

const DRY = process.argv.includes("--dry");
const RESTORE = process.argv.includes("--restore");
const BACKUP_DIR = ".bak-body-guard";

// ---- 回滚：把备份拷回原位 ----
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

/**
 * 计算导入插入位置：跳过开头的空行、行注释、块注释与 "use client" 指令。
 */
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

const rows = JSON.parse(fs.readFileSync("write-routes.json", "utf8"));
const targets = rows.filter((r) => !r.guarded && r.hasBody);

let changedFiles = 0;
let changedCalls = 0;
let importAdded = 0;
const skipped = [];

for (const row of targets) {
  const file = row.f;
  const src = fs.readFileSync(file, "utf8");
  const lines = src.split(/\r?\n/);

  let callCount = 0;
  const out = lines.map((line) => {
    if (!line.includes("await request.json()")) return line;
    callCount += line.split("await request.json()").length - 1;
    return line.replaceAll("await request.json()", "await parseBody(request)");
  });

  if (callCount === 0) {
    skipped.push(file);
    continue;
  }

  if (!/\bparseBody\b/.test(src)) {
    const importLine = 'import { parseBody } from "@/lib/api-utils";';
    const at = insertionIndex(out);
    out.splice(at, 0, importLine);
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

console.log(DRY ? "=== DRY RUN ===" : "=== APPLIED ===");
console.log("目标文件:", targets.length);
console.log("改动文件:", changedFiles);
console.log("替换调用:", changedCalls);
console.log("补导入:", importAdded);
console.log("无 request.json() 而跳过:", skipped.length);
if (skipped.length) skipped.forEach((f) => console.log("  -", f));
