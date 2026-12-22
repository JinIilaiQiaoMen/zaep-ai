// 将生成器产出的功能测试案例导出为 Markdown 文档（Batch 1）— CommonJS 版
const path = require('path');
const fs = require('fs');
const { CATALOG } = require(path.resolve(__dirname, '../../.tmp-funcjs/catalog.js'));
const { generateCases } = require(path.resolve(__dirname, '../../.tmp-funcjs/generator.js'));
const { CATEGORY_LABEL, CASE_CATEGORIES } = require(path.resolve(__dirname, '../../.tmp-funcjs/schema.js'));

const OUT = path.resolve(__dirname, '../../docs/testing/test-cases/batch-1.md');

function caseBlock(c) {
  return [
    `#### ${c.id} · ${c.title}  \n`,
    `- **分类**: ${CATEGORY_LABEL[c.category]} \`${c.category}\` | **优先级**: ${c.priority} | **类型**: ${c.type} | **自动化**: ${c.automated ? '是' : '待落地'}`,
    `- **前置**: ${c.preconditions.join('；')}`,
    `- **步骤**:`,
    ...c.steps.map((s) => `  - ${s}`),
    `- **预期**:`,
    ...c.expected.map((s) => `  - ${s}`),
    '',
  ].join('\n');
}

function main() {
  const byDomain = new Map();
  for (const e of CATALOG) {
    if (!byDomain.has(e.domain)) byDomain.set(e.domain, []);
    byDomain.get(e.domain).push(e);
  }
  const casesPerRoute = generateCases(CATALOG[0]).length;
  const totalCases = CATALOG.length * casesPerRoute;
  const categoryKeys = CASE_CATEGORIES.join('/');
  const lines = [];
  lines.push('# ZAEP 功能测试案例 — Batch 1（页面/路由粒度）\n');
  lines.push(`> 生成方式：路由类型驱动生成器（\`tests/functional/generator.ts\`）\n`);
  lines.push(`- 路由条目：${CATALOG.length}\n- 每路由案例数：${casesPerRoute}\n- 案例总数：**${totalCases}**\n- 分类：${categoryKeys}\n`);
  lines.push('## 覆盖矩阵\n');
  lines.push('| 功能域 | 路由数 | 案例数 |');
  lines.push('|--------|-------|-------|');
  for (const [dom, entries] of [...byDomain.entries()].sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`| ${dom} | ${entries.length} | ${entries.length * casesPerRoute} |`);
  }
  lines.push(`| **合计** | **${CATALOG.length}** | **${totalCases}** |\n`);
  for (const [dom, entries] of [...byDomain.entries()].sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`\n---\n## 功能域：${dom}（${entries.length} 路由）\n`);
    for (const e of entries) {
      lines.push(`\n### ${e.title} — \`${e.route}\`\n`);
      lines.push(`<details><summary>展开 ${casesPerRoute} 条案例</summary>\n`);
      for (const c of generateCases(e)) lines.push(caseBlock(c));
      lines.push(`</details>\n`);
    }
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.join('\n'), 'utf8');
  console.log(`已导出 ${CATALOG.length} 路由 x ${casesPerRoute} = ${totalCases} 案例 -> ${OUT}`);
}
main();
