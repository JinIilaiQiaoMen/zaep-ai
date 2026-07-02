/**
 * 修复闭环 - 测试场景库
 */

import { ErrorType, ErrorSeverity, RepairStrategyType, type TestScenario } from './types';

export const TEST_SCENARIOS: TestScenario[] = [
  // ========== 基础场景 ==========
  {
    id: 'api-timeout',
    name: 'API超时重试',
    category: '基础场景',
    description: '模拟API调用超时，测试自动重试策略能否成功修复',
    errorType: ErrorType.TEMPORARY_FAILURE,
    severity: ErrorSeverity.MEDIUM,
    errorMessage: 'Request timeout after 30000ms',
    expectedStrategy: RepairStrategyType.RETRY,
    expectedSuccess: true,
    difficulty: 'easy',
  },
  {
    id: 'rate-limit',
    name: 'API限流重试',
    category: '基础场景',
    description: '模拟API限流，测试退避重试策略',
    errorType: ErrorType.TEMPORARY_FAILURE,
    severity: ErrorSeverity.LOW,
    errorMessage: 'Rate limit exceeded, please try again later',
    expectedStrategy: RepairStrategyType.RETRY,
    expectedSuccess: true,
    difficulty: 'easy',
  },
  {
    id: 'param-error',
    name: '参数格式错误',
    category: '基础场景',
    description: '模拟参数格式错误，测试参数修正策略',
    errorType: ErrorType.PARAMETER_ERROR,
    severity: ErrorSeverity.MEDIUM,
    errorMessage: 'Invalid parameter: userId must be a string',
    expectedStrategy: RepairStrategyType.FIX_PARAMS,
    expectedSuccess: true,
    difficulty: 'easy',
  },
  {
    id: 'tool-404',
    name: '工具不存在',
    category: '基础场景',
    description: '模拟工具不存在，测试切换替代工具策略',
    errorType: ErrorType.TOOL_UNAVAILABLE,
    severity: ErrorSeverity.HIGH,
    errorMessage: 'Tool "search_v1" not found',
    expectedStrategy: RepairStrategyType.SWITCH_TOOL,
    expectedSuccess: true,
    difficulty: 'medium',
  },

  // ========== 中级场景 ==========
  {
    id: 'format-error',
    name: '输出格式错误',
    category: '中级场景',
    description: '模拟LLM输出格式不符合JSON要求，测试格式修正策略',
    errorType: ErrorType.OUTPUT_FORMAT_ERROR,
    severity: ErrorSeverity.MEDIUM,
    errorMessage: 'Failed to parse JSON response: Unexpected token at position 0',
    expectedStrategy: RepairStrategyType.FIX_PARAMS,
    expectedSuccess: true,
    difficulty: 'medium',
  },
  {
    id: 'insufficient-info',
    name: '信息不足',
    category: '中级场景',
    description: '模拟缺少必要信息，测试信息补充策略',
    errorType: ErrorType.INSUFFICIENT_INFO,
    severity: ErrorSeverity.MEDIUM,
    errorMessage: 'Missing required information: user email',
    expectedStrategy: RepairStrategyType.SUPPLEMENT_INFO,
    expectedSuccess: true,
    difficulty: 'medium',
  },
  {
    id: 'context-overflow',
    name: '上下文溢出',
    category: '中级场景',
    description: '模拟Token超出限制，测试上下文压缩策略',
    errorType: ErrorType.CONTEXT_OVERFLOW,
    severity: ErrorSeverity.HIGH,
    errorMessage: 'Context length exceeded maximum allowed tokens',
    expectedStrategy: RepairStrategyType.REPLAN,
    expectedSuccess: true,
    difficulty: 'medium',
  },
  {
    id: 'infinite-loop',
    name: '逻辑死循环',
    category: '中级场景',
    description: '模拟Agent陷入死循环，测试重新规划策略',
    errorType: ErrorType.INFINITE_LOOP,
    severity: ErrorSeverity.HIGH,
    errorMessage: 'Detected infinite loop: same tool called 5 times in a row',
    expectedStrategy: RepairStrategyType.REPLAN,
    expectedSuccess: true,
    difficulty: 'medium',
  },

  // ========== 高级场景 ==========
  {
    id: 'multi-error',
    name: '多错误级联',
    category: '高级场景',
    description: '模拟多个错误连续出现，测试策略切换能力',
    errorType: ErrorType.SYSTEM_ERROR,
    severity: ErrorSeverity.HIGH,
    errorMessage: 'Multiple errors occurred during execution',
    expectedStrategy: RepairStrategyType.REPLAN,
    expectedSuccess: true,
    difficulty: 'hard',
  },
  {
    id: 'quality-low',
    name: '结果质量低',
    category: '高级场景',
    description: '模拟输出结果质量不达标，测试迭代优化策略',
    errorType: ErrorType.QUALITY_LOW,
    severity: ErrorSeverity.MEDIUM,
    errorMessage: 'Output quality score below threshold',
    expectedStrategy: RepairStrategyType.REPLAN,
    expectedSuccess: true,
    difficulty: 'hard',
  },
  {
    id: 'capability-limit',
    name: '能力边界',
    category: '高级场景',
    description: '模拟超出Agent能力范围，测试降级和人工介入策略',
    errorType: ErrorType.CAPABILITY_LIMIT,
    severity: ErrorSeverity.CRITICAL,
    errorMessage: 'Task exceeds current capability limits',
    expectedStrategy: RepairStrategyType.HUMAN_INTERVENTION,
    expectedSuccess: false,
    difficulty: 'hard',
  },
  {
    id: 'system-error',
    name: '系统错误',
    category: '高级场景',
    description: '模拟500系统错误，测试重试和人工介入策略',
    errorType: ErrorType.SYSTEM_ERROR,
    severity: ErrorSeverity.CRITICAL,
    errorMessage: 'Internal server error (500)',
    expectedStrategy: RepairStrategyType.RETRY,
    expectedSuccess: false,
    difficulty: 'hard',
  },

  // ========== 边界场景 ==========
  {
    id: 'unknown-error',
    name: '未知错误',
    category: '边界场景',
    description: '模拟完全未知的错误类型，测试兜底策略',
    errorType: ErrorType.UNKNOWN,
    severity: ErrorSeverity.HIGH,
    errorMessage: 'An unknown error occurred',
    expectedStrategy: RepairStrategyType.RETRY,
    expectedSuccess: true,
    difficulty: 'medium',
  },
  {
    id: 'all-strategies-fail',
    name: '所有策略失败',
    category: '边界场景',
    description: '模拟所有修复策略都失败的极端情况',
    errorType: ErrorType.SYSTEM_ERROR,
    severity: ErrorSeverity.CRITICAL,
    errorMessage: 'Fatal error: all strategies failed',
    expectedStrategy: RepairStrategyType.HUMAN_INTERVENTION,
    expectedSuccess: false,
    difficulty: 'hard',
  },
];

// 按分类分组
export function getScenariosByCategory(): Record<string, TestScenario[]> {
  const categories: Record<string, TestScenario[]> = {};
  
  for (const scenario of TEST_SCENARIOS) {
    if (!categories[scenario.category]) {
      categories[scenario.category] = [];
    }
    categories[scenario.category].push(scenario);
  }
  
  return categories;
}

// 根据ID获取场景
export function getScenarioById(id: string): TestScenario | undefined {
  return TEST_SCENARIOS.find(s => s.id === id);
}
