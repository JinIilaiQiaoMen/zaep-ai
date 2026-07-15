/**
 * 本地数据库客户端
 * 替代 coze-coding-dev-sdk 的 getDb，避免连接外部 Coze 服务
 * 兼容 Drizzle ORM 风格的 API: db.select().from(table).where().orderBy().limit()
 */
import Database from "better-sqlite3";
import path from "path";
import { createLogger } from '@/lib/logger';

const logger = createLogger('db-client');

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "zaep.db");

let db: Database.Database | null = null;
let lastHealthCheck = 0;
let healthCheckInterval = 30000;

interface QueryOptions {
  where?: any;
  orderBy?: any;
  limit?: number;
  offset?: number;
  columns?: any;
}

interface QueryResult {
  findMany: (options?: QueryOptions) => Promise<any[]>;
  findFirst: (options?: QueryOptions) => Promise<any>;
}

interface QueryProxy {
  [key: string]: QueryResult;
}

function createQueryProxy(): QueryProxy {
  return new Proxy({} as QueryProxy, {
    get: (_target, tableName: string) => {
      const executeQuery = async (options: QueryOptions = {}) => {
        if (!db) {
          await getDb(null as any);
        }
        
        const { where, orderBy, limit, offset, columns } = options;
        let sql = `SELECT `;
        
        if (columns && typeof columns === 'object' && !Array.isArray(columns)) {
          const columnStr = Object.entries(columns).map(([alias, expr]) => {
            if (expr && typeof expr === 'object' && (expr as any).sql) {
              return `${(expr as any).sql} AS ${alias}`;
            }
            return `${expr} AS ${alias}`;
          }).join(', ');
          sql += columnStr;
        } else {
          sql += '*';
        }
        
        sql += ` FROM ${tableName}`;
        
        const params: any[] = [];
        
        if (where) {
          if (Array.isArray(where)) {
            const whereClauses = where.map((cond: any) => {
              if (cond && typeof cond === 'object') {
                const entries = Object.entries(cond);
                const clause = entries.map(([key, value]) => {
                  if (typeof value === 'object' && value !== null && (value as any).operator) {
                    params.push((value as any).value);
                    return `${key} ${(value as any).operator} ?`;
                  } else {
                    params.push(value);
                    return `${key} = ?`;
                  }
                }).join(' AND ');
                return clause;
              }
              return '';
            }).filter(Boolean);
            if (whereClauses.length > 0) {
              sql += ' WHERE ' + whereClauses.join(' AND ');
            }
          } else if (where && typeof where === 'object') {
            const entries = Object.entries(where);
            const conditions = entries.map(([key, value]) => {
              if (typeof value === 'object' && value !== null && (value as any).operator) {
                params.push((value as any).value);
                return `${key} ${(value as any).operator} ?`;
              } else {
                params.push(value);
                return `${key} = ?`;
              }
            });
            sql += ' WHERE ' + conditions.join(' AND ');
          }
        }
        
        if (orderBy) {
          if (Array.isArray(orderBy)) {
            const orderClauses = orderBy.map((ob: any) => {
              if (ob && typeof ob === 'object') {
                const entries = Object.entries(ob);
                return entries.map(([key, value]) => `${key} ${value}`).join(', ');
              }
              return String(ob);
            });
            sql += ' ORDER BY ' + orderClauses.join(', ');
          } else if (typeof orderBy === 'object') {
            const entries = Object.entries(orderBy);
            sql += ' ORDER BY ' + entries.map(([key, value]) => `${key} ${value}`).join(', ');
          }
        }
        
        if (limit !== undefined && limit !== null) {
          sql += ` LIMIT ${Number(limit)}`;
        }
        
        if (offset !== undefined && offset !== null) {
          sql += ` OFFSET ${Number(offset)}`;
        }
        
        logger.debug('Query执行', { sql, params, tableName });
        
        try {
          const results = db!.prepare(sql).all(...params);
          return results;
        } catch (error) {
          logger.error('Query执行失败', { sql, params, error });
          return [];
        }
      };
      
      return {
        findMany: async (options: QueryOptions = {}) => {
          return executeQuery(options);
        },
        findFirst: async (options: QueryOptions = {}) => {
          const results = await executeQuery({ ...options, limit: 1 });
          return results[0] || null;
        },
      };
    }
  });
}

