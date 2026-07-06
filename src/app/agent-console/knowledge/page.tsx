"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { usePageTitle } from "@/components/layout";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Database,
  Plus,
  Search,
  Trash2,
  ArrowRight,
  FileText,
  Loader2,
} from "lucide-react";
import Link from "next/link";
import type { KnowledgeBaseItem } from "@/components/knowledge/types";

export default function KnowledgeListPage() {
  const router = useRouter();
  usePageTitle("知识库管理");
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBaseItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // 创建知识库 Dialog
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newKbName, setNewKbName] = useState("");
  const [newKbDescription, setNewKbDescription] = useState("");
  const [newKbType, setNewKbType] = useState<"common" | "individual">("common");
  const [isCreating, setIsCreating] = useState(false);

  // 删除知识库 AlertDialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingKb, setDeletingKb] = useState<KnowledgeBaseItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchKnowledgeBases = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/knowledge-bases");
      if (!res.ok) throw new Error("获取知识库列表失败");
      const data = await res.json();
      setKnowledgeBases(data.data || (Array.isArray(data) ? data : []));
    } catch (error: any) {
      toast.error(error.message || "获取知识库列表失败");
      setKnowledgeBases([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKnowledgeBases();
  }, [fetchKnowledgeBases]);

  const handleCreate = async () => {
    if (!newKbName.trim()) {
      toast.error("请输入知识库名称");
      return;
    }
    try {
      setIsCreating(true);
      const res = await fetch("/api/knowledge-bases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newKbName.trim(),
          description: newKbDescription.trim(),
          type: newKbType,
          modifiedBy: "CEO",
        }),
      });
      if (!res.ok) throw new Error("创建知识库失败");
      toast.success("知识库创建成功");
      setCreateDialogOpen(false);
      setNewKbName("");
      setNewKbDescription("");
      setNewKbType("common");
      fetchKnowledgeBases();
    } catch (error: any) {
      toast.error(error.message || "创建知识库失败");
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingKb) return;
    try {
      setIsDeleting(true);
      // NOTE: DELETE API 不在现有 route 中，用 PATCH 标记 inactive 作为替代
      const res = await fetch("/api/knowledge-bases/" + deletingKb.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: deletingKb.id,
          isActive: false,
          modifiedBy: "CEO",
        }),
      });
      if (!res.ok) throw new Error("删除知识库失败");
      toast.success("知识库已删除");
      setDeleteDialogOpen(false);
      setDeletingKb(null);
      fetchKnowledgeBases();
    } catch (error: any) {
      toast.error(error.message || "删除知识库失败");
    } finally {
      setIsDeleting(false);
    }
  };

  // 过滤知识库
  const filteredKbs = knowledgeBases.filter((kb) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return kb.name.toLowerCase().includes(q) || (kb.description?.toLowerCase().includes(q) ?? false);
  });

  // 格式化时间
  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
        {/* 面包屑 */}
        <Breadcrumb className="mb-4">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href="/agent-console">控制台</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>知识库</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        {/* 头部 */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <Database className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">知识库管理</h1>
              <p className="text-muted-foreground">
                创建和管理知识库，为智能体提供数据支撑
              </p>
            </div>
          </div>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            创建知识库
          </Button>
        </div>

        {/* 搜索 */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="搜索知识库..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        {/* 知识库卡片列表 */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <span className="ml-3 text-muted-foreground">加载知识库列表...</span>
          </div>
        ) : filteredKbs.length === 0 ? (
          <div className="text-center py-20">
            <Database className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground text-lg">
              {searchQuery ? "没有找到匹配的知识库" : "暂无知识库，点击上方按钮创建"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredKbs.map((kb) => (
              <Card
                key={kb.id}
                className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:border-primary/50 group"
                onClick={() => router.push(`/agent-console/knowledge/${kb.id}/documents`)}
              >
                <CardHeader className="flex flex-row items-center gap-4">
                  <div className="p-3 rounded-lg bg-blue-100 dark:bg-blue-900/30">
                    <Database className="h-5 w-5 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-lg truncate">{kb.name}</CardTitle>
                    <CardDescription className="truncate">
                      {kb.description || "无描述"}
                    </CardDescription>
                  </div>
                  <CardAction>
                    <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </CardAction>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 text-sm">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <FileText className="h-3.5 w-3.5" />
                      <span>{kb.documentCount} 文档</span>
                    </div>
                    <Badge
                      variant="outline"
                      className={kb.isActive
                        ? "text-green-600 bg-green-100 dark:bg-green-900/30 border-green-200 dark:border-green-800"
                        : "text-gray-600 bg-gray-100 dark:bg-gray-900/30"
                      }
                    >
                      {kb.isActive ? "活跃" : "停用"}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={kb.type === "common"
                        ? "text-blue-600 bg-blue-100 dark:bg-blue-900/30 border-blue-200 dark:border-blue-800"
                        : "text-purple-600 bg-purple-100 dark:bg-purple-900/30 border-purple-200 dark:border-purple-800"
                      }
                    >
                      {kb.type === "common" ? "通用" : "独立"}
                    </Badge>
                    <span className="text-muted-foreground ml-auto">
                      {formatDate(kb.createdAt)}
                    </span>
                  </div>
                  {/* 删除按钮 */}
                  <div className="mt-3 flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingKb(kb);
                        setDeleteDialogOpen(true);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      删除
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* 创建知识库 Dialog */}
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>创建知识库</DialogTitle>
              <DialogDescription>
                创建一个新的知识库，用于存储和管理文档数据
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="kb-name">名称</Label>
                <Input
                  id="kb-name"
                  placeholder="输入知识库名称"
                  value={newKbName}
                  onChange={(e) => setNewKbName(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="kb-type">类型</Label>
                <Select value={newKbType} onValueChange={(v) => setNewKbType(v as "common" | "individual")}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="common">通用知识库</SelectItem>
                    <SelectItem value="individual">独立知识库</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="kb-desc">描述</Label>
                <Textarea
                  id="kb-desc"
                  placeholder="输入知识库描述（可选）"
                  value={newKbDescription}
                  onChange={(e) => setNewKbDescription(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleCreate} disabled={isCreating}>
                {isCreating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                创建
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 删除确认 AlertDialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>确认删除</AlertDialogTitle>
              <AlertDialogDescription>
                您确定要删除知识库「{deletingKb?.name}」吗？此操作将停用该知识库，关联的文档数据将保留但不再可用。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setDeletingKb(null)}>取消</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDelete}
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={isDeleting}
              >
                {isDeleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                确认删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
  );
}
