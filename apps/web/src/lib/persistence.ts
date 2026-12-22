'use client';

/**
 * 数据持久化工具库
 * 
 * 提供统一的数据存储和加载机制，支持：
 * - localStorage 本地存储
 * - 自动保存（30秒延迟或关键节点触发）
 * - 页面初始化数据恢复
 * - 数据状态监控
 */

import { useState, useCallback, useEffect } from 'react';

// Storage Keys
export const STORAGE_KEYS = {
  AGENTS: 'zaep_agents',
  TASKS: 'zaep_tasks',
  CUSTOMERS: 'zaep_customers',
  WORKFLOWS: 'zaep_workflows',
  WORKFLOW_EXECUTIONS: 'zaep_workflow_executions',
  EMPLOYEES: 'zaep_employees',
  DEPARTMENTS: 'zaep_departments',
  ACCOUNTS: 'zaep_accounts',
  CHAT_CONVERSATIONS: 'zaep_chat_conversations',
  CRAWLER_TASKS: 'zaep_crawler_tasks',
  PUBLISH_CONTENTS: 'zaep_publish_contents',
  PUBLISH_CONFIG: 'zaep_publish_config',
  DATA_METRICS: 'zaep_data_metrics',
  DATA_HISTORY: 'zaep_data_history',
} as const;

type StorageKey = typeof STORAGE_KEYS[keyof typeof STORAGE_KEYS];

// Data Metrics Interface
export interface DataMetrics {
  lastUpdated: string;
  updateCount: number;
  errors: number;
  totalRecords: number;
  modules: {
    [key: string]: {
      count: number;
      lastUpdated: string;
      status: 'healthy' | 'warning' | 'error';
    };
  };
}

// Data History Record
export interface DataHistoryRecord {
  id: string;
  timestamp: string;
  module: string;
  action: 'create' | 'update' | 'delete';
  recordCount: number;
  success: boolean;
  error?: string;
}

// Auto-save Manager
class AutoSaveManager {
  private timers: Map<string, NodeJS.Timeout> = new Map();
  private saveDelay = 30000; // 30 seconds
  private pendingSaves: Set<string> = new Set();

  constructor(delayMs: number = 30000) {
    this.saveDelay = delayMs;
  }

  scheduleSave(key: string, saveFn: () => void) {
    this.pendingSaves.add(key);
    
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key)!);
    }

    const timer = setTimeout(() => {
      this.executeSave(key, saveFn);
    }, this.saveDelay);

    this.timers.set(key, timer);
  }

  executeSave(key: string, saveFn: () => void) {
    try {
      saveFn();
      this.pendingSaves.delete(key);
      this.timers.delete(key);
    } catch (error) {
      console.error(`[AutoSave] Failed to save ${key}:`, error);
    }
  }

  saveNow(key: string, saveFn: () => void) {
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key)!);
    }
    this.executeSave(key, saveFn);
  }

  saveAllPending() {
    for (const key of this.pendingSaves) {
      this.pendingSaves.delete(key);
    }
  }

  cancel(key: string) {
    if (this.timers.has(key)) {
      clearTimeout(this.timers.get(key)!);
      this.timers.delete(key);
    }
    this.pendingSaves.delete(key);
  }

  cancelAll() {
    for (const key of this.timers.keys()) {
      clearTimeout(this.timers.get(key)!);
    }
    this.timers.clear();
    this.pendingSaves.clear();
  }
}

// Data Persistence Manager
class DataPersistenceManager {
  private autoSave: AutoSaveManager;
  private metrics: DataMetrics;
  private history: DataHistoryRecord[];
  private subscribers: Map<string, Set<() => void>> = new Map();

  constructor() {
    this.autoSave = new AutoSaveManager(30000);
    this.metrics = this.loadMetrics();
    this.history = this.loadHistory();
  }

  // ==================== Storage Operations ====================

