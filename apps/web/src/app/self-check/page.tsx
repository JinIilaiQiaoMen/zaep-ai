'use client';

import { useState, useEffect } from 'react';

interface CheckStatus {
  availableCheckers: string[];
  reportsDir: string;
  reportCount: number;
  latestReport: any;
  checkInterval: number;
  autoFixEnabled: boolean;
}

interface ReportSummary {
  id: string;
  timestamp: string;
  totalIssues: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  autoFixed: number;
  status: string;
}

interface CheckResult {
  category: string;
  severity: string;
  file?: string;
  line?: number;
  message: string;
  rule?: string;
  autoFixable?: boolean;
}

interface FixResult {
  file: string;
  line?: number;
  issue: string;
  status: 'fixed' | 'failed' | 'skipped';
  description?: string;
}

interface FullReport {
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

export default function SelfCheckPage() {
  const [status, setStatus] = useState<CheckStatus | null>(null);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [currentReport, setCurrentReport] = useState<FullReport | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [autoFix, setAutoFix] = useState(true);

  // 获取状态
  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/auto-check?action=status');
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text);
      if (data.success) {
        setStatus(data.data);
      }
    } catch (e) {
      console.error('获取状态失败', e);
    }
  };

  // 获取报告列表
  const fetchReports = async () => {
    try {
      const res = await fetch('/api/auto-check?action=reports');
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text);
      if (data.success) {
        setReports(data.data || []);
      }
    } catch (e) {
      console.error('获取报告列表失败', e);
    }
  };

  // 执行检查
  const runCheck = async () => {
    setIsChecking(true);
    setMessage(`正在执行全面检查${autoFix ? '（自动修复已启用）' : '（仅检查）'}...`);
    try {
      const res = await fetch('/api/auto-check', { 
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectPath: '/', autoFix })
      });
      
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      
      const text = await res.text();
      if (!text) {
        throw new Error('Empty response');
      }
      
      const data = JSON.parse(text);
      setMessage(data.message);
      if (data.success) {
        setCurrentReport(data.report);
      } else {
        setMessage(`检查失败: ${data.error}`);
      }
      await fetchStatus();
      await fetchReports();
    } catch (e: any) {
      console.error('检查执行失败', e);
      setMessage(`检查执行失败: ${e.message}`);
    }
    setIsChecking(false);
  };

  // 查看报告详情
  const viewReport = async (id: string) => {
    try {
      const res = await fetch(`/api/auto-check?action=report&id=${encodeURIComponent(id)}`);
      if (!res.ok) return;
      const text = await res.text();
      if (!text) return;
      const data = JSON.parse(text);
      if (data.success) {
        setCurrentReport(data.data);
      }
    } catch (e) {
      console.error('获取报告失败', e);
    }
  };

  useEffect(() => {
    fetchStatus();
    fetchReports();
  }, []);

  // 过滤结果
  const filteredResults = currentReport?.results?.filter(r => {
    if (filter === 'all') return true;
    if (filter === 'critical') return r.severity === 'critical';
    if (filter === 'high') return r.severity === 'high';
    if (filter === 'medium') return r.severity === 'medium';
    if (filter === 'low') return r.severity === 'low';
    if (filter === 'autoFixable') return r.autoFixable;
    return true;
  }) || [];

  // 按分类分组
  const groupedResults = filteredResults.reduce((acc, result) => {
    const category = result.category || '其他';
    if (!acc[category]) acc[category] = [];
    acc[category].push(result);
    return acc;
  }, {} as Record<string, CheckResult[]>);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-100 text-red-800 border-red-300';
      case 'high': return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'low': return 'bg-blue-100 text-blue-800 border-blue-300';
      default: return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical': return '🔴';
      case 'high': return '🟠';
      case 'medium': return '🟡';
      case 'low': return '🔵';
      default: return '⚪';
    }
  };

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-7xl mx-auto">
        {/* 标题区 */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">
            🔍 增强型自检与修复系统
          </h1>
          <p className="text-muted-foreground">
            集成 ESLint、TypeScript、安全扫描、代码逻辑检查，支持自动修复
          </p>
        </div>

        {/* 状态卡片 */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
          <StatusCard
            title="检查器"
            value={status?.availableCheckers?.length || 5}
            icon="🔧"
          />
          <StatusCard
            title="历史报告"
            value={status?.reportCount || 0}
            icon="📋"
          />
          <StatusCard
            title="Critical"
            value={currentReport?.summary?.critical || 0}
            icon="🔴"
            color="text-red-600"
          />
          <StatusCard
            title="High"
            value={currentReport?.summary?.high || 0}
            icon="🟠"
            color="text-orange-600"
          />
          <StatusCard
            title="Medium"
            value={currentReport?.summary?.medium || 0}
            icon="🟡"
            color="text-yellow-600"
          />
          <StatusCard
            title="已修复"
            value={currentReport?.summary?.autoFixed || 0}
            icon="✅"
            color="text-green-600"
          />
        </div>

        {/* 操作区 */}
        <div className="bg-card rounded-lg border p-6 mb-8">
          <div className="flex flex-wrap gap-4 items-center mb-4">
            {/* 自动修复开关 */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFix}
                onChange={(e) => setAutoFix(e.target.checked)}
                className="w-5 h-5 rounded border-input bg-background text-primary focus:ring-2 focus:ring-primary"
              />
              <span className="text-sm font-medium">
                自动修复问题
              </span>
              <span className="text-xs text-muted-foreground">
                (修复 ESLint 风格、删除未使用导入、空 catch 块、console.log)
              </span>
            </label>
          </div>
          <div className="flex flex-wrap gap-4 items-center">
            <button
              onClick={runCheck}
              disabled={isChecking}
              className="px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50 transition-colors font-medium"
            >
              {isChecking ? '🔄 检查中...' : autoFix ? '▶️ 立即检查并修复' : '▶️ 立即执行检查'}
            </button>
            <button data-testid="self-check-refresh"
              onClick={fetchReports}
              className="px-6 py-3 bg-secondary text-secondary-foreground rounded-lg hover:bg-secondary/80 transition-colors"
            >
              🔄 刷新
            </button>
            <span className="text-muted-foreground ml-auto">
              {message}
            </span>
          </div>
        </div>

        {/* 修复结果展示 */}
        {currentReport?.fixResults && currentReport.fixResults.length > 0 && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-8">
            <h3 className="font-medium text-green-800 mb-3 flex items-center gap-2">
              ✅ 自动修复结果 ({currentReport.fixResults.length} 项)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {currentReport.fixResults.slice(0, 9).map((fix, index) => (
                <div
                  key={index}
                  className={`p-3 rounded border text-sm ${
                    fix.status === 'fixed' 
                      ? 'bg-white border-green-200 text-green-700' 
                      : 'bg-white border-red-200 text-red-700'
                  }`}
                >
                  <div className="font-medium">{fix.issue}</div>
                  <div className="text-xs text-muted-foreground mt-1 truncate">
                    {fix.file.replace('/workspace/projects', '')}
                    {fix.line && `:${fix.line}`}
                  </div>
                  {fix.description && (
                    <div className="text-xs mt-1 text-green-600">
                      {fix.description}
                    </div>
                  )}
                </div>
              ))}
              {currentReport.fixResults.length > 9 && (
                <div className="p-3 rounded border bg-white border-green-200 text-green-700 text-sm flex items-center justify-center">
                  还有 {currentReport.fixResults.length - 9} 项修复...
                </div>
              )}
            </div>
          </div>
        )}

        {/* 主内容区 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* 左侧：报告列表 */}
          <div className="bg-card rounded-lg border">
            <div className="p-4 border-b">
              <h2 className="text-lg font-semibold">📋 检查报告</h2>
            </div>
            <div className="p-4 max-h-[600px] overflow-y-auto">
              {reports.length === 0 ? (
                <p className="text-muted-foreground text-center py-8 text-sm">
                  暂无检查记录
                </p>
              ) : (
                <div className="space-y-2">
                  {reports.map((report) => (
                    <button
                      key={report.id}
                      onClick={() => viewReport(report.id)}
                      className={`w-full p-3 text-left rounded-lg border transition-all ${
                        currentReport?.timestamp === report.timestamp
                          ? 'border-primary bg-primary/10'
                          : 'border-border hover:border-primary/50'
                      }`}
                    >
                      <div className="text-sm font-medium">
                        {new Date(report.timestamp).toLocaleString('zh-CN')}
                      </div>
                      <div className="flex gap-2 mt-1 text-xs">
                        {report.critical > 0 && (
                          <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded">
                            {report.critical} 严重
                          </span>
                        )}
                        {report.high > 0 && (
                          <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded">
                            {report.high} 高
                          </span>
                        )}
                        {report.autoFixed > 0 && (
                          <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded">
                            {report.autoFixed} 已修复
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 右侧：报告详情 */}
          <div className="lg:col-span-2 bg-card rounded-lg border">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-lg font-semibold">📊 详细问题列表</h2>
              {currentReport && (
                <span className="text-sm text-muted-foreground">
                  耗时: {currentReport.duration}ms | 已修复: {currentReport.summary.autoFixed}
                </span>
              )}
            </div>
            
            {/* 过滤器 */}
            {currentReport && (
              <div className="p-4 border-b bg-muted/30">
                <div className="flex flex-wrap gap-2">
                  <FilterButton active={filter === 'all'} onClick={() => setFilter('all')}>
                    全部 ({currentReport.summary.total})
                  </FilterButton>
                  <FilterButton active={filter === 'autoFixable'} onClick={() => setFilter('autoFixable')}>
                    🔧 可修复 ({currentReport.results.filter(r => r.autoFixable).length})
                  </FilterButton>
                  <FilterButton active={filter === 'critical'} onClick={() => setFilter('critical')}>
                    🔴 严重 ({currentReport.summary.critical})
                  </FilterButton>
                  <FilterButton active={filter === 'high'} onClick={() => setFilter('high')}>
                    🟠 高 ({currentReport.summary.high})
                  </FilterButton>
                  <FilterButton active={filter === 'medium'} onClick={() => setFilter('medium')}>
                    🟡 中 ({currentReport.summary.medium})
                  </FilterButton>
                </div>
              </div>
            )}

            <div className="p-4 max-h-[500px] overflow-y-auto">
              {currentReport ? (
                filteredResults.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="text-4xl mb-4">✅</div>
                    <p className="text-lg font-medium text-green-600">太棒了！</p>
                    <p className="text-muted-foreground">当前筛选条件下没有问题</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {Object.entries(groupedResults).map(([category, results]) => (
                      <div key={category}>
                        <h3 className="font-medium mb-3 flex items-center gap-2">
                          <span className="px-2 py-1 bg-primary/10 text-primary rounded text-sm">
                            {category}
                          </span>
                          <span className="text-muted-foreground text-sm">
                            {results.length} 项
                          </span>
                        </h3>
                        <div className="space-y-2">
                          {results.map((result, index) => (
                            <div
                              key={index}
                              className={`p-4 rounded-lg border ${getSeverityColor(result.severity)}`}
                            >
                              <div className="flex items-start gap-3">
                                <span className="text-lg">{getSeverityIcon(result.severity)}</span>
                                <div className="flex-1">
                                  <div className="font-medium">{result.message}</div>
                                  <div className="flex gap-4 mt-2 text-xs opacity-80">
                                    {result.file && (
                                      <span>
                                        📁 {result.file.replace('/workspace/projects', '')}
                                        {result.line && `:${result.line}`}
                                      </span>
                                    )}
                                    {result.rule && (
                                      <span>⚙️ {result.rule}</span>
                                    )}
                                    {result.autoFixable && (
                                      <span className="text-green-600">🔧 可自动修复</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="text-center py-12">
                  <div className="text-4xl mb-4">📋</div>
                  <p className="text-muted-foreground">点击「立即检查并修复」开始扫描</p>
                  <p className="text-sm text-muted-foreground mt-2">
                    启用自动修复将自动处理: ESLint 风格、未使用导入、空 catch 块、console.log
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 自动修复能力说明 */}
        <div className="mt-8 bg-muted/50 rounded-lg border p-6">
          <h3 className="font-medium mb-3">🔧 自动修复能力</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="p-3 bg-card rounded border">
              <div className="font-medium mb-1">ESLint 风格</div>
              <div className="text-muted-foreground">自动修复代码格式、对齐等风格问题</div>
            </div>
            <div className="p-3 bg-card rounded border">
              <div className="font-medium mb-1">未使用的导入</div>
              <div className="text-muted-foreground">自动删除未被引用的 import 语句</div>
            </div>
            <div className="p-3 bg-card rounded border">
              <div className="font-medium mb-1">空 Catch 块</div>
              <div className="text-muted-foreground">添加 console.error 记录错误</div>
            </div>
            <div className="p-3 bg-card rounded border">
              <div className="font-medium mb-1">Console.log</div>
              <div className="text-muted-foreground">注释掉调试输出语句</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusCard({ title, value, icon, color }: { title: string; value: string | number; icon: string; color?: string }) {
  return (
    <div className="bg-card rounded-lg border p-4">
      <div className="flex items-center gap-2 text-muted-foreground mb-1 text-sm">
        <span>{icon}</span>
        <span>{title}</span>
      </div>
      <div className={`text-2xl font-bold ${color || ''}`}>{value}</div>
    </div>
  );
}

function FilterButton({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
        active 
          ? 'bg-primary text-primary-foreground' 
          : 'bg-muted hover:bg-muted/80 text-muted-foreground'
      }`}
    >
      {children}
    </button>
  );
}
