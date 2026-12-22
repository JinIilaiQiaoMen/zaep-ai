#!/usr/bin/env ts-node

import { program } from 'commander';
import setupTestEnvironment from './setup-test-env';
import { runAllTests, executeTestCommand } from './run-tests';

program
  .name('test-automation')
  .description('智元企业AI中台测试自动化工具')
  .version('1.0.0');

// 设置环境命令
program
  .command('setup')
  .description('设置测试环境')
  .action(async () => {
    try {
      await setupTestEnvironment();
    } catch (error) {
      console.error('❌ 设置失败:', error);
      process.exit(1);
    }
  });

// 运行所有测试命令
program
  .command('run-all')
  .description('运行所有测试')
  .action(async () => {
    try {
      await runAllTests();
    } catch (error) {
      console.error('❌ 测试执行失败:', error);
      process.exit(1);
    }
  });

// 仅运行单元测试
program
  .command('unit')
  .description('仅运行单元测试')
  .action(async () => {
    try {
      await executeTestCommand('pnpm', ['test', '--run'], '单元测试');
    } catch (error) {
      console.error('❌ 单元测试失败:', error);
      process.exit(1);
    }
  });

// 仅运行API测试
program
  .command('api')
  .description('仅运行API测试')
  .action(async () => {
    try {
      await executeTestCommand('pnpm', ['test:api'], 'API 测试');
    } catch (error) {
      console.error('❌ API 测试失败:', error);
      process.exit(1);
    }
  });

// 仅运行E2E测试
program
  .command('e2e')
  .description('仅运行E2E测试')
  .action(async () => {
    try {
      await executeTestCommand('pnpm', ['test:e2e'], '端到端测试');
    } catch (error) {
      console.error('❌ E2E 测试失败:', error);
      process.exit(1);
    }
  });

// 解析参数
program.parse(process.argv);
