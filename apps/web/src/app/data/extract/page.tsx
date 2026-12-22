"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FileText,
  Image,
  Video,
  Table,
  File,
  Upload,
  Link2,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  Download,
  Eye,
  Trash2,
  RefreshCw,
  FileDown,
  FileSpreadsheet,
  Code2,
  Copy,
  Check,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useForbidden } from "@/hooks/useForbidden";
import { NoPermission } from "@/components/PageState";

interface ExtractStats {
  total: number;
  byType: {
    article: number;
    image: number;
    video: number;
    table: number;
    pdf: number;
    other: number;
  };
  byStatus: {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
  };
  recentDocuments: Array<{
    id: string;
    title: string;
    type: string;
    status: string;
    createdAt: string | null;
  }>;
}

interface ExtractResult {
  type: string;
  url?: string;
  data: any;
  metadata?: {
    title?: string;
    description?: string;
    extractedAt: string;
    itemCount?: number;
  };
}

// 提取类型定义
const EXTRACT_TYPES = {
  text: { 
    label: "智能正文提取", 
    icon: FileText, 
    description: "自动识别并提取网页正文内容",
    color: "text-blue-500",
    bgColor: "bg-blue-500/10",
  },
  image: { 
    label: "图片批量下载", 
    icon: Image, 
    description: "一键下载页面所有图片资源",
    color: "text-green-500",
    bgColor: "bg-green-500/10",
  },
  video: { 
    label: "视频解析", 
    icon: Video, 
    description: "解析视频链接并下载",
    color: "text-amber-500",
    bgColor: "bg-amber-500/10",
  },
  table: { 
    label: "表格数据提取", 
    icon: Table, 
    description: "智能识别表格并导出Excel",
    color: "text-purple-500",
    bgColor: "bg-purple-500/10",
  },
  pdf: { 
    label: "PDF转换", 
    icon: FileDown, 
    description: "将PDF转换为可编辑文本",
    color: "text-red-500",
    bgColor: "bg-red-500/10",
  },
  structured: { 
    label: "结构化数据", 
    icon: Code2, 
    description: "提取JSON/XML等结构化数据",
    color: "text-cyan-500",
    bgColor: "bg-cyan-500/10",
  },
};

