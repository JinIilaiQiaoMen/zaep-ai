import nextTs from 'eslint-config-next/typescript';
import nextVitals from 'eslint-config-next/core-web-vitals';
import { defineConfig, globalIgnores } from 'eslint/config';

/**
 * ESLint 基线
 *
 * 背景：项目从早期版本累积了大量 `any`、未使用变量与旧式 React 写法，
 * 一次性全部修复既不现实也会引入回归风险。因此把「历史存量」规则降为
 * warning，让 CI 门禁只拦截新增的、会真正影响正确性的问题：
 *   - 语法/解析错误
 *   - React Hooks 调用顺序（rules-of-hooks）
 *   - 其他未显式降级的 error 级规则
 *
 * 存量清理目标：逐步把 warning 数降下来后可再收紧为 error。
 */
const LEGACY_WARN_RULES = {
  // 类型债：历史大量 any，先保留可见性但不阻断
  '@typescript-eslint/no-explicit-any': 'warn',
  '@typescript-eslint/no-unused-vars': [
    'warn',
    {
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
      ignoreRestSiblings: true,
    },
  ],
  // CommonJS 脚本与可选依赖的动态 require
  '@typescript-eslint/no-require-imports': 'warn',
  '@typescript-eslint/no-unused-expressions': 'warn',
  '@typescript-eslint/ban-ts-comment': 'warn',
  // React / JSX 历史写法
  'react/no-unescaped-entities': 'warn',
  'react-hooks/exhaustive-deps': 'warn',
  'react-hooks/set-state-in-effect': 'warn',
  'react-hooks/immutability': 'warn',
  'react-hooks/purity': 'warn',
  'react-hooks/refs': 'warn',
  'react-hooks/static-components': 'warn',
  'react-hooks/preserve-manual-memoization': 'warn',
  'import/no-anonymous-default-export': 'warn',
  'prefer-const': 'warn',
  '@next/next/no-img-element': 'warn',
  'jsx-a11y/alt-text': 'warn',
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    // 构建产物、覆盖率与测试报告
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    // 数据库迁移（生成 SQL）与运维脚本（Node/CJS 工具，不参与 Next 构建）
    'drizzle/**',
    'scripts/**',
    // k6 性能脚本使用 k6 全局函数，不适用应用 lint 规则
    'tests/performance/**',
  ]),
  {
    linterOptions: {
      // 未使用的 eslint-disable 只提示，不阻断门禁
      reportUnusedDisableDirectives: 'warn',
    },
    rules: {
      ...LEGACY_WARN_RULES,
      // Hooks 调用顺序是正确性问题，必须保持 error
      'react-hooks/rules-of-hooks': 'error',
    },
  },
]);

export default eslintConfig;
