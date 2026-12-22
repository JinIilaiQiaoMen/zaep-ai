"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  BookOpen,
  FileText,
  Search,
  Plus,
  Upload,
  Bot,
  Globe,
  File,
  Trash2,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Download,
  ExternalLink,
  X,
  FilePlus,
  Link,
  Database,
  Eye,
  Edit,
  Pencil,
  Save,
  FolderPlus,
  Settings,
} from "lucide-react";
import { useState, useCallback, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";

interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  documentCount: number;
  type: "general" | "specific";
  createdAt: string;
  updatedAt?: string;
}

interface Document {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  size: number;
  fileSize?: number;
  tableName: string;
  knowledgeBaseId?: string;
  createdAt: string;
  content?: string;
  fullContent?: string;
  updatedAt?: string;
}

interface VectorizedChunk {
  doc_id: string;
  content: string;
  score: number;
}

interface SearchResult {
  id: string;
  content: string;
  score: number;
  tableName: string;
}

// 示例知识库数据
const sampleKnowledgeBases: KnowledgeBase[] = [
  {
    id: "1",
    name: "企业知识库",
    description: "企业通用知识文档",
    documentCount: 320,
    type: "general",
    createdAt: "2024-01-15",
  },
  {
    id: "2",
    name: "产品知识库",
    description: "产品相关文档和手册",
    documentCount: 180,
    type: "specific",
    createdAt: "2024-02-20",
  },
  {
    id: "3",
    name: "技术文档库",
    description: "技术规范和API文档",
    documentCount: 450,
    type: "specific",
    createdAt: "2024-03-01",
  },
  {
    id: "4",
    name: "客服FAQ库",
    description: "常见问题解答",
    documentCount: 306,
    type: "specific",
    createdAt: "2024-03-05",
  },
];

// 支持的文件格式
const SUPPORTED_FORMATS = ["txt", "md", "csv", "json", "html", "xml", "text", "pdf", "docx", "doc", "xlsx", "xls"];
const ACCEPT_FILE_TYPES = ".txt,.md,.csv,.json,.html,.xml,.text,.pdf,.docx,.doc,.xlsx,.xls,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

