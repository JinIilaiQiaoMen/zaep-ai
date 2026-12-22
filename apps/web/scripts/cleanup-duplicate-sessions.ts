#!/usr/bin/env tsx

import { getDb } from "../src/lib/db-client";

async function cleanupDuplicateSessions() {
  const db = await getDb({});
  
  try {
    console.log("🔍 检查数据库中的重复会话...\n");
    
    // 1. 查询所有会话，按ID分组
    const allSessions = await db.execute(`
      SELECT id, title, createdAt, updatedAt 
      FROM chat_sessions 
      ORDER BY createdAt DESC
    `) as any[];
    
    console.log(`📊 总共有 ${allSessions.length} 条会话记录`);
    
    // 2. 找出重复的ID
    const idCount = new Map<string, number>();
    allSessions.forEach((session: any) => {
      const count = idCount.get(session.id) || 0;
      idCount.set(session.id, count + 1);
    });
    
    const duplicateIds = Array.from(idCount.entries())
      .filter(([id, count]) => count > 1)
      .map(([id, count]) => ({ id, count }));
    
    if (duplicateIds.length === 0) {
      console.log("✅ 没有发现重复的会话ID");
      return;
    }
    
    console.log(`⚠️  发现 ${duplicateIds.length} 个重复的会话ID:\n`);
    duplicateIds.slice(0, 10).forEach(({ id, count }) => {
      console.log(`  - ${id}: 出现 ${count} 次`);
    });
    
    // 3. 清理重复的会话（保留最新创建的那个）
    console.log("\n🧹 开始清理重复会话...\n");
    
    for (const { id, count } of duplicateIds) {
      // 查询该ID的所有会话
      const sessionsWithId = await db.execute(
        `SELECT * FROM chat_sessions WHERE id = ? ORDER BY createdAt DESC`,
        [id]
      ) as any[];
      
      if (sessionsWithId.length > 1) {
        // 保留第一条（最新的），删除其余的
        const toKeep = sessionsWithId[0];
        const toDelete = sessionsWithId.slice(1);
        
        console.log(`  处理 ID: ${id}`);
        console.log(`    保留: ${toKeep.createdAt} - "${toKeep.title}"`);
        console.log(`    删除: ${toDelete.length} 条重复记录`);
        
        // 删除重复记录
        for (const session of toDelete) {
          await db.execute(
            `DELETE FROM chat_sessions WHERE id = ? AND createdAt = ?`,
            [session.id, session.createdAt]
          );
        }
      }
    }
    
    // 4. 验证清理结果
    console.log("\n✅ 验证清理结果...\n");
    
    const remainingSessions = await db.execute(`
      SELECT id, COUNT(*) as count 
      FROM chat_sessions 
      GROUP BY id 
      HAVING count > 1
    `) as any[];
    
    if (remainingSessions.length === 0) {
      console.log("✅ 清理成功！没有发现重复的会话ID\n");
    } else {
      console.log(`❌ 还有 ${remainingSessions.length} 个重复ID未处理\n`);
    }
    
  } catch (error) {
    console.error("❌ 清理失败:", error);
    throw error;
  }
}

cleanupDuplicateSessions()
  .then(() => {
    console.log("🎉 数据库清理完成！");
    process.exit(0);
  })
  .catch((error) => {
    console.error("💥 发生错误:", error);
    process.exit(1);
  });