export default function ExtractPage() {
  const { hasForbidden, latest } = useForbidden();
  const [stats, setStats] = useState<ExtractStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  // 提取对话框状态
  const [extractDialogOpen, setExtractDialogOpen] = useState(false);
  const [extractType, setExtractType] = useState<string>("text");
  const [extractUrl, setExtractUrl] = useState("");
  const [extractContent, setExtractContent] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<ExtractResult | null>(null);
  
  // 结果对话框
  const [resultDialogOpen, setResultDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const response = await fetch("/api/extract/stats");
      const data = await response.json();
      if (data.success) {
        setStats(data.data);
      }
    } catch (error) {
      console.error("加载统计数据失败:", error);
    } finally {
      setLoading(false);
    }
  };

  const openExtractDialog = (type: string) => {
    setExtractType(type);
    setExtractUrl("");
    setExtractContent("");
    setExtractResult(null);
    setExtractDialogOpen(true);
  };

  const handleExtract = async () => {
    if (!extractUrl && !extractContent) {
      toast.error("请输入URL或粘贴内容");
      return;
    }

    setExtracting(true);
    setExtractResult(null);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: extractType,
          url: extractUrl || undefined,
          content: extractContent || undefined,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setExtractResult(data.data);
        toast.success("提取成功！");
        loadStats();
      } else {
        toast.error(data.error || "提取失败");
      }
    } catch (error: any) {
      console.error("提取失败:", error);
      toast.error(error.message || "提取失败");
    } finally {
      setExtracting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("已复制到剪贴板");
  };

  const downloadAsFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("文件下载成功");
  };

  const renderResult = () => {
    if (!extractResult) return null;

    const { type, data, metadata } = extractResult;

    switch (type) {
      case "text":
        return (
          <div className="space-y-4">
            {metadata?.title && (
              <div>
                <Label className="text-muted-foreground">标题</Label>
                <p className="font-medium">{metadata.title}</p>
              </div>
            )}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-muted-foreground">正文内容</Label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyToClipboard(data)}
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <ScrollArea className="h-[300px] rounded border p-4">
                <pre className="whitespace-pre-wrap text-sm">{data}</pre>
              </ScrollArea>
            </div>
          </div>
        );

      case "image":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>找到 {data.length} 张图片</Label>
              <Button data-testid="extract-export"
                variant="outline"
                size="sm"
                onClick={() => downloadAsFile(JSON.stringify(data, null, 2), "images.json")}
              >
                <Download className="h-4 w-4 mr-2" />
                导出列表
              </Button>
            </div>
            <ScrollArea className="h-[300px]">
              <div className="grid grid-cols-2 gap-4">
                {data.map((img: any, i: number) => (
                  <div key={i} className="rounded border p-2">
                    <img 
                      src={img.src} 
                      alt={img.alt || `图片 ${i + 1}`}
                      className="w-full h-32 object-cover rounded mb-2"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/placeholder.png";
                      }}
                    />
                    <p className="text-xs text-muted-foreground truncate">{img.alt || "无描述"}</p>
                    <p className="text-xs text-muted-foreground">{img.width}x{img.height}</p>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        );

      case "video":
        return (
          <div className="space-y-4">
            <Label>找到 {data.length} 个视频</Label>
            <ScrollArea className="h-[300px]">
              <div className="space-y-4">
                {data.map((video: any, i: number) => (
                  <div key={i} className="rounded border p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Video className="h-4 w-4 text-amber-500" />
                      <Badge variant="outline">{video.type}</Badge>
                    </div>
                    {video.type === "video" ? (
                      <div>
                        <p className="text-sm font-medium">视频源：</p>
                        {video.sources.map((src: string, j: number) => (
                          <code key={j} className="block text-xs bg-muted p-2 rounded mt-1 break-all">
                            {src}
                          </code>
                        ))}
                      </div>
                    ) : (
                      <code className="block text-xs bg-muted p-2 rounded break-all">
                        {video.src}
                      </code>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        );

      case "table":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>找到 {data.length} 个表格</Label>
              <Button data-testid="extract-export-2"
                variant="outline"
                size="sm"
                onClick={() => downloadAsFile(JSON.stringify(data, null, 2), "tables.json")}
              >
                <Download className="h-4 w-4 mr-2" />
                导出JSON
              </Button>
            </div>
            <ScrollArea className="h-[300px]">
              <div className="space-y-4">
                {data.map((table: any, i: number) => (
                  <div key={i} className="rounded border p-4">
                    <p className="font-medium mb-2">表格 {i + 1} ({table.rowCount} 行)</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr className="bg-muted">
                            {table.headers.map((h: string, j: number) => (
                              <th key={j} className="border px-2 py-1 text-left">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.rows.slice(0, 5).map((row: any, j: number) => (
                            <tr key={j}>
                              {Object.values(row).map((cell: any, k: number) => (
                                <td key={k} className="border px-2 py-1">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {table.rows.length > 5 && (
                      <p className="text-xs text-muted-foreground mt-2">
                        仅显示前5行，共 {table.rows.length} 行
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        );

      case "pdf":
        return (
          <div className="space-y-4">
            <div className="p-4 rounded border bg-muted/50">
              <p className="font-medium">{data.message}</p>
              {data.pdfLinks && data.pdfLinks.length > 0 && (
                <div className="mt-4 space-y-2">
                  <Label>PDF链接：</Label>
                  {data.pdfLinks.map((link: any, i: number) => (
                    <div key={i} className="flex items-center gap-2">
                      <FileDown className="h-4 w-4 text-red-500" />
                      <a 
                        href={link.url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-primary hover:underline text-sm"
                      >
                        {link.text || link.url}
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case "structured":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>结构化数据</Label>
              <Button data-testid="extract-export-3"
                variant="outline"
                size="sm"
                onClick={() => downloadAsFile(JSON.stringify(data, null, 2), "structured.json")}
              >
                <Download className="h-4 w-4 mr-2" />
                导出JSON
              </Button>
            </div>
            <ScrollArea className="h-[300px]">
              <pre className="text-xs bg-muted p-4 rounded overflow-auto">
                {JSON.stringify(data, null, 2)}
              </pre>
            </ScrollArea>
          </div>
        );

      default:
        return (
          <pre className="text-xs bg-muted p-4 rounded overflow-auto">
            {JSON.stringify(data, null, 2)}
          </pre>
        );
    }
  };

  if (loading) {
    return (
      <MainLayout title="内容提取">
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </MainLayout>
    );
  }

  // 403：无权限时给出明确提示，而不是留一个空白页
  if (hasForbidden) {
    return (
      <MainLayout title="内容提取">
        <NoPermission
          resource={latest?.url}
          message={latest?.message}
          required={latest?.required}
        />
      </MainLayout>
    );
  }

  return (
    <MainLayout title="内容提取">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => openExtractDialog("text")}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <FileText className="h-6 w-6 text-blue-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats?.byType.article || 0}</p>
                  <p className="text-sm text-muted-foreground">文章</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => openExtractDialog("image")}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-green-500/10">
                  <Image className="h-6 w-6 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats?.byType.image || 0}</p>
                  <p className="text-sm text-muted-foreground">图片</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => openExtractDialog("video")}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-amber-500/10">
                  <Video className="h-6 w-6 text-amber-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{stats?.byType.video || 0}</p>
                  <p className="text-sm text-muted-foreground">视频</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => openExtractDialog("table")}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-500/10">
                  <Table className="h-6 w-6 text-purple-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{(stats?.byType.table || 0) + (stats?.byType.pdf || 0)}</p>
                  <p className="text-sm text-muted-foreground">表格/PDF</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 功能卡片 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>提取类型</CardTitle>
                <CardDescription>选择要提取的内容类型，输入URL或粘贴内容</CardDescription>
              </div>
              <Button data-testid="extract-refresh" variant="outline" size="sm" onClick={loadStats}>
                <RefreshCw className="h-4 w-4 mr-2" />
                刷新统计
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {Object.entries(EXTRACT_TYPES).map(([key, { label, icon: Icon, description, color, bgColor }]) => (
                <div
                  key={key}
                  onClick={() => openExtractDialog(key)}
                  className="p-4 rounded-lg border hover:border-primary hover:bg-muted/50 cursor-pointer transition-all group"
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg ${bgColor}`}>
                      <Icon className={`h-5 w-5 ${color}`} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-medium group-hover:text-primary transition-colors">{label}</h3>
                      <p className="text-xs text-muted-foreground mt-1">{description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 最近文档 */}
        {stats?.recentDocuments && stats.recentDocuments.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>最近提取记录</CardTitle>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span>总计: {stats.total} 个文档</span>
                <span className="flex items-center gap-1">
                  <CheckCircle className="h-3 w-3 text-green-500" />
                  {stats.byStatus.completed} 已完成
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3 text-yellow-500" />
                  {stats.byStatus.pending} 待处理
                </span>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[200px]">
                <div className="space-y-2">
                  {stats.recentDocuments.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50">
                      <div className="flex items-center gap-3">
                        <File className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="font-medium truncate max-w-[300px]">{doc.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {doc.createdAt ? new Date(doc.createdAt).toLocaleString("zh-CN") : "-"}
                          </p>
                        </div>
                      </div>
                      <Badge variant={doc.status === "completed" ? "default" : "outline"}>
                        {doc.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        {/* 提取对话框 */}
        <Dialog open={extractDialogOpen} onOpenChange={setExtractDialogOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {EXTRACT_TYPES[extractType as keyof typeof EXTRACT_TYPES] && (
                  <>
                    {(() => {
                      const TypeIcon = EXTRACT_TYPES[extractType as keyof typeof EXTRACT_TYPES].icon;
                      return <TypeIcon className="h-5 w-5 text-primary" />;
                    })()}
                    {EXTRACT_TYPES[extractType as keyof typeof EXTRACT_TYPES].label}
                  </>
                )}
              </DialogTitle>
              <DialogDescription>
                {EXTRACT_TYPES[extractType as keyof typeof EXTRACT_TYPES]?.description}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 flex-1 overflow-auto">
              {/* 类型选择 */}
              <div className="space-y-2">
                <Label>提取类型</Label>
                <Select value={extractType} onValueChange={setExtractType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(EXTRACT_TYPES).map(([key, { label, icon: Icon, color }]) => (
                      <SelectItem key={key} value={key}>
                        <div className="flex items-center gap-2">
                          <Icon className={`h-4 w-4 ${color}`} />
                          {label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* URL输入 */}
              <div className="space-y-2">
                <Label>网页URL</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://example.com/article"
                    value={extractUrl}
                    onChange={(e) => setExtractUrl(e.target.value)}
                    className="flex-1"
                  />
                  <Button 
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.readText().then(text => {
                        if (text.startsWith('http')) {
                          setExtractUrl(text);
                          toast.success("已从剪贴板粘贴URL");
                        }
                      });
                    }}
                  >
                    粘贴
                  </Button>
                </div>
              </div>

              {/* 内容输入 */}
              <div className="space-y-2">
                <Label>或粘贴内容</Label>
                <Textarea
                  placeholder="粘贴要提取的文本内容..."
                  value={extractContent}
                  onChange={(e) => setExtractContent(e.target.value)}
                  rows={4}
                />
              </div>

              {/* 提取按钮 */}
              <Button 
                onClick={handleExtract} 
                disabled={extracting || (!extractUrl && !extractContent)}
                className="w-full"
              >
                {extracting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    正在提取...
                  </>
                ) : (
                  <>
                    <FileDown className="h-4 w-4 mr-2" />
                    开始提取
                  </>
                )}
              </Button>

              {/* 提取结果 */}
              {extractResult && (
                <div className="border-t pt-4 mt-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-medium flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      提取结果
                    </h3>
                    {extractResult.metadata && (
                      <p className="text-xs text-muted-foreground">
                        提取时间: {new Date(extractResult.metadata.extractedAt).toLocaleString("zh-CN")}
                      </p>
                    )}
                  </div>
                  {renderResult()}
                </div>
              )}
            </div>

            <DialogFooter className="border-t pt-4">
              <Button data-testid="extract-close" variant="outline" onClick={() => setExtractDialogOpen(false)}>
                关闭
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
