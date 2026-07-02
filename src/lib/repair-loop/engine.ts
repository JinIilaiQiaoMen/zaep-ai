/**
 * 修复闭环引擎 - 核心实现
 * 6层闭环：检测 → 诊断 → 策略 → 执行 → 验证 → 学习
 */

import {
  ErrorType,
  ErrorSeverity,
  RepairStrategyType,
  StrategyStatus,
  LoopLayerStatus,
  LoopLayer,
  type ErrorInfo,
  type DiagnosisResult,
  type RepairStrategy,
  type VerificationResult,
  type VerificationCheck,
  type ExperienceRecord,
  type RepairLoopState,
  type LoopLogEntry,
} from './types';

// 生成唯一ID
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// 策略优先级映射
const STRATEGY_PRIORITY: Record<RepairStrategyType, number> = {
  [RepairStrategyType.RETRY]: 1,
  [RepairStrategyType.FIX_PARAMS]: 2,
  [RepairStrategyType.SWITCH_TOOL]: 3,
  [RepairStrategyType.SUPPLEMENT_INFO]: 4,
  [RepairStrategyType.REPLAN]: 5,
  [RepairStrategyType.DOWNGRADE]: 6,
  [RepairStrategyType.HUMAN_INTERVENTION]: 7,
};

// 策略名称映射
const STRATEGY_NAMES: Record<RepairStrategyType, string> = {
  [RepairStrategyType.RETRY]: '自动重试',
  [RepairStrategyType.FIX_PARAMS]: '修正参数',
  [RepairStrategyType.SWITCH_TOOL]: '切换工具',
  [RepairStrategyType.SUPPLEMENT_INFO]: '补充信息',
  [RepairStrategyType.REPLAN]: '重新规划',
  [RepairStrategyType.DOWNGRADE]: '降级处理',
  [RepairStrategyType.HUMAN_INTERVENTION]: '人工介入',
};

// 策略描述映射
const STRATEGY_DESCRIPTIONS: Record<RepairStrategyType, string> = {
  [RepairStrategyType.RETRY]: '使用指数退避策略重新执行失败的操作',
  [RepairStrategyType.FIX_PARAMS]: '分析错误原因，自动修正参数后重试',
  [RepairStrategyType.SWITCH_TOOL]: '从工具注册表中查找并切换到替代工具',
  [RepairStrategyType.SUPPLEMENT_INFO]: '主动补充缺失的信息后重试',
  [RepairStrategyType.REPLAN]: '重新拆解任务，换一条路径执行',
  [RepairStrategyType.DOWNGRADE]: '降低预期，提供部分可行的方案',
  [RepairStrategyType.HUMAN_INTERVENTION]: '暂停任务，请求人工处理',
};

export class RepairLoopEngine {
  private state: RepairLoopState;
  private experienceBase: ExperienceRecord[] = [];
  private maxAttempts: number;
  private onStateChange?: (state: RepairLoopState) => void;
  private onLog?: (log: LoopLogEntry) => void;
  
  // 可注入的执行函数
  private executors: Partial<Record<RepairStrategyType, (error: ErrorInfo, context?: any) => Promise<any>>>;
  private verifier?: (result: any, error: ErrorInfo) => Promise<VerificationResult>;
  private taskExecutor?: () => Promise<any>;

  constructor(options?: {
    maxAttempts?: number;
    onStateChange?: (state: RepairLoopState) => void;
    onLog?: (log: LoopLogEntry) => void;
  }) {
    this.maxAttempts = options?.maxAttempts || 5;
    this.onStateChange = options?.onStateChange;
    this.onLog = options?.onLog;
    this.executors = {};
    
    this.state = this.getInitialState();
  }

  private getInitialState(): RepairLoopState {
    return {
      overallStatus: 'idle',
      layers: {
        [LoopLayer.DETECTION]: LoopLayerStatus.NOT_STARTED,
        [LoopLayer.DIAGNOSIS]: LoopLayerStatus.NOT_STARTED,
        [LoopLayer.STRATEGY]: LoopLayerStatus.NOT_STARTED,
        [LoopLayer.EXECUTION]: LoopLayerStatus.NOT_STARTED,
        [LoopLayer.VERIFICATION]: LoopLayerStatus.NOT_STARTED,
        [LoopLayer.LEARNING]: LoopLayerStatus.NOT_STARTED,
      },
      strategies: [],
      currentStrategyIndex: -1,
      logs: [],
      totalAttempts: 0,
    };
  }

