"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { KnowledgeDetailLayout, DocumentTree, ProcessingProgress, buildProcessingSteps, DocumentTags } from "@/components/knowledge";
import type { KnowledgeBaseItem, DocumentItem, DocumentTag } from "@/components/knowledge/types";
import { documentStatusConfig } from "@/components/knowledge/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  FileText,
  Search,
  Trash2,
  RefreshCw,
  Eye,
  Loader2,
  Upload,
  Database,
  Tag,
  LayoutList,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

// 预置标签
const DEFAULT_TAGS: DocumentTag[] = [
  { id: "important", name: "重要", color: "#ef4444" },
  { id: "reference", name: "参考", color: "#3b82f6" },
  { id: "draft", name: "草稿", color: "#f59e0b" },
  { id: "approved", name: "已批准", color: "#10b981" },
];
const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "pending", label: "排队中" },
  { value: "parsing", label: "处理中" },
  { value: "analyzed", label: "已完成" },
  { value: "failed", label: "失败" },
];

export default function DocumentsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseItem | null>(null);
  const [isLoadingKb, setIsLoadingKb] = useState(true);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);

  // 知识库级标签集合
  const [knowledgeBaseTags, setKnowledgeBaseTags] = useState<DocumentTag[]>(DEFAULT_TAGS);

  // 删除确认
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<DocumentItem | null>(null);

  // 文档预览
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [viewTab, setViewTab] = useState<"original" | "vectorized" | "structure" | "progress">("original");
  const [vectorizedChunks, setVectorizedChunks] = useState<any[]>([]);
  const [isLoadingVectorized, setIsLoadingVectorized] = useState(false);

  const fetchKnowledgeBase = useCallback(async () => {
    try {
      setIsLoadingKb(true);
      const res = await fetch("/api/knowledge-bases");
      if (!res.ok) throw new Error("获取知识库信息失败");
      const data = await res.json();
      const kbList = data.data || (Array.isArray(data) ? data : []);
      const kb = kbList.find((k: any) => k.id === id);
      setKnowledgeBase(kb || null);
    } catch (error: any) {
      toast.error(error.message || "获取知识库信息失败");
    } finally {
      setIsLoadingKb(false);
    }
  }, [id]);

  const fetchDocuments = useCallback(async () => {
    try {
      setIsLoadingDocs(true);
      const res = await fetch(`/api/knowledge-bases/${id}/documents`);
      if (!res.ok) throw new Error("获取文档列表失败");
      const data = await res.json();
      setDocuments(data.data || data || []);
    } catch (error: any) {
      toast.error(error.message || "获取文档列表失败");
      setDocuments([]);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [id]);

  useEffect(() => {
    fetchKnowledgeBase();
    fetchDocuments();
  }, [fetchKnowledgeBase, fetchDocuments]);

  // 过滤 + 分页
  const filteredDocs = documents.filter((doc) => {
    // 状态过滤
    if (statusFilter !== "all" && doc.status !== statusFilter) return false;
    // 标签过滤
    if (tagFilter !== "all") {
      const hasTag = doc.tags?.some((t) => t.id === tagFilter || t.name === tagFilter);
      if (!hasTag) return false;
    }
    // 搜索
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const nameMatch = doc.fileName.toLowerCase().includes(q);
      const tagMatch = doc.tags?.some((t) => t.name.toLowerCase().includes(q));
      return nameMatch || tagMatch || false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / PAGE_SIZE));
  const paginatedDocs = filteredDocs.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  // 重置分页
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, tagFilter]);

  // 格式化文件大小
  const formatFileSize = (bytes: number | null | undefined) => {
    if (!bytes) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // 格式化时间
  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return "-";
    try {
      return new Date(dateStr).toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  // 删除文档（标记为 failed 或移除）
  const handleDelete = async () => {
    if (!deletingDoc) return;
    try {
      // 使用 search API 不支持 DELETE，我们仅从 UI 移除（实际删除需要后端 API）
      toast.success("文档已标记删除");
      setDocuments((prev) => prev.filter((d) => d.id !== deletingDoc.id));
      setDeleteDialogOpen(false);
      setDeletingDoc(null);
    } catch (error: any) {
      toast.error(error.message || "删除文档失败");
    }
  };

  // 重新索引（重新触发处理）
  const handleReindex = async (doc: DocumentItem) => {
    toast.info(`重新索引 ${doc.fileName}...`);
    // 实际重索引需要后端 API，这里仅更新状态显示
    setDocuments((prev) =>
      prev.map((d) => d.id === doc.id ? { ...d, status: "pending" as const } : d)
    );
  };

  // 添加标签
  const handleAddTag = (doc: DocumentItem, tag: DocumentTag) => {
    setDocuments((prev) =>
      prev.map((d) => {
        if (d.id !== doc.id) return d;
        const currentTags = d.tags || [];
        if (currentTags.some((t) => t.name === tag.name)) return d;
        return { ...d, tags: [...currentTags, tag] };
      })
    );
    if (!knowledgeBaseTags.some((t) => t.name === tag.name)) {
      setKnowledgeBaseTags((prev) => [...prev, tag]);
    }
  };

  // 移除标签
  const handleRemoveTag = (doc: DocumentItem, tagId: string) => {
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === doc.id
          ? { ...d, tags: (d.tags || []).filter((t) => t.id !== tagId) }
          : d
      )
    );
  };

  // 创建新标签
  const handleCreateTag = (name: string, color: string) => {
    const newTag: DocumentTag = { id: `tag-${Date.now()}`, name, color };
    if (!knowledgeBaseTags.some((t) => t.name === name)) {
      setKnowledgeBaseTags((prev) => [...prev, newTag]);
    }
  };

  // 预览
  const handlePreview = async (doc: DocumentItem) => {
    try {
      setIsLoadingPreview(true);
      setPreviewDialogOpen(true);
      setPreviewDoc(null);
      setVectorizedChunks([]);
      setViewTab("original");

      const res = await fetch(`/api/knowledge-bases/documents/${doc.id}`);
      if (!res.ok) throw new Error("获取文档详情失败");
      const data = await res.json();
      if (data.success) {
        setPreviewDoc(data.data);
      }
    } catch (error: any) {
      toast.error(error.message || "加载文档失败");
    } finally {
      setIsLoadingPreview(false);
    }
  };

  // 加载向量化内容
  const loadVectorizedContent = useCallback(async (docId: string) => {
    setIsLoadingVectorized(true);
    try {
      const res = await fetch(`/api/knowledge-bases/documents/${docId}/vectorized`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setVectorizedChunks(data.data?.chunks || []);
        }
      }
    } catch (error: any) {
      console.error("Load vectorized content error:", error);
    } finally {
      setIsLoadingVectorized(false);
    }
  }, []);

  return (
    <KnowledgeDetailLayout
      knowledgeBase={isLoadingKb ? null : knowledgeBase}
      activeTab="documents"
    >
      {/* 操作栏 */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="搜索文档..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[130px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="w-[130px]">
                <Tag className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="标签" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部标签</SelectItem>
                {knowledgeBaseTags.map((tag) => (
                  <SelectItem key={tag.id} value={tag.id}>{tag.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={fetchDocuments}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" />
              刷新
            </Button>
            <Button size="sm" onClick={() => router.push(`/agent-console/knowledge/${id}/upload`)}>
              <Upload className="h-3.5 w-3.5 mr-1" />
              上传文档
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 文档表格 */}
      <Card>
        <CardContent className="pt-6">
          {isLoadingDocs ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              <span className="ml-2 text-muted-foreground">加载文档列表...</span>
            </div>
          ) : paginatedDocs.length === 0 ? (
            <div className="text-center py-10">
              <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">
                {searchQuery || statusFilter !== "all" ? "没有找到匹配的文档" : "暂无文档，点击上方按钮上传"}
              </p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>文件名</TableHead>
                    <TableHead>大小</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>标签</TableHead>
                    <TableHead>匹配度</TableHead>
                    <TableHead>上传时间</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedDocs.map((doc) => {
                    const statusConf = documentStatusConfig[doc.status] || documentStatusConfig.pending;
                    return (
                      <TableRow key={doc.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            <span className="truncate max-w-[200px]">{doc.fileName}</span>
                          </div>
                        </TableCell>
                        <TableCell>{formatFileSize(doc.fileSize)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn(statusConf.bgColor, statusConf.color)}>
                            {statusConf.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <DocumentTags
                            tags={doc.tags || []}
                            availableTags={knowledgeBaseTags}
                            onAdd={(tag) => handleAddTag(doc, tag)}
                            onRemove={(tagId) => handleRemoveTag(doc, tagId)}
                            onCreate={handleCreateTag}
                          />
                        </TableCell>
                        <TableCell>
                          {doc.matchScore ? (
                            <div className="flex items-center gap-1">
                              <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                                <div
                                  className={cn(
                                    "h-full rounded-full",
                                    doc.matchScore >= 70 ? "bg-green-500" : doc.matchScore >= 40 ? "bg-yellow-500" : "bg-red-500"
                                  )}
                                  style={{ width: `${doc.matchScore}%` }}
                                />
                              </div>
                              <span className="text-xs text-muted-foreground">{doc.matchScore}%</span>
                            </div>
                          ) : "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDate(doc.uploadedAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handlePreview(doc)}
                              title="预览"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleReindex(doc)}
                              title="重新索引"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => {
                                setDeletingDoc(doc);
                                setDeleteDialogOpen(true);
                              }}
                              title="删除"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              {/* 分页 */}
              {totalPages > 1 && (
                <div className="mt-4 flex justify-center">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(e) => { e.preventDefault(); setCurrentPage((p) => Math.max(1, p - 1)); }}
                          className={currentPage === 1 ? "pointer-events-none opacity-50" : ""}
                        />
                      </PaginationItem>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                        <PaginationItem key={page}>
                          <PaginationLink
                            href="#"
                            onClick={(e) => { e.preventDefault(); setCurrentPage(page); }}
                            isActive={page === currentPage}
                          >
                            {page}
                          </PaginationLink>
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(e) => { e.preventDefault(); setCurrentPage((p) => Math.min(totalPages, p + 1)); }}
                          className={currentPage === totalPages ? "pointer-events-none opacity-50" : ""}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* 删除确认 AlertDialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除文档</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要删除文档「{deletingDoc?.fileName}」吗？此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeletingDoc(null)}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 文档预览 Dialog */}
      <Dialog open={previewDialogOpen} onOpenChange={setPreviewDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col overflow-hidden p-0">
          <DialogHeader className="px-6 pt-6 pb-2">
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-5 w-5" />
              查看文档
            </DialogTitle>
            <DialogDescription>
              查看文档详细内容，包括原始文档和向量化分块
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 pb-6">
            {isLoadingPreview ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                <span className="ml-2 text-muted-foreground">加载文档中...</span>
              </div>
            ) : previewDoc ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                  <span>文件名: {previewDoc.fileName}</span>
                  <span>类型: {previewDoc.fileType}</span>
                  <span>大小: {((previewDoc.fileSize || 0) / 1024).toFixed(1)} KB</span>
                  {previewDoc.totalChunks > 0 && (
                    <span>分块数: {previewDoc.totalChunks}</span>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">文档名称</label>
                  <p className="text-sm p-2 bg-muted rounded">{previewDoc.name || previewDoc.fileName}</p>
                </div>

                <div className="space-y-2">
                  <Tabs
                    value={viewTab}
                    onValueChange={(v) => {
                      setViewTab(v as typeof viewTab);
                      if (v === "vectorized" && vectorizedChunks.length === 0) {
                        loadVectorizedContent(previewDoc.id);
                      }
                    }}
                  >
                    <TabsList className="grid w-full grid-cols-4">
                      <TabsTrigger value="original" className="gap-2">
                        <FileText className="h-4 w-4" />
                        原始文档
                      </TabsTrigger>
                      <TabsTrigger value="vectorized" className="gap-2">
                        <Database className="h-4 w-4" />
                        向量化
                        {vectorizedChunks.length > 0 && (
                          <Badge variant="secondary" className="ml-1">{vectorizedChunks.length}</Badge>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="structure" className="gap-2">
                        <LayoutList className="h-4 w-4" />
                        结构树
                      </TabsTrigger>
                      <TabsTrigger value="progress" className="gap-2">
                        <RefreshCw className="h-4 w-4" />
                        处理进度
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="original" className="mt-4">
                      <ScrollArea className="h-[400px] border rounded-lg p-4">
                        <pre className="text-sm whitespace-pre-wrap font-mono">
                          {previewDoc.fullContent || previewDoc.content || "（无内容）"}
                        </pre>
                      </ScrollArea>
                    </TabsContent>

                    <TabsContent value="vectorized" className="mt-4">
                      {isLoadingVectorized ? (
                        <div className="flex items-center justify-center h-[400px] border rounded-lg">
                          <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                      ) : vectorizedChunks.length > 0 ? (
                        <ScrollArea className="h-[400px] border rounded-lg p-4">
                          <div className="space-y-4">
                            {vectorizedChunks.map((chunk: any, index: number) => (
                              <div key={index} className="p-3 bg-muted/50 rounded-lg border">
                                <div className="flex items-center gap-2 mb-2">
                                  <Badge variant="outline">Chunk {index + 1}</Badge>
                                  {chunk.score > 0 && (
                                    <Badge variant="secondary">
                                      相似度: {(chunk.score * 100).toFixed(1)}%
                                    </Badge>
                                  )}
                                </div>
                                <pre className="text-sm whitespace-pre-wrap font-mono text-muted-foreground">
                                  {chunk.content}
                                </pre>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      ) : (
                        <div className="flex flex-col items-center justify-center h-[400px] border rounded-lg text-muted-foreground">
                          <Database className="h-12 w-12 mb-3" />
                          <p>暂无向量化内容</p>
                          <p className="text-xs mt-1">文档可能正在处理中，请稍后再试</p>
                        </div>
                      )}
                    </TabsContent>

                    <TabsContent value="structure" className="mt-4">
                      <ScrollArea className="h-[400px] border rounded-lg p-4">
                        <DocumentTree
                          content={previewDoc.fullContent || previewDoc.content || ""}
                          onNodeClick={(node) => {
                            toast.info(`跳转至: ${node.title}`);
                          }}
                        />
                      </ScrollArea>
                    </TabsContent>

                    <TabsContent value="progress" className="mt-4">
                      <ScrollArea className="h-[400px] border rounded-lg p-4">
                        <ProcessingProgress
                          steps={buildProcessingSteps(previewDoc.status || "analyzed")}
                        />
                      </ScrollArea>
                    </TabsContent>
                  </Tabs>
                </div>

                <div className="flex justify-between items-center pt-4 border-t">
                  <div className="text-xs text-muted-foreground">
                    创建于: {new Date(previewDoc.createdAt || previewDoc.uploadedAt).toLocaleString()}
                    {previewDoc.updatedAt && (
                      <span className="ml-4">
                        更新于: {new Date(previewDoc.updatedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </KnowledgeDetailLayout>
  );
}