export interface DbHealthStatus {
  connected: boolean;
  path: string;
  size?: number;
  tables?: string[];
  error?: string;
  latencyMs?: number;
}

export function checkDbHealth(): DbHealthStatus {
  const start = Date.now();
  try {
    if (!db) {
      return { connected: false, path: DB_PATH, error: '数据库未初始化' };
    }
    const result = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[];
    const tables = result.map(r => r.name);
    let size: number | undefined;
    try {
      const fs = require('fs');
      const stats = fs.statSync(DB_PATH);
      size = stats.size;
    } catch (fsError) {
      console.warn("[db-client] Failed to get DB file size:", fsError);
    }
    const latencyMs = Date.now() - start;
    lastHealthCheck = Date.now();
    return { connected: true, path: DB_PATH, size, tables, latencyMs };
  } catch (error) {
    return { connected: false, path: DB_PATH, error: String(error) };
  }
}

export function startHealthCheck(): void {
  const interval = setInterval(() => {
    const status = checkDbHealth();
    if (!status.connected) {
      logger.error('数据库健康检查失败', { error: status.error });
      try {
        if (db) {
          db.close();
          db = null;
        }
        logger.info('尝试重新连接数据库');
        const fs = require('fs');
        const dbDir = path.dirname(DB_PATH);
        if (!fs.existsSync(dbDir)) {
          fs.mkdirSync(dbDir, { recursive: true });
        }
        db = new Database(DB_PATH);
        if (!DB_PATH.startsWith('/tmp')) {
          db.pragma("journal_mode = WAL");
        }
        initTables(db);
        logger.info('数据库重新连接成功');
      } catch (reconnectError) {
        logger.error('数据库重新连接失败', { error: String(reconnectError) });
      }
    }
  }, healthCheckInterval);

  if (typeof process !== 'undefined' && process.on) {
    process.on('SIGTERM', () => { clearInterval(interval); closeDb(); });
    process.on('SIGINT', () => { clearInterval(interval); closeDb(); });
  }
}

interface QueryBuilderType {
  tableName: string;
  columns: any[];
  conditions: string[];
  conditionValues: any[];
  _orderBy: string[];
  limitValue: number | null;
  offsetValue: number | null;
  joins: string[];
  shouldReturn: boolean;
  insertData: any | null;
  updateData: any | null;
  queryType: 'select' | 'insert' | 'update' | 'delete';
  _groupBy: string[];
  having: string;
  
  then: (resolve: (value: any[]) => void, reject?: (reason?: any) => void) => any;
  select: (columns?: any) => this;
  from: (table: any) => this;
  where: (condition: any) => this;
  orderBy: (column: any, direction?: 'asc' | 'desc') => this;
  limit: (value: number) => this;
  offset: (value: number) => this;
  innerJoin: (table: any, onCondition: any) => this;
  leftJoin: (table: any, onCondition: any) => this;
  values: (data: any) => any;
  set: (data: any) => any;
  returning: () => Promise<any[]>;
  execute: () => Promise<any[] | { rowCount: number }>;
  all: () => Promise<any[]>;
  first: () => Promise<any>;
  groupBy: (...columns: string[]) => this;
  buildOnClause: (condition: any) => string;
}

