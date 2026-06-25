import { getDb } from "../src/lib/db-client";

async function checkDuplicateSessions() {
  const db = await getDb({});
  
  try {
    // 查询所有会话
    const results = await db.execute(
      "SELECT id, title, createdAt, COUNT(*) as count FROM chat_sessions GROUP BY id HAVING COUNT(*) > 1"
    ) as any[];
    
    if (results && results.length > 0) {
      console.log("发现重复的会话ID:", results);
      return results;
    }
    
    // 查找所有 ID 包含时间戳模式的会话
    const allSessions = await db.execute(
      "SELECT id, title, createdAt FROM chat_sessions ORDER BY createdAt DESC"
    ) as any[];
    
    console.log(`总共有 ${allSessions.length} 个会话`);
    
    // 检查是否有重复的时间戳前缀
    const timestampMap = new Map<string, number>();
    const duplicateTimestamps: string[] = [];
    
    allSessions.forEach((session: any) => {
      // 提取时间戳部分
      const match = session.id.match(/conv_(\d+)/);
      if (match) {
        const timestamp = match[1];
        if (timestampMap.has(timestamp)) {
          if (!duplicateTimestamps.includes(timestamp)) {
            duplicateTimestamps.push(timestamp);
          }
        } else {
          timestampMap.set(timestamp, 1);
        }
      }
    });
    
    if (duplicateTimestamps.length > 0) {
      console.log(`发现 ${duplicateTimestamps.length} 个重复的时间戳前缀`);
      console.log("重复的时间戳:", duplicateTimestamps.slice(0, 10)); // 只显示前10个
    } else {
      console.log("没有发现重复的时间戳前缀");
    }
    
    return { total: allSessions.length, duplicateTimestamps };
  } catch (error) {
    console.error("检查失败:", error);
    throw error;
  }
}

checkDuplicateSessions()
  .then(result => {
    console.log("检查完成:", result);
    process.exit(0);
  })
  .catch(error => {
    console.error("执行失败:", error);
    process.exit(1);
  });
