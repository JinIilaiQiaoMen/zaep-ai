import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: [
      'tests/unit/**/*.{test,spec}.{js,ts,tsx}',
      'tests/integration/**/*.{test,spec}.{js,ts,tsx}',
      'tests/functional/**/*.test.{js,ts,tsx}',
      'src/**/*.{test,spec}.{js,ts,tsx}'
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      // Playwright 域的 spec 不属于 vitest（误收集会导致 collection error）
      'tests/e2e/**',
      'tests/functional/**/*.spec.{js,ts,tsx}'
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: [
        'src/**/*.{js,ts,tsx}',
        '!src/**/*.{test,spec}.{js,ts,tsx}'
      ],
      exclude: [
        'node_modules/',
        'dist/',
        '.next/',
        'src/**/*.d.ts',
        'src/middleware.ts'
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 75,
        statements: 80
      }
    },
    mockReset: true,
    clearMocks: true,
    restoreMocks: true,
    // 使用 forks 而非 threads：better-sqlite3 是原生模块，在 worker_threads 下
    // 多文件并发会偶发原生崩溃（0xC0000005），改用子进程池后稳定。
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: false
      }
    },
    testTimeout: 30000,
    hookTimeout: 60000
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
});
