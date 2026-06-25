#!/usr/bin/env ts-node

import { program } from 'commander';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs-extra';

const projectRoot = path.resolve(__dirname, '../..');
const logsDir = path.join(projectRoot, 'logs');

const logger = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
  const timestamp = new Date().toISOString();
  const prefix = type === 'error' ? '❌' : type === 'success' ? '🚀' : '📋';
  console.log(`${prefix} [${timestamp}] ${message}`);
};

const executeScript = async (scriptName: string, args: string[] = []): Promise<boolean> => {
  return new Promise((resolve) => {
    const scriptPath = path.join(__dirname, `${scriptName}.ts`);
    logger(`执行脚本: ${scriptName}`);
    
    const child = spawn('npx', ['ts-node', scriptPath, ...args], {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: true
    });

    child.on('close', (code) => {
      resolve(code === 0);
    });
  });
};

const fullAutomation = async (options: any) => {
  logger('🧪 开始完整的测试自动化流程');
  logger('='.repeat(60));

  const results: { [key: string]: boolean } = {};

  try {
    // 1. 设置测试环境
    logger('📦 步骤 1/5: 设置测试环境');
    results.setup = await executeScript('setup-test-env');
    if (!results.setup && !options.continueOnError) {
      throw new Error('测试环境设置失败');
    }

    // 2. 运行所有测试
    logger('🧪 步骤 2/5: 运行测试');
    results.tests = await executeScript('run-tests');
    if (!results.tests && !options.continueOnError) {
      throw new Error('测试执行失败');
    }

    // 3. 运行性能测试（如果启用）
    if (options.performance || options.all) {
      logger('⚡ 步骤 3/5: 运行性能测试');
      results.performance = await executeScript('run-k6', ['--scenario=smoke']);
    }

    // 4. 运行安全扫描（如果启用）
    if (options.security || options.all) {
      logger('🔒 步骤 4/5: 运行安全扫描');
      results.security = await executeScript('security-scan');
    }

    // 5. 生成总结报告
    logger('📊 步骤 5/5: 生成总结报告');
    
    const summary = {
      timestamp: new Date().toISOString(),
      results,
      overallSuccess: Object.values(results).every(r => r === true)
    };

    const summaryPath = path.join(logsDir, `automation-summary-${Date.now()}.json`);
    await fs.ensureDir(logsDir);
    await fs.writeJson(summaryPath, summary, { spaces: 2 });
    logger(`总结报告已保存到: ${summaryPath}`);

    // 最终总结
    logger('='.repeat(60));
    if (summary.overallSuccess) {
      logger('✅ 完整自动化流程成功完成！', 'success');
    } else {
      const failedSteps = Object.entries(results).filter(([, passed]) => !passed).map(([name]) => name);
      logger(`⚠️ 部分步骤失败: ${failedSteps.join(', ')}`, 'error');
    }

    return summary.overallSuccess ? 0 : 1;
  } catch (error) {
    logger(`自动化流程失败: ${error}`, 'error');
    return 1;
  }
};

program
  .name('full-automation')
  .description('完整的测试自动化流程')
  .version('1.0.0');

program
  .option('--all', '运行所有内容（测试 + 性能 + 安全）')
  .option('--performance', '包含性能测试')
  .option('--security', '包含安全扫描')
  .option('--continue-on-error', '错误时继续执行')
  .action(async (options) => {
    const exitCode = await fullAutomation(options);
    process.exit(exitCode);
  });

program
  .command('test')
  .description('仅运行测试')
  .action(async () => {
    const success = await executeScript('run-tests');
    process.exit(success ? 0 : 1);
  });

program
  .command('performance')
  .description('仅运行性能测试')
  .option('--scenario <name>', '测试场景', 'smoke')
  .action(async (options) => {
    const success = await executeScript('run-k6', [`--scenario=${options.scenario}`]);
    process.exit(success ? 0 : 1);
  });

program
  .command('security')
  .description('仅运行安全扫描')
  .action(async () => {
    const success = await executeScript('security-scan');
    process.exit(success ? 0 : 1);
  });

program.parse(process.argv);
