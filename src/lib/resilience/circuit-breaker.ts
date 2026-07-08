/**
 * 熔断降级模块 (Circuit Breaker)
 *
 * 核心思想:
 *   当某个服务持续失败时, 自动"断开"请求, 避免拖垮整个系统
 *   类比电路保险丝: 电流过大 → 保险丝熔断 → 保护电路
 *
 * 三种状态:
 *   - CLOSED (闭合): 正常状态, 请求正常发送
 *   - OPEN (断开): 熔断状态, 请求直接失败/降级
 *   - HALF_OPEN (半开): 探测状态, 试探少量请求
 *
 * 状态转换:
 *   CLOSED --(失败率超阈值)--> OPEN
 *   OPEN --(超时后)--> HALF_OPEN
 *   HALF_OPEN --(试探成功)--> CLOSED
 *   HALF_OPEN --(试探失败)--> OPEN
 *
 * 优点:
 *   - 防止雪崩效应, 保护系统稳定
 *   - 自动恢复, 无需人工干预
 *   - 快速失败, 减少用户等待
 *
 * 缺点:
 *   - 阈值难调, 需根据业务场景优化
 *   - 误熔断可能影响正常服务
 */

import { EventEmitter } from "node:events";

// ==================== 类型定义 ====================

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  failureThreshold: number; // 失败阈值 (建议: 关键业务 3, 非关键 10)
  windowSize: number; // 滑动窗口 (ms, 建议 60000)
  recoveryTimeout: number; // 恢复时间 (ms, 建议 30000)
  probeRequests: number; // 试探请求数 (建议 3)
  probeTimeout: number; // 试探超时 (ms, 建议 5000)
  minRequestsInWindow: number; // 窗口内最小请求数才计算失败率
  failureRateThreshold: number; // 失败率阈值 (0-1, 建议 0.5)
}

export interface CircuitBreakerStats {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  totalRequests: number;
  recentFailures: number; // 窗口内失败数
  recentSuccesses: number;
  lastFailureTime: number;
  lastOpenTime: number;
  totalOpens: number;
  totalRejects: number;
}

export interface RequestRecord {
  timestamp: number;
  success: boolean;
  duration: number;
}

// ==================== 熔断器 ====================

export class CircuitBreaker extends EventEmitter {
  private config: Required<CircuitBreakerConfig>;
  private state: CircuitState = "CLOSED";
  private records: RequestRecord[] = [];
  private lastOpenTime: number = 0;
  private probeCounter: number = 0;
  private probeSuccessCounter: number = 0;
  private totalOpens: number = 0;
  private totalRejects: number = 0;
  private totalRequests: number = 0;
  private totalFailures: number = 0;
  private totalSuccesses: number = 0;
  private lastFailureTime: number = 0;

  constructor(config: Partial<CircuitBreakerConfig> = {}) {
    super();
    this.config = {
      failureThreshold: 5,
      windowSize: 60_000,
      recoveryTimeout: 30_000,
      probeRequests: 3,
      probeTimeout: 5_000,
      minRequestsInWindow: 10,
      failureRateThreshold: 0.5,
      ...config,
    };
  }

  /**
   * 执行请求 (主入口)
   *
   * 流程:
   *   1. 检查是否允许请求
   *   2. 执行实际操作
   *   3. 记录结果
   *   4. 状态转换
   */
  async execute<T>(fn: () => Promise<T>, fallback?: () => Promise<T>): Promise<T> {
    if (!this.allowRequest()) {
      this.totalRejects++;
      this.emit("rejected", { stats: this.getStats() });
      if (fallback) {
        return fallback();
      }
      throw new Error(`Circuit breaker is OPEN. Rejecting request.`);
    }

    const startTime = Date.now();
    try {
      const result = await fn();
      this.recordSuccess(Date.now() - startTime);
      return result;
    } catch (error) {
      this.recordFailure(Date.now() - startTime);
      if (fallback) {
        return fallback();
      }
      throw error;
    }
  }

  /**
   * 检查是否允许请求
   */
  private allowRequest(): boolean {
    if (this.state === "CLOSED") {
      return true;
    }

    if (this.state === "OPEN") {
      // 检查是否可以进入半开
      if (Date.now() > this.lastOpenTime + this.config.recoveryTimeout) {
        this.transitionTo("HALF_OPEN");
        this.probeCounter = 0;
        this.probeSuccessCounter = 0;
        return true;
      }
      return false;
    }

    // HALF_OPEN: 允许少量试探请求
    if (this.probeCounter < this.config.probeRequests) {
      this.probeCounter++;
      return true;
    }

    return false;
  }

  /**
   * 记录成功
   */
  private recordSuccess(duration: number): void {
    this.totalRequests++;
    this.totalSuccesses++;
    this.records.push({
      timestamp: Date.now(),
      success: true,
      duration,
    });

    this.cleanupOldRecords();

    if (this.state === "HALF_OPEN") {
      this.probeSuccessCounter++;
      // 所有试探都成功 → 关闭熔断
      if (this.probeSuccessCounter >= this.config.probeRequests) {
        this.transitionTo("CLOSED");
        this.records = [];
        this.probeCounter = 0;
        this.probeSuccessCounter = 0;
      }
    }
  }

