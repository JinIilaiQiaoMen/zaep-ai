#!/usr/bin/env ts-node

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs-extra';

const projectRoot = path.resolve(__dirname, '../..');
const k6TestsDir = path.join(projectRoot, 'tests', 'performance', 'k6');
const k6ReportsDir = path.join(projectRoot, 'reports', 'performance');

const logger = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
  const timestamp = new Date().toISOString();
  const prefix = type === 'error' ? '❌' : type === 'success' ? '⚡' : '📊';
  console.log(`${prefix} [${timestamp}] ${message}`);
};

const SCENARIOS = {
  smoke: {
    description: '冒烟测试 - 轻量级',
    scenario: 'smoke',
    duration: '1m'
  },
  load: {
    description: '负载测试 - 正常负载',
    scenario: 'load',
    duration: '10m'
  },
  stress: {
    description: '压力测试 - 高负载',
    scenario: 'stress',
    duration: '15m'
  },
  soak: {
    description: '稳定性测试 - 长时间运行',
    scenario: 'soak',
    duration: '4h'
  }
};

const checkK6Installation = async (): Promise<boolean> => {
  return new Promise((resolve) => {
    const child = spawn('k6', ['version'], {
      stdio: 'pipe',
      shell: true
    });

    child.on('close', (code) => {
      if (code === 0) {
        logger('k6 已安装');
        resolve(true);
      } else {
        logger('k6 未安装，请先安装 k6: https://k6.io/docs/getting-started/installation/', 'error');
        resolve(false);
      }
    });
  });
};

const runK6Test = async (testFile: string, scenario: string = 'smoke'): Promise<boolean> => {
  return new Promise((resolve) => {
    const testName = path.basename(testFile, '.js');
    const reportPath = path.join(k6ReportsDir, `${testName}-${scenario}-${Date.now()}.json`);
    const htmlReportPath = path.join(k6ReportsDir, `${testName}-${scenario}-${Date.now()}.html`);

    logger(`运行 ${SCENARIOS[scenario as keyof typeof SCENARIOS]?.description || scenario} 测试: ${testFile}`);

    const args = [
      'run',
      '--out', `json=${reportPath}`,
      '--out', `html=${htmlReportPath}`,
      '--env', `SCENARIO=${scenario}`,
      '--env', `BASE_URL=${process.env.BASE_URL || 'http://localhost:5002'}`,
      testFile
    ];

    const child = spawn('k6', args, {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: true
    });

    child.on('close', (code) => {
      if (code === 0) {
        logger(`性能测试成功完成! 报告已保存到: ${reportPath}`, 'success');
        resolve(true);
      } else {
        logger(`性能测试失败，退出码: ${code}`, 'error');
        resolve(false);
      }
    });
  });
};

const getAllK6Tests = (): string[] => {
  if (!fs.existsSync(k6TestsDir)) return [];
  return fs.readdirSync(k6TestsDir)
    .filter(file => file.endsWith('.js'))
    .map(file => path.join(k6TestsDir, file));
};

const main = async () => {
  const args = process.argv.slice(2);
  const scenarioArg = args.find(arg => arg.startsWith('--scenario='));
  const scenario = scenarioArg ? scenarioArg.split('=')[1] : 'smoke';
  const testFileArg = args.find(arg => !arg.startsWith('--'));

  logger('开始 K6 性能测试自动化...');

  try {
    // 1. 检查 k6 安装
    const k6Installed = await checkK6Installation();
    if (!k6Installed) {
      process.exit(1);
    }

    // 2. 确保报告目录存在
    await fs.ensureDir(k6ReportsDir);

    // 3. 确定要运行的测试
    let testsToRun: string[] = [];
    if (testFileArg) {
      const testPath = path.isAbsolute(testFileArg) 
        ? testFileArg 
        : path.join(k6TestsDir, testFileArg);
      
      if (fs.existsSync(testPath) && testPath.endsWith('.js')) {
        testsToRun = [testPath];
      } else {
        logger(`测试文件不存在: ${testFileArg}`, 'error');
        process.exit(1);
      }
    } else {
      testsToRun = getAllK6Tests();
      if (testsToRun.length === 0) {
        logger('未找到任何 k6 测试文件', 'error');
        process.exit(1);
      }
    }

    logger(`找到 ${testsToRun.length} 个性能测试文件`);

    // 4. 运行所有测试
    let allPassed = true;
    for (const testFile of testsToRun) {
      const passed = await runK6Test(testFile, scenario);
      if (!passed) {
        allPassed = false;
      }
    }

    // 5. 完成
    if (allPassed) {
      logger('所有性能测试完成！', 'success');
      process.exit(0);
    } else {
      logger('部分性能测试失败', 'error');
      process.exit(1);
    }
  } catch (error) {
    logger(`K6 性能测试执行失败: ${error}`, 'error');
    process.exit(1);
  }
};

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { runK6Test, getAllK6Tests, checkK6Installation };
