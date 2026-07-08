/**
 * 监控指标模块 (轻量级 Prometheus 兼容)
 *
 * 核心思想:
 *   提供 Prometheus 兼容的指标收集和导出
 *   无需依赖 prom-client 库, 自实现核心功能
 *
 * 指标类型:
 *   - Counter: 计数器, 只能增加 (如请求总数)
 *   - Histogram: 直方图, 记录分布 (如响应时间)
 *   - Gauge: 仪表盘, 可增可减 (如当前活跃连接数)
 *
 * 优点:
 *   - 无外部依赖
 *   - 兼容 Prometheus 抓取格式
 *   - 线程安全
 *
 * 缺点:
 *   - 不支持完整 OpenMetrics 规范
 *   - 高并发场景下需要外部化
 */

import { EventEmitter } from "node:events";

// ==================== 类型定义 ====================

export interface MetricLabels {
  [key: string]: string;
}

export interface CounterSnapshot {
  name: string;
  help: string;
  type: "counter";
  values: Array<{ labels: MetricLabels; value: number }>;
}

export interface GaugeSnapshot {
  name: string;
  help: string;
  type: "gauge";
  values: Array<{ labels: MetricLabels; value: number }>;
}

export interface HistogramSnapshot {
  name: string;
  help: string;
  type: "histogram";
  values: Array<{ labels: MetricLabels; buckets: number[]; counts: number[]; sum: number; count: number }>;
}

export type MetricSnapshot = CounterSnapshot | GaugeSnapshot | HistogramSnapshot;

// ==================== Counter ====================

export class Counter {
  private values = new Map<string, number>();

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly labelNames: string[] = []
  ) {}

  private labelKey(labels: MetricLabels = {}): string {
    return this.labelNames.map((n) => labels[n] || "").join("|");
  }

  inc(labels: MetricLabels = {}, value: number = 1): void {
    const key = this.labelKey(labels);
    this.values.set(key, (this.values.get(key) || 0) + value);
  }

  get(labels: MetricLabels = {}): number {
    return this.values.get(this.labelKey(labels)) || 0;
  }

  reset(): void {
    this.values.clear();
  }

  snapshot(): CounterSnapshot {
    return {
      name: this.name,
      help: this.help,
      type: "counter",
      values: Array.from(this.values.entries()).map(([key, value]) => ({
        labels: this.parseLabelKey(key),
        value,
      })),
    };
  }

  private parseLabelKey(key: string): MetricLabels {
    const parts = key.split("|");
    const labels: MetricLabels = {};
    this.labelNames.forEach((name, i) => {
      if (parts[i]) labels[name] = parts[i];
    });
    return labels;
  }
}

// ==================== Gauge ====================

export class Gauge {
  private values = new Map<string, number>();

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly labelNames: string[] = []
  ) {}

  private labelKey(labels: MetricLabels = {}): string {
    return this.labelNames.map((n) => labels[n] || "").join("|");
  }

  set(labels: MetricLabels = {}, value: number): void {
    this.values.set(this.labelKey(labels), value);
  }

  inc(labels: MetricLabels = {}, value: number = 1): void {
    const key = this.labelKey(labels);
    this.values.set(key, (this.values.get(key) || 0) + value);
  }

  dec(labels: MetricLabels = {}, value: number = 1): void {
    const key = this.labelKey(labels);
    this.values.set(key, (this.values.get(key) || 0) - value);
  }

  get(labels: MetricLabels = {}): number {
    return this.values.get(this.labelKey(labels)) || 0;
  }

  reset(): void {
    this.values.clear();
  }

  snapshot(): GaugeSnapshot {
    return {
      name: this.name,
      help: this.help,
      type: "gauge",
      values: Array.from(this.values.entries()).map(([key, value]) => ({
        labels: this.parseLabelKey(key),
        value,
      })),
    };
  }

  private parseLabelKey(key: string): MetricLabels {
    const parts = key.split("|");
    const labels: MetricLabels = {};
    this.labelNames.forEach((name, i) => {
      if (parts[i]) labels[name] = parts[i];
    });
    return labels;
  }
}

// ==================== Histogram ====================

