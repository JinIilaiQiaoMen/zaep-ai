// 导出Manager实例 - 使用Mock Managers
export {
  agentManager,
  knowledgeBaseManager,
  taskManager,
  conversationManager,
  conversationSessionManager,
  documentManager,
  taskDeliverableManager,
  conversationBoxManager,
  aiModelCallLogManager,
  chatSessionManager,
  departmentManager,
  employeeManager,
  jobPositionManager,
  jobApplicationManager,
  attendanceManager,
  leaveRequestManager,
  performanceReviewManager,
  salaryRecordManager,
  assetManager,
} from "./mockManager";

// 导出数据库实例 - 使用mock
export const getDbInstance = async (): Promise<any> => {
  const queryResult = [] as any[];
  
  const buildQuery = () => ({
    where: (condition: any) => buildQuery(),
    orderBy: (orderBy: any) => buildQuery(),
    limit: (limit: number) => buildQuery(),
    offset: (offset: number) => queryResult,
    leftJoin: (joinTable: any, onCondition: any) => buildQuery(),
  });
  
  return {
    query: new Proxy({}, {
      get: (target, tableName: string) => ({
        findMany: (options: any) => [],
        findFirst: (options: any) => null,
      })
    }),
    select: (columns?: any) => ({ 
      from: (table: any) => buildQuery()
    }),
    insert: (table: any) => ({ values: (data: any) => ({ returning: () => [] }) }),
    update: (table: any) => ({ set: (data: any) => ({ where: (condition: any) => ({ returning: () => [] }) }) }),
    delete: (table: any) => ({ where: (condition: any) => ({}) }),
    execute: async () => [],
    prepare: () => ({}),
  };
};

// 导出所有类型和schema
export * from "./shared/schema";
