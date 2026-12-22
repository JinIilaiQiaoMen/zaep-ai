// 安全扫描配置文件
module.exports = {
  // 检查类型
  checks: {
    dependencyVulnerabilities: true,    // 依赖漏洞检查
    secretScanning: true,               // 敏感信息扫描
    codeQuality: true,                  // 代码质量检查
    authentication: true,              // 认证安全检查
    authorization: true,               // 授权检查
    injection: true,                   // 注入漏洞检查
    xss: true,                         // XSS 检查
    csrf: true,                        // CSRF 检查
    insecureHeaders: true,             // 不安全的响应头检查
  },

  // 依赖漏洞检查配置
  dependencyCheck: {
    severityThreshold: 'high',         // 报告的最低严重级别: low, medium, high, critical
    failOnSeverity: 'critical',        // 导致失败的严重级别
    exclude: [
      // 可以排除特定的包
    ],
    excludeAdvisories: [
      // 可以排除特定的公告ID
    ]
  },

  // 敏感信息扫描配置
  secretScanning: {
    patterns: [
      { name: 'API Key', regex: /sk_[a-zA-Z0-9]{32}/g },
      { name: 'JWT Token', regex: /eyJ[a-zA-Z0-9_-]*\.eyJ[a-zA-Z0-9_-]*\.[a-zA-Z0-9_-]*/g },
      { name: 'GitHub Token', regex: /ghp_[a-zA-Z0-9]{36}/g },
      { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/g },
      { name: 'Password', regex: /password\s*[:=]\s*['"][^'"]{8,}['"]/gi },
      { name: 'Database URI', regex: /(mongodb|postgresql|mysql|redis):\/\/[^"'<>]{10,}/gi }
    ],
    excludePaths: [
      '**/*.md',
      '**/*.test.*',
      '**/*.spec.*',
      '**/node_modules/**',
      '**/.git/**'
    ],
    reportAll: false
  },

  // 代码质量配置
  codeQuality: {
    maxComplexity: 10,
    maxFileLength: 500,
    maxFunctionLength: 50,
    rules: {
      'no-console': 'warn',
      'no-debugger': 'error',
      'no-unused-vars': 'warn'
    }
  },

  // API 安全测试配置
  apiSecurity: {
    endpointsToTest: [
      '/api/agents',
      '/api/chat',
      '/api/conversations',
      '/api/knowledge',
      '/api/tasks',
      '/api/users',
      '/api/admin'
    ],
    testAuthentication: true,
    testAuthorization: true,
    testRateLimiting: true,
    testInputValidation: true
  },

  // 报告配置
  reporting: {
    format: ['json', 'html'],
    outputDir: 'reports/security',
    failOnIssues: true,
    failOnSeverity: 'high'
  }
};
