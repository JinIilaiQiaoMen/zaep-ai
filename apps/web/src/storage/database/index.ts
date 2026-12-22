/**
 * 存储层统一出口
 *
 * 所有业务 Manager 均为真实 Drizzle PostgreSQL 单例，不再包含内存 mock 或 SQLite 实现。
 * 迁移入口只允许由版本化迁移执行，本文件不执行 DDL。
 */

export { agentManager } from "./agentManager";
export { knowledgeBaseManager } from "./knowledgeBaseManager";
export { taskManager } from "./taskManager";

export { conversationManager } from "./conversationManager";
export { conversationSessionManager } from "./conversationSessionManager";
export { documentManager } from "./documentManager";
export { taskDeliverableManager } from "./taskDeliverableManager";
export { conversationBoxManager } from "./conversationBoxManager";
export { aiModelCallLogManager } from "./aiModelCallLogManager";
export { chatSessionManager } from "./chatSessionManager";

export {
  departmentManager,
  employeeManager,
  jobPositionManager,
  jobApplicationManager,
  attendanceManager,
  leaveRequestManager,
  performanceReviewManager,
  salaryRecordManager,
  assetManager,
} from "./enterpriseManager";

import { getDb } from "@/lib/db-client";

/** 返回与其他入口共享的真实 Drizzle PostgreSQL 实例。 */
export const getDbInstance = () => getDb(null);

// 导出所有类型和schema
export * from "./shared/schema";
