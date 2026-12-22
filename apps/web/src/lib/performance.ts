import { logger } from "./logger";

export interface PerformanceMetrics {
  pageLoadTime: number;
  apiResponseTimes: Record<string, number>;
  componentRenderTimes: Record<string, number>;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  timestamp: number;
}

class PerformanceMonitor {
  private metrics: PerformanceMetrics = {
    pageLoadTime: 0,
    apiResponseTimes: {},
    componentRenderTimes: {},
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    timestamp: Date.now(),
  };

  private pageStartTime: number = 0;
  private requestStartTimes: Map<string, number> = new Map();

  startPageLoad() {
    this.pageStartTime = performance.now();
    this.metrics.pageLoadTime = 0;
  }

  endPageLoad() {
    if (this.pageStartTime > 0) {
      this.metrics.pageLoadTime = performance.now() - this.pageStartTime;
      this.pageStartTime = 0;
    }
  }

  startRequest(url: string) {
    this.requestStartTimes.set(url, performance.now());
    this.metrics.totalRequests++;
  }

  endRequest(url: string, success: boolean) {
    const startTime = this.requestStartTimes.get(url);
    if (startTime) {
      const duration = performance.now() - startTime;
      this.metrics.apiResponseTimes[url] = duration;
      this.requestStartTimes.delete(url);
      
      if (success) {
        this.metrics.successfulRequests++;
      } else {
        this.metrics.failedRequests++;
      }
    }
  }

  recordComponentRender(componentName: string, duration: number) {
    this.metrics.componentRenderTimes[componentName] = duration;
  }

  startComponentRender(componentName: string): () => void {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.recordComponentRender(componentName, duration);
    };
  }

  getMetrics(): PerformanceMetrics {
    return { ...this.metrics, timestamp: Date.now() };
  }

  getAverageApiResponseTime(): number {
    const times = Object.values(this.metrics.apiResponseTimes);
    if (times.length === 0) return 0;
    return times.reduce((sum, time) => sum + time, 0) / times.length;
  }

  isPageLoadFast(): boolean {
    return this.metrics.pageLoadTime < 1000;
  }

  isApiResponseFast(): boolean {
    return this.getAverageApiResponseTime() < 500;
  }

  generateReport(): string {
    const avgApiTime = this.getAverageApiResponseTime();
    const pageLoadStatus = this.isPageLoadFast() ? '✅ 快速' : '⚠️ 较慢';
    const apiStatus = this.isApiResponseFast() ? '✅ 快速' : '⚠️ 较慢';
    
    return `
性能报告:
==========
页面加载时间: ${this.metrics.pageLoadTime.toFixed(2)}ms ${pageLoadStatus}
平均API响应时间: ${avgApiTime.toFixed(2)}ms ${apiStatus}
API请求总数: ${this.metrics.totalRequests}
成功请求: ${this.metrics.successfulRequests}
失败请求: ${this.metrics.failedRequests}
API详情: ${JSON.stringify(this.metrics.apiResponseTimes, null, 2)}
组件渲染时间: ${JSON.stringify(this.metrics.componentRenderTimes, null, 2)}
    `.trim();
  }

  reset() {
    this.metrics = {
      pageLoadTime: 0,
      apiResponseTimes: {},
      componentRenderTimes: {},
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      timestamp: Date.now(),
    };
    this.requestStartTimes.clear();
    this.pageStartTime = 0;
  }
}

export const performanceMonitor = new PerformanceMonitor();

export function withPerformanceTracking<T extends (...args: any[]) => any>(
  fn: T,
  name: string
): T {
  return ((...args: Parameters<T>) => {
    const endTrack = performanceMonitor.startComponentRender(name);
    try {
      const result = fn(...args);
      if (result && typeof result.then === 'function') {
        return result.finally(() => endTrack());
      }
      endTrack();
      return result;
    } catch (error) {
      endTrack();
      throw error;
    }
  }) as T;
}

export function usePagePerformance() {
  if (typeof window !== 'undefined') {
    performanceMonitor.startPageLoad();
    
    if (document.readyState === 'complete') {
      performanceMonitor.endPageLoad();
    } else {
      window.addEventListener('load', () => {
        performanceMonitor.endPageLoad();
      });
    }
  }

  return {
    report: () => performanceMonitor.generateReport(),
    metrics: performanceMonitor.getMetrics(),
    isPageLoadFast: performanceMonitor.isPageLoadFast(),
    isApiResponseFast: performanceMonitor.isApiResponseFast(),
  };
}

export async function fetchWithTracking<T>(
  url: string,
  options?: RequestInit
): Promise<{ data: T; duration: number }> {
  performanceMonitor.startRequest(url);
  const startTime = performance.now();
  
  try {
    const response = await fetch(url, options);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    performanceMonitor.endRequest(url, true);
    return { data, duration: performance.now() - startTime };
  } catch (error) {
    performanceMonitor.endRequest(url, false);
    throw error;
  }
}

export function logPerformance() {
  if (process.env.NODE_ENV === 'development') {
    logger.info(performanceMonitor.generateReport());
  }
}
