import { vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { config } from 'dotenv';
import path from 'path';

// 加载测试环境变量
config({ path: path.resolve(process.cwd(), '.env.test') });

// 全局设置
beforeAll(async () => {
  console.log('🧪 Starting test suite...');
  // 设置测试环境
  process.env.NODE_ENV = 'test';
  
  // Mock console methods to reduce noise
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

beforeEach(async () => {
  // 在每个测试前清理mocks
  vi.clearAllMocks();
});

afterEach(async () => {
  // 在每个测试后重置状态
  vi.restoreAllMocks();
});

afterAll(async () => {
  console.log('✅ Test suite completed!');
});

// 全局测试工具
export const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
