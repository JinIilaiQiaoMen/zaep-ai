/**
 * 构建时初始化 data 目录和必要的 JSON 文件
 * 用于 Vercel 部署：构建时可写，运行时 /var/task 只读
 * 预先创建空 JSON 文件，避免运行时读取报错
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(process.cwd(), 'data');

const files = [
  { name: 'accounts.json', content: { accounts: [], accountLinks: [] } },
  { name: 'users.json', content: { users: [] } },
  { name: 'organizations.json', content: { organizations: [] } },
  { name: 'bills.json', content: { bills: [] } },
  { name: 'subscriptions.json', content: { subscriptions: [] } },
  { name: 'feedback.json', content: [] },
  { name: 'knowledge_documents.json', content: [] },
  { name: 'knowledge_vectors.json', content: [] },
  { name: 'knowledge_bases.json', content: [] },
  { name: 'doc_versions.json', content: { versions: [] } },
  { name: 'conversations.json', content: { conversations: [] } },
  { name: 'activities.json', content: [] },
  { name: 'supply_chain.json', content: { nodes: [], edges: [] } },
  { name: 'cross_border_content.json', content: { items: [] } },
  { name: 'marketing_analytics.json', content: { metrics: [], campaigns: [] } },
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`[init-data-dir] Created directory: ${dir}`);
  }
}

function ensureFile(filePath, content) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(content, null, 2), 'utf-8');
    console.log(`[init-data-dir] Created file: ${filePath}`);
  } else {
    console.log(`[init-data-dir] File already exists: ${filePath}`);
  }
}

ensureDir(DATA_DIR);
ensureDir(path.join(DATA_DIR, 'uploads'));
ensureDir(path.join(DATA_DIR, 'reports'));

for (const file of files) {
  ensureFile(path.join(DATA_DIR, file.name), file.content);
}

console.log('[init-data-dir] Data directory initialization complete.');
