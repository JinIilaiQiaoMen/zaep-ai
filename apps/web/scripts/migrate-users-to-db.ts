/**
 * 数据迁移脚本：将 data/users.json 和 data/organizations.json 迁移到 SQLite
 *
 * 用法：npx tsx scripts/migrate-users-to-db.ts
 *
 * 此脚本会：
 * 1. 读取 data/users.json，将用户数据插入到 users 表
 * 2. 读取 data/organizations.json，将组织数据插入到 organizations 表
 * 3. 跳过已存在的记录（按 id 去重）
 */

import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "zaep.db");
const USERS_FILE_PATH = path.join(process.cwd(), "data", "users.json");
const ORGANIZATIONS_FILE_PATH = path.join(process.cwd(), "data", "organizations.json");

console.log("=".repeat(60));
console.log("数据迁移：JSON → SQLite");
console.log("=".repeat(60));

// 检查 JSON 文件是否存在
if (!fs.existsSync(USERS_FILE_PATH)) {
  console.log(`⚠️  users.json 不存在，跳过用户迁移`);
} else {
  const usersData = JSON.parse(fs.readFileSync(USERS_FILE_PATH, "utf-8"));
  console.log(`📄 users.json: ${usersData.users?.length || 0} 条用户记录`);
}

if (!fs.existsSync(ORGANIZATIONS_FILE_PATH)) {
  console.log(`⚠️  organizations.json 不存在，跳过组织迁移`);
} else {
  const orgsData = JSON.parse(fs.readFileSync(ORGANIZATIONS_FILE_PATH, "utf-8"));
  console.log(`📄 organizations.json: ${orgsData.organizations?.length || 0} 条组织记录`);
}

// 确保 data 目录存在
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// 连接数据库
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// 确保表存在
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    permissions TEXT DEFAULT '[]',
    avatar TEXT,
    organization_id TEXT,
    is_active INTEGER DEFAULT 1,
    last_login_at TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    plan TEXT DEFAULT 'free',
    max_users INTEGER DEFAULT 10,
    max_agents INTEGER DEFAULT 5,
    features TEXT DEFAULT '[]',
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )
`);

console.log("\n✅ 数据库表已就绪，开始迁移...\n");

// ==========================================
// 迁移组织
// ==========================================
if (fs.existsSync(ORGANIZATIONS_FILE_PATH)) {
  const orgsData = JSON.parse(fs.readFileSync(ORGANIZATIONS_FILE_PATH, "utf-8"));
  let orgsInserted = 0;
  let orgsSkipped = 0;

  for (const org of orgsData.organizations || []) {
    try {
      const existing = db.prepare("SELECT id FROM organizations WHERE id = ?").get(org.id);
      if (existing) {
        orgsSkipped++;
        continue;
      }

      db.prepare(`
        INSERT INTO organizations (id, name, slug, plan, max_users, max_agents, features, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        org.id,
        org.name,
        org.slug,
        org.plan || "free",
        org.maxUsers || 10,
        org.maxAgents || 5,
        JSON.stringify(org.features || []),
        org.isActive !== false ? 1 : 0,
        org.createdAt || new Date().toISOString(),
        org.updatedAt || null
      );
      orgsInserted++;
    } catch (error: any) {
      console.error(`  ❌ 组织 "${org.name}" 迁移失败:`, error.message);
    }
  }
  console.log(`📦 组织迁移: ${orgsInserted} 条插入, ${orgsSkipped} 条跳过`);
}

// ==========================================
// 迁移用户
// ==========================================
if (fs.existsSync(USERS_FILE_PATH)) {
  const usersData = JSON.parse(fs.readFileSync(USERS_FILE_PATH, "utf-8"));
  let usersInserted = 0;
  let usersSkipped = 0;

  for (const user of usersData.users || []) {
    try {
      const existing = db.prepare("SELECT id FROM users WHERE id = ?").get(user.id);
      if (existing) {
        usersSkipped++;
        continue;
      }

      db.prepare(`
        INSERT INTO users (id, email, password, name, role, permissions, avatar, organization_id, is_active, last_login_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email,
        user.password,
        user.name,
        user.role || "user",
        JSON.stringify(user.permissions || []),
        user.avatar || null,
        user.organizationId || null,
        user.isActive !== false ? 1 : 0,
        user.lastLoginAt || null,
        user.createdAt || new Date().toISOString(),
        user.updatedAt || null
      );
      usersInserted++;
    } catch (error: any) {
      console.error(`  ❌ 用户 "${user.email}" 迁移失败:`, error.message);
    }
  }
  console.log(`👤 用户迁移: ${usersInserted} 条插入, ${usersSkipped} 条跳过`);
}

// 验证
console.log("\n--- 验证 ---");
const userCount = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
const orgCount = db.prepare("SELECT COUNT(*) as cnt FROM organizations").get() as { cnt: number };
console.log(`✅ users 表: ${userCount.cnt} 条记录`);
console.log(`✅ organizations 表: ${orgCount.cnt} 条记录`);

db.close();
console.log("\n" + "=".repeat(60));
console.log("🎉 迁移完成！");
console.log("=".repeat(60));
console.log("\n💡 提示：迁移完成后可以删除 data/users.json 和 data/organizations.json");
console.log("   （应用已不再依赖这些 JSON 文件进行认证）");
