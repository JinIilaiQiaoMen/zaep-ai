let mockLogs: any[] = [];

export interface AiUsageSummary {
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCost: number;
  totalCostSaved: number;
  avgLatency: number;
  cacheHitRate: number;
}

export interface ModelUsageStats {
  modelId: string;
  modelName: string;
  provider: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  percentage: number;
  avgLatency: number;
}

export interface DailyUsageStats {
  date: string;
  requestCount: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cost: number;
  avgLatency: number;
}

export interface HourlyUsageStats {
  hour: string;
  requestCount: number;
}

export class AiModelCallLogManager {
  async createLog(data: any): Promise<any> {
    const logData = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      ...data,
      createdAt: data.createdAt || new Date().toISOString(),
    };
    mockLogs.push(logData);
    return logData;
  }

  async createLogs(data: any[]): Promise<any[]> {
    const results = data.map(d => this.createLog(d));
    return results;
  }

  async getUsageSummary(options: {
    startDate?: Date;
    endDate?: Date;
    modelId?: string;
    provider?: string;
    agentId?: string;
    userId?: string;
  } = {}): Promise<AiUsageSummary> {
    let filteredLogs = [...mockLogs];
    
    if (options.startDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) >= options.startDate!);
    }
    if (options.endDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) <= options.endDate!);
    }
    if (options.modelId) {
      filteredLogs = filteredLogs.filter(log => log.modelId === options.modelId);
    }
    if (options.provider) {
      filteredLogs = filteredLogs.filter(log => log.provider === options.provider);
    }
    if (options.agentId) {
      filteredLogs = filteredLogs.filter(log => log.agentId === options.agentId);
    }
    if (options.userId) {
      filteredLogs = filteredLogs.filter(log => log.userId === options.userId);
    }

    const totalRequests = filteredLogs.length;
    const successRequests = filteredLogs.filter(l => l.success).length;
    const failedRequests = filteredLogs.filter(l => !l.success).length;
    const totalInputTokens = filteredLogs.reduce((sum, l) => sum + (l.inputTokens || 0), 0);
    const totalOutputTokens = filteredLogs.reduce((sum, l) => sum + (l.outputTokens || 0), 0);
    const totalTokens = filteredLogs.reduce((sum, l) => sum + (l.totalTokens || 0), 0);
    const totalCost = filteredLogs.reduce((sum, l) => sum + (l.totalCost || 0), 0);
    const totalCostSaved = filteredLogs.reduce((sum, l) => sum + (l.costSaved || 0), 0);
    const totalLatency = filteredLogs.reduce((sum, l) => sum + (l.latency || 0), 0);
    const avgLatency = totalRequests > 0 ? Math.round(totalLatency / totalRequests) : 0;
    const cacheHits = filteredLogs.filter(l => l.cacheHit).length;
    const cacheHitRate = totalRequests > 0 ? cacheHits / totalRequests : 0;

    return {
      totalRequests,
      successRequests,
      failedRequests,
      totalInputTokens,
      totalOutputTokens,
      totalTokens,
      totalCost,
      totalCostSaved,
      avgLatency,
      cacheHitRate,
    };
  }

  async getModelUsageStats(options: {
    startDate?: Date;
    endDate?: Date;
    modelId?: string;
    provider?: string;
    agentId?: string;
    limit?: number;
  } = {}): Promise<ModelUsageStats[]> {
    const { limit = 10 } = options;
    const summary = await this.getUsageSummary(options);
    const totalCost = summary.totalCost || 1;
    
    let filteredLogs = [...mockLogs];
    if (options.startDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) >= options.startDate!);
    }
    if (options.endDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) <= options.endDate!);
    }
    if (options.modelId) {
      filteredLogs = filteredLogs.filter(log => log.modelId === options.modelId);
    }
    if (options.provider) {
      filteredLogs = filteredLogs.filter(log => log.provider === options.provider);
    }
    if (options.agentId) {
      filteredLogs = filteredLogs.filter(log => log.agentId === options.agentId);
    }

    const modelStats: Record<string, any> = {};
    filteredLogs.forEach(log => {
      const key = `${log.modelId}-${log.modelName}-${log.provider}`;
      if (!modelStats[key]) {
        modelStats[key] = {
          modelId: log.modelId,
          modelName: log.modelName,
          provider: log.provider,
          requestCount: 0,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          cost: 0,
          totalLatency: 0,
        };
      }
      modelStats[key].requestCount++;
      modelStats[key].inputTokens += log.inputTokens || 0;
      modelStats[key].outputTokens += log.outputTokens || 0;
      modelStats[key].totalTokens += log.totalTokens || 0;
      modelStats[key].cost += log.totalCost || 0;
      modelStats[key].totalLatency += log.latency || 0;
    });

    return Object.values(modelStats)
      .sort((a: any, b: any) => b.cost - a.cost)
      .slice(0, limit)
      .map((stat: any) => ({
        ...stat,
        percentage: stat.cost / totalCost * 100,
        avgLatency: stat.requestCount > 0 ? Math.round(stat.totalLatency / stat.requestCount) : 0,
      }));
  }

  async getDailyUsageStats(options: {
    startDate?: Date;
    endDate?: Date;
    modelId?: string;
    provider?: string;
  } = {}): Promise<DailyUsageStats[]> {
    let filteredLogs = [...mockLogs];
    
    if (options.startDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) >= options.startDate!);
    }
    if (options.endDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) <= options.endDate!);
    }
    if (options.modelId) {
      filteredLogs = filteredLogs.filter(log => log.modelId === options.modelId);
    }
    if (options.provider) {
      filteredLogs = filteredLogs.filter(log => log.provider === options.provider);
    }

    const dateStats: Record<string, any> = {};
    filteredLogs.forEach(log => {
      const date = new Date(log.createdAt).toISOString().split('T')[0];
      if (!dateStats[date]) {
        dateStats[date] = {
          date,
          requestCount: 0,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          cost: 0,
          totalLatency: 0,
        };
      }
      dateStats[date].requestCount++;
      dateStats[date].inputTokens += log.inputTokens || 0;
      dateStats[date].outputTokens += log.outputTokens || 0;
      dateStats[date].totalTokens += log.totalTokens || 0;
      dateStats[date].cost += log.totalCost || 0;
      dateStats[date].totalLatency += log.latency || 0;
    });

    return Object.values(dateStats)
      .sort((a: any, b: any) => a.date.localeCompare(b.date))
      .map((stat: any) => ({
        ...stat,
        avgLatency: stat.requestCount > 0 ? Math.round(stat.totalLatency / stat.requestCount) : 0,
      }));
  }

  async getHourlyUsageStats(options: {
    startDate?: Date;
    endDate?: Date;
  } = {}): Promise<HourlyUsageStats[]> {
    let filteredLogs = [...mockLogs];
    
    if (options.startDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) >= options.startDate!);
    }
    if (options.endDate) {
      filteredLogs = filteredLogs.filter(log => new Date(log.createdAt) <= options.endDate!);
    }

    const hourStats: Record<string, number> = {};
    filteredLogs.forEach(log => {
      const hour = String(new Date(log.createdAt).getHours()).padStart(2, '0');
      if (!hourStats[hour]) {
        hourStats[hour] = 0;
      }
      hourStats[hour]++;
    });

    return Object.entries(hourStats)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([hour, count]) => ({
        hour,
        requestCount: count,
      }));
  }

  async getMonthlyCostTrend(options: {
    months?: number;
  } = {}): Promise<{ month: string; cost: number; requests: number; tokens: number }[]> {
    const { months = 12 } = options;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months + 1);
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);
    
    const filteredLogs = mockLogs.filter(log => new Date(log.createdAt) >= startDate);
    
    const monthStats: Record<string, any> = {};
    filteredLogs.forEach(log => {
      const date = new Date(log.createdAt);
      const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      if (!monthStats[month]) {
        monthStats[month] = { month, cost: 0, requests: 0, tokens: 0 };
      }
      monthStats[month].cost += log.totalCost || 0;
      monthStats[month].requests++;
      monthStats[month].tokens += log.totalTokens || 0;
    });

    return Object.values(monthStats).sort((a: any, b: any) => a.month.localeCompare(b.month));
  }

  async cleanOldLogs(retentionDays: number = 365): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    
    const oldLogs = mockLogs.filter(log => new Date(log.createdAt) < cutoffDate);
    const deleted = oldLogs.length;
    
    mockLogs = mockLogs.filter(log => new Date(log.createdAt) >= cutoffDate);
    
    return deleted;
  }
}

export const aiModelCallLogManager = new AiModelCallLogManager();
