/**
 * 增强型自检引擎
 * 多维度代码质量与安全检查 + 自动修复
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export interface CheckResult {
  category: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  file?: string;
  line?: number;
  message: string;
  rule?: string;
  autoFixable?: boolean;
  fixed?: boolean;
}

export interface FixResult {
  file: string;
  line?: number;
  issue: string;
  status: 'fixed' | 'failed' | 'skipped';
  description?: string;
}

export interface FullReport {
  timestamp: string;
  projectPath: string;
  duration: number;
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    info: number;
    autoFixed: number;
  };
  results: CheckResult[];
  fixResults: FixResult[];
}

export interface CheckOptions {
  autoFix?: boolean;
  fixLevel?: 'safe' | 'all';
}

/**
 * 执行完整自检
 */
export async function runFullCheck(projectPath: string, options: CheckOptions = {}): Promise<FullReport> {
  const startTime = Date.now();
  const results: CheckResult[] = [];
  const fixResults: FixResult[] = [];
  
// // console.log('[SelfCheck] 开始全面检查...');

  // 1. ESLint 检查（可选自动修复）
// // console.log('[SelfCheck] 运行 ESLint...');
  const eslintResults = await runEslint(projectPath, options.autoFix);
  results.push(...eslintResults.results);
  fixResults.push(...eslintResults.fixResults);

  // 2. TypeScript 类型检查
// // console.log('[SelfCheck] 运行 TypeScript 检查...');
  const tsResults = await runTypeScriptCheck(projectPath);
  results.push(...tsResults);

  // 3. 安全漏洞扫描
// // console.log('[SelfCheck] 扫描安全漏洞...');
  const securityResults = scanSecurityVulnerabilities(projectPath);
  results.push(...securityResults);

  // 4. 代码逻辑检查（可自动修复）
// // console.log('[SelfCheck] 检查代码逻辑...');
  const logicResults = await scanLogicIssues(projectPath, options.autoFix);
  results.push(...logicResults.results);
  fixResults.push(...logicResults.fixResults);

  // 5. 依赖项检查
// // console.log('[SelfCheck] 检查依赖项...');
  const depResults = checkDependencies(projectPath);
  results.push(...depResults);

  const duration = Date.now() - startTime;
  
  // 统计结果
  const summary = {
    total: results.length,
    critical: results.filter(r => r.severity === 'critical').length,
    high: results.filter(r => r.severity === 'high').length,
    medium: results.filter(r => r.severity === 'medium').length,
    low: results.filter(r => r.severity === 'low').length,
    info: results.filter(r => r.severity === 'info').length,
    autoFixed: fixResults.filter(f => f.status === 'fixed').length
  };

// // console.log(`[SelfCheck] 检查完成，发现 ${results.length} 个问题，自动修复 ${summary.autoFixed} 个`);

  return {
    timestamp: new Date().toISOString(),
    projectPath,
    duration,
    summary,
    results,
    fixResults
  };
}

/**
 * 运行 ESLint 检查（带自动修复）
 */
