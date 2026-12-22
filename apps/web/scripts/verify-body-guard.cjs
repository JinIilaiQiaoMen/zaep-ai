/**
 * 校验批量改动的安全性：与 .bak-body-guard 中的原始文件逐行 diff，
 * 确认每个文件的差异「只有」两类：
 *   1. 新增一行 `import { parseBody } from "@/lib/api-utils";`
 *   2. `await request.json()` → `await parseBody(request)`
 * 出现任何其他差异即判定为异常，需要人工复核。
 */
const fs = require("fs");
const path = require("path");

const BACKUP_DIR = process.argv[2] || ".bak-body-guard";
const IMPORT_RE = /^import \{ parseBody \} from "@\/lib\/api-utils";$/;

let ok = 0;
const anomalies = [];
const stats = { importLines: 0, callReplacements: 0 };

const walk = (d, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

for (const bak of walk(BACKUP_DIR)) {
  const rel = path.relative(BACKUP_DIR, bak).replace(/\\/g, "/");
  const now = fs.readFileSync(rel, "utf8").split(/\r?\n/);
  const old = fs.readFileSync(bak, "utf8").split(/\r?\n/);

  // 去掉新增的 import 行后，剩余内容应与原文件逐行一致（除调用替换外）
  const nowNoImport = now.filter((l) => !IMPORT_RE.test(l.trim()));
  stats.importLines += now.length - nowNoImport.length;

  if (nowNoImport.length !== old.length) {
    anomalies.push(`${rel}: 行数不一致 (原 ${old.length} / 现 ${nowNoImport.length})`);
    continue;
  }

  let fileOk = true;
  for (let i = 0; i < old.length; i++) {
    if (nowNoImport[i] === old[i]) continue;
    const expected = old[i]
      .replaceAll("await request.json()", "await parseBody(request)")
      .replaceAll("await req.json()", "await parseBody(req)");
    if (expected === nowNoImport[i]) {
      stats.callReplacements +=
        (old[i].split("await request.json()").length - 1) +
        (old[i].split("await req.json()").length - 1);
      continue;
    }
    anomalies.push(`${rel}:${i + 1} 意外改动\n    原: ${old[i]}\n    现: ${nowNoImport[i]}`);
    fileOk = false;
  }
  if (fileOk) ok++;
}

console.log("核验文件数:", ok + anomalies.length);
console.log("完全一致:", ok);
console.log("新增 import 行:", stats.importLines);
console.log("替换调用处:", stats.callReplacements);
console.log("异常:", anomalies.length);
anomalies.slice(0, 20).forEach((a) => console.log("  !", a));
