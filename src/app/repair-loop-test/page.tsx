"use client";

import { useState, useEffect, useRef } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Bug,
  Search,
  Brain,
  Wrench,
  CheckCircle,
  GraduationCap,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ChevronRight,
  BarChart3,
  Zap,
  Target,
  Activity,
  FileText,
  Settings,
} from "lucide-react";
import {
  RepairLoopEngine,
} from "@/lib/repair-loop/engine";
import {
  TEST_SCENARIOS,
  getScenariosByCategory,
} from "@/lib/repair-loop/scenarios";
import {
  LoopLayer,
  LoopLayerStatus,
  StrategyStatus,
  type TestScenario,
  type RepairLoopState,
  type LoopLogEntry,
} from "@/lib/repair-loop/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

// 层配置
const LAYER_CONFIG = [
  { layer: LoopLayer.DETECTION, name: "错误检测", icon: Bug, color: "red" },
  { layer: LoopLayer.DIAGNOSIS, name: "错误诊断", icon: Search, color: "orange" },
  { layer: LoopLayer.STRATEGY, name: "策略生成", icon: Brain, color: "yellow" },
  { layer: LoopLayer.EXECUTION, name: "修复执行", icon: Wrench, color: "blue" },
  { layer: LoopLayer.VERIFICATION, name: "结果验证", icon: CheckCircle, color: "green" },
  { layer: LoopLayer.LEARNING, name: "经验学习", icon: GraduationCap, color: "purple" },
];

const colorClasses: Record<string, { bg: string; text: string; border: string; light: string }> = {
  red: { bg: "bg-red-500", text: "text-red-500", border: "border-red-500", light: "bg-red-50" },
  orange: { bg: "bg-orange-500", text: "text-orange-500", border: "border-orange-500", light: "bg-orange-50" },
  yellow: { bg: "bg-yellow-500", text: "text-yellow-500", border: "border-yellow-500", light: "bg-yellow-50" },
  blue: { bg: "bg-blue-500", text: "text-blue-500", border: "border-blue-500", light: "bg-blue-50" },
  green: { bg: "bg-green-500", text: "text-green-500", border: "border-green-500", light: "bg-green-50" },
  purple: { bg: "bg-purple-500", text: "text-purple-500", border: "border-purple-500", light: "bg-purple-50" },
};

