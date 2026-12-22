/**
 * 安全/缓存/熔断统一集成层
 *
 * 提供一站式调用入口, 串联所有升级模块:
 *   1. 输入安全检查 (PII + 内容风控)
 *   2. 语义缓存查询
 *   3. 熔断保护下的 LLM 调用
 *   4. 输出安全检查
 *   5. 监控指标记录
 *
 * 使用示例:
 *   const result = await protectedChat({
 *     userMessage: "查询客户数据",
 *     userId: "user_123",
 *     requestId: "req_456",
 *     callLLM: async (msg) => callOpenAI(msg)
 *   });
 */

import { getGlobalSemanticCache, SemanticCache } from "./cache/semantic-cache";
import {
  getGlobalCircuitManager,
  ServiceCircuitManager,
  CircuitBreaker,
} from "./resilience/circuit-breaker";
import { recordLLMRequest, getGlobalMetrics } from "./monitoring/metrics";
import { getGlobalPIIDetector, PIIDetector } from "./security/pii-detector";
import {
  getGlobalSafetyGuard,
  ContentSafetyGuard,
} from "./security/content-safety";

export interface ProtectedChatRequest {
  userMessage: string;
  userId?: string;
  requestId?: string;
  model?: string;
  provider?: string;
  callLLM: (message: string) => Promise<{
    content: string;
    inputTokens?: number;
    outputTokens?: number;
  }>;
  enableCache?: boolean;
  enablePIIProtection?: boolean;
  enableSafetyCheck?: boolean;
  enableCircuitBreaker?: boolean;
}

export interface ProtectedChatResult {
  content: string;
  cached: boolean;
  similarity?: number;
  inputPII: { detected: boolean; masked: boolean };
  outputSafety: { safe: boolean; riskLevel: string };
  duration: number;
  cost: number;
  source: "cache" | "primary" | "fallback";
}

export class ProtectedChat {
  private cache: SemanticCache;
  private circuitManager: ServiceCircuitManager;
  private piiDetector: PIIDetector;
  private safetyGuard: ContentSafetyGuard;
  private model: string;
  private provider: string;

  constructor(
    options: {
      model?: string;
      provider?: string;
      cache?: SemanticCache;
      circuitManager?: ServiceCircuitManager;
      piiDetector?: PIIDetector;
      safetyGuard?: ContentSafetyGuard;
    } = {}
  ) {
    this.cache = options.cache || getGlobalSemanticCache();
    this.circuitManager = options.circuitManager || getGlobalCircuitManager();
    this.piiDetector = options.piiDetector || getGlobalPIIDetector();
    this.safetyGuard = options.safetyGuard || getGlobalSafetyGuard();
    this.model = options.model || process.env.DEFAULT_MODEL || "gpt-4";
    this.provider = options.provider || "openai";
  }

