#!/usr/bin/env ts-node

import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs-extra';

const projectRoot = path.resolve(__dirname, '../..');
const logDir = path.join(projectRoot, 'logs');

const logger = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
  const timestamp = new Date().toISOString();
  const prefix = type === 'error' ? '❌' : type === 'success' ? '✅' : '🔧';
  console.log(`${prefix} [${timestamp}] ${message}`);
};

const executeCommand = (command: string, args: string[] = []): Promise<void> => {
  return new Promise((resolve, reject) => {
    logger(`执行命令: ${command} ${args.join(' ')}`);
    const child = spawn(command, args, {
      cwd: projectRoot,
      stdio: 'inherit',
      shell: true
    });

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`命令执行失败，退出码: ${code}`));
      }
    });

    child.on('error', (err) => {
      reject(err);
    });
  });
};

const setupTestEnvironment = async () => {
  logger('开始设置测试环境...');

  try {
    // 1. 确保日志目录存在
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
      logger('日志目录创建成功');
    }

    // 2. 检查.env.test文件
    const envTestPath = path.join(projectRoot, '.env.test');
    if (!fs.existsSync(envTestPath)) {
      logger('创建 .env.test 文件...', 'error');
      throw new Error('.env.test 文件不存在');
    }
    logger('.env.test 文件已就绪');

    // 3. 清理旧的测试数据库
    const testDbPath = path.join(projectRoot, 'test-db.sqlite');
    if (fs.existsSync(testDbPath)) {
      fs.removeSync(testDbPath);
      logger('清理旧的测试数据库');
    }

    // 4. 清理旧的覆盖率报告
    const coverageDir = path.join(projectRoot, 'coverage');
    if (fs.existsSync(coverageDir)) {
      fs.removeSync(coverageDir);
      logger('清理旧的覆盖率报告');
    }

    // 5. 检查并安装依赖
    const nodeModulesDir = path.join(projectRoot, 'node_modules');
    if (!fs.existsSync(nodeModulesDir)) {
      logger('安装项目依赖...');
      await executeCommand('pnpm', ['install']);
      logger('依赖安装完成');
    }

    // 6. 安装 Playwright 浏览器
    logger('安装 Playwright 浏览器...');
    await executeCommand('pnpm', ['exec', 'playwright', 'install']);

    logger('测试环境设置完成！', 'success');
  } catch (error) {
    logger(`设置失败: ${error}`, 'error');
    throw error;
  }
};

// 主函数
if (require.main === module) {
  setupTestEnvironment().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export default setupTestEnvironment;
