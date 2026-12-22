import { eq, and, SQL, desc, sql, isNull, gte, lte } from "drizzle-orm";
import { getDb } from "@/lib/db-client";
import * as schema from "./shared/schema";
import type {
  InsertDepartment,
  UpdateDepartment,
  Department,
  InsertEmployee,
  UpdateEmployee,
  Employee,
  InsertJobPosition,
  UpdateJobPosition,
  JobPosition,
  InsertJobApplication,
  UpdateJobApplication,
  JobApplication,
  InsertAttendanceRecord,
  UpdateAttendanceRecord,
  AttendanceRecord,
  InsertLeaveRequest,
  UpdateLeaveRequest,
  LeaveRequest,
  InsertPerformanceReview,
  UpdatePerformanceReview,
  PerformanceReview,
  InsertSalaryRecord,
  UpdateSalaryRecord,
  SalaryRecord,
  InsertAsset,
  UpdateAsset,
  Asset
} from "./shared/schema";

// 导入企业管理相关的schema和类型
const {
  departments,
  employees,
  jobPositions,
  jobApplications,
  attendanceRecords,
  leaveRequests,
  performanceReviews,
  salaryRecords,
  assets,
  insertDepartmentSchema,
  updateDepartmentSchema,
  insertEmployeeSchema,
  updateEmployeeSchema,
  insertJobPositionSchema,
  updateJobPositionSchema,
  insertJobApplicationSchema,
  updateJobApplicationSchema,
  insertAttendanceRecordSchema,
  updateAttendanceRecordSchema,
  insertLeaveRequestSchema,
  updateLeaveRequestSchema,
  insertPerformanceReviewSchema,
  updatePerformanceReviewSchema,
  insertSalaryRecordSchema,
  updateSalaryRecordSchema,
  insertAssetSchema,
  updateAssetSchema,
} = schema;

// ==========================================
// 部门管理器
// ==========================================
export class DepartmentManager {
  async create(data: InsertDepartment): Promise<Department> {
    const db = await getDb(schema);
    const validated = insertDepartmentSchema.parse(data);
    const [result] = await db.insert(departments).values(validated).returning();
    return result;
  }