  // 获取当前状态
  getState(): RepairLoopState {
    return { ...this.state };
  }

  // 设置任务执行函数（用于验证时重新执行）
  setTaskExecutor(executor: () => Promise<any>) {
    this.taskExecutor = executor;
  }

  // 注册策略执行器
  registerStrategyExecutor(
    strategyType: RepairStrategyType,
    executor: (error: ErrorInfo, context?: any) => Promise<any>
  ) {
    this.executors[strategyType] = executor;
  }

  // 注册验证器
  registerVerifier(verifier: (result: any, error: ErrorInfo) => Promise<VerificationResult>) {
    this.verifier = verifier;
  }

  // 添加日志
  private addLog(layer: LoopLayer, level: LoopLogEntry['level'], message: string, details?: any) {
    const log: LoopLogEntry = {
      timestamp: Date.now(),
      layer,
      level,
      message,
      details,
    };
    this.state.logs.push(log);
    this.onLog?.(log);
    this.notifyStateChange();
  }

  // 更新层状态
  private setLayerStatus(layer: LoopLayer, status: LoopLayerStatus) {
    this.state.layers[layer] = status;
    this.notifyStateChange();
  }

  // 通知状态变化
  private notifyStateChange() {
    this.onStateChange?.({ ...this.state });
  }

  // ========== 第①层：错误检测 ==========
  async detectError(error: Error | string, source: string = 'unknown'): Promise<ErrorInfo> {
    this.state.overallStatus = 'running';
    this.state.startedAt = Date.now();
    this.setLayerStatus(LoopLayer.DETECTION, LoopLayerStatus.RUNNING);
    
    this.addLog(LoopLayer.DETECTION, 'info', `检测到来自 [${source}] 的错误`);

    const errorInfo: ErrorInfo = {
      id: generateId(),
      type: this.classifyError(error),
      severity: this.assessSeverity(error),
      message: error instanceof Error ? error.message : error,
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: Date.now(),
      source,
      context: {},
    };

    this.state.currentError = errorInfo;
    this.setLayerStatus(LoopLayer.DETECTION, LoopLayerStatus.COMPLETED);
    this.addLog(LoopLayer.DETECTION, 'warn', `错误类型: ${errorInfo.type}, 严重程度: ${errorInfo.severity}`);

    return errorInfo;
  }

  // 错误分类
  private classifyError(error: Error | string): ErrorType {
    const message = error instanceof Error ? error.message : error;
    const lowerMessage = message.toLowerCase();

    // 网络/超时类
    if (lowerMessage.includes('timeout') || lowerMessage.includes('超时') || 
        lowerMessage.includes('network') || lowerMessage.includes('网络') ||
        lowerMessage.includes('rate limit') || lowerMessage.includes('限流')) {
      return ErrorType.TEMPORARY_FAILURE;
    }

    // 参数错误类
    if (lowerMessage.includes('parameter') || lowerMessage.includes('参数') ||
        lowerMessage.includes('invalid') || lowerMessage.includes('无效') ||
        lowerMessage.includes('bad request') || lowerMessage.includes('400')) {
      return ErrorType.PARAMETER_ERROR;
    }

    // 工具不可用类
    if (lowerMessage.includes('not found') || lowerMessage.includes('不存在') ||
        lowerMessage.includes('unavailable') || lowerMessage.includes('不可用') ||
        lowerMessage.includes('404') || lowerMessage.includes('503')) {
      return ErrorType.TOOL_UNAVAILABLE;
    }

    // 格式错误类
    if (lowerMessage.includes('format') || lowerMessage.includes('格式') ||
        lowerMessage.includes('json') || lowerMessage.includes('parse') ||
        lowerMessage.includes('解析')) {
      return ErrorType.OUTPUT_FORMAT_ERROR;
    }

    // 系统错误类
    if (lowerMessage.includes('500') || lowerMessage.includes('internal') ||
        lowerMessage.includes('server error') || lowerMessage.includes('系统错误')) {
      return ErrorType.SYSTEM_ERROR;
    }

    // 上下文溢出
    if (lowerMessage.includes('context length') || lowerMessage.includes('token') ||
        lowerMessage.includes('上下文') || lowerMessage.includes('溢出')) {
      return ErrorType.CONTEXT_OVERFLOW;
    }

    return ErrorType.UNKNOWN;
  }