export default function KnowledgePage() {
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [selectedKB, setSelectedKB] = useState<KnowledgeBase | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [newDocName, setNewDocName] = useState("");
  const [newDocContent, setNewDocContent] = useState("");
  const [newDocUrl, setNewDocUrl] = useState("");
  const [activeTab, setActiveTab] = useState("upload");
  
  // 查看/编辑文档状态
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentDoc, setCurrentDoc] = useState<Document | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editName, setEditName] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  
  // 向量化内容状态
  const [vectorizedChunks, setVectorizedChunks] = useState<VectorizedChunk[]>([]);
  const [isLoadingVectorized, setIsLoadingVectorized] = useState(false);
  const [viewTab, setViewTab] = useState<"original" | "vectorized">("original");
  
  // 知识库管理状态
  const [isKBDialogOpen, setIsKBDialogOpen] = useState(false);
  const [isKBEditMode, setIsKBEditMode] = useState(false);
  const [editingKB, setEditingKB] = useState<KnowledgeBase | null>(null);
  const [kbName, setKbName] = useState("");
  const [kbDescription, setKbDescription] = useState("");
  const [kbType, setKbType] = useState<"general" | "specific">("general");
  const [kbFormError, setKbFormError] = useState("");
  const [isKBSaving, setIsKBSaving] = useState(false);
  const [isKBDeleting, setIsKBDeleting] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  // 加载知识库列表
  const loadKnowledgeBases = useCallback(async () => {
    try {
      const response = await fetch("/api/knowledge/bases");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setKnowledgeBases(data.knowledgeBases);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Load knowledge bases error:", error);
    }
  }, []);

  // 加载文档列表
  const loadDocuments = useCallback(async () => {
    try {
      const response = await fetch("/api/knowledge/documents");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setDocuments(data.documents);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Load documents error:", error);
    }
  }, []);

  // 页面加载时获取数据
  useEffect(() => {
    loadKnowledgeBases();
    loadDocuments();
  }, [loadKnowledgeBases, loadDocuments]);

  const handleViewDocument = useCallback(async (docId: string, edit: boolean = false) => {
    try {
      const response = await fetch(`/api/knowledge/documents/${docId}`);
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setCurrentDoc(data.document);
          setEditContent(data.document.fullContent || data.document.content || "");
          setEditName(data.document.name);
          setIsEditMode(edit);
          setViewTab("original");
          setVectorizedChunks([]);
          setIsViewDialogOpen(true);
          
          loadVectorizedContent(docId);
        }
      }
    } catch (error) {
      console.error("[Knowledge] View document error:", error);
    }
  }, []);

  // 加载向量化内容
  const loadVectorizedContent = useCallback(async (docId: string) => {
    setIsLoadingVectorized(true);
    try {
      const response = await fetch(`/api/knowledge/documents/${docId}/vectorized`);
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setVectorizedChunks(data.chunks || []);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Load vectorized content error:", error);
    } finally {
      setIsLoadingVectorized(false);
    }
  }, []);

  // 打开创建知识库对话框
  const handleOpenCreateKB = useCallback(() => {
    setIsKBEditMode(false);
    setEditingKB(null);
    setKbName("");
    setKbDescription("");
    setKbType("general");
    setIsKBDialogOpen(true);
  }, []);

  // 打开编辑知识库对话框
  const handleOpenEditKB = useCallback((kb: KnowledgeBase) => {
    setIsKBEditMode(true);
    setEditingKB(kb);
    setKbName(kb.name);
    setKbDescription(kb.description);
    setKbType(kb.type);
    setIsKBDialogOpen(true);
  }, []);

  // 保存知识库（创建或更新）
  const handleSaveKB = useCallback(async () => {
    if (!kbName.trim()) {
      return;
    }

    setIsKBSaving(true);
    try {
      const url = "/api/knowledge/bases";
      const method = isKBEditMode ? "PUT" : "POST";
      const body = isKBEditMode
        ? { id: editingKB?.id, name: kbName, description: kbDescription, type: kbType }
        : { name: kbName, description: kbDescription, type: kbType };

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          loadKnowledgeBases();
          setIsKBDialogOpen(false);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Save KB error:", error);
    } finally {
      setIsKBSaving(false);
    }
  }, [isKBEditMode, editingKB, kbName, kbDescription, kbType, loadKnowledgeBases]);

  // 删除知识库
  const handleDeleteKB = useCallback(async (kbId: string) => {
    if (!confirm("确定要删除此知识库吗？文档不会被删除。")) {
      return;
    }

    setIsKBDeleting(kbId);
    try {
      const response = await fetch(`/api/knowledge/bases?id=${kbId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setKnowledgeBases(prev => prev.filter(kb => kb.id !== kbId));
        if (selectedKB?.id === kbId) {
          setSelectedKB(null);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Delete KB error:", error);
    } finally {
      setIsKBDeleting(null);
    }
  }, [selectedKB]);

  // 保存文档编辑
  const handleSaveDocument = useCallback(async () => {
    if (!currentDoc) return;
    
    setIsSaving(true);
    try {
      const response = await fetch(`/api/knowledge/documents/${currentDoc.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          content: editContent,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // 更新列表中的文档
          setDocuments(prev => prev.map(d => 
            d.id === currentDoc.id 
              ? { ...d, name: editName, content: editContent, updatedAt: data.document.updatedAt }
              : d
          ));
          setCurrentDoc(data.document);
          setIsEditMode(false);
        }
      }
    } catch (error) {
      console.error("[Knowledge] Save document error:", error);
    } finally {
      setIsSaving(false);
    }
  }, [currentDoc, editName, editContent]);

  // 删除文档
  const handleDeleteDocument = useCallback(async (docId: string) => {
    if (!confirm("确定要删除此文档吗？")) return;
    
    setIsDeleting(docId);
    try {
      const response = await fetch(`/api/knowledge/documents/${docId}`, {
        method: "DELETE",
      });

      if (response.ok) {
        setDocuments(prev => prev.filter(d => d.id !== docId));
      }
    } catch (error) {
      console.error("[Knowledge] Delete document error:", error);
    } finally {
      setIsDeleting(null);
    }
  }, []);

  // 计算统计数据
  const totalDocuments = knowledgeBases.reduce((sum, kb) => sum + kb.documentCount, 0);
  const totalKBs = knowledgeBases.length;
  const linkedAgents = 89;
  const totalSize = "2.5GB";

  // 按选中的知识库筛选文档
  const filteredDocuments = selectedKB
    ? documents.filter(doc => doc.knowledgeBaseId === selectedKB.id)
    : documents;

  // 搜索知识库
  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setSearchResults([]);

    try {
      const response = await fetch(
        `/api/knowledge?query=${encodeURIComponent(searchQuery)}&topK=10&minScore=0`
      );

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSearchResults(data.results);
        } else {
          setSearchResults([]);
        }
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, [searchQuery]);

  // 上传文件
  const handleFileUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setUploadError("");
    setUploadSuccess("");
    setUploadProgress(10);

    const file = files[0];
    const fileExtension = file.name.split(".").pop()?.toLowerCase() || "";

    console.log("[Knowledge Upload] File info:", {
      name: file.name,
      type: file.type,
      extension: fileExtension,
      size: file.size,
    });

    // 检查文件格式（放宽检查，让后端处理更多格式）
    if (!SUPPORTED_FORMATS.includes(fileExtension)) {
      setUploadError(`不支持的文件格式 "${fileExtension}"。支持的格式: ${SUPPORTED_FORMATS.join(", ")}`);
      setIsUploading(false);
      setUploadProgress(0);
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("documentName", newDocName || file.name.replace(/\.[^/.]+$/, ""));
      // 使用固定的英文表名，SDK不支持中文表名
      formData.append("tableName", "coze_doc_knowledge");
      // 关联知识库ID
      formData.append("knowledgeBaseId", selectedKB?.id || "kb_default");

      setUploadProgress(30);

      const response = await fetch("/api/knowledge/upload", {
        method: "POST",
        body: formData,
      });

      setUploadProgress(70);

      const data = await response.json();

      if (response.ok && data.success) {
        setUploadSuccess(`文件 "${file.name}" 已成功上传并向量化处理`);
        setUploadProgress(100);

        // 刷新知识库列表和文档列表
        loadKnowledgeBases();
        loadDocuments();

        setNewDocName("");
        setTimeout(() => {
          setIsAddDialogOpen(false);
          setUploadSuccess("");
          setUploadProgress(0);
        }, 2000);
      } else {
        setUploadError(data.error || "上传失败");
        setUploadProgress(0);
      }
    } catch (error) {
      console.error("Upload error:", error);
      setUploadError("上传失败，请重试");
      setUploadProgress(0);
    } finally {
      setIsUploading(false);
    }
  }, [newDocName, selectedKB, loadKnowledgeBases, loadDocuments]);

  // 添加URL
  const handleAddUrl = useCallback(async () => {
    if (!newDocUrl.trim()) return;

    setIsUploading(true);
    setUploadError("");
    setUploadSuccess("");

    try {
      const response = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: newDocUrl,
          tableName: "coze_doc_knowledge",
          knowledgeBaseId: selectedKB?.id || "kb_default",
          documentName: newDocName || newDocUrl,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setUploadSuccess("URL内容已成功添加到知识库");
        setNewDocUrl("");
        
        // 刷新知识库列表和文档列表
        loadKnowledgeBases();
        loadDocuments();
        
        setTimeout(() => {
          setIsAddDialogOpen(false);
          setUploadSuccess("");
        }, 2000);
      } else {
        setUploadError(data.error || "添加失败");
      }
    } catch (error) {
      console.error("Add URL error:", error);
      setUploadError("添加失败，请重试");
    } finally {
      setIsUploading(false);
    }
  }, [newDocUrl, newDocName, selectedKB, loadKnowledgeBases, loadDocuments]);

  // 添加文本
  const handleAddText = useCallback(async () => {
    if (!newDocContent.trim()) return;

    setIsUploading(true);
    setUploadError("");
    setUploadSuccess("");

    try {
      const response = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: newDocContent,
          tableName: "coze_doc_knowledge",
          knowledgeBaseId: selectedKB?.id || "kb_default",
          documentName: newDocName || "文本文档",
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setUploadSuccess("内容已成功添加到知识库");
        setNewDocContent("");
        
        // 刷新知识库列表和文档列表
        loadKnowledgeBases();
        loadDocuments();
        
        setTimeout(() => {
          setIsAddDialogOpen(false);
          setUploadSuccess("");
        }, 2000);
      } else {
        setUploadError(data.error || "添加失败");
      }
    } catch (error) {
      console.error("Add text error:", error);
      setUploadError("添加失败，请重试");
    } finally {
      setIsUploading(false);
    }
  }, [newDocContent, newDocName, selectedKB, loadKnowledgeBases, loadDocuments]);

  // 拖拽上传
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    handleFileUpload(e.dataTransfer.files);
  };

  return (
    <MainLayout title="知识库管理">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{totalKBs}</p>
                  <p className="text-sm text-muted-foreground">知识库</p>
                </div>
                <BookOpen className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{totalDocuments.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">文档数</p>
                </div>
                <FileText className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{linkedAgents}</p>
                  <p className="text-sm text-muted-foreground">关联Agent</p>
                </div>
                <Bot className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{totalSize}</p>
                  <p className="text-sm text-muted-foreground">存储占用</p>
                </div>
                <Database className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {/* 知识库列表 */}
          <Card className="md:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>知识库列表</CardTitle>
                  <CardDescription>管理企业知识库</CardDescription>
                </div>
                <div className="flex gap-2">
                  {/* 新建知识库按钮 */}
                  <Dialog open={isKBDialogOpen} onOpenChange={(open) => {
                    setIsKBDialogOpen(open);
                    if (!open) {
                      setEditingKB(null);
                      setKbName("");
                      setKbDescription("");
                      setKbType("general");
                      setKbFormError("");
                    }
                  }}>
                    <DialogTrigger asChild>
                      <Button data-testid="knowledge-create" variant="outline" className="gap-2">
                        <Plus className="h-4 w-4" />
                        新建知识库
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle>{editingKB ? "编辑知识库" : "新建知识库"}</DialogTitle>
                        <DialogDescription>
                          {editingKB ? "修改知识库信息" : "创建一个新的知识库用于存储和管理文档"}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 pt-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium">名称 *</label>
                          <Input
                            placeholder="输入知识库名称"
                            value={kbName}
                            onChange={(e) => setKbName(e.target.value)}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">描述</label>
                          <Textarea
                            placeholder="输入知识库描述（可选）"
                            value={kbDescription}
                            onChange={(e) => setKbDescription(e.target.value)}
                            rows={3}
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">类型</label>
                          <Select value={kbType} onValueChange={(v) => setKbType(v as "general" | "specific")}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="general">通用知识库</SelectItem>
                              <SelectItem value="specific">专属知识库</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">
                            通用知识库：所有智能体可访问<br/>
                            专属知识库：仅特定智能体可访问
                          </p>
                        </div>
                        {kbFormError && (
                          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700">
                            <AlertTriangle className="h-4 w-4" />
                            <span className="text-sm">{kbFormError}</span>
                          </div>
                        )}
                        <div className="flex gap-2 pt-2">
                          <Button data-testid="knowledge-cancel"
                            variant="outline"
                            className="flex-1"
                            onClick={() => {
                              setIsKBDialogOpen(false);
                              setEditingKB(null);
                              setKbName("");
                              setKbDescription("");
                              setKbType("general");
                              setKbFormError("");
                            }}
                          >
                            取消
                          </Button>
                          <Button
                            className="flex-1"
                            onClick={handleSaveKB}
                            disabled={!kbName.trim() || isKBSaving}
                          >
                            {isKBSaving ? (
                              <>
                                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                                处理中...
                              </>
                            ) : (
                              editingKB ? "保存修改" : "创建知识库"
                            )}
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>

                  {/* 添加文档按钮 */}
                  <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                    <DialogTrigger asChild>
                      <Button data-testid="knowledge-add" className="gap-2">
                        <Plus className="h-4 w-4" />
                        添加文档
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl">
                      <DialogHeader>
                        <DialogTitle>添加文档到知识库</DialogTitle>
                      </DialogHeader>
                      <div className="pt-4">
                        <Tabs value={activeTab} onValueChange={setActiveTab}>
                          <TabsList className="grid w-full grid-cols-3">
                            <TabsTrigger value="upload" className="gap-2">
                              <Upload className="h-4 w-4" />
                              文件上传
                            </TabsTrigger>
                            <TabsTrigger value="url" className="gap-2">
                              <Link className="h-4 w-4" />
                              URL导入
                            </TabsTrigger>
                            <TabsTrigger value="text" className="gap-2">
                              <FilePlus className="h-4 w-4" />
                              文本输入
                            </TabsTrigger>
                          </TabsList>

                          <TabsContent value="upload" className="space-y-4 mt-4">
                            <div className="space-y-2">
                              <label className="text-sm font-medium">文档名称（可选）</label>
                              <Input
                                placeholder="为文档起一个名称"
                                value={newDocName}
                                onChange={(e) => setNewDocName(e.target.value)}
                              />
                            </div>
                            <div
                              ref={dropZoneRef}
                              onDragOver={handleDragOver}
                              onDrop={handleDrop}
                              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                              onClick={() => fileInputRef.current?.click()}
                            >
                              <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                              <p className="font-medium mb-2">点击或拖拽文件到此处上传</p>
                              <p className="text-sm text-muted-foreground mb-2">
                                支持格式: TXT, MD (Markdown), CSV, JSON, HTML, XML, PDF, DOCX, XLSX
                              </p>
                              <p className="text-xs text-muted-foreground">
                                最大文件大小: 10MB
                              </p>
                              <input
                                ref={fileInputRef}
                                type="file"
                                accept={ACCEPT_FILE_TYPES}
                                className="hidden"
                                onChange={(e) => handleFileUpload(e.target.files)}
                              />
                            </div>
                            {isUploading && activeTab === "upload" && (
                              <div className="space-y-2">
                                <Progress value={uploadProgress} />
                                <p className="text-sm text-muted-foreground text-center">
                                  正在上传并向量化处理...
                                </p>
                              </div>
                            )}
                          </TabsContent>

                          <TabsContent value="url" className="space-y-4 mt-4">
                            <div className="space-y-2">
                              <label className="text-sm font-medium">网页URL</label>
                              <Input
                                placeholder="https://example.com/document"
                                value={newDocUrl}
                                onChange={(e) => setNewDocUrl(e.target.value)}
                              />
                            </div>
                            <Button
                              onClick={handleAddUrl}
                              disabled={isUploading || !newDocUrl.trim()}
                              className="w-full"
                            >
                              {isUploading ? (
                                <>
                                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                                  处理中...
                                </>
                              ) : (
                                "导入URL内容"
                              )}
                            </Button>
                          </TabsContent>

                          <TabsContent value="text" className="space-y-4 mt-4">
                            <div className="space-y-2">
                              <label className="text-sm font-medium">文档内容</label>
                              <Textarea
                                placeholder="输入或粘贴文档内容..."
                                value={newDocContent}
                                onChange={(e) => setNewDocContent(e.target.value)}
                                rows={10}
                              />
                            </div>
                            <Button
                              onClick={handleAddText}
                              disabled={isUploading || !newDocContent.trim()}
                              className="w-full"
                            >
                              {isUploading ? (
                                <>
                                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                                  处理中...
                                </>
                              ) : (
                                "添加到知识库"
                              )}
                            </Button>
                          </TabsContent>
                        </Tabs>

                        {/* 状态提示 */}
                        {uploadError && (
                          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 mt-4">
                            <AlertTriangle className="h-4 w-4" />
                            <span className="text-sm">{uploadError}</span>
                          </div>
                        )}
                        {uploadSuccess && (
                          <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 border border-green-200 text-green-700 mt-4">
                            <CheckCircle className="h-4 w-4" />
                            <span className="text-sm">{uploadSuccess}</span>
                          </div>
                        )}

                        {/* 目标知识库 */}
                        <div className="mt-4 pt-4 border-t">
                          <p className="text-sm text-muted-foreground">
                            目标知识库: <span className="font-medium text-foreground">{selectedKB?.name || "默认知识库"}</span>
                          </p>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {knowledgeBases.map((kb) => (
                  <Card
                    key={kb.id}
                    className={cn(
                      "cursor-pointer transition-all hover:shadow-md",
                      selectedKB?.id === kb.id && "border-primary ring-1 ring-primary/20"
                    )}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div
                          className="flex items-center gap-3 flex-1 cursor-pointer"
                          onClick={() => setSelectedKB(kb)}
                        >
                          <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                            <BookOpen className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <h3 className="font-medium">{kb.name}</h3>
                            <p className="text-sm text-muted-foreground">{kb.description}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right cursor-pointer" onClick={() => setSelectedKB(kb)}>
                            <p className="font-medium">{kb.documentCount} 篇</p>
                            <p className="text-xs text-muted-foreground">文档数</p>
                          </div>
                          <Badge variant={kb.type === "general" ? "default" : "outline"} onClick={() => setSelectedKB(kb)} className="cursor-pointer">
                            {kb.type === "general" ? "通用" : "专属"}
                          </Badge>
                          {/* 操作按钮 */}
                          <div className="flex items-center gap-1 ml-2">
                            <Button data-testid="knowledge-edit"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEditKB(kb);
                              }}
                              title="编辑知识库"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button data-testid="knowledge-delete"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteKB(kb.id);
                              }}
                              disabled={isKBDeleting === kb.id}
                              title="删除知识库"
                            >
                              {isKBDeleting === kb.id ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 知识库搜索 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Search className="h-5 w-5" />
                语义搜索
              </CardTitle>
              <CardDescription>在知识库中智能检索</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="输入搜索内容..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                />
                <Button onClick={handleSearch} disabled={isSearching}>
                  {isSearching ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                </Button>
              </div>

              <ScrollArea className="h-[400px]">
                {searchResults.length > 0 ? (
                  <div className="space-y-3">
                    {searchResults.map((result, index) => (
                      <div
                        key={result.id || index}
                        className="p-3 rounded-lg border bg-muted/30"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <Badge variant="outline" className="text-xs">
                            相似度: {(result.score * 100).toFixed(1)}%
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {result.tableName}
                          </span>
                        </div>
                        <p className="text-sm">{result.content.slice(0, 200)}...</p>
                      </div>
                    ))}
                  </div>
                ) : searchQuery && !isSearching ? (
                  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                    <Search className="h-12 w-12 mb-3" />
                    <p>未找到相关内容</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                    <BookOpen className="h-12 w-12 mb-3" />
                    <p>输入关键词搜索知识库</p>
                    <p className="text-xs mt-1">支持语义理解和模糊匹配</p>
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* 文档列表 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>已上传文档</CardTitle>
                <CardDescription>知识库中的文档列表（共 {filteredDocuments.length} 篇）{selectedKB && ` - ${selectedKB.name}`}</CardDescription>
              </div>
              <Button data-testid="knowledge-refresh" variant="outline" className="gap-2" onClick={loadDocuments}>
                <RefreshCw className="h-4 w-4" />
                刷新
              </Button>
            </div>
          </CardHeader>
            <CardContent>
              {filteredDocuments.length > 0 ? (
                <div className="space-y-2">
                  {filteredDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <File className="h-8 w-8 text-muted-foreground flex-shrink-0" />
                        <div className="min-w-0 flex-1">
                          <h4 className="font-medium truncate">{doc.name}</h4>
                          <p className="text-sm text-muted-foreground truncate">
                            {doc.fileName} • {((doc.size || doc.fileSize || 0) / 1024).toFixed(1)} KB
                            {doc.updatedAt && <span className="ml-2">(已编辑)</span>}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Badge variant="outline" className="hidden sm:inline-flex">{doc.fileType}</Badge>
                        <span className="text-xs text-muted-foreground hidden md:inline mr-2">
                          {new Date(doc.createdAt).toLocaleDateString()}
                        </span>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          title="查看"
                          onClick={() => handleViewDocument(doc.id)}
                        >
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          title="编辑"
                          onClick={() => handleViewDocument(doc.id, true)}
                        >
                          <Edit className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          title="删除"
                          disabled={isDeleting === doc.id}
                          onClick={() => handleDeleteDocument(doc.id)}
                        >
                          <Trash2 className={`h-4 w-4 ${isDeleting === doc.id ? 'animate-spin' : 'text-muted-foreground'}`} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <FileText className="h-12 w-12 mb-3" />
                  <p>暂无文档</p>
                  <p className="text-sm mt-1">点击"添加文档"上传文档到知识库</p>
                </div>
              )}
            </CardContent>
          </Card>
      </div>

      {/* 查看/编辑文档对话框 */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {isEditMode ? (
                <>
                  <Edit className="h-5 w-5" />
                  编辑文档
                </>
              ) : (
                <>
                  <Eye className="h-5 w-5" />
                  查看文档
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {isEditMode ? "编辑文档名称和内容" : "查看文档详细内容"}
            </DialogDescription>
          </DialogHeader>
          
          {currentDoc && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span>文件名: {currentDoc.fileName}</span>
                <span>类型: {currentDoc.fileType}</span>
                <span>大小: {((currentDoc.size || currentDoc.fileSize || 0) / 1024).toFixed(1)} KB</span>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">文档名称</label>
                {isEditMode ? (
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="输入文档名称"
                  />
                ) : (
                  <p className="text-sm p-2 bg-muted rounded">{currentDoc.name}</p>
                )}
              </div>

              {!isEditMode && (
                <div className="space-y-2">
                  <Tabs value={viewTab} onValueChange={(v) => setViewTab(v as "original" | "vectorized")}>
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="original" className="gap-2">
                        <FileText className="h-4 w-4" />
                        原始文档
                      </TabsTrigger>
                      <TabsTrigger value="vectorized" className="gap-2">
                        <Database className="h-4 w-4" />
                        向量化内容
                        {vectorizedChunks.length > 0 && (
                          <Badge variant="secondary" className="ml-1">{vectorizedChunks.length}</Badge>
                        )}
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="original" className="mt-4">
                      <ScrollArea className="h-[400px] border rounded-lg p-4">
                        <pre className="text-sm whitespace-pre-wrap font-mono">
                          {currentDoc.fullContent || currentDoc.content || "（无内容）"}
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
                            {vectorizedChunks.map((chunk, index) => (
                              <div key={index} className="p-3 bg-muted/50 rounded-lg border">
                                <div className="flex items-center gap-2 mb-2">
                                  <Badge variant="outline">Chunk {index + 1}</Badge>
                                  {chunk.score > 0 && (
                                    <Badge variant="secondary">相似度: {(chunk.score * 100).toFixed(1)}%</Badge>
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
                  </Tabs>
                </div>
              )}

              {isEditMode && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">文档内容</label>
                  <Textarea
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    placeholder="文档内容"
                    rows={20}
                    className="font-mono text-sm"
                  />
                </div>
              )}

              <div className="flex justify-between items-center pt-4 border-t">
                <div className="text-xs text-muted-foreground">
                  创建于: {new Date(currentDoc.createdAt).toLocaleString()}
                  {currentDoc.updatedAt && (
                    <span className="ml-4">
                      更新于: {new Date(currentDoc.updatedAt).toLocaleString()}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  {!isEditMode && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setIsEditMode(true);
                        setEditContent(currentDoc.fullContent || currentDoc.content || "");
                        setEditName(currentDoc.name);
                      }}
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      编辑
                    </Button>
                  )}
                  {isEditMode && (
                    <>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setIsEditMode(false);
                          setEditContent(currentDoc.fullContent || currentDoc.content || "");
                          setEditName(currentDoc.name);
                        }}
                      >
                        取消
                      </Button>
                      <Button onClick={handleSaveDocument} disabled={isSaving}>
                        {isSaving ? (
                          <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4 mr-2" />
                        )}
                        保存
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