  async getAll(options: { status?: string } = {}): Promise<Department[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.status) {
      conditions.push(eq(departments.status, options.status));
    }
    return db.query.departments.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(departments.createdAt)],
    });
  }

  async getById(id: string): Promise<Department | null> {
    const db = await getDb(schema);
    const result = await db.query.departments.findFirst({
      where: eq(departments.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateDepartment): Promise<Department | null> {
    const db = await getDb(schema);
    const validated = updateDepartmentSchema.parse(data);
    const [result] = await db
      .update(departments)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(departments.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(departments).where(eq(departments.id, id)).execute() as { rowCount?: number };
    return (result.rowCount ?? 0) > 0;
  }

  async updateEmployeeCount(id: string): Promise<void> {
    const db = await getDb(schema);
    const count = await db
      .select({ count: sql<number>`count(*)` })
      .from(employees)
      .where(and(eq(employees.departmentId, id), eq(employees.status, "active")));
    
    await db
      .update(departments)
      .set({ employeeCount: Number(count[0]?.count || 0), updatedAt: new Date() })
      .where(eq(departments.id, id));
  }
}

// ==========================================
// 员工管理器
// ==========================================
export class EmployeeManager {
  async create(data: InsertEmployee): Promise<Employee> {
    const db = await getDb(schema);
    const validated = insertEmployeeSchema.parse(data);
    const [result] = await db.insert(employees).values(validated).returning();
    
    // 更新部门员工数
    if (validated.departmentId) {
      await new DepartmentManager().updateEmployeeCount(validated.departmentId);
    }
    
    return result;
  }

  async getAll(options: {
    departmentId?: string;
    status?: string;
    skip?: number;
    limit?: number;
  } = {}): Promise<Employee[]> {
    const { skip = 0, limit = 100 } = options;
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    
    if (options.departmentId) {
      conditions.push(eq(employees.departmentId, options.departmentId));
    }
    if (options.status) {
      conditions.push(eq(employees.status, options.status));
    }

    return db.query.employees.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      limit,
      offset: skip,
      orderBy: [desc(employees.createdAt)],
    });
  }

  async getById(id: string): Promise<Employee | null> {
    const db = await getDb(schema);
    const result = await db.query.employees.findFirst({
      where: eq(employees.id, id),
    });
    return result || null;
  }

  async getByEmployeeNo(employeeNo: string): Promise<Employee | null> {
    const db = await getDb(schema);
    const result = await db.query.employees.findFirst({
      where: eq(employees.employeeNo, employeeNo),
    });
    return result || null;
  }

  async update(id: string, data: UpdateEmployee): Promise<Employee | null> {
    const db = await getDb(schema);
    const validated = updateEmployeeSchema.parse(data);
    const oldEmployee = await this.getById(id);
    
    const [result] = await db
      .update(employees)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(employees.id, id))
      .returning();
    
    // 如果部门变更，更新两个部门的员工数
    if (oldEmployee && validated.departmentId && oldEmployee.departmentId !== validated.departmentId) {
      const deptManager = new DepartmentManager();
      if (oldEmployee.departmentId) {
        await deptManager.updateEmployeeCount(oldEmployee.departmentId);
      }
      await deptManager.updateEmployeeCount(validated.departmentId);
    }
    
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const employee = await this.getById(id);
    const result = await db.delete(employees).where(eq(employees.id, id)).execute() as { rowCount?: number };
    
    // 更新部门员工数
    if (employee?.departmentId) {
      await new DepartmentManager().updateEmployeeCount(employee.departmentId);
    }
    
    return (result.rowCount ?? 0) > 0;
  }

  async getStats(): Promise<{
    total: number;
    active: number;
    onLeave: number;
    inactive: number;
  }> {
    const db = await getDb(schema);
    const total = await db.select({ count: sql<number>`count(*)` }).from(employees);
    const active = await db.select({ count: sql<number>`count(*)` }).from(employees).where(eq(employees.status, "active"));
    const onLeave = await db.select({ count: sql<number>`count(*)` }).from(employees).where(eq(employees.status, "on_leave"));
    const inactive = await db.select({ count: sql<number>`count(*)` }).from(employees).where(eq(employees.status, "inactive"));

    return {
      total: Number(total[0]?.count || 0),
      active: Number(active[0]?.count || 0),
      onLeave: Number(onLeave[0]?.count || 0),
      inactive: Number(inactive[0]?.count || 0),
    };
  }
}

// ==========================================
// 招聘职位管理器
// ==========================================
export class JobPositionManager {
  async create(data: InsertJobPosition): Promise<JobPosition> {
    const db = await getDb(schema);
    const validated = insertJobPositionSchema.parse(data);
    const [result] = await db.insert(jobPositions).values(validated).returning();
    return result;
  }