  // 严重程度评估
  private assessSeverity(error: Error | string): ErrorSeverity {
    const message = error instanceof Error ? error.message : error;
    
    if (message.includes('500') || message.includes('fatal') || message.includes('致命')) {
      return ErrorSeverity.CRITICAL;
    }
    if (message.includes('404') || message.includes('not found') || message.includes('不存在')) {
      return ErrorSeverity.HIGH;
    }
    if (message.includes('timeout') || message.includes('超时') || message.includes('限流')) {
      return ErrorSeverity.MEDIUM;
    }
    return ErrorSeverity.LOW;
  }

  // ========== 第②层：错误诊断 ==========
  async diagnose(errorInfo: ErrorInfo): Promise<DiagnosisResult> {
    this.setLayerStatus(LoopLayer.DIAGNOSIS, LoopLayerStatus.RUNNING);
    this.addLog(LoopLayer.DIAGNOSIS, 'info', '正在诊断错误原因...');

    // 基于规则的诊断（实际项目中可以用LLM增强）
    const diagnosis = this.ruleBasedDiagnosis(errorInfo);

    this.state.diagnosis = diagnosis;
    this.setLayerStatus(LoopLayer.DIAGNOSIS, LoopLayerStatus.COMPLETED);
    this.addLog(LoopLayer.DIAGNOSIS, 'info', `诊断完成: ${diagnosis.rootCause}`, {
      confidence: diagnosis.confidence,
      suggestedStrategies: diagnosis.suggestedStrategies,
    });

    return diagnosis;
  }

  // 基于规则的诊断
  private ruleBasedDiagnosis(error: ErrorInfo): DiagnosisResult {
    const strategies: RepairStrategyType[] = [];

    switch (error.type) {
      case ErrorType.TEMPORARY_FAILURE:
        strategies.push(RepairStrategyType.RETRY);
        strategies.push(RepairStrategyType.SWITCH_TOOL);
        break;
      case ErrorType.PARAMETER_ERROR:
        strategies.push(RepairStrategyType.FIX_PARAMS);
        strategies.push(RepairStrategyType.RETRY);
        break;
      case ErrorType.TOOL_UNAVAILABLE:
        strategies.push(RepairStrategyType.SWITCH_TOOL);
        strategies.push(RepairStrategyType.REPLAN);
        break;
      case ErrorType.OUTPUT_FORMAT_ERROR:
        strategies.push(RepairStrategyType.FIX_PARAMS);
        strategies.push(RepairStrategyType.RETRY);
        break;
      case ErrorType.INSUFFICIENT_INFO:
        strategies.push(RepairStrategyType.SUPPLEMENT_INFO);
        strategies.push(RepairStrategyType.REPLAN);
        break;
      case ErrorType.MISUNDERSTANDING:
        strategies.push(RepairStrategyType.REPLAN);
        strategies.push(RepairStrategyType.SUPPLEMENT_INFO);
        break;
      case ErrorType.CONTEXT_OVERFLOW:
        strategies.push(RepairStrategyType.REPLAN);
        strategies.push(RepairStrategyType.DOWNGRADE);
        break;
      case ErrorType.CAPABILITY_LIMIT:
        strategies.push(RepairStrategyType.DOWNGRADE);
        strategies.push(RepairStrategyType.HUMAN_INTERVENTION);
        break;
      case ErrorType.SYSTEM_ERROR:
        strategies.push(RepairStrategyType.RETRY);
        strategies.push(RepairStrategyType.HUMAN_INTERVENTION);
        break;
      default:
        strategies.push(RepairStrategyType.RETRY);
        strategies.push(RepairStrategyType.REPLAN);
        strategies.push(RepairStrategyType.HUMAN_INTERVENTION);
    }

    return {
      errorType: error.type,
      severity: error.severity,
      rootCause: this.getRootCauseDescription(error.type),
      confidence: 0.8,
      suggestedStrategies: strategies,
    };
  }

