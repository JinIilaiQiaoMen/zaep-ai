/**
 * 数据工具集
 *
 * 提供 SQL 查询、数据过滤、数据聚合、数据排序等数据处理工具
 */

import { Tool, ToolParameters, ToolResult } from '../types';

// ==================== SQL 查询工具 ====================

export class SqlQueryTool implements Tool {
  name = 'sql_query';
  description = '执行 SQL 查询（SQLite），支持 SELECT、INSERT、UPDATE、DELETE';
  version = '1.0.0';
  category = 'data';
  tags = ['SQL', '数据库', '查询'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'SQL 查询语句',
      },
      database: {
        type: 'string',
        description: '数据库路径或名称（SQLite 文件路径）',
        default: 'default',
      },
      limit: {
        type: 'number',
        description: '返回结果最大行数，默认 100',
        default: 100,
        maximum: 1000,
      },
    },
    required: ['query'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { query, database, limit } = params;

      // 安全检查
      const safetyCheck = this.checkSqlSafety(query);
      if (!safetyCheck.safe) {
        return {
          success: false,
          error: `SQL 安全检查失败: ${safetyCheck.reasons.join('; ')}`,
          errorType: 'execution_error',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'sql_query',
          },
        };
      }

      // 模拟 SQL 查询执行（实际环境需对接 SQLite）
      // 在 Next.js 环境中，可通过 better-sqlite3 或 sql.js 执行
      const result = {
        query: this.sanitizeQuery(query, limit || 100),
        database: database || 'default',
        rows: [],
        rowCount: 0,
        columns: [],
        executionPlan: null,
        executedAt: new Date().toISOString(),
        note: '此工具在运行时环境需要 SQLite 驱动支持，当前为模拟执行',
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'sql_query',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'sql_query',
        },
      };
    }
  }

  private checkSqlSafety(query: string): { safe: boolean; reasons: string[] } {
    const normalizedQuery = query.toUpperCase().trim();
    const reasons: string[] = [];

    // 禁止 DROP 操作
    if (normalizedQuery.includes('DROP')) {
      reasons.push('不允许 DROP 操作');
    }

    // 禁止 ALTER 操作
    if (normalizedQuery.includes('ALTER')) {
      reasons.push('不允许 ALTER 操作');
    }

    // 禁止 TRUNCATE 操作
    if (normalizedQuery.includes('TRUNCATE')) {
      reasons.push('不允许 TRUNCATE 操作');
    }

    // 禁止多语句执行
    if (query.split(';').filter(s => s.trim().length > 0).length > 1) {
      reasons.push('不允许多语句执行');
    }

    // 检查是否有注释注入
    if (query.includes('--') || query.includes('/*')) {
      reasons.push('不允许包含 SQL 注释');
    }

    return { safe: reasons.length === 0, reasons };
  }

  private sanitizeQuery(query: string, limit: number): string {
    // 自动添加 LIMIT（如果没有）
    const normalized = query.trim().toUpperCase();
    if (normalized.startsWith('SELECT') && !normalized.includes('LIMIT')) {
      return `${query.trim()} LIMIT ${limit}`;
    }
    return query.trim();
  }
}

// ==================== 数据过滤工具 ====================

