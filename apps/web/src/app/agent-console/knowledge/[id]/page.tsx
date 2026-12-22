"use client";

/**
 * 知识库总览页（默认入口）
 *
 * 功能：
 *   - 显示知识库基础统计信息
 *   - 快速跳转到上传、文档管理、检索测试
 *   - 展示最近处理的文档
 */

import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KnowledgeDetailLayout } from "@/components/knowledge";
import { useKnowledgeBase } from "@/components/knowledge/useKnowledgeBase";
import {
  Upload,
  FileText,
  Search,
  Settings as SettingsIcon,
  Database,
  Loader2,
  Activity,
  CheckCircle2,
  AlertTriangle,
  HardDrive,
  Layers,
  Clock,
} from "lucide-react";

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function KnowledgeOverviewPage() {
  const params = useParams();
  const id = params.id as string;
  const { knowledgeBase, overview, isLoading } = useKnowledgeBase(id);

  if (isLoading) {
    return (
      <KnowledgeDetailLayout knowledgeBase={null} activeTab="overview">
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </KnowledgeDetailLayout>
    );
  }

  const kbName = knowledgeBase?.name || "知识库";

  return (
    <KnowledgeDetailLayout knowledgeBase={knowledgeBase} activeTab="overview">
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <FileText className="h-4 w-4" />
                文档总数
              </div>
              <div className="text-2xl font-bold">{overview?.totalDocuments ?? 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <Layers className="h-4 w-4" />
                知识片段
              </div>
              <div className="text-2xl font-bold">{overview?.totalChunks ?? 0}</div>
              <div className="text-xs text-muted-foreground mt-1">
                已向量化 {overview?.vectorizedChunks ?? 0}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <Activity className="h-4 w-4" />
                处理中
              </div>
              <div className="text-2xl font-bold">{overview?.pendingDocuments ?? 0}</div>
              {overview && overview.failedDocuments > 0 ? (
                <div className="text-xs text-destructive mt-1 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  失败 {overview.failedDocuments}
                </div>
              ) : (
                <div className="text-xs text-green-600 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  全部正常
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <HardDrive className="h-4 w-4" />
                占用空间
              </div>
              <div className="text-2xl font-bold">
                {formatBytes(overview?.storageSizeBytes ?? 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link href={`/agent-console/knowledge/${id}/upload`} className="block">
            <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 w-fit mb-2">
                  <Upload className="h-5 w-5 text-blue-600" />
                </div>
                <CardTitle className="text-base">上传文档</CardTitle>
                <CardDescription>支持 PDF/Word/Excel/Markdown 等格式</CardDescription>
              </CardHeader>
            </Card>
          </Link>

          <Link href={`/agent-console/knowledge/${id}/documents`} className="block">
            <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 w-fit mb-2">
                  <FileText className="h-5 w-5 text-green-600" />
                </div>
                <CardTitle className="text-base">文档管理</CardTitle>
                <CardDescription>查看、删除、标签化管理文档</CardDescription>
              </CardHeader>
            </Card>
          </Link>

          <Link href={`/agent-console/knowledge/${id}/retrieval`} className="block">
            <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-900/30 w-fit mb-2">
                  <Search className="h-5 w-5 text-purple-600" />
                </div>
                <CardTitle className="text-base">检索测试</CardTitle>
                <CardDescription>即时验证检索效果与相关度</CardDescription>
              </CardHeader>
            </Card>
          </Link>

          <Link href={`/agent-console/knowledge/${id}/settings`} className="block">
            <Card className="hover:border-primary/50 transition-colors cursor-pointer h-full">
              <CardHeader>
                <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-900/30 w-fit mb-2">
                  <SettingsIcon className="h-5 w-5 text-orange-600" />
                </div>
                <CardTitle className="text-base">知识库设置</CardTitle>
                <CardDescription>配置切块、Embedding 模型等参数</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">知识库信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">名称：</span>
              <span className="font-medium">{kbName}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">类型：</span>
              <Badge variant="outline">
                {knowledgeBase?.type === "individual" ? "专属知识库" : "通用知识库"}
              </Badge>
            </div>
            {knowledgeBase?.description && (
              <div className="flex items-start gap-2">
                <span className="text-muted-foreground shrink-0">描述：</span>
                <span>{knowledgeBase.description}</span>
              </div>
            )}
            {overview?.lastUpdated && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">最近更新：</span>
                <span>{new Date(overview.lastUpdated).toLocaleString("zh-CN")}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </KnowledgeDetailLayout>
  );
}