  async getAll(options: { status?: string; departmentId?: string } = {}): Promise<JobPosition[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.status) {
      conditions.push(eq(jobPositions.status, options.status));
    }
    if (options.departmentId) {
      conditions.push(eq(jobPositions.departmentId, options.departmentId));
    }
    return db.query.jobPositions.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(jobPositions.createdAt)],
    });
  }

  async getById(id: string): Promise<JobPosition | null> {
    const db = await getDb(schema);
    const result = await db.query.jobPositions.findFirst({
      where: eq(jobPositions.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateJobPosition): Promise<JobPosition | null> {
    const db = await getDb(schema);
    const validated = updateJobPositionSchema.parse(data);
    const [result] = await db
      .update(jobPositions)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(jobPositions.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(jobPositions).where(eq(jobPositions.id, id)).execute() as { rowCount?: number };
    return (result.rowCount ?? 0) > 0;
  }

  async getStats(): Promise<{
    total: number;
    open: number;
    filled: number;
    closed: number;
  }> {
    const db = await getDb(schema);
    const total = await db.select({ count: sql<number>`count(*)` }).from(jobPositions);
    const open = await db.select({ count: sql<number>`count(*)` }).from(jobPositions).where(eq(jobPositions.status, "open"));
    const filled = await db.select({ count: sql<number>`count(*)` }).from(jobPositions).where(eq(jobPositions.status, "filled"));
    const closed = await db.select({ count: sql<number>`count(*)` }).from(jobPositions).where(eq(jobPositions.status, "closed"));

    return {
      total: Number(total[0]?.count || 0),
      open: Number(open[0]?.count || 0),
      filled: Number(filled[0]?.count || 0),
      closed: Number(closed[0]?.count || 0),
    };
  }
}

// ==========================================
// 求职申请管理器
// ==========================================
export class JobApplicationManager {
  async create(data: InsertJobApplication): Promise<JobApplication> {
    const db = await getDb(schema);
    const validated = insertJobApplicationSchema.parse(data);
    const [result] = await db.insert(jobApplications).values(validated).returning();
    return result;
  }

  async getAll(options: { positionId?: string; status?: string } = {}): Promise<JobApplication[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.positionId) {
      conditions.push(eq(jobApplications.positionId, options.positionId));
    }
    if (options.status) {
      conditions.push(eq(jobApplications.status, options.status));
    }
    return db.query.jobApplications.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(jobApplications.createdAt)],
    });
  }

  async getById(id: string): Promise<JobApplication | null> {
    const db = await getDb(schema);
    const result = await db.query.jobApplications.findFirst({
      where: eq(jobApplications.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateJobApplication): Promise<JobApplication | null> {
    const db = await getDb(schema);
    const validated = updateJobApplicationSchema.parse(data);
    const [result] = await db
      .update(jobApplications)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(jobApplications.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(jobApplications).where(eq(jobApplications.id, id)).execute() as { rowCount?: number };
    return (result.rowCount ?? 0) > 0;
  }

  async getStats(): Promise<{
    total: number;
    applied: number;
    interviewing: number;
    offered: number;
    hired: number;
    rejected: number;
  }> {
    const db = await getDb(schema);
    const total = await db.select({ count: sql<number>`count(*)` }).from(jobApplications);
    const applied = await db.select({ count: sql<number>`count(*)` }).from(jobApplications).where(eq(jobApplications.status, "applied"));
    const interviewing = await db.select({ count: sql<number>`count(*)` }).from(jobApplications).where(eq(jobApplications.status, "interviewed"));
    const offered = await db.select({ count: sql<number>`count(*)` }).from(jobApplications).where(eq(jobApplications.status, "offered"));
    const hired = await db.select({ count: sql<number>`count(*)` }).from(jobApplications).where(eq(jobApplications.status, "hired"));
    const rejected = await db.select({ count: sql<number>`count(*)` }).from(jobApplications).where(eq(jobApplications.status, "rejected"));

    return {
      total: Number(total[0]?.count || 0),
      applied: Number(applied[0]?.count || 0),
      interviewing: Number(interviewing[0]?.count || 0),
      offered: Number(offered[0]?.count || 0),
      hired: Number(hired[0]?.count || 0),
      rejected: Number(rejected[0]?.count || 0),
    };
  }
}

// ==========================================
// 考勤记录管理器
// ==========================================
export class AttendanceManager {
  async create(data: InsertAttendanceRecord): Promise<AttendanceRecord> {
    const db = await getDb(schema);
    const validated = insertAttendanceRecordSchema.parse(data);
    const [result] = await db.insert(attendanceRecords).values(validated).returning();
    return result;
  }

  async getById(id: string): Promise<AttendanceRecord | null> {
    const db = await getDb(schema);
    const [result] = await db.select().from(attendanceRecords).where(eq(attendanceRecords.id, id));
    return result || null;
  }

  async getAll(options: {
    employeeId?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<AttendanceRecord[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];

    if (options.employeeId) {
      conditions.push(eq(attendanceRecords.employeeId, options.employeeId));
    }
    if (options.date) {
      conditions.push(eq(attendanceRecords.date, options.date));
    }
    if (options.startDate) {
      conditions.push(gte(attendanceRecords.date, options.startDate));
    }
    if (options.endDate) {
      conditions.push(lte(attendanceRecords.date, options.endDate));
    }

    if (conditions.length > 0) {
      return db.query.attendanceRecords.findMany({
        where: and(...conditions),
        orderBy: [desc(attendanceRecords.date)],
      });
    }

    return db.query.attendanceRecords.findMany({
      orderBy: [desc(attendanceRecords.date)],
    });
  }

  async getByEmployee(employeeId: string, startDate?: string, endDate?: string): Promise<AttendanceRecord[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [eq(attendanceRecords.employeeId, employeeId)];

    if (startDate) {
      conditions.push(gte(attendanceRecords.date, startDate));
    }
    if (endDate) {
      conditions.push(lte(attendanceRecords.date, endDate));
    }

    return db.query.attendanceRecords.findMany({
      where: and(...conditions),
      orderBy: [desc(attendanceRecords.date)],
    });
  }

  async getByDate(date: string): Promise<AttendanceRecord[]> {
    const db = await getDb(schema);
    return db.query.attendanceRecords.findMany({
      where: eq(attendanceRecords.date, date),
      orderBy: [desc(attendanceRecords.createdAt)],
    });
  }

  async update(id: string, data: UpdateAttendanceRecord): Promise<AttendanceRecord | null> {
    const db = await getDb(schema);
    const validated = updateAttendanceRecordSchema.parse(data);
    const [result] = await db
      .update(attendanceRecords)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(attendanceRecords.id, id))
      .returning();
    return result || null;
  }

  async getStats(employeeId?: string, startDate?: string, endDate?: string): Promise<{
    totalEmployees: number;
    presentToday: number;
    absentToday: number;
    lateToday: number;
    onLeave: number;
  }> {
    const db = await getDb(schema);
    const today = new Date().toISOString().split("T")[0];

    // 获取今天的考勤记录
    const todayRecords = await this.getAll({ date: today, employeeId });

    const presentToday = todayRecords.filter(r => r.status === "present" || r.status === "normal").length;
    const lateToday = todayRecords.filter(r => r.status === "late").length;
    const absentToday = todayRecords.filter(r => r.status === "absent").length;
    const onLeave = todayRecords.filter(r => r.status === "leave").length;

    // 获取总员工数（从员工表）
    const employeeCount = await db.select({ count: sql<number>`count(*)` }).from(employees);
    const totalEmployees = Number(employeeCount[0]?.count || 0);

    return {
      totalEmployees,
      presentToday,
      absentToday,
      lateToday,
      onLeave,
    };
  }

  async getTodayStats(): Promise<{
    present: number;
    late: number;
    absent: number;
    leave: number;
  }> {
    const db = await getDb(schema);
    const today = new Date().toISOString().split('T')[0];
    
    const present = await db.select({ count: sql<number>`count(*)` })
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.date, sql`CAST(${today} AS DATE)`), eq(attendanceRecords.status, "normal")));
    
    const late = await db.select({ count: sql<number>`count(*)` })
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.date, sql`CAST(${today} AS DATE)`), eq(attendanceRecords.status, "late")));
    
    const absent = await db.select({ count: sql<number>`count(*)` })
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.date, sql`CAST(${today} AS DATE)`), eq(attendanceRecords.status, "absent")));
    
    const leave = await db.select({ count: sql<number>`count(*)` })
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.date, sql`CAST(${today} AS DATE)`), eq(attendanceRecords.status, "leave")));

    return {
      present: Number(present[0]?.count || 0),
      late: Number(late[0]?.count || 0),
      absent: Number(absent[0]?.count || 0),
      leave: Number(leave[0]?.count || 0),
    };
  }
}