export class DataFilterTool implements Tool {
  name = 'data_filter';
  description = '根据条件过滤数据，支持等于、包含、范围、正则等多种过滤方式';
  version = '1.0.0';
  category = 'data';
  tags = ['数据', '过滤', '筛选'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        description: '要过滤的数据数组（JSON 对象数组）',
        items: { type: 'object' },
      },
      field: {
        type: 'string',
        description: '过滤的字段名',
      },
      operator: {
        type: 'string',
        description: '过滤操作：eq（等于）、ne（不等于）、gt（大于）、lt（小于）、gte（大于等于）、lte（小于等于）、contains（包含）、startsWith（开头匹配）、endsWith（结尾匹配）、regex（正则匹配）、in（在列表中）、between（范围）',
        enum: ['eq', 'ne', 'gt', 'lt', 'gte', 'lte', 'contains', 'startsWith', 'endsWith', 'regex', 'in', 'between'],
      },
      value: {
        type: 'string',
        description: '过滤值',
      },
      valueRange: {
        type: 'array',
        description: '范围值（用于 between 操作），格式 [min, max]',
        items: { type: 'string' },
      },
      valueList: {
        type: 'array',
        description: '列表值（用于 in 操作）',
        items: { type: 'string' },
      },
      caseSensitive: {
        type: 'boolean',
        description: '是否大小写敏感，默认 false',
        default: false,
      },
      negate: {
        type: 'boolean',
        description: '是否反向过滤（排除匹配的），默认 false',
        default: false,
      },
    },
    required: ['data', 'field', 'operator'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { data, field, operator, value, valueRange, valueList, caseSensitive, negate } = params;

      if (!Array.isArray(data)) {
        return {
          success: false,
          error: 'data 参数必须是数组',
          errorType: 'invalid_params',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'data_filter',
          },
        };
      }

      const filtered = data.filter((item: Record<string, unknown>) => {
        const fieldValue = item[field];
        if (fieldValue === undefined || fieldValue === null) return false;

        const fieldStr = String(fieldValue);
        const compareValue = value || '';
        const isCaseSensitive = caseSensitive || false;

        let matches = false;

        switch (operator) {
          case 'eq':
            matches = isCaseSensitive
              ? fieldStr === compareValue
              : fieldStr.toLowerCase() === compareValue.toLowerCase();
            break;
          case 'ne':
            matches = isCaseSensitive
              ? fieldStr !== compareValue
              : fieldStr.toLowerCase() !== compareValue.toLowerCase();
            break;
          case 'gt':
            matches = Number(fieldValue) > Number(compareValue);
            break;
          case 'lt':
            matches = Number(fieldValue) < Number(compareValue);
            break;
          case 'gte':
            matches = Number(fieldValue) >= Number(compareValue);
            break;
          case 'lte':
            matches = Number(fieldValue) <= Number(compareValue);
            break;
          case 'contains':
            matches = isCaseSensitive
              ? fieldStr.includes(compareValue)
              : fieldStr.toLowerCase().includes(compareValue.toLowerCase());
            break;
          case 'startsWith':
            matches = isCaseSensitive
              ? fieldStr.startsWith(compareValue)
              : fieldStr.toLowerCase().startsWith(compareValue.toLowerCase());
            break;
          case 'endsWith':
            matches = isCaseSensitive
              ? fieldStr.endsWith(compareValue)
              : fieldStr.toLowerCase().endsWith(compareValue.toLowerCase());
            break;
          case 'regex':
            try {
              const regex = new RegExp(compareValue, isCaseSensitive ? '' : 'i');
              matches = regex.test(fieldStr);
            } catch {
              matches = false;
            }
            break;
          case 'in':
            const list = valueList || [];
            matches = list.some((v: unknown) =>
              isCaseSensitive
                ? fieldStr === String(v)
                : fieldStr.toLowerCase() === String(v).toLowerCase()
            );
            break;
          case 'between':
            const range = valueRange || [];
            const numValue = Number(fieldValue);
            matches = numValue >= Number(range[0]) && numValue <= Number(range[1]);
            break;
          default:
            matches = false;
        }

        return negate ? !matches : matches;
      });

      return {
        success: true,
        data: {
          originalCount: data.length,
          filteredCount: filtered.length,
          filterRatio: filtered.length / (data.length || 1),
          filteredData: filtered,
          filterCondition: { field, operator, value: value || valueRange || valueList },
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_filter',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_filter',
        },
      };
    }
  }
}

// ==================== 数据聚合工具 ====================

export class DataAggregateTool implements Tool {
  name = 'data_aggregate';
  description = '数据聚合计算，支持分组统计、求和、平均、计数、最大最小值';
  version = '1.0.0';
  category = 'data';
  tags = ['数据', '聚合', '统计'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        description: '数据数组',
        items: { type: 'object' },
      },
      groupBy: {
        type: 'string',
        description: '分组字段名',
      },
      aggregateField: {
        type: 'string',
        description: '聚合计算的字段名',
      },
      aggregateFunction: {
        type: 'string',
        description: '聚合函数：sum（求和）、avg（平均）、count（计数）、max（最大）、min（最小）、stddev（标准差）、median（中位数）',
        enum: ['sum', 'avg', 'count', 'max', 'min', 'stddev', 'median'],
      },
      filterCondition: {
        type: 'object',
        description: '聚合前过滤条件',
        properties: {
          field: { type: 'string', description: '过滤字段' },
          operator: { type: 'string', description: '操作符' },
          value: { type: 'string', description: '过滤值' },
        },
      },
    },
    required: ['data', 'aggregateFunction'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { data, groupBy, aggregateField, aggregateFunction, filterCondition } = params;

      if (!Array.isArray(data)) {
        return {
          success: false,
          error: 'data 参数必须是数组',
          errorType: 'invalid_params',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'data_aggregate',
          },
        };
      }

      // 预过滤
      let filteredData = data;
      if (filterCondition) {
        filteredData = data.filter((item: Record<string, unknown>) => {
          const fieldValue = item[filterCondition.field];
          switch (filterCondition.operator) {
            case 'eq': return String(fieldValue) === filterCondition.value;
            case 'gt': return Number(fieldValue) > Number(filterCondition.value);
            case 'lt': return Number(fieldValue) < Number(filterCondition.value);
            default: return true;
          }
        });
      }

      // 分组聚合
      if (groupBy) {
        const groups: Record<string, unknown[]> = {};
        for (const item of filteredData) {
          const key = String(item[groupBy] || 'null');
          if (!groups[key]) groups[key] = [];
          groups[key].push(item);
        }

        const result: Record<string, unknown> = {};
        for (const [groupKey, groupItems] of Object.entries(groups)) {
          result[groupKey] = this.calculateAggregate(groupItems, aggregateField, aggregateFunction);
        }

        return {
          success: true,
          data: {
            groupBy,
            groups: result,
            totalGroups: Object.keys(result).length,
            totalItems: filteredData.length,
          },
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'data_aggregate',
          },
        };
      }

      // 全局聚合
      const aggregateResult = this.calculateAggregate(filteredData, aggregateField, aggregateFunction);

      return {
        success: true,
        data: {
          function: aggregateFunction,
          field: aggregateField,
          result: aggregateResult,
          itemCount: filteredData.length,
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_aggregate',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_aggregate',
        },
      };
    }
  }

  private calculateAggregate(items: unknown[], field: string, functionType: string): unknown {
    if (functionType === 'count') {
      return items.length;
    }

    const values = items
      .map(item => Number((item as Record<string, unknown>)[field]))
      .filter(v => !isNaN(v));

    if (values.length === 0) return null;

    switch (functionType) {
      case 'sum':
        return values.reduce((sum, v) => sum + v, 0);
      case 'avg':
        return values.reduce((sum, v) => sum + v, 0) / values.length;
      case 'max':
        return Math.max(...values);
      case 'min':
        return Math.min(...values);
      case 'stddev':
        const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
        const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length;
        return Math.sqrt(variance);
      case 'median':
        const sorted = [...values].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
      default:
        return null;
    }
  }
}