export default function RepairLoopTestPage() {
  const [engine] = useState(() => new RepairLoopEngine({ maxAttempts: 5 }));
  const [state, setState] = useState<RepairLoopState>(engine.getState());
  const [selectedScenario, setSelectedScenario] = useState<TestScenario>(TEST_SCENARIOS[0]);
  const [isRunning, setIsRunning] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [speed, setSpeed] = useState([500]); // 动画速度（毫秒）
  const [activeTab, setActiveTab] = useState("overview");
  const [testResults, setTestResults] = useState<Array<{ scenario: TestScenario; success: boolean; duration: number }>>([]);
  const logEndRef = useRef<HTMLDivElement>(null);

  const scenariosByCategory = getScenariosByCategory();

  // 同步状态
  useEffect(() => {
    engine.registerStrategyExecutor = () => {}; // 占位
  }, [engine]);

  // 自动滚动日志
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.logs]);

  // 运行单个测试
  const runTest = async () => {
    if (isRunning) return;
    
    setIsRunning(true);
    engine.reset();
    
    const startTime = Date.now();
    
    // 监听状态变化
    const originalOnStateChange = (engine as any).onStateChange;
    (engine as any).onStateChange = (newState: RepairLoopState) => {
      setState({ ...newState });
      originalOnStateChange?.(newState);
    };

    try {
      await engine.runFullLoop(selectedScenario.errorMessage, selectedScenario.name);
      
      const duration = Date.now() - startTime;
      const finalState = engine.getState();
      
      setTestResults(prev => [
        { scenario: selectedScenario, success: finalState.overallStatus === 'success', duration },
        ...prev,
      ]);
    } catch (error) {
      console.error("Test failed:", error);
    } finally {
      setIsRunning(false);
    }
  };

  // 批量运行所有测试
  const runAllTests = async () => {
    if (isRunning) return;
    setIsRunning(true);
    
    const results: typeof testResults = [];
    
    for (const scenario of TEST_SCENARIOS) {
      setSelectedScenario(scenario);
      engine.reset();
      
      const startTime = Date.now();
      
      try {
        await engine.runFullLoop(scenario.errorMessage, scenario.name);
        const finalState = engine.getState();
        results.push({
          scenario,
          success: finalState.overallStatus === 'success',
          duration: Date.now() - startTime,
        });
      } catch (error) {
        results.push({ scenario, success: false, duration: Date.now() - startTime });
      }
      
      setState(engine.getState());
      
      // 每个测试之间停顿一下
      await new Promise(resolve => setTimeout(resolve, speed[0]));
    }
    
    setTestResults(results);
    setIsRunning(false);
  };

  // 重置
  const resetTest = () => {
    engine.reset();
    setState(engine.getState());
  };

  // 获取层状态样式
  const getLayerStatusStyle = (status: LoopLayerStatus) => {
    switch (status) {
      case LoopLayerStatus.NOT_STARTED:
        return "opacity-40";
      case LoopLayerStatus.RUNNING:
        return "ring-2 ring-offset-2 animate-pulse";
      case LoopLayerStatus.COMPLETED:
        return "";
      case LoopLayerStatus.FAILED:
        return "ring-2 ring-red-500 ring-offset-2";
      default:
        return "";
    }
  };

  // 获取状态图标
  const getStatusIcon = (status: LoopLayerStatus) => {
    switch (status) {
      case LoopLayerStatus.COMPLETED:
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case LoopLayerStatus.FAILED:
        return <XCircle className="h-4 w-4 text-red-500" />;
      case LoopLayerStatus.RUNNING:
        return <Clock className="h-4 w-4 text-blue-500 animate-spin" />;
      default:
        return null;
    }
  };

  // 获取日志级别样式
  const getLogLevelStyle = (level: LoopLogEntry['level']) => {
    switch (level) {
      case 'info':
        return "text-blue-600 bg-blue-50";
      case 'warn':
        return "text-amber-600 bg-amber-50";
      case 'error':
        return "text-red-600 bg-red-50";
      case 'success':
        return "text-green-600 bg-green-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  // 计算统计数据
  const stats = {
    total: testResults.length,
    success: testResults.filter(r => r.success).length,
    failed: testResults.filter(r => !r.success).length,
    avgDuration: testResults.length > 0 
      ? Math.round(testResults.reduce((sum, r) => sum + r.duration, 0) / testResults.length)
      : 0,
    successRate: testResults.length > 0
      ? ((testResults.filter(r => r.success).length / testResults.length) * 100).toFixed(1)
      : '0',
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* 顶部标题栏 */}
      <header className="border-b bg-white dark:bg-gray-800 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600">
              <Zap className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold">修复闭环测试控制台</h1>
              <p className="text-sm text-muted-foreground">Agent 自我修复能力验证平台</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="gap-1">
              <Activity className="h-3 w-3" />
              {state.overallStatus === 'running' ? '运行中' : 
               state.overallStatus === 'success' ? '成功' :
               state.overallStatus === 'failed' ? '失败' : '就绪'}
            </Badge>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-12 gap-6">
          {/* 左侧：场景选择 */}
          <div className="col-span-3 space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Target className="h-4 w-4" />
                  测试场景
                </CardTitle>
                <CardDescription>选择要测试的错误场景</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px] pr-2">
                  <div className="space-y-4">
                    {Object.entries(scenariosByCategory).map(([category, scenarios]) => (
                      <div key={category}>
                        <h3 className="text-sm font-medium text-muted-foreground mb-2">{category}</h3>
                        <div className="space-y-1">
                          {scenarios.map((scenario) => (
                            <button
                              key={scenario.id}
                              onClick={() => setSelectedScenario(scenario)}
                              className={cn(
                                "w-full text-left px-3 py-2 rounded-lg text-sm transition-all",
                                selectedScenario.id === scenario.id
                                  ? "bg-primary text-primary-foreground"
                                  : "hover:bg-gray-100 dark:hover:bg-gray-800"
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-medium">{scenario.name}</span>
                                <Badge variant="outline" className={cn(
                                  "text-xs",
                                  scenario.difficulty === 'easy' && "bg-green-50 text-green-700 border-green-200",
                                  scenario.difficulty === 'medium' && "bg-yellow-50 text-yellow-700 border-yellow-200",
                                  scenario.difficulty === 'hard' && "bg-red-50 text-red-700 border-red-200",
                                )}>
                                  {scenario.difficulty === 'easy' ? '简单' : 
                                   scenario.difficulty === 'medium' ? '中等' : '困难'}
                                </Badge>
                              </div>
                              <p className={cn(
                                "text-xs mt-1 truncate",
                                selectedScenario.id === scenario.id ? "text-primary-foreground/80" : "text-muted-foreground"
                              )}>
                                {scenario.description}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* 控制按钮 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Settings className="h-4 w-4" />
                  测试控制
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Button 
                    className="flex-1 gap-2" 
                    onClick={runTest}
                    disabled={isRunning}
                  >
                    <Play className="h-4 w-4" />
                    运行测试
                  </Button>
                  <Button 
                    variant="outline" 
                    size="icon"
                    onClick={resetTest}
                    disabled={isRunning}
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </div>
                
                <Button 
                  variant="secondary" 
                  className="w-full gap-2"
                  onClick={runAllTests}
                  disabled={isRunning}
                >
                  <BarChart3 className="h-4 w-4" />
                  批量运行所有场景
                </Button>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="autoplay" className="text-sm">自动播放</Label>
                    <Switch 
                      id="autoplay" 
                      checked={autoPlay} 
                      onCheckedChange={setAutoPlay}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">动画速度</Label>
                      <span className="text-xs text-muted-foreground">{speed[0]}ms</span>
                    </div>
                    <Slider
                      value={speed}
                      onValueChange={setSpeed}
                      min={100}
                      max={2000}
                      step={100}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 当前场景信息 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  场景详情
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <span className="text-muted-foreground">错误类型：</span>
                  <Badge variant="outline" className="ml-2">{selectedScenario.errorType}</Badge>
                </div>
                <div>
                  <span className="text-muted-foreground">严重程度：</span>
                  <Badge variant="outline" className="ml-2">{selectedScenario.severity}</Badge>
                </div>
                <div>
                  <span className="text-muted-foreground">预期策略：</span>
                  <Badge className="ml-2 bg-blue-100 text-blue-700">{selectedScenario.expectedStrategy}</Badge>
                </div>
                <div>
                  <span className="text-muted-foreground">预期结果：</span>
                  <Badge className={cn(
                    "ml-2",
                    selectedScenario.expectedSuccess ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                  )}>
                    {selectedScenario.expectedSuccess ? '修复成功' : '修复失败'}
                  </Badge>
                </div>
                <Separator />
                <div>
                  <p className="text-muted-foreground mb-1">错误信息：</p>
                  <code className="text-xs bg-gray-100 dark:bg-gray-800 p-2 rounded block">
                    {selectedScenario.errorMessage}
                  </code>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 中间：闭环可视化 + 日志 */}
          <div className="col-span-6 space-y-4">
            {/* 闭环可视化 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  修复闭环流程
                </CardTitle>
                <CardDescription>6层闭环实时状态</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  {LAYER_CONFIG.map((config, index) => {
                    const status = state.layers[config.layer];
                    const colors = colorClasses[config.color];
                    
                    return (
                      <div key={config.layer} className="flex items-center">
                        <div className="flex flex-col items-center">
                          <div className={cn(
                            "w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all",
                            colors.border,
                            colors.light,
                            getLayerStatusStyle(status)
                          )}>
                            <config.icon className={cn("h-6 w-6", colors.text)} />
                          </div>
                          <span className="text-xs mt-2 font-medium">{config.name}</span>
                          <div className="h-5 mt-1">
                            {getStatusIcon(status)}
                          </div>
                        </div>
                        {index < LAYER_CONFIG.length - 1 && (
                          <ChevronRight className={cn(
                            "h-5 w-5 mx-1 -mt-6",
                            status === LoopLayerStatus.COMPLETED ? "text-green-500" : "text-gray-300"
                          )} />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 进度条 */}
                <div className="mt-6">
                  <div className="flex items-center justify-between text-sm mb-2">
                    <span className="text-muted-foreground">整体进度</span>
                    <span className="font-medium">
                      {state.overallStatus === 'idle' ? '待开始' :
                       state.overallStatus === 'running' ? '进行中...' :
                       state.overallStatus === 'success' ? '已完成' : '已失败'}
                    </span>
                  </div>
                  <Progress 
                    value={
                      state.overallStatus === 'success' ? 100 :
                      state.overallStatus === 'failed' ? 100 :
                      Object.values(state.layers).filter(s => s === LoopLayerStatus.COMPLETED).length / 6 * 100
                    } 
                    className={cn(
                      state.overallStatus === 'failed' && "bg-red-100"
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            {/* 策略列表 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Wrench className="h-4 w-4" />
                  修复策略队列
                </CardTitle>
                <CardDescription>
                  按优先级排序，共 {state.strategies.length} 个策略
                  {state.currentStrategyIndex >= 0 && `，正在执行第 ${state.currentStrategyIndex + 1} 个`}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {state.strategies.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Wrench className="h-8 w-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">暂无策略，运行测试后生成</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {state.strategies.map((strategy, index) => {
                      const isCurrent = index === state.currentStrategyIndex;
                      const isPast = index < state.currentStrategyIndex;
                      
                      return (
                        <div
                          key={strategy.type}
                          className={cn(
                            "p-3 rounded-lg border transition-all",
                            isCurrent && "border-blue-500 bg-blue-50 dark:bg-blue-900/20 ring-1 ring-blue-500",
                            isPast && strategy.status === StrategyStatus.SUCCESS && "border-green-200 bg-green-50 dark:bg-green-900/10",
                            isPast && strategy.status === StrategyStatus.FAILED && "border-red-200 bg-red-50 dark:bg-red-900/10",
                            !isCurrent && !isPast && "border-gray-200 opacity-60"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <Badge variant="outline" className="w-6 h-6 p-0 flex items-center justify-center">
                                {strategy.priority}
                              </Badge>
                              <div>
                                <p className="font-medium text-sm">{strategy.name}</p>
                                <p className="text-xs text-muted-foreground">{strategy.description}</p>
                              </div>
                            </div>
                            <div>
                              {strategy.status === StrategyStatus.RUNNING && (
                                <Badge className="bg-blue-100 text-blue-700">执行中</Badge>
                              )}
                              {strategy.status === StrategyStatus.SUCCESS && (
                                <Badge className="bg-green-100 text-green-700">成功</Badge>
                              )}
                              {strategy.status === StrategyStatus.FAILED && (
                                <Badge className="bg-red-100 text-red-700">失败</Badge>
                              )}
                              {strategy.status === StrategyStatus.PENDING && (
                                <Badge variant="outline">待执行</Badge>
                              )}
                            </div>
                          </div>
                          {strategy.error && (
                            <p className="text-xs text-red-600 mt-2 pl-9">
                              错误: {strategy.error}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 实时日志 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  执行日志
                </CardTitle>
                <CardDescription>共 {state.logs.length} 条日志</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[250px] pr-2">
                  {state.logs.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">暂无日志，运行测试后查看</p>
                    </div>
                  ) : (
                    <div className="space-y-2 font-mono text-xs">
                      {state.logs.map((log, index) => (
                        <div key={index} className="flex gap-2">
                          <span className="text-gray-400 shrink-0">
                            {new Date(log.timestamp).toLocaleTimeString()}
                          </span>
                          <Badge variant="outline" className={cn("shrink-0 h-5 text-[10px]", getLogLevelStyle(log.level))}>
                            {log.level}
                          </Badge>
                          <span className="text-gray-500 shrink-0">[{log.layer}]</span>
                          <span className="text-gray-700 dark:text-gray-300">{log.message}</span>
                        </div>
                      ))}
                      <div ref={logEndRef} />
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* 右侧：详细信息 + 测试报告 */}
          <div className="col-span-3 space-y-4">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="w-full">
                <TabsTrigger value="overview" className="flex-1">概览</TabsTrigger>
                <TabsTrigger value="report" className="flex-1">报告</TabsTrigger>
              </TabsList>
              
              <TabsContent value="overview" className="space-y-4 mt-4">
                {/* 当前错误 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Bug className="h-4 w-4 text-red-500" />
                      当前错误
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {state.currentError ? (
                      <div className="space-y-2 text-sm">
                        <div className="p-2 bg-red-50 dark:bg-red-900/20 rounded border border-red-200">
                          <p className="text-red-700 dark:text-red-400 font-medium">
                            {state.currentError.message}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-muted-foreground">类型:</span>
                            <span className="ml-1">{state.currentError.type}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">严重度:</span>
                            <span className="ml-1">{state.currentError.severity}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">来源:</span>
                            <span className="ml-1">{state.currentError.source}</span>
                          </div>
                          <div>
                            <span className="text-muted-foreground">尝试次数:</span>
                            <span className="ml-1">{state.totalAttempts}</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">暂无错误信息</p>
                    )}
                  </CardContent>
                </Card>

                {/* 诊断结果 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Search className="h-4 w-4 text-orange-500" />
                      诊断结果
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {state.diagnosis ? (
                      <div className="space-y-3 text-sm">
                        <div>
                          <p className="text-muted-foreground text-xs mb-1">根因分析</p>
                          <p className="text-sm">{state.diagnosis.rootCause}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-xs mb-1">诊断置信度</p>
                          <div className="flex items-center gap-2">
                            <Progress value={state.diagnosis.confidence * 100} className="flex-1" />
                            <span className="text-xs font-medium">
                              {(state.diagnosis.confidence * 100).toFixed(0)}%
                            </span>
                          </div>
                        </div>
                        <div>
                          <p className="text-muted-foreground text-xs mb-1">建议策略数</p>
                          <Badge>{state.diagnosis.suggestedStrategies.length} 个</Badge>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">暂无诊断结果</p>
                    )}
                  </CardContent>
                </Card>

                {/* 验证结果 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      验证结果
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {state.verification ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm">验证得分</span>
                          <span className={cn(
                            "text-2xl font-bold",
                            state.verification.passed ? "text-green-600" : "text-red-600"
                          )}>
                            {state.verification.score}
                            <span className="text-sm font-normal text-muted-foreground">/100</span>
                          </span>
                        </div>
                        <Progress 
                          value={state.verification.score} 
                          className={cn(
                            state.verification.passed ? "bg-green-100" : "bg-red-100"
                          )}
                        />
                        <div className="space-y-2">
                          {state.verification.checks.map((check, index) => (
                            <div key={index} className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">{check.name}</span>
                              <div className="flex items-center gap-2">
                                {check.passed ? (
                                  <CheckCircle2 className="h-3 w-3 text-green-500" />
                                ) : (
                                  <XCircle className="h-3 w-3 text-red-500" />
                                )}
                                <span className="font-medium">{check.score}分</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        {state.verification.details && (
                          <p className="text-xs text-muted-foreground pt-2 border-t">
                            {state.verification.details}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">暂无验证结果</p>
                    )}
                  </CardContent>
                </Card>

                {/* 经验沉淀 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 text-purple-500" />
                      经验沉淀
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {state.experience ? (
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">使用策略</span>
                          <Badge>{state.experience.strategyUsed}</Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">修复结果</span>
                          <Badge className={state.experience.success ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                            {state.experience.success ? '成功' : '失败'}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">修复耗时</span>
                          <span className="font-medium">{state.experience.repairTime}ms</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">尝试次数</span>
                          <span className="font-medium">{state.experience.attempts}次</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">暂无经验记录</p>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="report" className="space-y-4 mt-4">
                {/* 统计概览 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <BarChart3 className="h-4 w-4" />
                      测试统计
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-center">
                        <p className="text-2xl font-bold text-blue-600">{stats.total}</p>
                        <p className="text-xs text-blue-600/70">总测试数</p>
                      </div>
                      <div className="p-3 rounded-lg bg-green-50 dark:bg-green-900/20 text-center">
                        <p className="text-2xl font-bold text-green-600">{stats.success}</p>
                        <p className="text-xs text-green-600/70">成功数</p>
                      </div>
                      <div className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-center">
                        <p className="text-2xl font-bold text-red-600">{stats.failed}</p>
                        <p className="text-xs text-red-600/70">失败数</p>
                      </div>
                      <div className="p-3 rounded-lg bg-purple-50 dark:bg-purple-900/20 text-center">
                        <p className="text-2xl font-bold text-purple-600">{stats.successRate}%</p>
                        <p className="text-xs text-purple-600/70">成功率</p>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">平均耗时</span>
                        <span className="font-medium">{stats.avgDuration}ms</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 测试结果列表 */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">测试结果明细</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[300px] pr-2">
                      {testResults.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <BarChart3 className="h-8 w-8 mx-auto mb-2 opacity-50" />
                          <p className="text-sm">暂无测试记录</p>
                          <p className="text-xs mt-1">运行测试后查看结果</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {testResults.map((result, index) => (
                            <div
                              key={index}
                              className={cn(
                                "p-2 rounded border text-sm",
                                result.success 
                                  ? "border-green-200 bg-green-50 dark:bg-green-900/10"
                                  : "border-red-200 bg-red-50 dark:bg-red-900/10"
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-medium">{result.scenario.name}</span>
                                {result.success ? (
                                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                                ) : (
                                  <XCircle className="h-4 w-4 text-red-500" />
                                )}
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
                                <span>{result.scenario.category}</span>
                                <span>{result.duration}ms</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </ScrollArea>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}
