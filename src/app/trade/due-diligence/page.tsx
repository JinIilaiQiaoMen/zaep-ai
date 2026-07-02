"use client";

import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  FileText,
  Search,
  Building2,
  Globe,
  Sparkles,
  Download,
  RefreshCw,
  Shield,
  Target,
  CheckCircle,
  AlertTriangle,
  Info,
  Clock,
  TrendingUp,
  Users,
  DollarSign,
} from "lucide-react";
import { useState, useCallback, useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { marked } from "marked";

const riskConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  low: { label: "低风险", color: "text-emerald-600", bgColor: "bg-emerald-100" },
  medium_low: { label: "中低风险", color: "text-green-600", bgColor: "bg-green-100" },
  medium: { label: "中风险", color: "text-amber-600", bgColor: "bg-amber-100" },
  medium_high: { label: "中高风险", color: "text-orange-600", bgColor: "bg-orange-100" },
  high: { label: "高风险", color: "text-red-600", bgColor: "bg-red-100" },
};

interface VerifiedDataField {
  value: string;
  source: string;
  verified: boolean;
  verifiedAt?: string;
  confidence: number;
}

interface DiligenceReport {
  id: string;
  companyName: string;
  country?: string;
  industry?: string;
  riskLevel: "low" | "medium_low" | "medium" | "medium_high" | "high";
  score: number;
  summary: string;
  status: "completed" | "processing" | "error";
  createdAt: string;
  rawContent?: string;
  details?: {
    financial: { score: number; status: string; description: string };
    legal: { score: number; status: string; description: string };
    operation: { score: number; status: string; description: string };
    credit: { score: number; status: string; description: string };
  };
  basicInfo?: {
    registration: string;
    founded: string;
    employees: string;
    revenue: string;
  };
  recommendation?: string;
  riskWarning?: string;
  verifiedData?: Record<string, VerifiedDataField>;
  dataSources?: string[];
  verificationStatus?: "full" | "partial" | "none";
}