// ==================== 数据排序工具 ====================

export class DataSortTool implements Tool {
  name = 'data_sort';
  description = '数据排序，支持多字段排序、升序降序、自定义排序规则';
  version = '1.0.0';
  category = 'data';
  tags = ['数据', '排序', '整理'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      data: {
        type: 'array',
        description: '要排序的数据数组',
        items: { type: 'object' },
      },
      sortField: {
        type: 'string',
        description: '排序字段名',
      },
      sortOrder: {
        type: 'string',
        description: '排序方向：asc（升序）、desc（降序）',
        enum: ['asc', 'desc'],
        default: 'asc',
      },
      secondarySort: {
        type: 'object',
        description: '次要排序字段',
        properties: {
          field: { type: 'string', description: '次要排序字段名' },
          order: { type: 'string', description: '排序方向', enum: ['asc', 'desc'] },
        },
      },
      sortType: {
        type: 'string',
        description: '排序类型：auto（自动检测）、number（数值）、string（字符串）、date（日期）',
        enum: ['auto', 'number', 'string', 'date'],
        default: 'auto',
      },
      limit: {
        type: 'number',
        description: '返回结果最大条数',
      },
    },
    required: ['data', 'sortField'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { data, sortField, sortOrder, secondarySort, sortType, limit } = params;

      if (!Array.isArray(data)) {
        return {
          success: false,
          error: 'data 参数必须是数组',
          errorType: 'invalid_params',
          metadata: {
            executionTime: Date.now() - startTime,
            toolName: 'data_sort',
          },
        };
      }

      // 排序
      const sorted = [...data].sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
        const aValue = a[sortField];
        const bValue = b[sortField];

        let comparison = 0;

        const effectiveSortType = sortType || 'auto';
        if (effectiveSortType === 'number' || (effectiveSortType === 'auto' && !isNaN(Number(aValue)) && !isNaN(Number(bValue)))) {
          comparison = Number(aValue) - Number(bValue);
        } else if (effectiveSortType === 'date' || (effectiveSortType === 'auto' && String(aValue).match(/^\d{4}-\d{2}-\d{2}/))) {
          comparison = new Date(String(aValue)).getTime() - new Date(String(bValue)).getTime();
        } else {
          comparison = String(aValue).localeCompare(String(bValue), 'zh-CN');
        }

        // 主排序方向
        if (sortOrder === 'desc') comparison = -comparison;

        // 如果主排序相等，使用次要排序
        if (comparison === 0 && secondarySort?.field) {
          const aSecond = a[secondarySort.field];
          const bSecond = b[secondarySort.field];

          let secondComparison = 0;
          if (!isNaN(Number(aSecond)) && !isNaN(Number(bSecond))) {
            secondComparison = Number(aSecond) - Number(bSecond);
          } else {
            secondComparison = String(aSecond).localeCompare(String(bSecond), 'zh-CN');
          }

          if (secondarySort.order === 'desc') secondComparison = -secondComparison;
          return secondComparison;
        }

        return comparison;
      });

      // 限制返回条数
      const resultData = limit ? sorted.slice(0, limit) : sorted;

      return {
        success: true,
        data: {
          sortedData: resultData,
          totalCount: sorted.length,
          returnedCount: resultData.length,
          sortConfig: { field: sortField, order: sortOrder, type: sortType },
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_sort',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'data_sort',
        },
      };
    }
  }
}

// ==================== 工具集合导出 ====================

export const dataTools: Tool[] = [
  new SqlQueryTool(),
  new DataFilterTool(),
  new DataAggregateTool(),
  new DataSortTool(),
];

export default dataTools;