  /**
   * 主入口
   */
  async chat(req: ProtectedChatRequest): Promise<ProtectedChatResult> {
    const startTime = Date.now();
    const requestId = req.requestId || `req_${Date.now()}`;
    const { meters } = getGlobalMetrics();

    // ==================== Step 1: 输入安全检查 ====================
    let processedMessage = req.userMessage;
    let inputPII = { detected: false, masked: false };

    if (req.enableSafetyCheck !== false) {
      const inputCheck = await this.safetyGuard.checkInput(req.userMessage);
      this.safetyGuard.logDetection(req.userMessage, inputCheck, {
        userId: req.userId,
        requestId,
        type: "input",
      });

      if (inputCheck.shouldBlock) {
        throw new Error(
          `Input blocked: ${inputCheck.reason ?? "内容安全检查未通过"}. Risk level: ${inputCheck.riskLevel}`
        );
      }
    }

    if (req.enablePIIProtection !== false) {
      const piiDetections = this.piiDetector.detect(req.userMessage);
      if (piiDetections.length > 0) {
        inputPII.detected = true;
        inputPII.masked = true;
        processedMessage = this.piiDetector.mask(req.userMessage);
        this.piiDetector.logDetections(piiDetections, {
          userId: req.userId,
          requestId,
          action: "INPUT_MASKED",
        });
      }
    }

    // ==================== Step 2: 语义缓存查询 ====================
    if (req.enableCache !== false) {
      const cached = await this.cache.lookup(processedMessage);
      meters.cacheHits.inc({ cache_type: "semantic" });

      if (cached.hit) {
        const duration = Date.now() - startTime;
        recordLLMRequest({
          model: this.model,
          provider: this.provider,
          status: "success",
          duration,
        });

        return {
          content: cached.answer!,
          cached: true,
          similarity: cached.similarity,
          inputPII,
          outputSafety: { safe: true, riskLevel: "low" },
          duration,
          cost: 0,
          source: "cache",
        };
      }
    }

    meters.cacheMisses.inc({ cache_type: "semantic" });

    // ==================== Step 3: 熔断保护下的 LLM 调用 ====================
    let response;
    let source: "primary" | "fallback" = "primary";

    if (req.enableCircuitBreaker !== false) {
      const breaker = this.circuitManager.getBreaker(this.provider, {
        failureThreshold: 5,
        windowSize: 60_000,
        recoveryTimeout: 30_000,
        probeRequests: 3,
        minRequestsInWindow: 10,
        failureRateThreshold: 0.5,
      });

      breaker.on("stateChange", (event: { from: string; to: string; stats: any }) => {
        if (event.to === "OPEN") {
          meters.circuitBreakerOpens.inc({ service: this.provider });
          console.warn(
            `[CircuitBreaker] ${this.provider}: ${event.from} -> ${event.to}`
          );
        }
      });

      try {
        response = await breaker.execute(() => req.callLLM(processedMessage));
      } catch (e) {
        // 降级: 用备用模型 (示例: deepseek)
        try {
          const fallbackBreaker = this.circuitManager.getBreaker("deepseek");
          response = await fallbackBreaker.execute(() => req.callLLM(processedMessage));
          source = "fallback";
        } catch (fallbackError: any) {
          throw new Error(`All LLM services failed: ${fallbackError.message}`);
        }
      }
    } else {
      response = await req.callLLM(processedMessage);
    }

    // ==================== Step 4: 输出安全检查 ====================
    let outputContent = response.content;
    let outputSafety = { safe: true, riskLevel: "low" };

    if (req.enableSafetyCheck !== false) {
      const outputCheck = await this.safetyGuard.checkOutput(outputContent);
      this.safetyGuard.logDetection(outputContent, outputCheck, {
        userId: req.userId,
        requestId,
        type: "output",
      });

      if (outputCheck.shouldBlock) {
        outputContent = "输出内容包含敏感信息, 已被拦截";
        outputSafety = { safe: false, riskLevel: outputCheck.riskLevel };
      } else if (!outputCheck.safe) {
        // 未达拦截阈值但存在风险：对输出做 PII 脱敏
        const piiInOutput = this.piiDetector.detect(outputContent);
        if (piiInOutput.length > 0) {
          outputContent = this.piiDetector.mask(outputContent);
        }
      }
    }

    // ==================== Step 5: 缓存结果 ====================
    if (req.enableCache !== false) {
      await this.cache.store(processedMessage, outputContent, {
        modelUsed: this.model,
        metadata: { userId: req.userId, requestId },
      });
    }

    // ==================== Step 6: 记录指标 ====================
    const duration = Date.now() - startTime;
    const cost = (response.inputTokens || 0) * 0.00003 +
                 (response.outputTokens || 0) * 0.00006;

    recordLLMRequest({
      model: this.model,
      provider: this.provider,
      status: "success",
      duration,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      cost,
    });

    return {
      content: outputContent,
      cached: false,
      inputPII,
      outputSafety,
      duration,
      cost,
      source,
    };
  }
}

// ==================== 全局单例 ====================

let globalProtectedChat: ProtectedChat | null = null;

export function getGlobalProtectedChat(): ProtectedChat {
  if (!globalProtectedChat) {
    globalProtectedChat = new ProtectedChat();
  }
  return globalProtectedChat;
}