export class Histogram {
  private sums = new Map<string, number>();
  private counts = new Map<string, number>();
  private bucketValues = new Map<string, number[]>();

  constructor(
    public readonly name: string,
    public readonly help: string,
    public readonly buckets: number[] = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    public readonly labelNames: string[] = []
  ) {}

  private labelKey(labels: MetricLabels = {}): string {
    return this.labelNames.map((n) => labels[n] || "").join("|");
  }

  observe(labels: MetricLabels, value: number): void {
    const key = this.labelKey(labels);
    this.sums.set(key, (this.sums.get(key) || 0) + value);
    this.counts.set(key, (this.counts.get(key) || 0) + 1);

    const buckets = this.bucketValues.get(key) || new Array(this.buckets.length).fill(0);
    for (let i = 0; i < this.buckets.length; i++) {
      if (value <= this.buckets[i]) {
        buckets[i]++;
      }
    }
    this.bucketValues.set(key, buckets);
  }

  snapshot(): HistogramSnapshot {
    return {
      name: this.name,
      help: this.help,
      type: "histogram",
      values: Array.from(this.counts.entries()).map(([key, count]) => ({
        labels: this.parseLabelKey(key),
        buckets: [...this.buckets],
        counts: this.bucketValues.get(key) || new Array(this.buckets.length).fill(0),
        sum: this.sums.get(key) || 0,
        count,
      })),
    };
  }

  private parseLabelKey(key: string): MetricLabels {
    const parts = key.split("|");
    const labels: MetricLabels = {};
    this.labelNames.forEach((name, i) => {
      if (parts[i]) labels[name] = parts[i];
    });
    return labels;
  }
}

// ==================== Registry ====================

export class MetricsRegistry extends EventEmitter {
  private metrics = new Map<string, Counter | Gauge | Histogram>();

  registerCounter(name: string, help: string, labelNames: string[] = []): Counter {
    if (this.metrics.has(name)) {
      return this.metrics.get(name) as Counter;
    }
    const counter = new Counter(name, help, labelNames);
    this.metrics.set(name, counter);
    return counter;
  }

  registerGauge(name: string, help: string, labelNames: string[] = []): Gauge {
    if (this.metrics.has(name)) {
      return this.metrics.get(name) as Gauge;
    }
    const gauge = new Gauge(name, help, labelNames);
    this.metrics.set(name, gauge);
    return gauge;
  }

  registerHistogram(
    name: string,
    help: string,
    buckets: number[] = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    labelNames: string[] = []
  ): Histogram {
    if (this.metrics.has(name)) {
      return this.metrics.get(name) as Histogram;
    }
    const histogram = new Histogram(name, help, buckets, labelNames);
    this.metrics.set(name, histogram);
    return histogram;
  }

  get(name: string): Counter | Gauge | Histogram | undefined {
    return this.metrics.get(name);
  }

  /**
   * 导出为 Prometheus 文本格式
   */
  export(): string {
    const lines: string[] = [];
    for (const metric of this.metrics.values()) {
      const snap = metric.snapshot();

      lines.push(`# HELP ${snap.name} ${snap.help}`);
      lines.push(`# TYPE ${snap.name} ${snap.type}`);

      if (snap.type === "histogram") {
        const hSnap = snap as HistogramSnapshot;
        for (const v of hSnap.values) {
          for (let i = 0; i < v.buckets.length; i++) {
            const le = v.buckets[i];
            const labelStr = this.formatLabels({ ...v.labels, le: le === Infinity ? "+Inf" : String(le) });
            lines.push(`${snap.name}_bucket{${labelStr}} ${v.counts[i]}`);
          }
          const labelStr = this.formatLabels(v.labels);
          lines.push(`${snap.name}_sum{${labelStr}} ${v.sum}`);
          lines.push(`${snap.name}_count{${labelStr}} ${v.count}`);
        }
      } else {
        for (const v of snap.values) {
          const labelStr = this.formatLabels(v.labels);
          const value = v.value;
          lines.push(`${snap.name}{${labelStr}} ${value}`);
        }
      }
    }
    return lines.join("\n");
  }

