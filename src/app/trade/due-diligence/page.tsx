"use client";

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
import { useState, useCallback } from "react";
import { cn } from "@/lib/utils";
import { sanitizeHtml, escapeHtml } from "@/lib/xss-sanitizer";

function renderBoldText(text: string): React.ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, index) => 
    index % 2 === 1 ? <strong key={index} className="font-semibold text-foreground">{part}</strong> : part
  );
}

// 简单的 Markdown 渲染组件
function MarkdownRenderer({ content }: { content: string }) {
  // 简单处理 Markdown 格式
  const renderContent = (text: string) => {
    const lines = text.split('\n');
    const elements: React.ReactNode[] = [];
    let inTable = false;
    let tableRows: string[] = [];

    lines.forEach((line, index) => {
      // 处理表格
      if (line.startsWith('|')) {
        if (!inTable) {
          inTable = true;
          tableRows = [];
        }
        if (!line.match(/^\|[-:\s|]+\|$/)) { // 跳过分隔行
          tableRows.push(line);
        }
        // 检查是否是表格结束
        const nextLine = lines[index + 1];
        if (!nextLine?.startsWith('|')) {
          inTable = false;
          // 渲染表格
          if (tableRows.length > 0) {
            elements.push(
              <div key={`table-${index}`} className="overflow-x-auto my-4">
                <table className="min-w-full border-collapse border border-border text-sm">
                  <tbody>
                    {tableRows.map((row, rowIndex) => (
                      <tr key={rowIndex} className={rowIndex === 0 ? "bg-muted font-medium" : ""}>
                        {row.split('|').filter(cell => cell.trim()).map((cell, cellIndex) => (
                          <td key={cellIndex} className="border border-border px-3 py-2 text-muted-foreground">
                            {cell.trim()}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            tableRows = [];
          }
        }
        return;
      }

      // 标题
      if (line.startsWith('# ')) {
        elements.push(<h1 key={index} className="text-xl font-bold mt-6 mb-4 text-foreground">{line.slice(2)}</h1>);
      } else if (line.startsWith('## ')) {
        elements.push(<h2 key={index} className="text-lg font-semibold mt-5 mb-3 text-foreground">{line.slice(3)}</h2>);
      } else if (line.startsWith('### ')) {
        elements.push(<h3 key={index} className="text-base font-medium mt-4 mb-2 text-foreground">{line.slice(4)}</h3>);
      }
      // 列表项
      else if (line.startsWith('- ')) {
        elements.push(<li key={index} className="ml-4 text-muted-foreground">{renderBoldText(line.slice(2))}</li>);
      }
      else if (line.match(/^\d+\.\s/)) {
        elements.push(<li key={index} className="ml-4 text-muted-foreground list-decimal">{renderBoldText(line.replace(/^\d+\.\s/, ''))}</li>);
      }
      // 分隔线
      else if (line.match(/^---+$/)) {
        elements.push(<hr key={index} className="my-4 border-border" />);
      }
      // 普通段落
      else if (line.trim()) {
        elements.push(<p key={index} className="mb-2 text-muted-foreground">{renderBoldText(line)}</p>);
      }
    });

    return elements;
  };

  return <div className="markdown-content">{renderContent(content)}</div>;
}

// 风险配置
const riskConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  low: { label: "低风险", color: "text-green-600", bgColor: "bg-green-100" },
  medium: { label: "中风险", color: "text-amber-600", bgColor: "bg-amber-100" },
  high: { label: "高风险", color: "text-red-600", bgColor: "bg-red-100" },
};

interface DiligenceReport {
  id: string;
  companyName: string;
  country?: string;
  industry?: string;
  riskLevel: "low" | "medium" | "high";
  score: number;
  summary: string;
  status: "completed" | "processing" | "error";
  createdAt: string;
  // 新增：原始Markdown内容
  rawContent?: string;
  // 保留旧字段兼容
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
}

// 示例报告数据
const sampleReports: DiligenceReport[] = [
  {
    id: "1",
    companyName: "上海科技有限公司",
    country: "中国",
    industry: "电子科技",
    riskLevel: "low",
    score: 92,
    summary: "经营状况良好，财务稳健，合作风险低",
    status: "completed",
    createdAt: "2024-03-05",
    details: {
      financial: { score: 95, status: "低", description: "财务状况健康，现金流充足" },
      legal: { score: 88, status: "低", description: "无重大法律纠纷" },
      operation: { score: 92, status: "低", description: "经营稳定，市场地位良好" },
      credit: { score: 90, status: "低", description: "信用记录良好" },
    },
    basicInfo: {
      registration: "上海市浦东新区",
      founded: "8年",
      employees: "200-500人",
      revenue: "5000万-1亿",
    },
    recommendation: "建议合作，该客户信誉良好，风险可控",
  },
  {
    id: "2",
    companyName: "Tech Solutions Inc.",
    country: "USA",
    industry: "Software",
    riskLevel: "low",
    score: 88,
    summary: "高新技术企业，市场地位稳固",
    status: "completed",
    createdAt: "2024-03-04",
    details: {
      financial: { score: 90, status: "低", description: "营收稳定增长" },
      legal: { score: 85, status: "低", description: "合规经营" },
      operation: { score: 88, status: "低", description: "技术领先" },
      credit: { score: 88, status: "低", description: "信用良好" },
    },
    basicInfo: {
      registration: "California, USA",
      founded: "12年",
      employees: "100-200人",
      revenue: "$10M-50M",
    },
    recommendation: "建议合作，技术实力强，市场前景好",
  },
  {
    id: "3",
    companyName: "Global Trade Ltd.",
    country: "UK",
    industry: "Import/Export",
    riskLevel: "medium",
    score: 72,
    summary: "近期有法律纠纷，建议关注进展",
    status: "completed",
    createdAt: "2024-03-03",
    details: {
      financial: { score: 75, status: "中", description: "现金流需关注" },
      legal: { score: 65, status: "中", description: "存在未决诉讼" },
      operation: { score: 78, status: "低", description: "业务正常运营" },
      credit: { score: 70, status: "中", description: "信用评级一般" },
    },
    basicInfo: {
      registration: "London, UK",
      founded: "5年",
      employees: "50-100人",
      revenue: "£5M-10M",
    },
    recommendation: "建议谨慎合作，待法律纠纷解决后再深入合作",
    riskWarning: "存在未决诉讼，建议关注案件进展",
  },
];

export default function DueDiligencePage() {
  const [reports, setReports] = useState<DiligenceReport[]>(sampleReports);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedReport, setSelectedReport] = useState<DiligenceReport | null>(null);
  const [analyzingCompany, setAnalyzingCompany] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  
  // 批量搜索状态
  const [batchSearchRegion, setBatchSearchRegion] = useState("");
  const [batchSearchBusiness, setBatchSearchBusiness] = useState("");
  const [batchResults, setBatchResults] = useState<Array<{
    name: string;
    address: string;
    type: string;
    phone: string;
    rating: number;
    employees: string;
  }>>([]);

  const filteredReports = reports.filter((report) =>
    report.companyName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 导出报告
  const handleExportReport = useCallback((report: DiligenceReport) => {
    if (!report || report.status !== "completed") return;

    // 如果有原始Markdown内容，直接使用
    const content = report.rawContent || `背调报告 - ${report.companyName}\n评分: ${report.score}\n${report.summary}`;

    // 创建并下载文件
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

  // 执行AI背调分析
  const handleAnalyze = useCallback(async () => {
    if (!analyzingCompany.trim() || isAnalyzing) return;

    const reportId = Date.now().toString();
    setIsAnalyzing(true);
    setAnalysisProgress("正在初始化分析...");
    setAnalysisError("");

    // 创建新的报告条目
    const newReport: DiligenceReport = {
      id: reportId,
      companyName: analyzingCompany,
      country: "分析中",
      industry: "分析中",
      riskLevel: "medium",
      score: 0,
      summary: "正在分析中...",
      status: "processing",
      createdAt: new Date().toISOString().split("T")[0],
    };

    setReports((prev) => [newReport, ...prev]);
    setSelectedReport(newReport);
    setAnalyzingCompany("");

    try {
      const response = await fetch("/api/due-diligence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName: newReport.companyName }),
      });

      if (!response.ok) {
        throw new Error("请求失败");
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let completed = false;

      while (!completed) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              completed = true;
              continue;
            }
            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === "progress") {
                // 更新进度显示
                setAnalysisProgress((prev) => prev + parsed.content);
              } else if (parsed.type === "complete") {
                // 新格式：直接使用原始Markdown内容
                const completedReport: DiligenceReport = {
                  ...newReport,
                  rawContent: parsed.raw || "",
                  score: parsed.score || 75,
                  riskLevel: parsed.riskLevel || "medium",
                  summary: parsed.raw ? parsed.raw.slice(0, 200).replace(/[#*`]/g, '') + "..." : "分析完成",
                  status: "completed",
                };
                
                setReports((prev) =>
                  prev.map((r) => (r.id === reportId ? completedReport : r))
                );
                setSelectedReport(completedReport);
              } else if (parsed.type === "error") {
                throw new Error(parsed.message);
              }
            } catch {
              // 忽略解析错误
            }
          }
        }
      }
    } catch (error) {
      console.error("Analysis error:", error);
      setAnalysisError(error instanceof Error ? error.message : "分析失败");
      
      // 更新报告状态为错误
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: "error" as const, summary: "分析失败，请重试" }
            : r
        )
      );
    } finally {
      setIsAnalyzing(false);
      setAnalysisProgress("");
    }
  }, [analyzingCompany, isAnalyzing]);

  // 批量搜索处理函数
  const handleBatchSearch = useCallback(async () => {
    const regionInput = document.getElementById("region-input") as HTMLInputElement;
    const businessInput = document.getElementById("business-input") as HTMLInputElement;
    const region = regionInput?.value || batchSearchRegion;
    const business = businessInput?.value || batchSearchBusiness;
    
    if (!region || !business || isAnalyzing) return;

    setIsAnalyzing(true);
    setAnalysisProgress("正在连接地图数据服务... 0%");
    setBatchResults([]);
    setAnalysisError("");

    try {
      const response = await fetch("/api/due-diligence/batch-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region, businessType: business }),
      });

      if (!response.ok) throw new Error("请求失败");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let completed = false;

      while (!completed) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              completed = true;
              continue;
            }
            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === "progress") {
                setAnalysisProgress(parsed.content);
              } else if (parsed.type === "complete") {
                // 保存批量搜索结果
                if (parsed.businesses) {
                  setBatchResults(parsed.businesses);
                }
                // 更新进度显示
                setAnalysisProgress("搜索完成！ 100%");
                completed = true;
              } else if (parsed.type === "error") {
                throw new Error(parsed.message);
              }
            } catch {
              // 忽略解析错误
            }
          }
        }
      }
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "搜索失败");
    } finally {
      setIsAnalyzing(false);
    }
  }, [batchSearchRegion, batchSearchBusiness, isAnalyzing]);

  // 同步到客户看板
  const syncToCustomers = useCallback(() => {
    if (batchResults.length === 0) return;
    
    // 将批量结果存储到 sessionStorage（临时方案）
    sessionStorage.setItem('batchImportCustomers', JSON.stringify(batchResults));
    
    // 跳转到客户看板并触发导入
    window.location.href = '/trade/customers?import=true';
  }, [batchResults]);

  return (
    <MainLayout title="客户搜索">
      <div className="flex gap-6 h-[calc(100vh-8rem)]">
        {/* 左侧内容 */}
        <div className="flex-1 space-y-6">
          {/* AI背调输入 */}
          <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center">
                  <Sparkles className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">AI智能背调</h3>
                  <div className="flex gap-2">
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
                    <Button onClick={handleAnalyze} disabled={isAnalyzing || !analyzingCompany.trim()} className="gap-2">
                      {isAnalyzing ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          分析中
                        </>
                      ) : (
                        <>
                          <Search className="h-4 w-4" />
                          开始分析
                        </>
                      )}
                    </Button>
                  </div>
                  {analysisError && (
                    <p className="text-sm text-red-500 mt-2">{analysisError}</p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 区域自动化搜索 */}
          <Card className="bg-gradient-to-r from-blue-50 via-blue-50/50 to-transparent border-blue-200">
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <Globe className="h-6 w-6 text-blue-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">区域批量客户搜索</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    输入区域名称和业务类型，自动查找该区域内的所有相关商家，生成结构化表格并同步到客户看板
                  </p>
                  <div className="flex gap-2 flex-wrap items-end">
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-muted-foreground">区域</label>
                      <Input
                        id="region-input"
                        placeholder="例如：龙华大浪"
                        className="w-40"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-xs text-muted-foreground">业务类型</label>
                      <Input
                        id="business-input"
                        placeholder="例如：汽修店"
                        className="w-40"
                      />
                    </div>
                    <Button 
                      className="gap-2 bg-blue-600 hover:bg-blue-700"
                      onClick={handleBatchSearch}
                      disabled={isAnalyzing || !batchSearchRegion.trim() || !batchSearchBusiness.trim()}
                    >
                      <Search className="h-4 w-4" />
                      开始批量搜索
                    </Button>
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={syncToCustomers}
                    >
                      <Building2 className="h-4 w-4" />
                      同步到客户看板 ({batchResults.length})
                    </Button>
                  </div>
                  {isAnalyzing && (
                    <div className="mt-4">
                      <p className="text-sm text-blue-600 mb-2">{analysisProgress}</p>
                      <Progress value={analysisProgress.includes("100") ? 100 : parseInt(analysisProgress.match(/\d+/)?.[0] || "0")} className="h-2" />
                    </div>
                  )}
                  {batchResults.length > 0 && (
                    <div className="mt-4 p-4 bg-white rounded-lg border">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-medium">搜索结果预览</h4>
                        <Badge variant="outline">{batchResults.length} 家商家</Badge>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b bg-muted/50">
                              <th className="px-2 py-1 text-left">名称</th>
                              <th className="px-2 py-1 text-left">地址</th>
                              <th className="px-2 py-1 text-left">电话</th>
                              <th className="px-2 py-1 text-left">评分</th>
                              <th className="px-2 py-1 text-left">规模</th>
                            </tr>
                          </thead>
                          <tbody>
                            {batchResults.slice(0, 5).map((biz, idx) => (
                              <tr key={idx} className="border-b">
                                <td className="px-2 py-1">{biz.name}</td>
                                <td className="px-2 py-1 text-xs">{biz.address}</td>
                                <td className="px-2 py-1">{biz.phone}</td>
                                <td className="px-2 py-1">{biz.rating} ⭐</td>
                                <td className="px-2 py-1">{biz.employees}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {batchResults.length > 5 && (
                          <p className="text-xs text-muted-foreground mt-2">...还有 {batchResults.length - 5} 家</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 报告列表 */}
          <Card className="flex-1">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>背调报告</CardTitle>
                  <CardDescription>查看历史背调记录</CardDescription>
                </div>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索报告..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[calc(100vh-22rem)]">
                <div className="space-y-3">
                  {filteredReports.map((report) => {
                    const risk = riskConfig[report.riskLevel];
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
                                <div className="flex items-center gap-2">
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
                                    <Badge className={`${risk.bgColor} ${risk.color} border-0`}>
                                      {risk.label}
                                    </Badge>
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
                                onClick={() => handleExportReport(report)}
                              >
                                <Download className="h-3 w-3" />
                                导出报告
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* 右侧详情 */}
        <Card className="w-80 flex-shrink-0">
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
                      handleAnalyze();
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
                    <Badge
                      className={cn(
                        "mt-2",
                        riskConfig[selectedReport.riskLevel].bgColor,
                        riskConfig[selectedReport.riskLevel].color,
                        "border-0"
                      )}
                    >
                      {riskConfig[selectedReport.riskLevel].label}
                    </Badge>
                  </div>

                  {/* Markdown报告内容 */}
                  {selectedReport.rawContent ? (
                    <MarkdownRenderer content={selectedReport.rawContent} />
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