  private getRootCauseDescription(type: ErrorType): string {
    const descriptions: Record<ErrorType, string> = {
      [ErrorType.TEMPORARY_FAILURE]: '临时网络或服务故障，通常重试可解决',
      [ErrorType.PARAMETER_ERROR]: '调用参数有误，需要修正参数',
      [ErrorType.TOOL_UNAVAILABLE]: '请求的工具不可用，需要切换替代方案',
      [ErrorType.OUTPUT_FORMAT_ERROR]: '输出格式不符合预期，需要重新生成',
      [ErrorType.INSUFFICIENT_INFO]: '缺少必要信息，无法完成任务',
      [ErrorType.MISUNDERSTANDING]: '对任务理解有偏差，需要重新规划',
      [ErrorType.CONTEXT_OVERFLOW]: '上下文长度超出限制，需要精简',
      [ErrorType.CAPABILITY_LIMIT]: '超出当前能力范围',
      [ErrorType.SYSTEM_ERROR]: '系统内部错误',
      [ErrorType.INFINITE_LOOP]: '检测到逻辑死循环',
      [ErrorType.QUALITY_LOW]: '输出结果质量不达标',
      [ErrorType.UNKNOWN]: '未知错误类型',
    };
    return descriptions[type] || '未知错误';
  }

  // ========== 第③层：修复策略生成 ==========
  async generateStrategies(diagnosis: DiagnosisResult): Promise<RepairStrategy[]> {
    this.setLayerStatus(LoopLayer.STRATEGY, LoopLayerStatus.RUNNING);
    this.addLog(LoopLayer.STRATEGY, 'info', '正在生成修复策略...');

    // 结合经验库优化策略顺序
    const optimizedStrategies = this.optimizeWithExperience(diagnosis);

    const strategies: RepairStrategy[] = optimizedStrategies.map((type, index) => ({
      type,
      name: STRATEGY_NAMES[type],
      description: STRATEGY_DESCRIPTIONS[type],
      priority: index + 1,
      status: StrategyStatus.PENDING,
    }));

    this.state.strategies = strategies;
    this.state.currentStrategyIndex = -1;
    this.setLayerStatus(LoopLayer.STRATEGY, LoopLayerStatus.COMPLETED);
    this.addLog(LoopLayer.STRATEGY, 'success', `生成 ${strategies.length} 个修复策略，按优先级排序`);

    return strategies;
  }

  // 用经验库优化策略顺序
  private optimizeWithExperience(diagnosis: DiagnosisResult): RepairStrategyType[] {
    const strategies = [...diagnosis.suggestedStrategies];
    
    // 查询经验库，根据历史成功率排序
    const successRates: Record<string, number> = {};
    
    for (const strategy of strategies) {
      const records = this.experienceBase.filter(
        e => e.errorType === diagnosis.errorType && e.strategyUsed === strategy
      );
      if (records.length > 0) {
        successRates[strategy] = records.filter(r => r.success).length / records.length;
      }
    }

    // 如果有历史数据，按成功率排序
    if (Object.keys(successRates).length > 0) {
      strategies.sort((a, b) => {
        const rateA = successRates[a] ?? 0.5;
        const rateB = successRates[b] ?? 0.5;
        return rateB - rateA;
      });
    }

    return strategies;
  }

