/**
 * 修复闭环引擎 - 使用示例
 * 
 * 演示如何在你的 Agent 系统中集成修复闭环
 */

import { RepairLoopEngine } from './engine';
import { ErrorType, RepairStrategyType } from './types';

// ========== 示例1：基础使用 ==========
async function basicUsageExample() {
  console.log('=== 示例1：基础使用 ===\n');

  // 1. 创建修复闭环引擎
  const engine = new RepairLoopEngine({
    maxAttempts: 5, // 最多尝试5次
    onStateChange: (state) => {
      console.log(`[状态变化] 整体状态: ${state.overallStatus}`);
    },
    onLog: (log) => {
      console.log(`[${log.layer}] ${log.level}: ${log.message}`);
    },
  });

  // 2. 模拟一个错误，运行完整闭环
  const result = await engine.runFullLoop(
    'Request timeout after 30000ms', // 错误信息
    'search_tool' // 错误来源
  );

  console.log('\n=== 最终结果 ===');
  console.log('状态:', result.overallStatus);
  console.log('尝试次数:', result.totalAttempts);
  console.log('策略数量:', result.strategies.length);
  
  if (result.verification) {
    console.log('验证得分:', result.verification.score + '/100');
  }
}

// ========== 示例2：注册自定义策略执行器 ==========
async function customExecutorExample() {
  console.log('\n\n=== 示例2：自定义策略执行器 ===\n');

  const engine = new RepairLoopEngine();

  // 注册"重试"策略的自定义执行器
  engine.registerStrategyExecutor(
    RepairStrategyType.RETRY,
    async (error, context) => {
      console.log('  → 执行自定义重试逻辑...');
      
      // 模拟指数退避重试
      const delays = [1000, 2000, 4000];
      for (let i = 0; i < 3; i++) {
        try {
          console.log(`  → 第 ${i + 1} 次重试，等待 ${delays[i]}ms...`);
          await new Promise(resolve => setTimeout(resolve, delays[i]));
          
          // 模拟：第3次重试成功
          if (i === 2) {
            return { success: true, attempt: i + 1 };
          }
          throw new Error('Retry failed');
        } catch (err) {
          if (i === 2) throw err;
        }
      }
    }
  );

  // 注册自定义验证器
  engine.registerVerifier(async (result, error) => {
    return {
      passed: result?.success ?? false,
      score: result?.success ? 90 : 30,
      checks: [
        { name: '重试成功', passed: result?.success ?? false, score: result?.success ? 50 : 0 },
        { name: '结果有效', passed: !!result, score: result ? 40 : 0 },
      ],
    };
  });

  // 运行测试
  await engine.runFullLoop('API timeout error', 'my_tool');
}

// ========== 示例3：与 Agent 集成 ==========
async function agentIntegrationExample() {
  console.log('\n\n=== 示例3：与 Agent 集成 ===\n');

  // 模拟 Agent 执行任务的函数
  async function executeAgentTask(task: string): Promise<string> {
    console.log(`Agent 正在执行任务: ${task}`);
    
    // 模拟：有概率出错
    if (Math.random() < 0.3) {
      throw new Error('Tool call failed: network timeout');
    }
    
    return `任务完成: ${task}`;
  }

  // 创建带修复闭环的 Agent 执行器
  async function executeWithRepairLoop(task: string) {
    const engine = new RepairLoopEngine();
    
    // 设置任务执行器（用于验证时重新执行）
    engine.setTaskExecutor(() => executeAgentTask(task));

    try {
      // 先尝试执行
      return await executeAgentTask(task);
    } catch (error: any) {
      console.log('检测到错误，启动修复闭环...');
      
      // 出错了，启动修复闭环
      const result = await engine.runFullLoop(error, 'agent_task');
      
      if (result.overallStatus === 'success') {
        console.log('修复成功，任务继续执行');
        return await executeAgentTask(task);
      } else {
        console.log('修复失败，任务无法完成');
        throw error;
      }
    }
  }

  // 测试
  try {
    const result = await executeWithRepairLoop('搜索最新新闻');
    console.log('最终结果:', result);
  } catch (error) {
    console.log('任务失败:', error);
  }
}

// ========== 示例4：经验库统计 ==========
async function experienceStatsExample() {
  console.log('\n\n=== 示例4：经验库统计 ===\n');

  const engine = new RepairLoopEngine();

  // 模拟运行多次，积累经验
  const errors = [
    { msg: 'Request timeout', type: ErrorType.TEMPORARY_FAILURE },
    { msg: 'Invalid parameter', type: ErrorType.PARAMETER_ERROR },
    { msg: 'Tool not found', type: ErrorType.TOOL_UNAVAILABLE },
    { msg: 'Request timeout', type: ErrorType.TEMPORARY_FAILURE },
    { msg: 'Invalid parameter', type: ErrorType.PARAMETER_ERROR },
  ];

  for (const error of errors) {
    await engine.runFullLoop(error.msg, 'test');
  }

  // 获取统计
  const stats = engine.getExperienceStats();
  console.log('经验库统计:');
  console.log('  总记录数:', stats.total);
  console.log('  成功数:', stats.successCount);
  console.log('  成功率:', stats.successRate);
  console.log('\n按错误类型统计:');
  for (const [type, data] of Object.entries(stats.byErrorType)) {
    console.log(`  ${type}: ${data.success}/${data.total} (${data.successRate})`);
  }
}

// 运行所有示例
async function runAllExamples() {
  await basicUsageExample();
  await customExecutorExample();
  await agentIntegrationExample();
  await experienceStatsExample();
  
  console.log('\n\n✅ 所有示例运行完成！');
}

// 如果直接运行此文件，则执行示例
if (require.main === module) {
  runAllExamples().catch(console.error);
}

export {
  basicUsageExample,
  customExecutorExample,
  agentIntegrationExample,
  experienceStatsExample,
};
