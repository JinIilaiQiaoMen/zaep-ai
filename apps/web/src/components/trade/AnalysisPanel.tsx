"use client";

import { useState, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Users,
  Package,
  Truck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from "lucide-react";
import type { TimeGranularity, AnalysisWarning, TradeSummaryForAI } from "@/lib/trade-data";
import { timeRangeLabels } from "@/lib/trade-data";
import { RiskWarnings } from "./RiskWarnings";
import { Recommendations } from "./Recommendations";

// ============ 类型定义 ============

interface AnalysisState {
  phase: "idle" | "connecting" | "data" | "warnings" | "analyzing" | "complete" | "error";
  progress: string;
  analysisText: string;
  summary: TradeSummaryForAI | null;
  warnings: AnalysisWarning[];
  structured: {
    overallRisk: "low" | "medium" | "high";
    riskSummary: string;
    keyInsight: string;
    topRecommendations: string[];
    dimensionScores: {
      revenue: number;
      customer: number;
      product: number;
      supplyChain: number;
    };
  } | null;
  error: string | null;
}

interface AnalysisPanelProps {
  timeRange: TimeGranularity;
  onAnalysisComplete?: (result: {
    structured: {
      overallRisk: "low" | "medium" | "high";
      riskSummary: string;
      keyInsight: string;
      topRecommendations: string[];
      dimensionScores: {
        revenue: number;
        customer: number;
        product: number;
        supplyChain: number;
      };
    };
    analysisText: string;
    warnings: AnalysisWarning[];
    summary: TradeSummaryForAI;
  }) => void;
}

// ============ SSE 事件类型 ============

interface SSEProgressEvent {
  type: "progress";
  phase: string;
  content: string;
  warnings?: AnalysisWarning[];
}

interface SSEWarningEvent {
  type: "progress";
  phase: "warnings";
  content: string;
  warnings: AnalysisWarning[];
}

interface SSEAnalysisEvent {
  type: "analysis";
  content: string;
}

interface SSECompleteEvent {
  type: "complete";
  summary: TradeSummaryForAI;
  warnings: AnalysisWarning[];
  analysis: {
    raw: string;
    structured: {
      overallRisk: "low" | "medium" | "high";
      riskSummary: string;
      keyInsight: string;
      topRecommendations: string[];
      dimensionScores: {
        revenue: number;
        customer: number;
        product: number;
        supplyChain: number;
      };
    };
  };
}

interface SSEErrorEvent {
  type: "error";
  message: string;
}

type SSEEvent = SSEProgressEvent | SSEAnalysisEvent | SSECompleteEvent | SSEErrorEvent;

// ============ Markdown 简易渲染 ============

function SimpleMarkdown({ text }: { text: string }) {
  const renderLine = (line: string, index: number) => {
    // H3 标题
    if (line.startsWith("### ")) {
      return (
        <h3 key={index} className="text-base font-bold mt-4 mb-2 text-gray-900">
          {line.slice(4)}
        </h3>
      );
    }
    // H4 标题
    if (line.startsWith("#### ")) {
      return (
        <h4 key={index} className="text-sm font-semibold mt-3 mb-1 text-gray-800">
          {line.slice(5)}
        </h4>
      );
    }
    // 粗体处理
    const boldProcessed = line.replace(
      /\*\*(.+?)\*\*/g,
      '<strong class="font-semibold text-gray-900">$1</strong>'
    );
    // 列表项
    if (line.match(/^[\s]*[-*]\s/)) {
      return (
        <li key={index} className="ml-4 text-sm text-gray-700 leading-relaxed flex gap-2">
          <span className="text-blue-400 mt-0.5">•</span>
          <span dangerouslySetInnerHTML={{ __html: boldProcessed.replace(/^[\s]*[-*]\s/, "") }} />
        </li>
      );
    }
    // 编号列表
    if (line.match(/^\d+\.\s/)) {
      return (
        <li key={index} className="ml-4 text-sm text-gray-700 leading-relaxed">
          <span dangerouslySetInnerHTML={{ __html: boldProcessed }} />
        </li>
      );
    }
    // 空行
    if (line.trim() === "") {
      return <div key={index} className="h-2" />;
    }
    // 普通段落
    return (
      <p key={index} className="text-sm text-gray-700 leading-relaxed">
        <span dangerouslySetInnerHTML={{ __html: boldProcessed }} />
      </p>
    );
  };

  const lines = text.split("\n");

  return <div>{lines.map((line, i) => renderLine(line, i))}</div>;
}

// ============ 主组件 ============

export function AnalysisPanel({ timeRange, onAnalysisComplete }: AnalysisPanelProps) {
  const [state, setState] = useState<AnalysisState>({
    phase: "idle",
    progress: "",
    analysisText: "",
    summary: null,
    warnings: [],
    structured: null,
    error: null,
  });
  const [showFullAnalysis, setShowFullAnalysis] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const startAnalysis = useCallback(async () => {
    // 重置状态
    setState({
      phase: "connecting",
      progress: "正在连接分析引擎...",
      analysisText: "",
      summary: null,
      warnings: [],
      structured: null,
      error: null,
    });

    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      const response = await fetch("/api/trade/analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeRange }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`API 返回错误: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应流");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.slice(6);
            if (dataStr === "[DONE]") continue;

            try {
              const event: SSEEvent = JSON.parse(dataStr);

              switch (event.type) {
                case "progress":
                  setState((prev) => ({
                    ...prev,
                    phase: (event.phase as AnalysisState["phase"]) || prev.phase,
                    progress: event.content,
                    warnings:
                      "warnings" in event && event.warnings ? event.warnings : prev.warnings,
                  }));
                  break;

                case "analysis":
                  setState((prev) => ({
                    ...prev,
                    phase: "analyzing",
                    analysisText: prev.analysisText + (event as SSEAnalysisEvent).content,
                  }));
                  break;

                case "complete": {
                  const completeEvent = event as SSECompleteEvent;
                  setState((prev) => ({
                    ...prev,
                    phase: "complete",
                    progress: "✅ 分析完成",
                    summary: completeEvent.summary,
                    warnings: completeEvent.warnings,
                    analysisText: completeEvent.analysis.raw,
                    structured: completeEvent.analysis.structured,
                  }));
                  // Phase 3: 通知父组件分析完成
                  onAnalysisComplete?.({
                    structured: completeEvent.analysis.structured,
                    analysisText: completeEvent.analysis.raw,
                    warnings: completeEvent.warnings,
                    summary: completeEvent.summary,
                  });
                  break;
                }

                case "error":
                  setState((prev) => ({
                    ...prev,
                    phase: "error",
                    error: (event as SSEErrorEvent).message,
                    progress: "分析失败",
                  }));
                  break;
              }
            } catch {
              // 忽略 JSON 解析错误
            }
          }
        }
      }
    } catch (error: any) {
      if (error.name === "AbortError") return;
      setState((prev) => ({
        ...prev,
        phase: "error",
        error: error.message || "分析请求失败",
        progress: "分析失败",
      }));
    }
  }, [timeRange, onAnalysisComplete]);

  const stopAnalysis = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const isRunning = ["connecting", "data", "warnings", "analyzing"].includes(state.phase);

  // ============ 渲染 ============

  return (
    <div className="space-y-4">
      {/* 触发按钮 + 状态栏 */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className={`h-5 w-5 ${isRunning ? "text-blue-500 animate-pulse" : "text-amber-500"}`} />
              <CardTitle className="text-base">AI 业务分析</CardTitle>
              {state.phase !== "idle" && (
                <Badge
                  variant="outline"
                  className={
                    state.phase === "complete"
                      ? "text-green-600 border-green-300"
                      : state.phase === "error"
                      ? "text-red-600 border-red-300"
                      : "text-blue-600 border-blue-300"
                  }
                >
                  {state.phase === "connecting" && "连接中..."}
                  {state.phase === "data" && "汇总数据"}
                  {state.phase === "warnings" && "扫描预警"}
                  {state.phase === "analyzing" && "AI 分析中"}
                  {state.phase === "complete" && "已完成"}
                  {state.phase === "error" && "失败"}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isRunning ? (
                <Button variant="outline" size="sm" onClick={stopAnalysis}>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  停止
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={startAnalysis}
                  className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white"
                >
                  {state.phase === "complete" ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-1" />
                      重新分析
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-1" />
                      开始分析
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
          {(state.progress || state.phase !== "idle") && (
            <CardDescription className="mt-1">
              {isRunning && <Loader2 className="h-3 w-3 inline mr-1 animate-spin" />}
              {state.phase === "complete" && <CheckCircle2 className="h-3 w-3 inline mr-1 text-green-500" />}
              {state.phase === "error" && <AlertTriangle className="h-3 w-3 inline mr-1 text-red-500" />}
              {state.progress || `分析 ${timeRangeLabels[timeRange]} 的业务数据`}
            </CardDescription>
          )}
        </CardHeader>

        {/* 错误信息 */}
        {state.phase === "error" && state.error && (
          <CardContent>
            <div className="p-3 rounded-lg bg-red-50 border border-red-200">
              <p className="text-sm text-red-700">{state.error}</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={startAnalysis}>
                重试
              </Button>
            </div>
          </CardContent>
        )}
      </Card>

      {/* 关键洞察横幅 */}
      {state.structured && state.structured.keyInsight && (
        <Card
          className={
            state.structured.overallRisk === "high"
              ? "border-red-300 bg-red-50"
              : state.structured.overallRisk === "medium"
              ? "border-amber-300 bg-amber-50"
              : "border-green-300 bg-green-50"
          }
        >
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-full flex-shrink-0 ${
                  state.structured.overallRisk === "high"
                    ? "bg-red-200"
                    : state.structured.overallRisk === "medium"
                    ? "bg-amber-200"
                    : "bg-green-200"
                }`}
              >
                <LightbulbIcon risk={state.structured.overallRisk} />
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900">核心洞察</p>
                <p className="text-sm text-gray-700 mt-0.5">
                  {state.structured.keyInsight}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  风险等级：
                  <Badge
                    className={`ml-1 ${
                      state.structured.overallRisk === "high"
                        ? "bg-red-100 text-red-700"
                        : state.structured.overallRisk === "medium"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-green-100 text-green-700"
                    }`}
                  >
                    {state.structured.overallRisk === "high"
                      ? "高风险"
                      : state.structured.overallRisk === "medium"
                      ? "中风险"
                      : "低风险"}
                  </Badge>
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {state.structured.riskSummary}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 预警面板 */}
      {state.warnings.length > 0 && <RiskWarnings warnings={state.warnings} />}
      {state.phase === "complete" && state.warnings.length === 0 && (
        <RiskWarnings warnings={[]} />
      )}

      {/* 建议面板 */}
      {(state.structured?.topRecommendations?.length ?? 0) > 0 && (
        <Recommendations
          recommendations={state.structured!.topRecommendations}
          dimensionScores={state.structured!.dimensionScores}
        />
      )}

      {/* AI 分析全文 */}
      {state.analysisText && (
        <Card>
          <CardHeader
            className="pb-2 cursor-pointer select-none"
            onClick={() => setShowFullAnalysis(!showFullAnalysis)}
          >
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                详细分析报告
                {isRunning && <Loader2 className="h-3 w-3 animate-spin text-blue-500" />}
              </CardTitle>
              {showFullAnalysis ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </div>
          </CardHeader>
          {showFullAnalysis && (
            <CardContent className="max-h-96 overflow-y-auto border-t pt-4">
              <SimpleMarkdown text={state.analysisText} />
              {isRunning && (
                <div className="flex items-center gap-2 mt-4 text-blue-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">AI 正在生成分析...</span>
                </div>
              )}
            </CardContent>
          )}
        </Card>
      )}

      {/* 初始空状态 */}
      {state.phase === "idle" && (
        <Card className="border-dashed">
          <CardContent className="py-8 text-center">
            <Sparkles className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">
              点击「开始分析」，AI 将从营收、客户、产品、供应链四个维度
            </p>
            <p className="text-sm text-muted-foreground">
              对 {timeRangeLabels[timeRange]} 的业务数据进行深度解读
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============ 小图标组件 ============

function LightbulbIcon({ risk }: { risk: "low" | "medium" | "high" }) {
  if (risk === "high") return <AlertTriangle className="h-5 w-5 text-red-600" />;
  if (risk === "medium") return <TrendingUp className="h-5 w-5 text-amber-600" />;
  return <CheckCircle2 className="h-5 w-5 text-green-600" />;
}

function DimensionIcon({
  dim,
}: {
  dim: "revenue" | "customer" | "product" | "supplyChain";
}) {
  switch (dim) {
    case "revenue":
      return <TrendingUp className="h-4 w-4" />;
    case "customer":
      return <Users className="h-4 w-4" />;
    case "product":
      return <Package className="h-4 w-4" />;
    case "supplyChain":
      return <Truck className="h-4 w-4" />;
  }
}
