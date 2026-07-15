"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowLeft,
  Database,
  Upload,
  FileText,
  Search,
  Settings,
} from "lucide-react";
import type { KnowledgeBaseItem } from "./types";

interface KnowledgeDetailLayoutProps {
  knowledgeBase: KnowledgeBaseItem | null;
  activeTab: string;
  children: React.ReactNode;
}

export function KnowledgeDetailLayout({
  knowledgeBase,
  activeTab,
  children,
}: KnowledgeDetailLayoutProps) {
  const router = useRouter();
  const id = knowledgeBase?.id || "";

  return (
    <MainLayout>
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
              <BreadcrumbLink asChild>
                <Link href="/agent-console/knowledge">知识库</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={`/agent-console/knowledge/${id}`}>总览</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            {activeTab !== "overview" && (
              <>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>
                    {activeTab === "upload" && "文档上传"}
                    {activeTab === "documents" && "文档管理"}
                    {activeTab === "retrieval" && "检索测试"}
                    {activeTab === "settings" && "知识库设置"}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </>
            )}
          </BreadcrumbList>
        </Breadcrumb>

        {/* 返回按钮 + 标题 */}
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="icon-sm" onClick={() => router.push("/agent-console/knowledge")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30">
              <Database className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{knowledgeBase?.name || "知识库"}</h1>
              {knowledgeBase?.description && (
                <p className="text-muted-foreground text-sm">{knowledgeBase.description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Tab 导航 */}
        <Tabs value={activeTab} className="mb-6">
          <TabsList>
            <TabsTrigger
              value="overview"
              onClick={() => router.push(`/agent-console/knowledge/${id}`)}
              className="gap-1.5"
            >
              <Database className="h-4 w-4" />
              总览
            </TabsTrigger>
            <TabsTrigger
              value="upload"
              onClick={() => router.push(`/agent-console/knowledge/${id}/upload`)}
              className="gap-1.5"
            >
              <Upload className="h-4 w-4" />
              文档上传
            </TabsTrigger>
            <TabsTrigger
              value="documents"
              onClick={() => router.push(`/agent-console/knowledge/${id}/documents`)}
              className="gap-1.5"
            >
              <FileText className="h-4 w-4" />
              文档管理
            </TabsTrigger>
            <TabsTrigger
              value="retrieval"
              onClick={() => router.push(`/agent-console/knowledge/${id}/retrieval`)}
              className="gap-1.5"
            >
              <Search className="h-4 w-4" />
              检索测试
            </TabsTrigger>
            <TabsTrigger
              value="settings"
              onClick={() => router.push(`/agent-console/knowledge/${id}/settings`)}
              className="gap-1.5"
            >
              <Settings className="h-4 w-4" />
              设置
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* 内容区域 */}
        {children}
      </div>
    </MainLayout>
  );
}