  // ========== 第④层：修复执行 ==========
  async executeRepair(): Promise<boolean> {
    this.setLayerStatus(LoopLayer.EXECUTION, LoopLayerStatus.RUNNING);
    
    const error = this.state.currentError;
    if (!error) {
      throw new Error('没有错误信息，无法执行修复');
    }

    while (this.state.currentStrategyIndex < this.state.strategies.length - 1) {
      this.state.currentStrategyIndex++;
      const strategy = this.state.strategies[this.state.currentStrategyIndex];
      
      if (this.state.totalAttempts >= this.maxAttempts) {
        this.addLog(LoopLayer.EXECUTION, 'warn', `已达到最大尝试次数 (${this.maxAttempts})，停止修复`);
        break;
      }

      strategy.status = StrategyStatus.RUNNING;
      strategy.startedAt = Date.now();
      this.state.totalAttempts++;
      
      this.addLog(LoopLayer.EXECUTION, 'info', `尝试策略 ${strategy.priority}: ${strategy.name}`);

      try {
        const executor = this.executors[strategy.type];
        
        if (executor) {
          const result = await executor(error, this.state.diagnosis?.context);
          strategy.result = result;
          strategy.status = StrategyStatus.SUCCESS;
          strategy.completedAt = Date.now();
          
          this.addLog(LoopLayer.EXECUTION, 'success', `策略 ${strategy.name} 执行成功`);
          this.notifyStateChange();
          
          // 执行成功，进入验证阶段
          return true;
        } else {
          // 没有注册执行器，使用默认的模拟执行
          await this.defaultStrategyExecution(strategy, error);
          strategy.status = StrategyStatus.SUCCESS;
          strategy.completedAt = Date.now();
          
          this.addLog(LoopLayer.EXECUTION, 'success', `策略 ${strategy.name} 执行完成（默认模式）`);
          this.notifyStateChange();
          
          return true;
        }
      } catch (err: any) {
        strategy.status = StrategyStatus.FAILED;
        strategy.error = err.message;
        strategy.completedAt = Date.now();
        
        this.addLog(LoopLayer.EXECUTION, 'error', `策略 ${strategy.name} 执行失败: ${err.message}`);
        this.notifyStateChange();
        
        // 继续尝试下一个策略
        continue;
      }
    }

    this.setLayerStatus(LoopLayer.EXECUTION, LoopLayerStatus.FAILED);
    return false;
  }