export async function getDb(schema: any) {
  if (!db) {
    const dbDir = path.dirname(DB_PATH);
    const fs = await import("fs");
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    
    db = new Database(DB_PATH);
    // Vercel /tmp 环境禁用 WAL，避免无状态文件系统问题
    if (!DB_PATH.startsWith('/tmp')) {
      db.pragma("journal_mode = WAL");
    }

    initTables(db);
    startHealthCheck();
    logger.info('数据库连接成功', { path: DB_PATH });
  }

  class QueryBuilder implements QueryBuilderType {
    tableName: string = '';
    columns: any[] = ['*'];
    conditions: string[] = [];
    conditionValues: any[] = [];
    _orderBy: string[] = [];
    limitValue: number | null = null;
    offsetValue: number | null = null;
    joins: string[] = [];
    shouldReturn: boolean = false;
    insertData: any | null = null;
    updateData: any | null = null;
    queryType: 'select' | 'insert' | 'update' | 'delete' = 'select';
    _groupBy: string[] = [];
    having: string = '';

    then(resolve: (value: any[]) => void, reject?: (reason?: any) => void) {
      return this.execute().then(resolve, reject);
    }

    select(columns?: any) {
      this.queryType = 'select';
      this.columns = columns ? (Array.isArray(columns) ? columns : [columns]) : ['*'];
      return this;
    }

    from(table: any) {
      this.tableName = typeof table === 'string' ? table : table.$name || table.name || table._name || table;
      return this;
    }

    where(condition: any) {
      if (condition && typeof condition === 'object') {
        const entries = Object.entries(condition);
        entries.forEach(([key, value]) => {
          if (typeof value === 'object' && value !== null) {
            if ((value as any).operator) {
              this.conditions.push(`${key} ${(value as any).operator} ?`);
              this.conditionValues.push((value as any).value);
            } else {
              this.conditions.push(`${key} = ?`);
              this.conditionValues.push(value);
            }
          } else {
            this.conditions.push(`${key} = ?`);
            this.conditionValues.push(value);
          }
        });
      }
      return this;
    }

    orderBy(column: any, direction: 'asc' | 'desc' = 'asc') {
      if (typeof column === 'object' && column !== null) {
        const entries = Object.entries(column);
        entries.forEach(([key, value]) => {
          this._orderBy.push(`${key} ${value}`);
        });
      } else if (typeof column === 'string') {
        this._orderBy.push(`${column} ${direction}`);
      }
      return this;
    }

    limit(value: number) {
      this.limitValue = value;
      return this;
    }

    offset(value: number) {
      this.offsetValue = value;
      return this;
    }

    groupBy(...columns: string[]) {
      this._groupBy.push(...columns);
      return this;
    }

    innerJoin(table: any, onCondition: any) {
      const joinTableName = typeof table === 'string' ? table : table.$name || table.name || table._name || table;
      const onClause = this.buildOnClause(onCondition);
      this.joins.push(`INNER JOIN ${joinTableName} ON ${onClause}`);
      return this;
    }

    leftJoin(table: any, onCondition: any) {
      const joinTableName = typeof table === 'string' ? table : table.$name || table.name || table._name || table;
      const onClause = this.buildOnClause(onCondition);
      this.joins.push(`LEFT JOIN ${joinTableName} ON ${onClause}`);
      return this;
    }

    buildOnClause(condition: any): string {
      if (typeof condition === 'object' && condition !== null) {
        if (Array.isArray(condition)) {
          return condition.map((cond: any) => {
            if (cond && typeof cond === 'object') {
              const keys = Object.keys(cond);
              if (keys.length === 1) {
                const key = keys[0];
                return `${key} = ${cond[key]}`;
              }
            }
            return String(cond);
          }).join(' AND ');
        }
        const entries = Object.entries(condition);
        return entries.map(([key, value]) => {
          if (typeof value === 'string') {
            return `${key} = ${value}`;
          }
          return `${key} = ?`;
        }).join(' AND ');
      }
      return String(condition || '1=1');
    }

    values(data: any) {
      this.insertData = data;
      return {
        returning: () => {
          this.shouldReturn = true;
          return this.execute();
        },
        execute: () => this.execute()
      };
    }

    set(data: any) {
      this.updateData = data;
      return {
        where: (condition: any) => {
          this.where(condition);
          return {
            returning: () => {
              this.shouldReturn = true;
              return this.execute();
            },
            execute: () => this.execute()
          };
        }
      };
    }

    returning(): Promise<any[]> {
      this.shouldReturn = true;
      return this.execute();
    }

    async execute(): Promise<any[]> {
      if (!this.tableName) {
        throw new Error('未指定表名');
      }

      let sql = '';
      let params: any[] = [];

      switch (this.queryType) {
        case 'select':
          const columnStr = this.columns.map(col => {
            if (typeof col === 'object' && col !== null && !Array.isArray(col)) {
              return Object.entries(col).map(([alias, expr]) => {
                if (expr && typeof expr === 'object' && (expr as any).sql) {
                  return `${(expr as any).sql} AS ${alias}`;
                }
                return `${expr} AS ${alias}`;
              }).join(', ');
            }
            return col;
          }).join(', ');
          
          sql = `SELECT ${columnStr} FROM ${this.tableName}`;
          
          if (this.joins.length > 0) {
            sql += ' ' + this.joins.join(' ');
          }
          
          if (this.conditions.length > 0) {
            sql += ' WHERE ' + this.conditions.join(' AND ');
            params = [...params, ...this.conditionValues];
          }
          
          if (this._groupBy.length > 0) {
            sql += ' GROUP BY ' + this._groupBy.join(', ');
          }
          
          if (this._orderBy.length > 0) {
            sql += ' ORDER BY ' + this._orderBy.join(', ');
          }
          
          if (this.limitValue !== null) {
            sql += ' LIMIT ?';
            params.push(this.limitValue);
          }
          
          if (this.offsetValue !== null) {
            sql += ' OFFSET ?';
            params.push(this.offsetValue);
          }
          
          logger.debug('执行查询', { sql, params });
          return db!.prepare(sql).all(...params);

        case 'insert':
          if (!this.insertData) {
            throw new Error('未指定插入数据');
          }
          const insertColumns = Object.keys(this.insertData);
          const insertValues = Object.values(this.insertData);
          const placeholders = insertColumns.map(() => '?').join(', ');
          
          sql = `INSERT INTO ${this.tableName} (${insertColumns.join(', ')}) VALUES (${placeholders})`;
          
          if (this.shouldReturn) {
            sql += ' RETURNING *';
          }
          
          logger.debug('执行插入', { sql, params: insertValues });
          const insertResult = db!.prepare(sql).run(...insertValues);
          
          if (this.shouldReturn && insertResult.lastInsertRowid) {
            const selectStmt = db!.prepare(`SELECT * FROM ${this.tableName} WHERE id = ?`);
            return [selectStmt.get(insertResult.lastInsertRowid)];
          }
          
          return [{ id: insertResult.lastInsertRowid, rowCount: insertResult.changes }];

        case 'update':
          if (!this.updateData) {
            throw new Error('未指定更新数据');
          }
          const updateSets = Object.keys(this.updateData).map(k => `${k} = ?`).join(', ');
          const updateValues = Object.values(this.updateData);
          
          sql = `UPDATE ${this.tableName} SET ${updateSets}`;
          
          if (this.conditions.length > 0) {
            sql += ' WHERE ' + this.conditions.join(' AND ');
            params = [...updateValues, ...this.conditionValues];
          } else {
            params = updateValues;
          }
          
          if (this.shouldReturn) {
            sql += ' RETURNING *';
          }
          
          logger.debug('执行更新', { sql, params });
          const updateResult = db!.prepare(sql).run(...params);
          
          if (this.shouldReturn && updateResult.changes > 0) {
            return db!.prepare(`SELECT * FROM ${this.tableName} WHERE id = ?`).all(...this.conditionValues.filter((_, i) => i % 2 === 1));
          }
          
          return [{ changes: updateResult.changes, rowCount: updateResult.changes }];

        case 'delete':
          sql = `DELETE FROM ${this.tableName}`;
          
          if (this.conditions.length > 0) {
            sql += ' WHERE ' + this.conditions.join(' AND ');
            params = this.conditionValues;
          }
          
          if (this.shouldReturn) {
            sql += ' RETURNING *';
          }
          
          logger.debug('执行删除', { sql, params });
          const deleteResult = db!.prepare(sql).run(...params);
          
          if (this.shouldReturn) {
            return db!.prepare(`SELECT * FROM ${this.tableName} WHERE id = ?`).all(...this.conditionValues);
          }
          
          return [{ changes: deleteResult.changes, rowCount: deleteResult.changes }];

        default:
          throw new Error('未知查询类型');
      }
    }

    async all() {
      return this.execute();
    }

    async first() {
      this.limitValue = 1;
      const result = await this.execute();
      return result[0] || null;
    }
  }

  return {
    query: createQueryProxy(),
    select: (columns?: any) => {
      const builder = new QueryBuilder();
      return builder.select(columns);
    },

    insert: (table: any) => {
      const builder = new QueryBuilder();
      builder.queryType = 'insert';
      builder.from(table);
      return {
        values: (data: any) => {
          builder.values(data);
          return {
            returning: () => {
              builder.shouldReturn = true;
              return builder.execute();
            },
            execute: () => builder.execute()
          };
        }
      };
    },

    update: (table: any) => {
      const builder = new QueryBuilder();
      builder.queryType = 'update';
      builder.from(table);
      return {
        set: (data: any) => {
          builder.set(data);
          return {
            where: (condition: any) => {
              builder.where(condition);
              return {
                returning: () => {
                  builder.shouldReturn = true;
                  return builder.execute();
                },
                execute: () => builder.execute()
              };
            }
          };
        }
      };
    },

    delete: (table: any) => {
      const builder = new QueryBuilder();
      builder.queryType = 'delete';
      builder.from(table);
      return {
        where: (condition: any) => {
          builder.where(condition);
          return {
            returning: () => {
              builder.shouldReturn = true;
              return builder.execute();
            },
            execute: async () => {
              const result = await builder.execute();
              return { rowCount: Array.isArray(result) ? result.length : 0 };
            }
          };
        }
      };
    },

    execute: async (sql: string, params?: any[]) => {
      const stmt = db!.prepare(sql);
      if (sql.trim().toUpperCase().startsWith('SELECT')) {
        return stmt.all(...(params || []));
      }
      return stmt.run(...(params || []));
    },

    prepare: (sql: string) => {
      return db!.prepare(sql);
    },

    exec: (sql: string) => {
      return db!.exec(sql);
    },
  };
}

