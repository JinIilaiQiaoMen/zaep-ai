'use client';

/**
 * 路由引擎测试页面
 * 
 * 演示任务路由功能的交互界面
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Loader2, GitBranch, Zap, Brain, Settings, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';

interface RouteMatch {
  agent: string;
  confidence: number;
  matchedKeywords: string[];
  method: 'exact' | 'fuzzy' | 'semantic' | 'hybrid' | 'fallback';
}

interface RouteResult {
  primary: RouteMatch;
  alternatives: RouteMatch[];
  complexity: 'simple' | 'medium' | 'complex';
  requiresConfirmation: boolean;
  reason: string;
  timestamp: string;
}

interface ApiResponse {
  success: boolean;
  result?: RouteResult;
  error?: string;
}

const strategyOptions = [
  { value: 'keyword-first', label: '关键词优先', description: '先关键词匹配，置信度不足时使用语义匹配' },
  { value: 'semantic-first', label: '语义优先', description: '先语义匹配，再用关键词验证' },
  { value: 'hybrid', label: '混合策略', description: '同时进行关键词和语义匹配，加权合并结果' },
  { value: 'adaptive', label: '自适应', description: '根据输入特征自动选择最佳策略' },
];

const agentLabels: Record<string, string> = {
  ceo: 'CEO - 首席执行官',
  cfo: 'CFO - 首席财务官',
  cto: 'CTO - 首席技术官',
  marketing_director: '营销总监',
  sales_manager: '销售经理',
  hr_manager: '人力资源经理',
  operations_manager: '运营经理',
};

const methodLabels: Record<string, { label: string; color: string }> = {
  exact: { label: '精确匹配', color: 'bg-green-500' },
  fuzzy: { label: '模糊匹配', color: 'bg-yellow-500' },
  semantic: { label: '语义匹配', color: 'bg-blue-500' },
  hybrid: { label: '混合匹配', color: 'bg-purple-500' },
  fallback: { label: '回退默认', color: 'bg-gray-500' },
};

const complexityLabels: Record<string, { label: string; color: string }> = {
  simple: { label: '简单', color: 'text-green-500' },
  medium: { label: '中等', color: 'text-yellow-500' },
  complex: { label: '复杂', color: 'text-red-500' },
};

export default function RouterTestPage() {
  const [input, setInput] = useState('');
  const [strategy, setStrategy] = useState('adaptive');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RouteResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRoute = async () => {
    if (!input.trim()) {
      setError('请输入任务描述');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/router/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, strategy }),
      });

      const data: ApiResponse = await response.json();

      if (data.success && data.result) {
        setResult(data.result);
      } else {
        setError(data.error || '路由失败');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExampleClick = (example: string) => {
    setInput(example);
    setResult(null);
    setError(null);
  };

  const examples = [
    '查询本季度财务报表和营收数据',
    '分析用户增长趋势和留存率',
    '制定下季度的市场推广计划',
    '优化系统性能，解决高并发问题',
    '招聘一名高级前端工程师',
    '设计新的产品功能和用户体验流程',
    '评估供应商报价并优化采购成本',
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-8 px-4 max-w-6xl">
        {/* 页面标题 */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-foreground mb-2">
            智能路由引擎测试
          </h1>
          <p className="text-muted-foreground">
            输入任务描述，系统将自动分析并推荐最合适的智能体
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 左侧：输入区域 */}
          <div className="space-y-6">
            {/* 策略选择 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5" />
                  路由策略配置
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <Label>路由策略</Label>
                    <Select value={strategy} onValueChange={setStrategy}>
                      <SelectTrigger className="mt-2">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {strategyOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <div className="flex flex-col">
                              <span className="font-medium">{option.label}</span>
                              <span className="text-xs text-muted-foreground">
                                {option.description}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 任务输入 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GitBranch className="h-5 w-5" />
                  任务输入
                </CardTitle>
                <CardDescription>
                  输入您想要分配的任务，系统将自动匹配最合适的智能体
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="例如：查询本季度财务报表和营收数据"
                    className="min-h-[120px]"
                  />
                  <div className="flex gap-2">
                    <Button 
                      onClick={handleRoute} 
                      disabled={loading || !input.trim()}
                      className="flex-1"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          分析中...
                        </>
                      ) : (
                        <>
                          <Zap className="mr-2 h-4 w-4" />
                          开始路由
                        </>
                      )}
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        setInput('');
                        setResult(null);
                        setError(null);
                      }}
                    >
                      清空
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 示例任务 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-5 w-5" />
                  示例任务
                </CardTitle>
                <CardDescription>
                  点击示例快速测试路由功能
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {examples.map((example, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      size="sm"
                      onClick={() => handleExampleClick(example)}
                      className="text-left"
                    >
                      {example}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 右侧：结果展示 */}
          <div className="space-y-6">
            {/* 错误提示 */}
            {error && (
              <Alert variant="destructive">
                <XCircle className="h-4 w-4" />
                <AlertTitle>错误</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* 路由结果 */}
            {result && (
              <>
                {/* 主匹配结果 */}
                <Card className="border-2 border-primary">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-primary" />
                        推荐智能体
                      </CardTitle>
                      {result.requiresConfirmation && (
                        <Badge variant="secondary" className="bg-yellow-500/10 text-yellow-600">
                          <AlertTriangle className="h-3 w-3 mr-1" />
                          建议确认
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {/* 智能体名称 */}
                      <div className="flex items-center justify-between">
                        <span className="text-2xl font-bold">
                          {agentLabels[result.primary.agent] || result.primary.agent}
                        </span>
                        <Badge 
                          className={`${methodLabels[result.primary.method]?.color || 'bg-gray-500'} text-white`}
                        >
                          {methodLabels[result.primary.method]?.label || result.primary.method}
                        </Badge>
                      </div>

                      {/* 置信度 */}
                      <div>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-muted-foreground">置信度</span>
                          <span className="font-medium">
                            {(result.primary.confidence * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full bg-muted rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full transition-all"
                            style={{ width: `${result.primary.confidence * 100}%` }}
                          />
                        </div>
                      </div>

                      {/* 匹配的关键词 */}
                      {result.primary.matchedKeywords.length > 0 && (
                        <div>
                          <span className="text-sm text-muted-foreground">匹配关键词：</span>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {result.primary.matchedKeywords.map((keyword, index) => (
                              <Badge key={index} variant="outline">
                                {keyword}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 原因说明 */}
                      <div className="text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
                        {result.reason}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 备选项 */}
                {result.alternatives.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>备选智能体</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {result.alternatives.map((alt, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-3 bg-muted/30 rounded-lg"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">
                                {agentLabels[alt.agent] || alt.agent}
                              </span>
                              <Badge 
                                variant="outline"
                                className="text-xs"
                              >
                                {methodLabels[alt.method]?.label || alt.method}
                              </Badge>
                            </div>
                            <span className="text-sm text-muted-foreground">
                              {(alt.confidence * 100).toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* 任务复杂度 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">任务分析</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">复杂度:</span>
                        <span className={complexityLabels[result.complexity]?.color || ''}>
                          {complexityLabels[result.complexity]?.label || result.complexity}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">时间:</span>
                        <span>{new Date(result.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}

            {/* 空状态 */}
            {!result && !error && (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <GitBranch className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground text-center">
                    输入任务描述并点击"开始路由"
                    <br />
                    查看智能体推荐结果
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