  // 默认策略执行（模拟）
  private async defaultStrategyExecution(strategy: RepairStrategy, error: ErrorInfo): Promise<any> {
    // 模拟执行延迟
    await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));

    // 简单模拟：大部分策略都能"成功"
    if (strategy.type === RepairStrategyType.HUMAN_INTERVENTION) {
      throw new Error('需要人工介入');
    }

    return {
      strategy: strategy.type,
      success: true,
      message: `已应用 ${strategy.name} 策略`,
    };
  }

  // ========== 第⑤层：结果验证 ==========
  async verify(): Promise<VerificationResult> {
    this.setLayerStatus(LoopLayer.VERIFICATION, LoopLayerStatus.RUNNING);
    this.addLog(LoopLayer.VERIFICATION, 'info', '正在验证修复结果...');

    const error = this.state.currentError;
    const currentStrategy = this.state.strategies[this.state.currentStrategyIndex];
    
    if (!error || !currentStrategy) {
      throw new Error('缺少错误信息或策略信息');
    }

    let result: VerificationResult;

    if (this.verifier && this.taskExecutor) {
      // 使用自定义验证器
      try {
        const taskResult = await this.taskExecutor();
        result = await this.verifier(taskResult, error);
      } catch (err: any) {
        result = {
          passed: false,
          score: 0,
          checks: [{ name: '任务执行', passed: false, score: 0, details: err.message }],
          details: '验证过程中出现错误',
        };
      }
    } else {
      // 默认验证逻辑
      result = this.defaultVerification(currentStrategy);
    }

    this.state.verification = result;
    this.setLayerStatus(LoopLayer.VERIFICATION, result.passed ? LoopLayerStatus.COMPLETED : LoopLayerStatus.FAILED);
    
    if (result.passed) {
      this.state.overallStatus = 'success';
      this.state.completedAt = Date.now();
      this.addLog(LoopLayer.VERIFICATION, 'success', `验证通过，得分: ${result.score}/100`);
    } else {
      this.addLog(LoopLayer.VERIFICATION, 'error', `验证未通过，得分: ${result.score}/100`);
    }

    return result;
  }

  // 默认验证逻辑
  private defaultVerification(strategy: RepairStrategy): VerificationResult {
    const checks: VerificationCheck[] = [
      { name: '策略执行成功', passed: strategy.status === StrategyStatus.SUCCESS, score: strategy.status === StrategyStatus.SUCCESS ? 40 : 0 },
      { name: '无新错误产生', passed: !strategy.error, score: !strategy.error ? 30 : 0 },
      { name: '执行耗时合理', passed: strategy.completedAt && strategy.startedAt ? 
        (strategy.completedAt - strategy.startedAt) < 30000 : false, score: 30 },
    ];

    const totalScore = checks.reduce((sum, c) => sum + c.score, 0);

    return {
      passed: totalScore >= 60,
      score: totalScore,
      checks,
      details: totalScore >= 60 ? '修复验证通过' : '修复验证未通过，需要尝试其他策略',
    };
  }

  // ========== 第⑥层：经验学习 ==========
  async learn(): Promise<ExperienceRecord> {
    this.setLayerStatus(LoopLayer.LEARNING, LoopLayerStatus.RUNNING);
    this.addLog(LoopLayer.LEARNING, 'info', '正在沉淀修复经验...');

    const error = this.state.currentError;
    const strategy = this.state.strategies[this.state.currentStrategyIndex];
    const verification = this.state.verification;

    if (!error || !strategy) {
      throw new Error('缺少错误或策略信息');
    }

    const experience: ExperienceRecord = {
      id: generateId(),
      errorType: error.type,
      errorMessage: error.message,
      strategyUsed: strategy.type,
      success: verification?.passed ?? strategy.status === StrategyStatus.SUCCESS,
      repairTime: (this.state.completedAt || Date.now()) - (this.state.startedAt || Date.now()),
      attempts: this.state.totalAttempts,
      timestamp: Date.now(),
      context: {
        severity: error.severity,
        source: error.source,
      },
    };

    this.experienceBase.push(experience);
    this.state.experience = experience;
    
    this.setLayerStatus(LoopLayer.LEARNING, LoopLayerStatus.COMPLETED);
    this.addLog(LoopLayer.LEARNING, 'success', `经验已沉淀到经验库，当前共 ${this.experienceBase.length} 条记录`);

    return experience;
  }

  // ========== 完整闭环执行 ==========
  async runFullLoop(error: Error | string, source?: string): Promise<RepairLoopState> {
    try {
      // ① 错误检测
      const errorInfo = await this.detectError(error, source);

      // ② 错误诊断
      const diagnosis = await this.diagnose(errorInfo);

      // ③ 生成策略
      await this.generateStrategies(diagnosis);

      // ④ 执行修复（可能多个策略循环尝试）
      let repairSuccess = false;
      let verificationResult: VerificationResult | undefined;

      while (!repairSuccess && this.state.currentStrategyIndex < this.state.strategies.length - 1) {
        repairSuccess = await this.executeRepair();
        
        if (repairSuccess) {
          // ⑤ 验证结果
          verificationResult = await this.verify();
          
          if (!verificationResult.passed) {
            // 验证没通过，继续尝试下一个策略
            repairSuccess = false;
            this.addLog(LoopLayer.VERIFICATION, 'warn', '验证未通过，尝试下一个策略');
          }
        }
      }

      // ⑥ 经验学习（不管成功失败都学习）
      await this.learn();

      if (!repairSuccess) {
        this.state.overallStatus = 'failed';
        this.state.completedAt = Date.now();
      }

    } catch (err: any) {
      this.state.overallStatus = 'failed';
      this.state.completedAt = Date.now();
      this.addLog(LoopLayer.DETECTION, 'error', `闭环执行异常: ${err.message}`);
    }

    return this.state;
  }

  // 重置引擎状态
  reset() {
    this.state = this.getInitialState();
    this.notifyStateChange();
  }

  // 获取经验库统计
  getExperienceStats() {
    const total = this.experienceBase.length;
    const successCount = this.experienceBase.filter(e => e.success).length;
    const successRate = total > 0 ? (successCount / total * 100).toFixed(1) : '0';
    
    const byErrorType: Record<string, { total: number; success: number; successRate: string }> = {};
    
    for (const record of this.experienceBase) {
      if (!byErrorType[record.errorType]) {
        byErrorType[record.errorType] = { total: 0, success: 0, successRate: '0' };
      }
      byErrorType[record.errorType].total++;
      if (record.success) {
        byErrorType[record.errorType].success++;
      }
    }

    for (const key of Object.keys(byErrorType)) {
      const stat = byErrorType[key];
      stat.successRate = stat.total > 0 ? ((stat.success / stat.total) * 100).toFixed(1) : '0';
    }

    return {
      total,
      successCount,
      successRate: `${successRate}%`,
      byErrorType,
    };
  }
}
