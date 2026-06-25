/**
 * 自动检查 API
 * 使用增强型自检引擎
 */

import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import { runFullCheck, FullReport } from '@/lib/self-check-engine';

// 报告存储目录
const REPORTS_DIR = path.join(process.cwd(), 'reports', 'self-check');

// 获取报告列表
function getReports(): FullReport[] {
  if (!fs.existsSync(REPORTS_DIR)) {
    return [];
  }
  try {
    const files = fs.readdirSync(REPORTS_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        const content = fs.readFileSync(path.join(REPORTS_DIR, f), 'utf-8');
        return JSON.parse(content);
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return files;
  } catch {
    return [];
  }
}

// 保存报告
function saveReport(report: FullReport) {
  if (!fs.existsSync(REPORTS_DIR)) {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
  }
  const filename = `report_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  fs.writeFileSync(path.join(REPORTS_DIR, filename), JSON.stringify(report, null, 2));
}

// GET /api/auto-check - 获取报告列表或状态
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action');

  if (action === 'reports') {
    const reports = getReports().slice(0, 50);
    return NextResponse.json({
      success: true,
      data: reports.map(r => ({
        id: r.timestamp,
        timestamp: r.timestamp,
        totalIssues: r.summary.total,
        critical: r.summary.critical,
        high: r.summary.high,
        medium: r.summary.medium,
        low: r.summary.low,
        autoFixed: r.summary.autoFixed,
        status: r.summary.total === 0 ? 'passed' : 'issues_found'
      }))
    });
  }

  if (action === 'latest') {
    const reports = getReports();
    return NextResponse.json({
      success: true,
      data: reports[0] || null
    });
  }

  if (action === 'report') {
    const id = searchParams.get('id');
    const reports = getReports();
    const report = id 
      ? reports.find(r => r.timestamp === id) 
      : reports[0];
    
    if (!report) {
      return NextResponse.json({ success: false, error: 'Report not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: report });
  }

  if (action === 'status') {
    const reports = getReports();
    const latestReport = reports[0];
    
    return NextResponse.json({
      success: true,
      data: {
        availableCheckers: ['ESLint', 'TypeScript', '安全扫描', '代码逻辑', '依赖检查'],
        reportsDir: REPORTS_DIR,
        reportCount: reports.length,
        latestReport: latestReport ? {
          timestamp: latestReport.timestamp,
          totalIssues: latestReport.summary.total,
          critical: latestReport.summary.critical,
          autoFixed: latestReport.summary.autoFixed
        } : null,
        checkInterval: 0,
        autoFixEnabled: true
      }
    });
  }

  return NextResponse.json({
    success: true,
    message: '增强型自检 API',
    availableCheckers: [
      'ESLint - 代码规范检查 + 自动修复',
      'TypeScript - 类型检查',
      '安全扫描 - XSS/SQL注入/命令注入/敏感信息',
      '代码逻辑 - 未使用导入/空catch/未处理Promise + 自动修复',
      '依赖检查 - package.json完整性'
    ],
    autoFixCapabilities: [
      'ESLint 风格问题自动修复',
      '删除未使用的导入',
      '空 catch 块添加错误日志',
      '注释 console.log 调试输出'
    ],
    endpoints: {
      'POST /': '执行全面检查（带 autoFix 参数可启用自动修复）',
      'GET ?action=reports': '获取报告列表',
      'GET ?action=latest': '获取最新报告',
      'GET ?action=report&id=timestamp': '获取指定报告',
      'GET ?action=status': '获取自检系统状态'
    }
  });
}

// POST /api/auto-check - 执行检查
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const projectPath = body.projectPath || process.cwd();
    const autoFix = body.autoFix !== false; // 默认启用自动修复

// // console.log(`[AutoCheck] 开始检查项目: ${projectPath}, autoFix: ${autoFix}`);

    // 使用增强型自检引擎
    const report = await runFullCheck(projectPath, { autoFix });

    // 保存报告
    saveReport(report);

// // console.log(`[AutoCheck] 检查完成: ${report.summary.total} 个问题, ${report.summary.autoFixed} 个已自动修复`);

    return NextResponse.json({
      success: true,
      message: `检查完成，发现 ${report.summary.total} 个问题，其中 ${report.summary.autoFixed} 个已自动修复`,
      report: {
        timestamp: report.timestamp,
        summary: report.summary,
        results: report.results.slice(0, 200),
        fixResults: report.fixResults
      }
    });
  } catch (error: any) {
    console.error(`[AutoCheck] 检查失败: ${error.message}`);
    return NextResponse.json({
      success: false,
      error: error.message,
      stack: error.stack
    }, { status: 500 });
  }
}