async function runEslint(projectPath: string, autoFix?: boolean): Promise<{
  results: CheckResult[];
  fixResults: FixResult[];
}> {
  const results: CheckResult[] = [];
  const fixResults: FixResult[] = [];
  
  try {
    // 先尝试自动修复（如果启用）
    if (autoFix) {
// // console.log('[SelfCheck] 执行 ESLint 自动修复...');
      try {
        execSync('npx eslint src --fix --format json', {
          cwd: projectPath,
          encoding: 'utf-8',
          timeout: 180000,
          maxBuffer: 50 * 1024 * 1024,
          windowsHide: true
        });
        fixResults.push({
          file: 'src/',
          issue: 'ESLint 风格问题',
          status: 'fixed',
          description: 'ESLint 自动修复了代码风格问题'
        });
      } catch (error: any) {
        // eslint --fix 可能返回非零退出码，但修复可能已执行
        if (error.stdout) {
          try {
            const fixedOutput = JSON.parse(error.stdout.toString());
            const fixedCount = fixedOutput.filter((f: any) => f.output).length;
            if (fixedCount > 0) {
              fixResults.push({
                file: 'src/',
                issue: 'ESLint 自动修复',
                status: 'fixed',
                description: `修复了 ${fixedCount} 个文件的 ESLint 错误`
              });
            }
          } catch {
            // 解析失败，忽略
          }
        }
      }
    }

    // 然后运行检查获取剩余问题
    let output: string;
    try {
      output = execSync('npx eslint src --format json --max-warnings 0', {
        cwd: projectPath,
        encoding: 'utf-8',
        timeout: 120000,
        maxBuffer: 50 * 1024 * 1024,
        windowsHide: true
      });
    } catch (error: any) {
      output = error.stdout?.toString() || '';
    }

    if (output) {
      try {
        const eslintResults = JSON.parse(output);
        for (const fileResult of eslintResults) {
          for (const msg of fileResult.messages) {
            results.push({
              category: 'ESLint',
              severity: mapEslintSeverity(msg.severity),
              file: fileResult.filePath,
              line: msg.line,
              message: msg.message,
              rule: msg.ruleId || undefined,
              autoFixable: msg.fix !== undefined
            });
          }
        }
      } catch {
        // 解析失败，忽略
      }
    }
  } catch (error: any) {
    if (error.message?.includes('ENOENT') || error.message?.includes('not found')) {
      results.push({
        category: 'ESLint',
        severity: 'info',
        message: 'ESLint 未安装或不在 PATH 中'
      });
    }
  }
  
  return { results, fixResults };
}

/**
 * 运行 TypeScript 类型检查
 */
async function runTypeScriptCheck(projectPath: string): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  
  try {
    execSync('npx tsc --noEmit --pretty false', {
      cwd: projectPath,
      encoding: 'utf-8',
      timeout: 180000,
      maxBuffer: 50 * 1024 * 1024,
      windowsHide: true
    });
  } catch (error: any) {
    const stderr = error.stderr?.toString() || error.message || '';
    
    const errorLines = stderr.split('\n').filter((line: string) => 
      line.includes('.ts') || line.includes('.tsx') || line.includes('error TS')
    );
    
    for (const line of errorLines) {
      const match = line.match(/^(.+?)\((\d+),(\d+)\):\s*(.+)$/);
      if (match) {
        const [, filePath, lineNum, , message] = match;
        results.push({
          category: 'TypeScript',
          severity: 'high',
          file: filePath,
          line: parseInt(lineNum, 10),
          message: message.replace(/^error\s+/i, ''),
          rule: message.match(/TS(\d+)/)?.[0]
        });
      }
    }
    
    if (results.length === 0 && stderr) {
      results.push({
        category: 'TypeScript',
        severity: 'high',
        message: `TypeScript 编译错误: ${stderr.substring(0, 200)}...`
      });
    }
  }
  
  return results;
}

/**
 * 安全漏洞扫描
 */