function initTables(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT,
      department TEXT,
      parentId TEXT,
      description TEXT,
      systemPrompt TEXT,
      capabilities TEXT DEFAULT '[]',
      knowledgeBaseId TEXT,
      is_active INTEGER DEFAULT 1,
      status TEXT DEFAULT 'online',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      priority TEXT DEFAULT 'medium',
      status TEXT DEFAULT 'pending',
      assigned_agent_id TEXT,
      created_by TEXT,
      metadata TEXT DEFAULT '{}',
      completed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    const cols = database.pragma("table_info(tasks)") as any[];
    const colNames = cols.map((c: any) => c.name);
    if (!colNames.includes('metadata')) {
      database.exec("ALTER TABLE tasks ADD COLUMN metadata TEXT DEFAULT '{}'");
      console.log("[db-client] Added metadata column to tasks table");
    }
    if (!colNames.includes('completed_at')) {
      database.exec("ALTER TABLE tasks ADD COLUMN completed_at TEXT");
      console.log("[db-client] Added completed_at column to tasks table");
    }
  } catch (e) {
    console.warn("[db-client] Failed to migrate tasks table:", e);
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS workflows (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT DEFAULT 'workflow',
      definition TEXT,
      status TEXT DEFAULT 'draft',
      isTemplate INTEGER DEFAULT 0,
      createdBy TEXT,
      runCount INTEGER DEFAULT 0,
      successCount INTEGER DEFAULT 0,
      failCount INTEGER DEFAULT 0,
      lastRunAt TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS workflow_executions (
      id TEXT PRIMARY KEY,
      workflowId TEXT,
      status TEXT DEFAULT 'pending',
      triggerType TEXT,
      triggerBy TEXT,
      input TEXT,
      output TEXT,
      currentStep INTEGER DEFAULT 0,
      totalSteps INTEGER DEFAULT 0,
      progress REAL DEFAULT 0,
      startedAt TEXT,
      completedAt TEXT,
      duration INTEGER DEFAULT 0,
      errorMessage TEXT,
      errorStack TEXT,
      logs TEXT,
      metadata TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS workflow_step_executions (
      id TEXT PRIMARY KEY,
      executionId TEXT,
      stepId TEXT,
      nodeId TEXT,
      nodeName TEXT,
      nodeType TEXT,
      stepName TEXT,
      stepType TEXT,
      status TEXT DEFAULT 'pending',
      input TEXT,
      output TEXT,
      errorMessage TEXT,
      errorStack TEXT,
      startedAt TEXT,
      completedAt TEXT,
      duration INTEGER DEFAULT 0,
      retryCount INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS crawler_tasks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      target_url TEXT NOT NULL,
      task_type TEXT NOT NULL DEFAULT 'article',
      status TEXT NOT NULL DEFAULT 'pending',
      config TEXT DEFAULT '{}',
      result_count INTEGER DEFAULT 0,
      error TEXT,
      created_by TEXT NOT NULL DEFAULT 'system',
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS crawler_results (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      url TEXT NOT NULL,
      title TEXT,
      content TEXT,
      data TEXT DEFAULT '{}',
      images TEXT DEFAULT '[]',
      metadata TEXT DEFAULT '{}',
      crawled_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  try {
    const cols = database.pragma("table_info(crawler_tasks)") as any[];
    const colNames = cols.map((c: any) => c.name);
    if (!colNames.includes('name')) {
      database.exec(`
        CREATE TABLE IF NOT EXISTS crawler_tasks_new (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          target_url TEXT NOT NULL,
          task_type TEXT NOT NULL DEFAULT 'article',
          status TEXT NOT NULL DEFAULT 'pending',
          config TEXT DEFAULT '{}',
          result_count INTEGER DEFAULT 0,
          error TEXT,
          created_by TEXT NOT NULL DEFAULT 'system',
          started_at TEXT,
          completed_at TEXT,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO crawler_tasks_new (id, target_url, status, created_at, updated_at)
        SELECT id, COALESCE(url, ''), status, createdAt, updatedAt FROM crawler_tasks;
        DROP TABLE crawler_tasks;
        ALTER TABLE crawler_tasks_new RENAME TO crawler_tasks;
      `);
      console.log("[db-client] Migrated crawler_tasks table to new schema");
    }
  } catch (e) {
    console.warn("[db-client] Failed to migrate crawler_tasks:", e);
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parentId TEXT,
      description TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      departmentId TEXT,
      position TEXT,
      status TEXT DEFAULT 'active',
      hireDate TEXT,
      salary REAL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS job_positions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      departmentId TEXT,
      description TEXT,
      requirements TEXT,
      status TEXT DEFAULT 'open',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS job_applications (
      id TEXT PRIMARY KEY,
      positionId TEXT,
      applicantName TEXT,
      applicantEmail TEXT,
      applicantPhone TEXT,
      resume TEXT,
      status TEXT DEFAULT 'applied',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      employeeId TEXT,
      date TEXT NOT NULL,
      status TEXT DEFAULT 'normal',
      checkInTime TEXT,
      checkOutTime TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS leave_requests (
      id TEXT PRIMARY KEY,
      employeeId TEXT,
      type TEXT,
      startDate TEXT,
      endDate TEXT,
      reason TEXT,
      status TEXT DEFAULT 'pending',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS performance_reviews (
      id TEXT PRIMARY KEY,
      employeeId TEXT,
      reviewPeriod TEXT,
      score REAL,
      comments TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS salary_records (
      id TEXT PRIMARY KEY,
      employeeId TEXT,
      month TEXT,
      baseSalary REAL,
      bonus REAL,
      deductions REAL,
      netSalary REAL,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT,
      purchasePrice REAL,
      purchaseDate TEXT,
      location TEXT,
      status TEXT DEFAULT 'active',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversation_boxes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      createdBy TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversation_box_agents (
      id TEXT PRIMARY KEY,
      boxId TEXT,
      agentId TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversation_box_messages (
      id TEXT PRIMARY KEY,
      boxId TEXT,
      senderId TEXT,
      content TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversation_box_agent_responses (
      id TEXT PRIMARY KEY,
      messageId TEXT,
      agentId TEXT,
      content TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      agentId TEXT,
      taskId TEXT,
      userMessage TEXT NOT NULL,
      agentResponse TEXT,
      modelUsed TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS conversation_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      agentId TEXT NOT NULL,
      agentName TEXT,
      lastMessage TEXT,
      messages TEXT DEFAULT '[]',
      messageCount INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_bases (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT DEFAULT 'individual',
      documentCount INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      knowledgeBaseId TEXT,
      title TEXT NOT NULL,
      content TEXT,
      contentHash TEXT,
      metadata TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS data_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT,
      url TEXT,
      config TEXT,
      status TEXT DEFAULT 'active',
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS analysis_reports (
      id TEXT PRIMARY KEY,
      dataSourceId TEXT,
      title TEXT NOT NULL,
      content TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS task_deliverables (
      id TEXT PRIMARY KEY,
      taskId TEXT,
      agentId TEXT,
      title TEXT NOT NULL,
      type TEXT,
      content TEXT,
      status TEXT DEFAULT 'approved',
      version INTEGER DEFAULT 1,
      metadata TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS ai_model_call_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model TEXT,
      type TEXT,
      prompt TEXT,
      response TEXT,
      tokensUsed INTEGER DEFAULT 0,
      success INTEGER DEFAULT 1,
      errorMessage TEXT,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      agentId TEXT NOT NULL,
      agentName TEXT,
      lastMessage TEXT,
      messages TEXT DEFAULT '[]',
      messageCount INTEGER DEFAULT 0,
      createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
      updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS auto_saves (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      module_key TEXT NOT NULL,
      data TEXT NOT NULL,
      data_hash TEXT NOT NULL,
      version TEXT DEFAULT '1.0',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT,
      synced INTEGER DEFAULT 0
    )
  `);

  // ==========================================
  // 外贸业务模块表（tradeDataManager 依赖）
  // ==========================================
  database.exec(`
    CREATE TABLE IF NOT EXISTS trade_customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT DEFAULT '',
      industry TEXT DEFAULT '',
      country TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      tier TEXT DEFAULT 'Standard',
      totalOrders INTEGER DEFAULT 0,
      totalAmount REAL DEFAULT 0,
      status TEXT DEFAULT 'active',
      lifecycleStage TEXT DEFAULT 'customer',
      createdAt TEXT,
      lastContact TEXT,
      tags TEXT DEFAULT '[]'
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS trade_products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT DEFAULT '',
      category TEXT DEFAULT '',
      price REAL DEFAULT 0,
      cost REAL DEFAULT 0,
      stock INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      description TEXT DEFAULT '',
      images TEXT DEFAULT '[]',
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS trade_orders (
      id TEXT PRIMARY KEY,
      orderNumber TEXT NOT NULL,
      customerId TEXT DEFAULT '',
      customerName TEXT DEFAULT '',
      items TEXT DEFAULT '[]',
      totalAmount REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      paymentStatus TEXT DEFAULT 'unpaid',
      shippingAddress TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      createdAt TEXT,
      updatedAt TEXT
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS trade_suppliers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contactPerson TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      country TEXT DEFAULT '',
      status TEXT DEFAULT 'active',
      rating REAL DEFAULT 0,
      products TEXT DEFAULT '[]',
      notes TEXT DEFAULT '',
      createdAt TEXT,
      updatedAt TEXT
    )
  `);
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
