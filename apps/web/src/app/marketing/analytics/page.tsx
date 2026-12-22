"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Eye,
  MousePointerClick,
  DollarSign,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Loader2,
  Users,
  Globe,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Upload,
  Database,
  Table,
  Trash2,
  Play,
  FileSpreadsheet,
  Link,
  BarChart3,
  Lightbulb,
  AlertCircle,
  CheckCircle,
  Clock,
} from "lucide-react";
import { useState, useCallback, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// 数据源类型
interface DataSource {
  id: string;
  name: string;
  type: "file" | "feishu";
  description?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  rowCount: number;
  columnCount: number;
  columns?: Array<{ name: string; type: string; sampleValues?: any[] }>;
  status: "pending" | "parsing" | "ready" | "error";
  errorMessage?: string;
  lastSyncAt?: string;
  createdAt: string;
}

// 分析报告类型
interface AnalysisReport {
  id: string;
  title: string;
  type: string;
  summary: string;
  insights: Array<{
    type: string;
    title: string;
    description: string;
    data?: any;
  }>;
  charts: Array<{
    type: string;
    title: string;
    data: any;
  }>;
  createdAt: string;
}

export default function AnalyticsPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [selectedSource, setSelectedSource] = useState<DataSource | null>(null);
  const [reports, setReports] = useState<AnalysisReport[]>([]);
  const [currentReport, setCurrentReport] = useState<AnalysisReport | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // 弹窗状态
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [showFeishuDialog, setShowFeishuDialog] = useState(false);
  const [showAnalyzeDialog, setShowAnalyzeDialog] = useState(false);

  // 上传状态
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // 表单数据
  const [uploadName, setUploadName] = useState("");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [feishuName, setFeishuName] = useState("");
  const [feishuDescription, setFeishuDescription] = useState("");
  const [feishuUrl, setFeishuUrl] = useState("");
  const [feishuAppId, setFeishuAppId] = useState("");
  const [feishuAppSecret, setFeishuAppSecret] = useState("");

  const [analyzeType, setAnalyzeType] = useState("overview");

  const fileInputRef = useRef<HTMLInputElement>(null);

  // 加载数据源列表
  const loadDataSources = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch("/api/data-sources", { signal });
      const result = await response.json();
      if (!signal?.aborted && result.success) {
        setDataSources(result.data);
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        console.error("Load data sources error:", error);
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  // 加载分析报告
  const loadReports = useCallback(async (dataSourceId: string) => {
    try {
      const response = await fetch(`/api/data-sources/analyze?dataSourceId=${dataSourceId}`);
      const result = await response.json();
      if (result.success) {
        setReports(result.data);
      }
    } catch (error) {
      console.error("Load reports error:", error);
    }
  }, []);

  useEffect(() => {
    const abortController = new AbortController();
    const signal = abortController.signal;
    loadDataSources(signal);
    const interval = setInterval(() => {
      if (!signal.aborted) loadDataSources(signal);
    }, 5000);
    return () => {
      abortController.abort();
      clearInterval(interval);
    };
  }, [loadDataSources]);

  useEffect(() => {
    if (selectedSource) {
      loadReports(selectedSource.id);
    }
  }, [selectedSource, loadReports]);

  // 上传文件
  const handleUpload = async () => {
    if (!uploadFile) return;

    setUploading(true);
    setUploadProgress(0);

    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("name", uploadName || uploadFile.name);
      formData.append("description", uploadDescription);
      formData.append("createdBy", "user");

      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) {
          const result = JSON.parse(xhr.responseText);
          if (result.success) {
            setShowUploadDialog(false);
            resetUploadForm();
            loadDataSources();
          }
        }
        setUploading(false);
      };

      xhr.onerror = () => {
        setUploading(false);
        alert("上传失败");
      };

      xhr.open("POST", "/api/data-sources");
      xhr.send(formData);
    } catch (error) {
      console.error("Upload error:", error);
      setUploading(false);
    }
  };

  // 连接飞书表格
  const handleConnectFeishu = async () => {
    if (!feishuUrl || !feishuAppId || !feishuAppSecret) {
      alert("请填写完整的飞书配置信息");
      return;
    }

    setUploading(true);

    try {
      const response = await fetch("/api/data-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "feishu",
          name: feishuName || "飞书表格",
          description: feishuDescription,
          feishuSpreadsheetUrl: feishuUrl,
          feishuAppId,
          feishuAppSecret,
          createdBy: "user",
        }),
      });

      const result = await response.json();
      if (result.success) {
        setShowFeishuDialog(false);
        resetFeishuForm();
        loadDataSources();
      } else {
        alert(result.error || "连接失败");
      }
    } catch (error) {
      console.error("Connect Feishu error:", error);
      alert("连接失败");
    } finally {
      setUploading(false);
    }
  };

  // 删除数据源
  const handleDeleteSource = async (id: string) => {
    if (!confirm("确定要删除该数据源吗？")) return;

    try {
      const response = await fetch(`/api/data-sources/${id}`, { method: "DELETE" });
      const result = await response.json();
      if (result.success) {
        loadDataSources();
        if (selectedSource?.id === id) {
          setSelectedSource(null);
        }
      }
    } catch (error) {
      console.error("Delete error:", error);
    }
  };

  // 开始分析
  const handleAnalyze = async () => {
    if (!selectedSource) return;

    setIsAnalyzing(true);

    try {
      const response = await fetch("/api/data-sources/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataSourceId: selectedSource.id,
          type: analyzeType,
          createdBy: "user",
        }),
      });

      const result = await response.json();
      if (result.success) {
        setCurrentReport(result.data);
        loadReports(selectedSource.id);
        setShowAnalyzeDialog(false);
      } else {
        alert(result.error || "分析失败");
      }
    } catch (error) {
      console.error("Analyze error:", error);
      alert("分析失败");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const resetUploadForm = () => {
    setUploadName("");
    setUploadDescription("");
    setUploadFile(null);
    setUploadProgress(0);
  };

  const resetFeishuForm = () => {
    setFeishuName("");
    setFeishuDescription("");
    setFeishuUrl("");
    setFeishuAppId("");
    setFeishuAppSecret("");
  };

  // 格式化文件大小
  const formatFileSize = (bytes?: number): string => {
    if (!bytes) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // 获取状态图标
  const getStatusIcon = (status: string) => {
    switch (status) {
      case "ready":
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case "parsing":
        return <Loader2 className="h-4 w-4 animate-spin text-blue-500" />;
      case "error":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return <Clock className="h-4 w-4 text-gray-400" />;
    }
  };

  // 获取洞察类型图标
  const getInsightIcon = (type: string) => {
    switch (type) {
      case "trend":
        return <TrendingUp className="h-5 w-5 text-blue-500" />;
      case "anomaly":
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      case "opportunity":
        return <Lightbulb className="h-5 w-5 text-green-500" />;
      case "risk":
        return <TrendingDown className="h-5 w-5 text-red-500" />;
      default:
        return <BarChart3 className="h-5 w-5 text-gray-500" />;
    }
  };

  if (isLoading) {
    return (
      <MainLayout title="数据分析">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="数据分析">
      <div className="space-y-6">
        {/* 顶部操作栏 */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">数据分析</h2>
            <p className="text-muted-foreground">上传表格或连接飞书表格进行智能数据分析</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setShowUploadDialog(true)}>
              <Upload className="h-4 w-4 mr-2" />
              上传表格
            </Button>
            <Button variant="outline" onClick={() => setShowFeishuDialog(true)}>
              <Link className="h-4 w-4 mr-2" />
              连接飞书
            </Button>
          </div>
        </div>

        {dataSources.length === 0 ? (
          /* 空状态 */
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Database className="h-16 w-16 text-muted-foreground mb-4" />
              <h3 className="text-xl font-semibold mb-2">暂无数据源</h3>
              <p className="text-muted-foreground text-center mb-4">
                上传 Excel/CSV 文件或连接飞书表格<br />
                开始进行智能数据分析
              </p>
              <div className="flex gap-2">
                <Button onClick={() => setShowUploadDialog(true)}>
                  <Upload className="h-4 w-4 mr-2" />
                  上传表格
                </Button>
                <Button variant="outline" onClick={() => setShowFeishuDialog(true)}>
                  <Link className="h-4 w-4 mr-2" />
                  连接飞书
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* 数据源列表 */}
            <div className="lg:col-span-1 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Database className="h-5 w-5" />
                    数据源
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dataSources.map((source) => (
                    <div
                      key={source.id}
                      className={cn(
                        "p-4 rounded-lg border cursor-pointer transition-colors",
                        selectedSource?.id === source.id
                          ? "border-primary bg-primary/5"
                          : "hover:bg-muted/50"
                      )}
                      onClick={() => setSelectedSource(source)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {source.type === "file" ? (
                              <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <Table className="h-4 w-4 text-muted-foreground" />
                            )}
                            <span className="font-medium truncate">{source.name}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                            {getStatusIcon(source.status)}
                            <span>
                              {source.rowCount} 行 × {source.columnCount} 列
                            </span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteSource(source.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground hover:text-red-500" />
                        </Button>
                      </div>
                      {source.status === "parsing" && (
                        <Progress value={50} className="h-1 mt-2" />
                      )}
                      {source.status === "error" && source.errorMessage && (
                        <p className="text-xs text-red-500 mt-2 truncate">
                          {source.errorMessage}
                        </p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* 分析按钮 */}
              {selectedSource && selectedSource.status === "ready" && (
                <Button className="w-full" onClick={() => setShowAnalyzeDialog(true)}>
                  <Play className="h-4 w-4 mr-2" />
                  开始分析
                </Button>
              )}
            </div>

            {/* 分析结果区域 */}
            <div className="lg:col-span-2 space-y-4">
              {selectedSource ? (
                <>
                  {/* 数据源详情 */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Table className="h-5 w-5" />
                        {selectedSource.name}
                      </CardTitle>
                      <CardDescription>
                        {selectedSource.description || "暂无描述"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-3 gap-4 text-center">
                        <div>
                          <p className="text-2xl font-bold">{selectedSource.rowCount}</p>
                          <p className="text-sm text-muted-foreground">数据行数</p>
                        </div>
                        <div>
                          <p className="text-2xl font-bold">{selectedSource.columnCount}</p>
                          <p className="text-sm text-muted-foreground">字段数</p>
                        </div>
                        <div>
                          <p className="text-2xl font-bold">
                            {selectedSource.type === "file" ? "文件" : "飞书"}
                          </p>
                          <p className="text-sm text-muted-foreground">来源类型</p>
                        </div>
                      </div>

                      {/* 字段列表 */}
                      {selectedSource.columns && selectedSource.columns.length > 0 && (
                        <div className="mt-4">
                          <h4 className="text-sm font-medium mb-2">字段列表</h4>
                          <div className="flex flex-wrap gap-2">
                            {selectedSource.columns.map((col, i) => (
                              <Badge key={i} variant="outline">
                                {col.name}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* 分析报告 */}
                  {currentReport ? (
                    <div className="space-y-4">
                      {/* 摘要 */}
                      <Card>
                        <CardHeader>
                          <CardTitle>{currentReport.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <p className="text-muted-foreground whitespace-pre-wrap">
                            {currentReport.summary}
                          </p>
                        </CardContent>
                      </Card>

                      {/* 洞察 */}
                      {currentReport.insights && currentReport.insights.length > 0 && (
                        <Card>
                          <CardHeader>
                            <CardTitle>关键洞察</CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {currentReport.insights.map((insight, i) => (
                              <div key={i} className="flex gap-3 p-3 rounded-lg bg-muted/50">
                                {getInsightIcon(insight.type)}
                                <div>
                                  <h4 className="font-medium">{insight.title}</h4>
                                  <p className="text-sm text-muted-foreground">
                                    {insight.description}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      )}

                      {/* 图表建议 */}
                      {currentReport.charts && currentReport.charts.length > 0 && (
                        <Card>
                          <CardHeader>
                            <CardTitle>可视化建议</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid gap-4 md:grid-cols-2">
                              {currentReport.charts.map((chart, i) => (
                                <div key={i} className="p-4 rounded-lg border">
                                  <div className="flex items-center gap-2 mb-2">
                                    <BarChart3 className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">{chart.title}</span>
                                    <Badge variant="outline">{chart.type}</Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground">
                                    {JSON.stringify(chart.data, null, 2).substring(0, 200)}
                                    ...
                                  </p>
                                </div>
                              ))}
                            </div>
                          </CardContent>
                        </Card>
                      )}
                    </div>
                  ) : (
                    <Card>
                      <CardContent className="flex flex-col items-center justify-center py-12">
                        <BarChart3 className="h-16 w-16 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-semibold mb-2">开始分析</h3>
                        <p className="text-muted-foreground text-center mb-4">
                          点击"开始分析"按钮，AI 将自动分析您的数据
                        </p>
                        <Button onClick={() => setShowAnalyzeDialog(true)}>
                          <Play className="h-4 w-4 mr-2" />
                          开始分析
                        </Button>
                      </CardContent>
                    </Card>
                  )}

                  {/* 历史报告 */}
                  {reports.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base">历史报告</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          {reports.slice(0, 5).map((report) => (
                            <div
                              key={report.id}
                              className={cn(
                                "flex items-center justify-between p-3 rounded-lg cursor-pointer",
                                currentReport?.id === report.id
                                  ? "bg-primary/10 border border-primary/20"
                                  : "hover:bg-muted/50"
                              )}
                              onClick={() => setCurrentReport(report)}
                            >
                              <div>
                                <p className="font-medium">{report.title}</p>
                                <p className="text-sm text-muted-foreground">
                                  {new Date(report.createdAt).toLocaleString("zh-CN")}
                                </p>
                              </div>
                              <Badge variant="outline">{report.type}</Badge>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </>
              ) : (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-12">
                    <Database className="h-16 w-16 text-muted-foreground mb-4" />
                    <h3 className="text-lg font-semibold mb-2">选择数据源</h3>
                    <p className="text-muted-foreground text-center">
                      从左侧列表中选择一个数据源<br />
                      开始进行数据分析
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}

        {/* 上传文件弹窗 */}
        <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>上传表格文件</DialogTitle>
              <DialogDescription>
                支持 Excel (.xlsx, .xls) 和 CSV 文件，文件大小不超过 10MB
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="file">选择文件</Label>
                <Input
                  id="file"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  ref={fileInputRef}
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                />
              </div>
              <div>
                <Label htmlFor="name">名称（可选）</Label>
                <Input
                  id="name"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder={uploadFile?.name || "自动使用文件名"}
                />
              </div>
              <div>
                <Label htmlFor="desc">描述（可选）</Label>
                <Textarea
                  id="desc"
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="添加数据源描述..."
                />
              </div>
              {uploading && (
                <div className="space-y-2">
                  <Progress value={uploadProgress} />
                  <p className="text-sm text-center text-muted-foreground">
                    上传中... {uploadProgress}%
                  </p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowUploadDialog(false)}>
                取消
              </Button>
              <Button onClick={handleUpload} disabled={!uploadFile || uploading}>
                上传
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 连接飞书弹窗 */}
        <Dialog open={showFeishuDialog} onOpenChange={setShowFeishuDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>连接飞书表格</DialogTitle>
              <DialogDescription>
                输入飞书电子表格 URL 和应用凭证进行连接
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="feishu-url">飞书表格 URL</Label>
                <Input
                  id="feishu-url"
                  value={feishuUrl}
                  onChange={(e) => setFeishuUrl(e.target.value)}
                  placeholder="https://xxx.feishu.cn/sheets/xxx?sheet=xxx"
                />
              </div>
              <div>
                <Label htmlFor="feishu-name">名称（可选）</Label>
                <Input
                  id="feishu-name"
                  value={feishuName}
                  onChange={(e) => setFeishuName(e.target.value)}
                  placeholder="飞书表格"
                />
              </div>
              <div>
                <Label htmlFor="feishu-appid">App ID</Label>
                <Input
                  id="feishu-appid"
                  value={feishuAppId}
                  onChange={(e) => setFeishuAppId(e.target.value)}
                  placeholder="cli_xxx"
                />
              </div>
              <div>
                <Label htmlFor="feishu-secret">App Secret</Label>
                <Input
                  id="feishu-secret"
                  type="password"
                  value={feishuAppSecret}
                  onChange={(e) => setFeishuAppSecret(e.target.value)}
                  placeholder="应用密钥"
                />
              </div>
              <div>
                <Label htmlFor="feishu-desc">描述（可选）</Label>
                <Textarea
                  id="feishu-desc"
                  value={feishuDescription}
                  onChange={(e) => setFeishuDescription(e.target.value)}
                  placeholder="添加数据源描述..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowFeishuDialog(false)}>
                取消
              </Button>
              <Button
                onClick={handleConnectFeishu}
                disabled={!feishuUrl || !feishuAppId || !feishuAppSecret || uploading}
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                连接
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 分析配置弹窗 */}
        <Dialog open={showAnalyzeDialog} onOpenChange={setShowAnalyzeDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>数据分析配置</DialogTitle>
              <DialogDescription>选择分析类型，AI 将自动生成分析报告</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>分析类型</Label>
                <Select value={analyzeType} onValueChange={setAnalyzeType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="overview">概览分析</SelectItem>
                    <SelectItem value="trend">趋势分析</SelectItem>
                    <SelectItem value="comparison">对比分析</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  分析可能需要 10-30 秒，请耐心等待
                </AlertDescription>
              </Alert>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAnalyzeDialog(false)}>
                取消
              </Button>
              <Button onClick={handleAnalyze} disabled={isAnalyzing}>
                {isAnalyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Play className="h-4 w-4 mr-2" />
                )}
                开始分析
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