function scanSecurityVulnerabilities(projectPath: string): CheckResult[] {
  const results: CheckResult[] = [];
  
  const securityPatterns = [
    {
      pattern: /dangerouslySetInnerHTML\s*=\s*\{\s*\{/g,
      message: '潜在的 XSS 风险: dangerouslySetInnerHTML 与插值结合',
      severity: 'high' as const,
      rule: 'react/no-danger'
    },
    {
      pattern: /eval\s*\(/g,
      message: '危险: 使用 eval() 可能导致代码注入',
      severity: 'critical' as const,
      rule: 'no-eval'
    },
    {
      pattern: /new\s+Function\s*\(/g,
      message: '危险: 使用 new Function() 可能导致代码注入',
      severity: 'critical' as const,
      rule: 'security/no-new-function'
    },
    {
      pattern: /password\s*[=:]\s*['"][^'"]+['"]/gi,
      message: '敏感信息: 硬编码密码',
      severity: 'critical' as const,
      rule: 'security/hardcoded-credentials'
    },
    {
      pattern: /api[_-]?key\s*[=:]\s*['"][^'"]+['"]/gi,
      message: '敏感信息: 硬编码 API Key',
      severity: 'critical' as const,
      rule: 'security/hardcoded-credentials'
    },
    {
      pattern: /secret\s*[=:]\s*['"][^'"]+['"]/gi,
      message: '敏感信息: 硬编码密钥',
      severity: 'critical' as const,
      rule: 'security/hardcoded-credentials'
    },
    {
      pattern: /token\s*[=:]\s*['"][^'"]+['"]/gi,
      message: '敏感信息: 硬编码 Token',
      severity: 'high' as const,
      rule: 'security/hardcoded-credentials'
    },
    {
      pattern: /console\.(log|debug|info)\s*\(\s*(?!['"`]\s*(?: START| END| ----|====))/g,
      message: '代码规范: 生产代码中不应有 console.log 调试输出',
      severity: 'medium' as const,
      rule: 'no-console',
      autoFixable: true
    }
  ];

  scanCodeFiles(projectPath, (filePath, content) => {
    for (const { pattern, message, severity, rule, autoFixable } of securityPatterns) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(content)) !== null) {
        const lineNum = content.substring(0, match.index).split('\n').length;
        results.push({
          category: '安全',
          severity,
          file: filePath,
          line: lineNum,
          message,
          rule,
          autoFixable
        });
      }
    }
  });

  return results;
}

/**
 * 代码逻辑检查（带自动修复）
 */
async function scanLogicIssues(projectPath: string, autoFix?: boolean): Promise<{
  results: CheckResult[];
  fixResults: FixResult[];
}> {
  const results: CheckResult[] = [];
  const fixResults: FixResult[] = [];

  const filesToFix: Map<string, { content: string; changes: { pattern: RegExp; replacement: string; desc: string }[] }> = new Map();

  scanCodeFiles(projectPath, (filePath, content) => {
    let newContent = content;

    // 1. 检测并修复空 catch 块
    const emptyCatchPattern = /catch\s*\([^)]*\)\s*\{\s*\}/g;
    let match: RegExpExecArray | null;
    while ((match = emptyCatchPattern.exec(content)) !== null) {
      const lineNum = content.substring(0, match.index).split('\n').length;
      results.push({
        category: '代码逻辑',
        severity: 'high',
        file: filePath,
        line: lineNum,
        message: 'catch 块为空，错误被静默忽略',
        rule: 'no-empty-catch',
        autoFixable: true
      });

      if (autoFix) {
        newContent = newContent.replace(match[0], 'catch (error) {\n  console.error(error);\n}');
        fixResults.push({
          file: filePath,
          line: lineNum,
          issue: '空 catch 块',
          status: 'fixed',
          description: '添加了 console.error(error) 记录错误'
        });
      }
    }

    // 2. 检测未使用的导入
    const importPattern = /^import\s+(?:{([^}]+)}|(\w+))\s+from\s+['"]([^'"]+)['"]/gm;
    while ((match = importPattern.exec(content)) !== null) {
      const [fullMatch, namedImports, defaultImport, source] = match;
      
      // 跳过 node_modules 和 @ 开头的导入
      if (source.startsWith('@/') || source.startsWith('@')) continue;
      
      const lineNum = content.substring(0, match.index).split('\n').length;
      
      if (namedImports) {
        const imports = namedImports.split(',').map((i: string) => i.trim().split(' as ')[0].trim());
        const matchIndex = match?.index ?? 0;
        const unused = imports.filter((name: string) => {
          const usagePattern = new RegExp(`\\b${name}\\b`);
          return !usagePattern.test(content.substring(matchIndex + fullMatch.length));
        });
        
        if (unused.length > 0) {
          results.push({
            category: '代码逻辑',
            severity: 'low',
            file: filePath,
            line: lineNum,
            message: `未使用的导入: ${unused.join(', ')}`,
            rule: 'no-unused-vars',
            autoFixable: true
          });

          if (autoFix && unused.length === imports.length) {
            // 所有命名导入都未使用，删除整行
            const lines = newContent.split('\n');
            const lineIndex = lineNum - 1;
            if (lines[lineIndex]?.includes(fullMatch)) {
              lines.splice(lineIndex, 1);
              newContent = lines.join('\n');
              fixResults.push({
                file: filePath,
                line: lineNum,
                issue: `未使用的导入: ${unused.join(', ')}`,
                status: 'fixed',
                description: '删除了未使用的导入语句'
              });
            }
          }
        }
      } else if (defaultImport) {
        const usagePattern = new RegExp(`\\b${defaultImport}\\b`);
        if (!usagePattern.test(content.substring(match.index + fullMatch.length))) {
          results.push({
            category: '代码逻辑',
            severity: 'low',
            file: filePath,
            line: lineNum,
            message: `未使用的导入: ${defaultImport}`,
            rule: 'no-unused-vars',
            autoFixable: true
          });

          if (autoFix) {
            const lines = newContent.split('\n');
            const lineIndex = lineNum - 1;
            if (lines[lineIndex]?.includes(fullMatch)) {
              lines.splice(lineIndex, 1);
              newContent = lines.join('\n');
              fixResults.push({
                file: filePath,
                line: lineNum,
                issue: `未使用的导入: ${defaultImport}`,
                status: 'fixed',
                description: '删除了未使用的导入语句'
              });
            }
          }
        }
      }
    }

    // 3. 检测 console.log 并修复（如果启用）
    if (autoFix) {
      const consoleLogPattern = /console\.(log|debug|info)\s*\([^)]*\)/g;
      while ((match = consoleLogPattern.exec(content)) !== null) {
        const lineNum = content.substring(0, match.index).split('\n').length;
        const lines = newContent.split('\n');
        const lineIndex = lineNum - 1;
        
        if (lines[lineIndex]?.includes(match[0])) {
          // 替换为注释掉的版本
          lines[lineIndex] = '// ' + lines[lineIndex].trim();
          newContent = lines.join('\n');
          fixResults.push({
            file: filePath,
            line: lineNum,
            issue: 'console.log 调试输出',
            status: 'fixed',
            description: '已注释掉 console.log'
          });
        }
      }
    }

    // 保存修改
    if (newContent !== content && autoFix) {
      filesToFix.set(filePath, { content: newContent, changes: [] });
    }
  });

  // 写入修改的文件
  if (autoFix && filesToFix.size > 0) {
// // console.log(`[SelfCheck] 正在写入 ${filesToFix.size} 个修复的文件...`);
    for (const [filePath, { content }] of filesToFix) {
      try {
        fs.writeFileSync(filePath, content, 'utf-8');
// // console.log(`[SelfCheck] 已修复: ${filePath}`);
      } catch (error: any) {
        console.error(`[SelfCheck] 修复失败: ${filePath}`, error.message);
      }
    }
  }

  return { results, fixResults };
}

/**
 * 依赖项检查
 */
function checkDependencies(projectPath: string): CheckResult[] {
  const results: CheckResult[] = [];
  
  try {
    const packageJsonPath = path.join(projectPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      return results;
    }
    
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    
    if (!packageJson.scripts) {
      results.push({
        category: '依赖',
        severity: 'info',
        message: 'package.json 缺少 scripts 字段'
      });
    }
    
    if (!packageJson.scripts?.build) {
      results.push({
        category: '依赖',
        severity: 'low',
        message: 'package.json 缺少 build 脚本'
      });
    }
    
    if (!packageJson.scripts?.lint) {
      results.push({
        category: '依赖',
        severity: 'info',
        message: 'package.json 缺少 lint 脚本，建议添加以进行代码规范检查'
      });
    }
  } catch (error) {
    // 忽略解析错误
  }
  
  return results;
}

/**
 * 辅助函数：扫描代码文件
 */
function scanCodeFiles(
  projectPath: string, 
  callback: (filePath: string, content: string, lines: string[]) => void
) {
  const extensions = ['.ts', '.tsx', '.js', '.jsx'];
  const ignoreDirs = ['node_modules', '.next', '.git', 'dist', 'build', 'coverage'];
  
  function scanDir(dir: string) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isDirectory()) {
          if (!ignoreDirs.includes(entry.name) && !entry.name.startsWith('.')) {
            scanDir(fullPath);
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name);
          if (extensions.includes(ext)) {
            try {
              const content = fs.readFileSync(fullPath, 'utf-8');
              const lines = content.split('\n');
              callback(fullPath, content, lines);
            } catch {
              // 忽略读取错误
            }
          }
        }
      }
    } catch {
      // 忽略目录访问错误
    }
  }
  
  const srcPath = path.join(projectPath, 'src');
  if (fs.existsSync(srcPath)) {
    scanDir(srcPath);
  }
}

/**
 * 辅助函数：映射 ESLint 严重级别
 */
function mapEslintSeverity(severity: number): CheckResult['severity'] {
  switch (severity) {
    case 2: return 'high';
    case 1: return 'medium';
    default: return 'info';
  }
}