// ==========================================
// 请假申请管理器
// ==========================================
export class LeaveRequestManager {
  async create(data: InsertLeaveRequest): Promise<LeaveRequest> {
    const db = await getDb(schema);
    const validated = insertLeaveRequestSchema.parse(data);
    const [result] = await db.insert(leaveRequests).values(validated).returning();
    return result;
  }

  async getById(id: string): Promise<LeaveRequest | null> {
    const db = await getDb(schema);
    const [result] = await db.select().from(leaveRequests).where(eq(leaveRequests.id, id));
    return result || null;
  }

  async getAll(options: {
    employeeId?: string;
    status?: string;
    type?: string;
  } = {}): Promise<LeaveRequest[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];

    if (options.employeeId) {
      conditions.push(eq(leaveRequests.employeeId, options.employeeId));
    }
    if (options.status) {
      conditions.push(eq(leaveRequests.status, options.status));
    }
    if (options.type) {
      conditions.push(eq(leaveRequests.leaveType, options.type));
    }

    if (conditions.length > 0) {
      return db.query.leaveRequests.findMany({
        where: and(...conditions),
        orderBy: [desc(leaveRequests.createdAt)],
      });
    }

    return db.query.leaveRequests.findMany({
      orderBy: [desc(leaveRequests.createdAt)],
    });
  }

  async getByEmployee(employeeId: string): Promise<LeaveRequest[]> {
    const db = await getDb(schema);
    return db.query.leaveRequests.findMany({
      where: eq(leaveRequests.employeeId, employeeId),
      orderBy: [desc(leaveRequests.createdAt)],
    });
  }

  async getPending(): Promise<LeaveRequest[]> {
    const db = await getDb(schema);
    return db.query.leaveRequests.findMany({
      where: eq(leaveRequests.status, "pending"),
      orderBy: [desc(leaveRequests.createdAt)],
    });
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(leaveRequests).where(eq(leaveRequests.id, id)).execute() as { rowCount?: number };
    return (result.rowCount ?? 0) > 0;
  }

  async update(id: string, data: UpdateLeaveRequest): Promise<LeaveRequest | null> {
    const db = await getDb(schema);
    const validated = updateLeaveRequestSchema.parse(data);
    const [result] = await db
      .update(leaveRequests)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(leaveRequests.id, id))
      .returning();
    return result || null;
  }

  async approve(id: string, approverId: string): Promise<LeaveRequest | null> {
    return this.update(id, {
      status: "approved",
      approverId,
      approvedAt: new Date(),
    });
  }

  async reject(id: string, approverId: string, reason: string): Promise<LeaveRequest | null> {
    return this.update(id, {
      status: "rejected",
      approverId,
      rejectionReason: reason,
    });
  }
}

