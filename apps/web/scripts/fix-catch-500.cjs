/**
 * 修复「catch 一律返回 500」导致的错误码失真：
 * 把 `return NextResponse.json({ error: error.message }, { status: 500 });`
 * 换成 `return createErrorResponse(error);`，
 * 让 AppError（400/401/403/409 等）返回正确状态码与统一响应结构，
 * 未知错误仍映射为 500 且不泄漏内部细节。
 *
 * 用法：
 *   node scripts/fix-catch-500.cjs --dry
 *   node scripts/fix-catch-500.cjs
 *   node scripts/fix-catch-500.cjs --restore
 */
const fs = require("fs");
const path = require("path");

const DRY = process.argv.includes("--dry");
const RESTORE = process.argv.includes("--restore");
const BACKUP_DIR = ".bak-catch500";
const TARGET = 'return NextResponse.json({ error: error.message }, { status: 500 });';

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
    else if (e.name === "route.ts") out.push(p);
  }
  return out;
}

let files = 0;
let calls = 0;
let importsPatched = 0;

for (const file of walk("src/app/api")) {
  const src = fs.readFileSync(file, "utf8");
  if (!src.includes(TARGET)) continue;

  let out = src.split(/\r?\n/).map((l) => {
    if (!l.includes(TARGET)) return l;
    calls++;
    const indent = l.match(/^\s*/)[0];
    return `${indent}return createErrorResponse(error);`;
  });

  let text = out.join("\n");

  // 补齐导入
  if (!/\bcreateErrorResponse\b/.test(src)) {
    if (/import \{ parseBody \} from "@\/lib\/api-utils";/.test(text)) {
      text = text.replace(
        'import { parseBody } from "@/lib/api-utils";',
        'import { parseBody, createErrorResponse } from "@/lib/api-utils";'
      );
    } else {
      const lines = text.split(/\r?\n/);
      let at = 0;
      while (at < lines.length) {
        const t = lines[at].trim();
        if (t === "" || t.startsWith("//")) { at++; continue; }
        if (t.startsWith("/*")) { while (at < lines.length && !lines[at].includes("*/")) at++; at++; continue; }
        if (/^["']use [a-z]+["'];?$/.test(t)) { at++; continue; }
        break;
      }
      lines.splice(at, 0, 'import { createErrorResponse } from "@/lib/api-utils";');
      text = lines.join("\n");
    }
    importsPatched++;
  }

  files++;
  if (!DRY) {
    const bak = path.join(BACKUP_DIR, file);
    fs.mkdirSync(path.dirname(bak), { recursive: true });
    fs.copyFileSync(file, bak);
    fs.writeFileSync(file, text, "utf8");
  }
}

console.log(DRY ? "=== DRY ===" : "=== APPLIED ===");
console.log("改动文件:", files, "替换 catch:", calls, "补导入:", importsPatched);