  save<T>(key: StorageKey, data: T, autoSchedule = true) {
    try {
      const serialized = JSON.stringify(data);
      if (typeof window !== 'undefined') {
        localStorage.setItem(key, serialized);
      }
      this.recordMetric(key, 'update', true);
      this.recordHistory(key, 'update', 1, true);
      this.notifySubscribers(key);
      return true;
    } catch (error) {
      console.error(`[Persistence] Failed to save ${key}:`, error);
      this.recordMetric(key, 'update', false);
      this.recordHistory(key, 'update', 0, false, String(error));
      return false;
    }
  }

  load<T>(key: StorageKey, defaultValue: T): T {
    try {
      if (typeof window !== 'undefined') {
        const data = localStorage.getItem(key);
        if (data) {
          return JSON.parse(data) as T;
        }
      }
    } catch (error) {
      console.error(`[Persistence] Failed to load ${key}:`, error);
    }
    return defaultValue;
  }

  remove(key: StorageKey) {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(key);
      }
      this.recordMetric(key, 'delete', true);
      this.recordHistory(key, 'delete', 0, true);
      this.notifySubscribers(key);
      return true;
    } catch (error) {
      console.error(`[Persistence] Failed to remove ${key}:`, error);
      this.recordMetric(key, 'delete', false);
      return false;
    }
  }

  // ==================== Auto-save Methods ====================

  scheduleAutoSave(key: StorageKey, data: any) {
    this.autoSave.scheduleSave(key, () => {
      this.save(key, data, false);
    });
  }

  saveNow(key: StorageKey, data: any) {
    this.autoSave.saveNow(key, () => {
      this.save(key, data, false);
    });
  }

  // ==================== Metrics & History ====================

  private loadMetrics(): DataMetrics {
    const defaultMetrics: DataMetrics = {
      lastUpdated: new Date().toISOString(),
      updateCount: 0,
      errors: 0,
      totalRecords: 0,
      modules: {},
    };
    return this.load(STORAGE_KEYS.DATA_METRICS, defaultMetrics);
  }

  private loadHistory(): DataHistoryRecord[] {
    return this.load(STORAGE_KEYS.DATA_HISTORY, []);
  }

  private recordMetric(key: string, action: string, success: boolean) {
    const now = new Date().toISOString();
    this.metrics.lastUpdated = now;
    this.metrics.updateCount++;
    
    if (!success) {
      this.metrics.errors++;
    }

    const moduleName = key.replace('zaep_', '');
    if (!this.metrics.modules[moduleName]) {
      this.metrics.modules[moduleName] = {
        count: 0,
        lastUpdated: now,
        status: 'healthy',
      };
    }

    this.metrics.modules[moduleName].lastUpdated = now;
    this.metrics.modules[moduleName].status = success ? 'healthy' : 'error';

    this.save(STORAGE_KEYS.DATA_METRICS, this.metrics, false);
  }

  private recordHistory(key: string, action: DataHistoryRecord['action'], recordCount: number, success: boolean, error?: string) {
    const record: DataHistoryRecord = {
      id: Date.now().toString(),
      timestamp: new Date().toISOString(),
      module: key.replace('zaep_', ''),
      action,
      recordCount,
      success,
      error,
    };

    this.history.unshift(record);
    if (this.history.length > 1000) {
      this.history = this.history.slice(0, 1000);
    }

    this.save(STORAGE_KEYS.DATA_HISTORY, this.history, false);
  }

  getMetrics(): DataMetrics {
    return { ...this.metrics };
  }

  getHistory(limit: number = 100): DataHistoryRecord[] {
    return this.history.slice(0, limit);
  }

  // ==================== Subscription ====================

  subscribe(key: StorageKey, callback: () => void) {
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }
    this.subscribers.get(key)!.add(callback);
    return () => this.unsubscribe(key, callback);
  }

  unsubscribe(key: StorageKey, callback: () => void) {
    if (this.subscribers.has(key)) {
      this.subscribers.get(key)!.delete(callback);
    }
  }

  private notifySubscribers(key: string) {
    if (this.subscribers.has(key as StorageKey)) {
      for (const callback of this.subscribers.get(key as StorageKey)!) {
        callback();
      }
    }
  }

  // ==================== Cleanup ====================

  clearAll() {
    this.autoSave.cancelAll();
    if (typeof window !== 'undefined') {
      for (const key of Object.values(STORAGE_KEYS)) {
        localStorage.removeItem(key);
      }
    }
    this.metrics = {
      lastUpdated: new Date().toISOString(),
      updateCount: 0,
      errors: 0,
      totalRecords: 0,
      modules: {},
    };
    this.history = [];
  }
}