// ==========================================
// 绩效评估管理器
// ==========================================
export class PerformanceReviewManager {
  async create(data: InsertPerformanceReview): Promise<PerformanceReview> {
    const db = await getDb(schema);
    const validated = insertPerformanceReviewSchema.parse(data);
    const [result] = await db.insert(performanceReviews).values(validated).returning();
    return result;
  }

  async getByEmployee(employeeId: string): Promise<PerformanceReview[]> {
    const db = await getDb(schema);
    return db.query.performanceReviews.findMany({
      where: eq(performanceReviews.employeeId, employeeId),
      orderBy: [desc(performanceReviews.createdAt)],
    });
  }

  async getByPeriod(period: string): Promise<PerformanceReview[]> {
    const db = await getDb(schema);
    return db.query.performanceReviews.findMany({
      where: eq(performanceReviews.period, period),
      orderBy: [desc(performanceReviews.createdAt)],
    });
  }

  async update(id: string, data: UpdatePerformanceReview): Promise<PerformanceReview | null> {
    const db = await getDb(schema);
    const validated = updatePerformanceReviewSchema.parse(data);
    const [result] = await db
      .update(performanceReviews)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(performanceReviews.id, id))
      .returning();
    return result || null;
  }
}

// ==========================================
// 薪资记录管理器
// ==========================================
export class SalaryRecordManager {
  async create(data: InsertSalaryRecord): Promise<SalaryRecord> {
    const db = await getDb(schema);
    const validated = insertSalaryRecordSchema.parse(data);
    const [result] = await db.insert(salaryRecords).values(validated).returning();
    return result;
  }

  async getByEmployee(employeeId: string): Promise<SalaryRecord[]> {
    const db = await getDb(schema);
    return db.query.salaryRecords.findMany({
      where: eq(salaryRecords.employeeId, employeeId),
      orderBy: [desc(salaryRecords.month)],
    });
  }

  async getByMonth(month: string): Promise<SalaryRecord[]> {
    const db = await getDb(schema);
    return db.query.salaryRecords.findMany({
      where: eq(salaryRecords.month, month),
      orderBy: [desc(salaryRecords.createdAt)],
    });
  }

  async update(id: string, data: UpdateSalaryRecord): Promise<SalaryRecord | null> {
    const db = await getDb(schema);
    const validated = updateSalaryRecordSchema.parse(data);
    const [result] = await db
      .update(salaryRecords)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(salaryRecords.id, id))
      .returning();
    return result || null;
  }

  async markAsPaid(id: string): Promise<SalaryRecord | null> {
    return this.update(id, {
      status: "paid",
      paidAt: new Date(),
    });
  }

  async getMonthStats(month: string): Promise<{
    totalEmployees: number;
    totalAmount: number;
    paidCount: number;
    pendingCount: number;
  }> {
    const db = await getDb(schema);
    
    const records = await db.select()
      .from(salaryRecords)
      .where(eq(salaryRecords.month, month));
    
    const totalEmployees = records.length;
    const totalAmount = records.reduce((sum, r) => sum + Number(r.netSalary || 0), 0);
    const paidCount = records.filter(r => r.status === "paid").length;
    const pendingCount = records.filter(r => r.status === "pending").length;

    return { totalEmployees, totalAmount, paidCount, pendingCount };
  }
}