export default function DueDiligencePage() {
  const router = useRouter();
  const [reports, setReports] = useState<DiligenceReport[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReport, setSelectedReport] = useState<DiligenceReport | null>(null);
  const [analyzingCompany, setAnalyzingCompany] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadReports = useCallback(async () => {
    try {
      const response = await fetch("/api/due-diligence/reports");
      if (response.ok) {
        const data = await response.json();
        setReports(data.reports || []);
      }
    } catch (error) {
      console.error("加载报告失败:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filteredReports = reports.filter((report) =>
    report.companyName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleExportReport = useCallback((report: DiligenceReport) => {
    if (!report || report.status !== "completed") return;

    const content = report.rawContent || `背调报告 - ${report.companyName}\n评分: ${report.score}\n${report.summary}`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `背调报告_${report.companyName}_${report.createdAt}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const handleAnalyze = useCallback(async (companyName?: string | React.MouseEvent) => {
    let company: string;
    if (typeof companyName === 'string') {
      company = companyName;
    } else {
      company = analyzingCompany;
    }
    if (!company || typeof company !== 'string' || !company.trim() || isAnalyzing) return;

    setIsAnalyzing(true);
    setAnalysisProgress("正在初始化分析...");
    setAnalysisError("");
    let reportId = "";

    try {
      const response = await fetch("/api/due-diligence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: company }),
      });

      if (!response.ok) {
        throw new Error("请求失败");
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let completed = false;
      let newReport: DiligenceReport | null = null;

      while (!completed) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        let streamError: string | null = null;

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              completed = true;
              continue;
            }
            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === "init") {
                reportId = parsed.reportId;
                newReport = {
                  id: reportId,
                  companyName: company,
                  country: "分析中",
                  industry: "分析中",
                  riskLevel: "medium",
                  score: 0,
                  summary: "正在分析中...",
                  status: "processing",
                  createdAt: new Date().toISOString().split("T")[0],
                };
                setReports((prev) => [newReport!, ...prev]);
                setSelectedReport(newReport);
                setAnalyzingCompany("");
              } else if (parsed.type === "progress") {
                setAnalysisProgress((prev) => prev + parsed.content);
              } else if (parsed.type === "complete") {
                const completedReport: DiligenceReport = {
                  id: parsed.reportId || reportId,
                  companyName: company,
                  rawContent: parsed.raw || "",
                  score: parsed.score || 75,
                  riskLevel: parsed.riskLevel || "medium",
                  summary: parsed.raw ? parsed.raw.slice(0, 200).replace(/[#*`]/g, '') + "..." : "分析完成",
                  status: "completed",
                  createdAt: new Date().toISOString().split("T")[0],
                };
                
                setReports((prev) =>
                  prev.map((r) => (r.id === (parsed.reportId || reportId) ? completedReport : r))
                );
                setSelectedReport(completedReport);
                loadReports();
              } else if (parsed.type === "error") {
                streamError = parsed.message || "分析失败";
                completed = true;
                if (parsed.reportId || reportId) {
                  setReports((prev) =>
                    prev.map((r) =>
                      r.id === (parsed.reportId || reportId)
                        ? { ...r, status: "error" as const, summary: "分析失败，请重试" }
                        : r
                    )
                  );
                  loadReports();
                }
              }
            } catch {
            }
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }
      }
    } catch (error) {
      console.error("Analysis error:", error);
      setAnalysisError(error instanceof Error ? error.message : "分析失败");
      
      if (reportId) {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? { ...r, status: "error" as const, summary: "分析失败，请重试" }
              : r
          )
        );
      }
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress("");
    }
  }, [analyzingCompany, isAnalyzing, loadReports]);

  const getVerificationConfig = (status?: string) => {
    switch (status) {
      case "full":
        return { label: "已核验", icon: CheckCircle, color: "text-green-600", bgColor: "bg-green-100" };
      case "partial":
        return { label: "部分核验", icon: AlertTriangle, color: "text-amber-600", bgColor: "bg-amber-100" };
      default:
        return { label: "数据有限", icon: Info, color: "text-gray-600", bgColor: "bg-gray-100" };
    }
  };

  const renderReportItem = useCallback((report: DiligenceReport) => {
    const risk = riskConfig[report.riskLevel];
    const verification = getVerificationConfig(report.verificationStatus);
    const VerificationIcon = verification.icon;
    const isSelected = selectedReport?.id === report.id;

    return (
      <Card
        key={report.id}
        className={cn(
          "cursor-pointer transition-all hover:shadow-md",
          isSelected ? "border-primary ring-1 ring-primary/20" : ""
        )}
        onClick={() => setSelectedReport(report)}
      >
        <CardContent className="p-4">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold">{report.companyName}</h3>
                  {report.status === "processing" ? (
                    <Badge variant="secondary" className="gap-1">
                      <RefreshCw className="h-3 w-3 animate-spin" />
                      分析中
                    </Badge>
                  ) : report.status === "error" ? (
                    <Badge variant="destructive" className="gap-1">
                      <AlertTriangle className="h-3 w-3" />
                      失败
                    </Badge>
                  ) : (
                    <>
                      <Badge className={`${risk.bgColor} ${risk.color} border-0`}>
                        {risk.label}
                      </Badge>
                      <Badge className={`${verification.bgColor} ${verification.color} border-0 gap-1`}>
                        <VerificationIcon className="h-3 w-3" />
                        {verification.label}
                      </Badge>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Globe className="h-3 w-3" />
                    {report.country}
                  </span>
                  <span>•</span>
                  <span>{report.industry}</span>
                </div>
                <p className="text-sm mt-2">{report.summary}</p>
              </div>
            </div>
            {report.status === "completed" && (
              <div className="text-right">
                <div className="text-2xl font-bold">{report.score}</div>
                <div className="text-xs text-muted-foreground">综合评分</div>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between mt-3 pt-3 border-t text-sm">
            <span className="text-muted-foreground">
              生成时间: {report.createdAt}
            </span>
            {report.status === "completed" && (
              <Button 
                variant="outline" 
                size="sm" 
                className="gap-1"
                onClick={(e) => {
                  e.stopPropagation();
                  handleExportReport(report);
                }}
              >
                <Download className="h-3 w-3" />
                导出报告
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }, [selectedReport, handleExportReport, getVerificationConfig]);

  return (
    <MainLayout title="智能背调">
      <div className="flex gap-6 h-[calc(100vh-8rem)]">
        {/* 左侧报告列表 */}
        <div className="flex-1 flex flex-col gap-3 min-h-0">
          {/* 顶部搜索栏 */}
          <Card className="flex-shrink-0">
            <CardContent className="p-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary flex-shrink-0" />
                <Input
                  placeholder="输入公司名称，AI将自动生成背调报告..."
                  value={analyzingCompany}
                  onChange={(e) => setAnalyzingCompany(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAnalyze();
                  }}
                  className="flex-1"
                  disabled={isAnalyzing}
                />
                <Button onClick={handleAnalyze} disabled={isAnalyzing || !analyzingCompany.trim()} size="sm" className="gap-1.5">
                  {isAnalyzing ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      分析中
                    </>
                  ) : (
                    <>
                      <Search className="h-3.5 w-3.5" />
                      开始背调
                    </>
                  )}
                </Button>
              </div>
              {analysisError && (
                <p className="text-xs text-red-500 mt-2">{analysisError}</p>
              )}
            </CardContent>
          </Card>

          {/* 报告列表 */}
          <Card className="flex-1 min-h-0 flex flex-col">
            <CardHeader className="flex-shrink-0 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">背调报告</CardTitle>
                  <CardDescription className="text-xs">查看历史背调记录</CardDescription>
                </div>
                <div className="relative w-56">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="搜索报告..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 h-8 text-sm"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 min-h-0 pt-0">
              <ScrollArea className="h-full">
                <div className="space-y-3">
                  {isLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                      <RefreshCw className="h-8 w-8 animate-spin mb-3" />
                      <p>加载中...</p>
                    </div>
                  ) : filteredReports.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                      <FileText className="h-12 w-12 mb-3" />
                      <p>暂无背调报告</p>
                      <p className="text-sm mt-1">输入公司名称开始AI背调</p>
                    </div>
                  ) : (
                    filteredReports.map((report) => renderReportItem(report))
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* 右侧详情 */}
        <Card className="w-[480px] flex-shrink-0">
          <CardHeader>
            <CardTitle>报告详情</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[calc(100vh-16rem)] px-6 pb-6">
            {selectedReport ? (
              selectedReport.status === "processing" ? (
                <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                  <RefreshCw className="h-12 w-12 animate-spin mb-3 text-primary" />
                  <p className="font-medium">正在分析中...</p>
                  <p className="text-sm mt-1">AI正在生成背调报告</p>
                  <div className="w-full mt-4">
                    <Progress value={50} className="h-2 animate-pulse" />
                  </div>
                  <ScrollArea className="w-full mt-4 h-32">
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                      {analysisProgress.slice(-500)}
                    </p>
                  </ScrollArea>
                </div>
              ) : selectedReport.status === "error" ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <AlertTriangle className="h-12 w-12 mb-3 text-red-500" />
                  <p>分析失败</p>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    className="mt-4"
                    onClick={() => {
                      setAnalyzingCompany(selectedReport.companyName);
                      handleAnalyze(selectedReport.companyName);
                    }}
                  >
                    重新分析
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 综合评分头部 */}
                  <div className="text-center p-4 rounded-lg bg-muted/50">
                    <div className="text-4xl font-bold mb-1">{selectedReport.score}</div>
                    <p className="text-sm text-muted-foreground">综合评分</p>
                    <Progress value={selectedReport.score} className="mt-2" />
                    <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                      <Badge
                        className={cn(
                          riskConfig[selectedReport.riskLevel].bgColor,
                          riskConfig[selectedReport.riskLevel].color,
                          "border-0"
                        )}
                      >
                        {riskConfig[selectedReport.riskLevel].label}
                      </Badge>
                      {selectedReport.verificationStatus && (
                        <Badge
                          className={cn(
                            getVerificationConfig(selectedReport.verificationStatus).bgColor,
                            getVerificationConfig(selectedReport.verificationStatus).color,
                            "border-0 gap-1"
                          )}
                        >
                          {(() => {
                            const cfg = getVerificationConfig(selectedReport.verificationStatus);
                            const Icon = cfg.icon;
                            return <Icon className="h-3 w-3" />;
                          })()}
                          {getVerificationConfig(selectedReport.verificationStatus).label}
                        </Badge>
                      )}
                    </div>
                    {selectedReport.dataSources && selectedReport.dataSources.length > 0 && (
                      <div className="mt-3 text-xs text-muted-foreground text-left">
                        <div className="font-medium mb-1">数据来源：</div>
                        <div className="flex flex-wrap gap-1">
                          {selectedReport.dataSources.map((src, i) => (
                            <Badge key={i} variant="outline" className="text-xs">
                              {src}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Markdown报告内容 */}
                  {selectedReport.rawContent ? (
                    <div
                      className={cn(
                        "prose prose-sm max-w-none",
                        "prose-headings:text-foreground prose-strong:text-foreground",
                        "prose-code:bg-muted prose-code:text-foreground prose-pre:bg-muted/50",
                        "prose-blockquote:border-border prose-blockquote:text-muted-foreground",
                        "prose-table:border-collapse prose-th:border prose-th:border-border",
                        "prose-th:bg-muted/50 prose-th:px-3 prose-th:py-2",
                        "prose-td:border prose-td:border-border prose-td:px-3 prose-td:py-2",
                        "prose-headings:mt-4 prose-headings:mb-2",
                        "prose-p:my-2",
                        "prose-ul:my-2 prose-ol:my-2"
                      )}
                      dangerouslySetInnerHTML={{ __html: marked.parse(selectedReport.rawContent) as string }}
                    />
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      {selectedReport.summary}
                    </div>
                  )}

                  <Button 
                    className="w-full gap-2"
                    onClick={() => handleExportReport(selectedReport)}
                  >
                    <Download className="h-4 w-4" />
                    导出完整报告
                  </Button>
                </div>
              )
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <FileText className="h-12 w-12 mb-3" />
                <p>选择报告查看详情</p>
              </div>
            )}
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