// Export singleton instance
export const persistence = new DataPersistenceManager();

// Agent Interface
interface Agent {
  id: string;
  name: string;
  role: string;
  department: string;
  parentId: string | null;
  status: "active" | "inactive";
  capabilities: string[];
  knowledgeBase: string;
  description?: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  taskCount: number;
  successRate: number;
  createdAt: string;
  updatedAt: string;
}

// React Hook for persistence
export function usePersistence<T>(
  key: StorageKey,
  defaultValue: T
) {
  const [data, setData] = useState<T>(() => {
    return persistence.load(key, defaultValue);
  });

  const setDataWithPersistence = useCallback((newData: T | ((prev: T) => T)) => {
    const value = typeof newData === 'function' 
      ? (newData as (prev: T) => T)(data) 
      : newData;
    setData(value);
    persistence.scheduleAutoSave(key, value);
  }, [key, data]);

  const saveImmediately = useCallback(() => {
    persistence.saveNow(key, data);
  }, [key, data]);

  const saveWithValue = useCallback((value: T) => {
    persistence.saveNow(key, value);
  }, [key]);

  useEffect(() => {
    let isMounted = true;
    
    const unsubscribe = persistence.subscribe(key, () => {
      if (!isMounted) return;
      const freshData = persistence.load(key, defaultValue);
      if (JSON.stringify(freshData) !== JSON.stringify(data)) {
        setData(freshData);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [key]);

  return {
    data,
    setData: setDataWithPersistence,
    saveImmediately,
    saveWithValue,
    reload: () => setData(persistence.load(key, defaultValue)),
  };
}

// Utility hooks for common data types
export function useAgentsPersistence() {
  return usePersistence<Agent[]>(STORAGE_KEYS.AGENTS, []);
}

export function useTasksPersistence() {
  return usePersistence(STORAGE_KEYS.TASKS, []);
}

export function useCustomersPersistence() {
  return usePersistence(STORAGE_KEYS.CUSTOMERS, []);
}

export function useWorkflowsPersistence() {
  return usePersistence(STORAGE_KEYS.WORKFLOWS, []);
}

export function useEmployeesPersistence() {
  return usePersistence(STORAGE_KEYS.EMPLOYEES, []);
}

export function useDepartmentsPersistence() {
  return usePersistence(STORAGE_KEYS.DEPARTMENTS, []);
}

export function useAccountsPersistence() {
  return usePersistence(STORAGE_KEYS.ACCOUNTS, []);
}

export function useChatConversationsPersistence() {
  return usePersistence(STORAGE_KEYS.CHAT_CONVERSATIONS, []);
}

export function useCrawlerTasksPersistence() {
  return usePersistence(STORAGE_KEYS.CRAWLER_TASKS, []);
}

export function usePublishContentsPersistence() {
  return usePersistence(STORAGE_KEYS.PUBLISH_CONTENTS, []);
}

export function usePublishConfigPersistence() {
  return usePersistence(STORAGE_KEYS.PUBLISH_CONFIG, null);
}

export function useDataMetricsPersistence() {
  return usePersistence(STORAGE_KEYS.DATA_METRICS, {
    lastUpdated: new Date().toISOString(),
    updateCount: 0,
    errors: 0,
    totalRecords: 0,
    modules: {},
  });
}

export function useDataHistoryPersistence() {
  return usePersistence(STORAGE_KEYS.DATA_HISTORY, []);
}

export { persistence as dataPersistence };
