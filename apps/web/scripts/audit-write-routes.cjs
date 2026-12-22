const fs = require("fs");
const path = require("path");

function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts" || e.name === "route.tsx") out.push(p);
  }
  return out;
}

const files = walk("src/app/api");
const rows = [];
const METHOD_RE = (m) =>
  new RegExp("export\\s+(?:async\\s+)?function\\s+" + m + "\\b|export\\s+const\\s+" + m + "\\b");

for (const f of files) {
  const s = fs.readFileSync(f, "utf8");
  const methods = ["POST", "PUT", "PATCH", "DELETE"].filter((m) => METHOD_RE(m).test(s));
  if (!methods.length) continue;
  const guarded = /parseBody|z\.object|z\.looseObject|safeParse|\.parse\(/.test(s);
  const hasBody = /await\s+request\.json\(\)|request\.json\(\)/.test(s);
  rows.push({ f: f.replace(/\\/g, "/"), methods, guarded, hasBody });
}

console.log("写路由文件总数:", rows.length);
console.log("已有校验:", rows.filter((r) => r.guarded).length);
console.log("待补校验:", rows.filter((r) => !r.guarded).length);
console.log("其中会读 request.json():", rows.filter((r) => !r.guarded && r.hasBody).length);

const m = {};
for (const r of rows.filter((x) => !x.guarded)) {
  const parts = r.f.split("/");
  const k = parts[3] || "root";
  m[k] = (m[k] || 0) + 1;
}
console.log("--- 按模块统计（待补）---");
console.log(Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ":" + v).join("  "));

fs.writeFileSync("write-routes.json", JSON.stringify(rows, null, 1));
