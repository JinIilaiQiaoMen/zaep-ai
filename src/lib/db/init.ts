/**
 * 数据库初始化脚本
 *
 * 运行: npx tsx src/lib/db/init.ts
 */

import { pool } from "./connection";

async function initDatabase() {
  console.log("🔧 开始初始化数据库...");

  const client = await pool.connect();

  try {
    console.log("📦 创建扩展...");
    await client.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    console.log("👥 创建用户表...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255),
        email VARCHAR(255) UNIQUE NOT NULL,
        email_verified TIMESTAMP,
        image VARCHAR(500),
        password VARCHAR(255),
        role VARCHAR(50) DEFAULT 'user',
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    console.log("🤖 创建智能体表...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS agents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL,
        role VARCHAR(255),
        department VARCHAR(255),
        description TEXT,
        system_prompt TEXT,
        capabilities TEXT[],
        knowledge_base_id UUID,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    console.log("💬 创建对话表...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS conversations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID REFERENCES agents(id),
        task_id UUID,
        user_message TEXT NOT NULL,
        agent_response TEXT,
        model_used VARCHAR(100),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    console.log("📚 创建知识库表...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS knowledge_bases (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type VARCHAR(50) DEFAULT 'individual',
        document_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    console.log("📄 创建文档表...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        knowledge_base_id UUID REFERENCES knowledge_bases(id),
        title VARCHAR(500) NOT NULL,
        content TEXT,
        content_hash VARCHAR(100),
        metadata JSONB,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    console.log("✅ 创建索引...");
    await client.query(`CREATE INDEX IF NOT EXISTS idx_agents_is_active ON agents(is_active)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_conversations_agent_id ON conversations(agent_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_conversations_created_at ON conversations(created_at)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_documents_knowledge_base_id ON documents(knowledge_base_id)`);

    console.log("✅ 数据库初始化完成！");

  } catch (error) {
    console.error("❌ 数据库初始化失败:", error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

initDatabase().catch(console.error);