  private formatLabels(labels: MetricLabels): string {
    const entries = Object.entries(labels);
    if (entries.length === 0) return "";
    return entries
      .map(([k, v]) => `${k}="${this.escapeLabel(v)}"`)
      .join(",");
  }

  private escapeLabel(v: string): string {
    return v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/"/g, '\\"');
  }

  reset(): void {
    for (const m of this.metrics.values()) {
      if (m instanceof Counter) {
        m.reset();
      } else if (m instanceof Gauge) {
        m.reset();
      }
    }
  }
}

// ==================== LLM 专用指标 ====================

export interface LLMMeters {
  requestsTotal: Counter;
  requestDuration: Histogram;
  tokensTotal: Counter;
  costDollars: Gauge;
  errorsTotal: Counter;
  cacheHits: Counter;
  cacheMisses: Counter;
  circuitBreakerOpens: Counter;
  agentTasksTotal: Counter;
  ragQueries: Counter;
}

export function createLLMMeters(registry: MetricsRegistry): LLMMeters {
  return {
    requestsTotal: registry.registerCounter(
      "llm_requests_total",
      "Total LLM requests",
      ["model", "provider", "status"]
    ),
    requestDuration: registry.registerHistogram(
      "llm_request_duration_seconds",
      "LLM request duration in seconds",
      [0.1, 0.5, 1, 2, 5, 10, 30, 60],
      ["model", "provider"]
    ),
    tokensTotal: registry.registerCounter(
      "llm_tokens_total",
      "Total tokens consumed",
      ["model", "type"]
    ),
    costDollars: registry.registerGauge(
      "llm_cost_dollars",
      "LLM cost in dollars (cumulative)",
      ["model"]
    ),
    errorsTotal: registry.registerCounter(
      "llm_errors_total",
      "Total LLM errors",
      ["model", "error_type"]
    ),
    cacheHits: registry.registerCounter(
      "llm_cache_hits_total",
      "Cache hit count",
      ["cache_type"]
    ),
    cacheMisses: registry.registerCounter(
      "llm_cache_misses_total",
      "Cache miss count",
      ["cache_type"]
    ),
    circuitBreakerOpens: registry.registerCounter(
      "circuit_breaker_opens_total",
      "Circuit breaker open events",
      ["service"]
    ),
    agentTasksTotal: registry.registerCounter(
      "agent_tasks_total",
      "Total agent tasks",
      ["agent_type", "status"]
    ),
    ragQueries: registry.registerCounter(
      "rag_queries_total",
      "Total RAG queries",
      ["knowledge_base"]
    ),
  };
}

// ==================== 全局注册中心 ====================

let globalRegistry: MetricsRegistry | null = null;
let globalMeters: LLMMeters | null = null;

export function getGlobalMetrics(): { registry: MetricsRegistry; meters: LLMMeters } {
  if (!globalRegistry) {
    globalRegistry = new MetricsRegistry();
    globalMeters = createLLMMeters(globalRegistry);
  }
  return { registry: globalRegistry, meters: globalMeters! };
}

/**
 * 记录 LLM 请求 (便捷函数)
 */
export function recordLLMRequest(params: {
  model: string;
  provider: string;
  status: "success" | "failed" | "timeout";
  duration: number;
  inputTokens?: number;
  outputTokens?: number;
  cost?: number;
  errorType?: string;
}): void {
  const { meters } = getGlobalMetrics();

  meters.requestsTotal.inc({
    model: params.model,
    provider: params.provider,
    status: params.status,
  });

  meters.requestDuration.observe(
    { model: params.model, provider: params.provider },
    params.duration / 1000
  );

  if (params.inputTokens) {
    meters.tokensTotal.inc(
      { model: params.model, type: "input" },
      params.inputTokens
    );
  }
  if (params.outputTokens) {
    meters.tokensTotal.inc(
      { model: params.model, type: "output" },
      params.outputTokens
    );
  }
  if (params.cost) {
    meters.costDollars.set({ model: params.model }, params.cost);
  }
  if (params.status === "failed" && params.errorType) {
    meters.errorsTotal.inc({
      model: params.model,
      error_type: params.errorType,
    });
  }
}
