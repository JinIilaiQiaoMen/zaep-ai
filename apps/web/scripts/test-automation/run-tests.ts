#!/usr/bin/env ts-node

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs-extra';
import setupTestEnvironment from './setup-test-env';

const projectRoot = path.resolve(__dirname, '../..');
const reportsDir = path.join(projectRoot, 'reports', 'test-execution');

const logger = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
  const timestamp = new Date().toISOString();
  const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : '🧪';
  console.log(`${prefix} [${timestamp}] ${message}`);
};

const executeTestCommand = async (command: string, args: string[], description: string): Promise<boolean> => {
  return new Promise((resolve) => {
    logger(`开始 ${description}...`);
    const child = spawn(command, args, {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: true
    });

    child.on('close', (code) => {
      if (code === 0) {
        logger(`${description} 成功完成`, 'success');
        resolve(true);
      } else {
        logger(`${description} 失败，退出码: ${code}`, 'error');
        resolve(false);
      }
    });
  });
};

const saveTestSummary = async (results: { [key: string]: boolean }) => {
  const summary = {
    timestamp: new Date().toISOString(),
    results,
    allPassed: Object.values(results).every(r => r === true)
  };

  const summaryPath = path.join(reportsDir, `test-summary-${Date.now()}.json`);
  await fs.ensureDir(reportsDir);
  await fs.writeJson(summaryPath, summary, { spaces: 2 });

  logger(`测试摘要已保存到: ${summaryPath}`);
};

const runAllTests = async () => {
  logger('开始完整的测试流程...');

  const results: { [key: string]: boolean } = {};

  try {
    // 1. 先设置测试环境
    await setupTestEnvironment();

    // 2. 运行类型检查
    results.typeCheck = await executeTestCommand('pnpm', ['ts-check'], 'TypeScript 类型检查');

    // 3. 运行 ESLint
    results.eslint = await executeTestCommand('pnpm', ['lint'], 'ESLint 代码检查');

    // 4. 运行单元测试
    results.unitTests = await executeTestCommand('pnpm', ['test', '--run'], '单元测试');

    // 5. 运行 API 测试
    results.apiTests = await executeTestCommand('pnpm', ['test:api'], 'API 集成测试');

    // 6. 运行 E2E 测试 (仅在 CI 或有特殊标志时运行)
    if (process.env.RUN_E2E === 'true' || process.env.CI) {
      results.e2eTests = await executeTestCommand('pnpm', ['test:e2e'], '端到端测试');
    } else {
      logger('跳过 E2E 测试（设置 RUN_E2E=true 可运行）');
      results.e2eTests = true;
    }

    // 7. 生成覆盖率报告
    results.coverage = await executeTestCommand('pnpm', ['test:coverage'], '测试覆盖率生成');

    // 保存测试结果
    await saveTestSummary(results);

    // 最终结果
    const allPassed = Object.values(results).every(r => r === true);
    if (allPassed) {
      logger('所有测试通过！🎉', 'success');
      process.exit(0);
    } else {
      logger('部分测试失败，请检查上述输出', 'error');
      process.exit(1);
    }
  } catch (error) {
    logger(`测试流程失败: ${error}`, 'error');
    process.exit(1);
  }
};

// 导出用于编程式调用
export { runAllTests, executeTestCommand };

// 主函数
if (require.main === module) {
  runAllTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