// ==========================================
// 资产管理器
// ==========================================
export class AssetManager {
  async create(data: InsertAsset): Promise<Asset> {
    const db = await getDb(schema);
    const validated = insertAssetSchema.parse(data);
    const [result] = await db.insert(assets).values(validated).returning();
    return result;
  }

  async getAll(options: { status?: string; category?: string } = {}): Promise<Asset[]> {
    const db = await getDb(schema);
    const conditions: SQL[] = [];
    if (options.status) {
      conditions.push(eq(assets.status, options.status));
    }
    if (options.category) {
      conditions.push(eq(assets.category, options.category));
    }
    return db.query.assets.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(assets.createdAt)],
    });
  }

  async getById(id: string): Promise<Asset | null> {
    const db = await getDb(schema);
    const result = await db.query.assets.findFirst({
      where: eq(assets.id, id),
    });
    return result || null;
  }

  async update(id: string, data: UpdateAsset): Promise<Asset | null> {
    const db = await getDb(schema);
    const validated = updateAssetSchema.parse(data);
    const [result] = await db
      .update(assets)
      .set({ ...validated, updatedAt: new Date() })
      .where(eq(assets.id, id))
      .returning();
    return result || null;
  }

  async delete(id: string): Promise<boolean> {
    const db = await getDb(schema);
    const result = await db.delete(assets).where(eq(assets.id, id)).execute() as { rowCount?: number };
    return (result.rowCount ?? 0) > 0;
  }

  async assign(id: string, employeeId: string): Promise<Asset | null> {
    return this.update(id, {
      status: "in_use",
      assignedToId: employeeId,
      assignedAt: new Date(),
    });
  }

  async unassign(id: string): Promise<Asset | null> {
    return this.update(id, {
      status: "available",
      assignedToId: null,
      assignedAt: null,
    });
  }

  async getStats(): Promise<{
    total: number;
    available: number;
    inUse: number;
    maintenance: number;
    totalValue: number;
  }> {
    const db = await getDb(schema);
    
    const total = await db.select({ count: sql<number>`count(*)`, value: sql<number>`COALESCE(SUM(purchase_price), 0)` })
      .from(assets);
    
    const available = await db.select({ count: sql<number>`count(*)` })
      .from(assets).where(eq(assets.status, "available"));
    
    const inUse = await db.select({ count: sql<number>`count(*)` })
      .from(assets).where(eq(assets.status, "in_use"));
    
    const maintenance = await db.select({ count: sql<number>`count(*)` })
      .from(assets).where(eq(assets.status, "maintenance"));

    return {
      total: Number(total[0]?.count || 0),
      available: Number(available[0]?.count || 0),
      inUse: Number(inUse[0]?.count || 0),
      maintenance: Number(maintenance[0]?.count || 0),
      totalValue: Number(total[0]?.value || 0),
    };
  }
}

// 导出管理器实例
export const departmentManager = new DepartmentManager();
export const employeeManager = new EmployeeManager();
export const jobPositionManager = new JobPositionManager();
export const jobApplicationManager = new JobApplicationManager();
export const attendanceManager = new AttendanceManager();
export const leaveRequestManager = new LeaveRequestManager();
export const performanceReviewManager = new PerformanceReviewManager();
export const salaryRecordManager = new SalaryRecordManager();
export const assetManager = new AssetManager();

// 导出类型
export type {
  InsertDepartment,
  UpdateDepartment,
  Department,
  InsertEmployee,
  UpdateEmployee,
  Employee,
  InsertJobPosition,
  UpdateJobPosition,
  JobPosition,
  InsertJobApplication,
  UpdateJobApplication,
  JobApplication,
  InsertAttendanceRecord,
  UpdateAttendanceRecord,
  AttendanceRecord,
  InsertLeaveRequest,
  UpdateLeaveRequest,
  LeaveRequest,
  InsertPerformanceReview,
  UpdatePerformanceReview,
  PerformanceReview,
  InsertSalaryRecord,
  UpdateSalaryRecord,
  SalaryRecord,
  InsertAsset,
  UpdateAsset,
  Asset
};