  /**
   * 记录失败
   */
  private recordFailure(duration: number): void {
    this.totalRequests++;
    this.totalFailures++;
    this.lastFailureTime = Date.now();
    this.records.push({
      timestamp: Date.now(),
      success: false,
      duration,
    });

    this.cleanupOldRecords();

    if (this.state === "HALF_OPEN") {
      // 试探失败 → 重新熔断
      this.transitionTo("OPEN");
      this.lastOpenTime = Date.now();
      this.probeCounter = 0;
      this.probeSuccessCounter = 0;
      return;
    }

    if (this.state === "CLOSED") {
      // 检查是否应该熔断
      if (this.shouldOpen()) {
        this.transitionTo("OPEN");
        this.lastOpenTime = Date.now();
        this.totalOpens++;
      }
    }
  }

  /**
   * 判断是否应该熔断
   *
   * 算法: 滑动窗口失败率
   *   条件:
   *     1. 窗口内请求数 >= minRequestsInWindow
   *     2. 失败率 >= failureRateThreshold
   */
  private shouldOpen(): boolean {
    const windowStart = Date.now() - this.config.windowSize;
    const inWindow = this.records.filter((r) => r.timestamp > windowStart);

    if (inWindow.length < this.config.minRequestsInWindow) {
      return false;
    }

    const failures = inWindow.filter((r) => !r.success).length;
    const failureRate = failures / inWindow.length;

    return failureRate >= this.config.failureRateThreshold;
  }

  /**
   * 状态转换
   */
  private transitionTo(newState: CircuitState): void {
    if (this.state === newState) return;

    const oldState = this.state;
    this.state = newState;
    this.emit("stateChange", { from: oldState, to: newState, stats: this.getStats() });
  }

  /**
   * 清理过期记录
   */
  private cleanupOldRecords(): void {
    const cutoff = Date.now() - this.config.windowSize;
    this.records = this.records.filter((r) => r.timestamp > cutoff);
  }

  /**
   * 强制重置
   */
  reset(): void {
    this.state = "CLOSED";
    this.records = [];
    this.probeCounter = 0;
    this.probeSuccessCounter = 0;
    this.lastOpenTime = 0;
  }

  /**
   * 获取统计
   */
  getStats(): CircuitBreakerStats {
    const windowStart = Date.now() - this.config.windowSize;
    const inWindow = this.records.filter((r) => r.timestamp > windowStart);

    return {
      state: this.state,
      failureCount: this.totalFailures,
      successCount: this.totalSuccesses,
      totalRequests: this.totalRequests,
      recentFailures: inWindow.filter((r) => !r.success).length,
      recentSuccesses: inWindow.filter((r) => r.success).length,
      lastFailureTime: this.lastFailureTime,
      lastOpenTime: this.lastOpenTime,
      totalOpens: this.totalOpens,
      totalRejects: this.totalRejects,
    };
  }

  getState(): CircuitState {
    // 检查是否需要从 OPEN 转 HALF_OPEN
    if (
      this.state === "OPEN" &&
      Date.now() > this.lastOpenTime + this.config.recoveryTimeout
    ) {
      this.transitionTo("HALF_OPEN");
      this.probeCounter = 0;
      this.probeSuccessCounter = 0;
    }
    return this.state;
  }
}

// ==================== 多服务熔断器管理 ====================

export interface FallbackConfig {
  primary: string;
  fallbacks: string[];
}

export class ServiceCircuitManager {
  private breakers: Map<string, CircuitBreaker> = new Map();
  private defaultConfig: Partial<CircuitBreakerConfig>;

  constructor(defaultConfig: Partial<CircuitBreakerConfig> = {}) {
    this.defaultConfig = defaultConfig;
  }

  /**
   * 获取或创建熔断器
   */
  getBreaker(serviceName: string, config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
    if (!this.breakers.has(serviceName)) {
      this.breakers.set(serviceName, new CircuitBreaker({
        ...this.defaultConfig,
        ...config,
      }));
    }
    return this.breakers.get(serviceName)!;
  }

  /**
   * 多服务降级执行
   *
   * 流程:
   *   1. 尝试主服务
   *   2. 主服务失败 → 尝试第一个备选
   *   3. 备选失败 → 尝试第二个备选
   *   4. 全部失败 → 抛出异常
   */
  async executeWithFallback<T>(
    config: FallbackConfig,
    fn: (serviceName: string) => Promise<T>
  ): Promise<{ result: T; serviceUsed: string }> {
    const allServices = [config.primary, ...config.fallbacks];
    const errors: Error[] = [];

    for (const service of allServices) {
      const breaker = this.getBreaker(service);
      const state = breaker.getState();

      if (state === "OPEN") {
        errors.push(new Error(`Service ${service} is OPEN`));
        continue;
      }

      try {
        const result = await breaker.execute(() => fn(service));
        return { result, serviceUsed: service };
      } catch (e: any) {
        errors.push(e);
      }
    }

    throw new AggregateError(
      errors,
      `All services failed: ${allServices.join(", ")}`
    );
  }

  /**
   * 获取所有熔断器状态
   */
  getAllStats(): Record<string, CircuitBreakerStats> {
    const stats: Record<string, CircuitBreakerStats> = {};
    for (const [name, breaker] of this.breakers) {
      stats[name] = breaker.getStats();
    }
    return stats;
  }

  /**
   * 重置所有熔断器
   */
  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }
}

// ==================== 全局单例 ====================

let globalManager: ServiceCircuitManager | null = null;

export function getGlobalCircuitManager(): ServiceCircuitManager {
  if (!globalManager) {
    globalManager = new ServiceCircuitManager({
      failureThreshold: 5,
      windowSize: 60_000,
      recoveryTimeout: 30_000,
      probeRequests: 3,
      minRequestsInWindow: 10,
      failureRateThreshold: 0.5,
    });
  }
  return globalManager;
}
