"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { KnowledgeDetailLayout } from "@/components/knowledge";
import type { KnowledgeBaseItem, KnowledgeBaseSettings, ChunkStrategyUI } from "@/components/knowledge/types";
import { embeddingModels } from "@/components/knowledge/types";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Save,
  RotateCcw,
  Loader2,
  Trash2,
} from "lucide-react";

// 默认设置值
const defaultSettings: KnowledgeBaseSettings = {
  name: "",
  description: "",
  chunkSize: 500,
  chunkOverlap: 50,
  chunkStrategy: "fixed",
  embeddingModel: "text-embedding-3-small",
  defaultTopK: 5,
  similarityThreshold: 0.7,
};

export default function SettingsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseItem | null>(null);
  const [isLoadingKb, setIsLoadingKb] = useState(true);

  const [settings, setSettings] = useState<KnowledgeBaseSettings>(defaultSettings);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // 删除确认
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const fetchKnowledgeBase = useCallback(async () => {
    try {
      setIsLoadingKb(true);
      const res = await fetch("/api/knowledge-bases");
      if (!res.ok) throw new Error("获取知识库信息失败");
      const data = await res.json();
      const kbList = data.data || (Array.isArray(data) ? data : []);
      const kb = kbList.find((k: any) => k.id === id);
      setKnowledgeBase(kb || null);
      if (kb) {
        setSettings({
          name: kb.name || "",
          description: kb.description || "",
          chunkSize: 500,
          chunkOverlap: 50,
          chunkStrategy: "fixed",
          embeddingModel: "text-embedding-3-small",
          defaultTopK: 5,
          similarityThreshold: 0.7,
        });
      }
    } catch (error: any) {
      toast.error(error.message || "获取知识库信息失败");
    } finally {
      setIsLoadingKb(false);
    }
  }, [id]);

  useEffect(() => {
    fetchKnowledgeBase();
  }, [fetchKnowledgeBase]);

  // 更新设置字段
  const updateSetting = <K extends keyof KnowledgeBaseSettings>(key: K, value: KnowledgeBaseSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  // 保存设置
  const handleSave = async () => {
    try {
      setIsSaving(true);
      const res = await fetch(`/api/knowledge-bases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          name: settings.name,
          description: settings.description,
          modifiedBy: "CEO",
        }),
      });
      if (!res.ok) throw new Error("保存设置失败");
      toast.success("设置已保存");
      setHasChanges(false);
      fetchKnowledgeBase();
    } catch (error: any) {
      toast.error(error.message || "保存设置失败");
    } finally {
      setIsSaving(false);
    }
  };

  // 重置设置
  const handleReset = () => {
    if (knowledgeBase) {
      setSettings({
        name: knowledgeBase.name || "",
        description: knowledgeBase.description || "",
        chunkSize: 500,
        chunkOverlap: 50,
        chunkStrategy: "fixed",
        embeddingModel: "text-embedding-3-small",
        defaultTopK: 5,
        similarityThreshold: 0.7,
      });
    } else {
      setSettings(defaultSettings);
    }
    setHasChanges(false);
    toast.info("设置已重置");
  };

  // 删除知识库
  const handleDeleteKb = async () => {
    try {
      const res = await fetch(`/api/knowledge-bases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          isActive: false,
          modifiedBy: "CEO",
        }),
      });
      if (!res.ok) throw new Error("删除知识库失败");
      toast.success("知识库已删除");
      router.push("/agent-console/knowledge");
    } catch (error: any) {
      toast.error(error.message || "删除知识库失败");
    }
  };

  if (isLoadingKb) {
    return (
      <KnowledgeDetailLayout knowledgeBase={null} activeTab="settings">
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <span className="ml-3 text-muted-foreground">加载设置...</span>
        </div>
      </KnowledgeDetailLayout>
    );
  }

  return (
    <KnowledgeDetailLayout
      knowledgeBase={knowledgeBase}
      activeTab="settings"
    >
      <div className="space-y-6 max-w-2xl">
        {/* 基本信息 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">基本信息</CardTitle>
            <CardDescription>知识库的名称和描述</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="settings-name">名称</Label>
              <Input
                id="settings-name"
                value={settings.name}
                onChange={(e) => updateSetting("name", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="settings-desc">描述</Label>
              <Textarea
                id="settings-desc"
                value={settings.description}
                onChange={(e) => updateSetting("description", e.target.value)}
                rows={3}
              />
            </div>
          </CardContent>
        </Card>

        {/* 切块策略 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">切块策略</CardTitle>
            <CardDescription>配置文档切分方式和参数</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 切块方式 */}
            <div className="space-y-2">
              <Label>切块方式</Label>
              <Select
                value={settings.chunkStrategy}
                onValueChange={(v) => updateSetting("chunkStrategy", v as ChunkStrategyUI)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">固定长度切块</SelectItem>
                  <SelectItem value="semantic">语义切块</SelectItem>
                  <SelectItem value="structured">结构化切块</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 切块大小 */}
            <div className="space-y-2">
              <Label>切块大小: {settings.chunkSize} 字符</Label>
              <Slider
                min={100}
                max={1000}
                step={50}
                value={[settings.chunkSize]}
                onValueChange={(v) => updateSetting("chunkSize", v[0])}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>100</span>
                <span>1000</span>
              </div>
            </div>

            {/* 重叠大小 */}
            <div className="space-y-2">
              <Label>重叠大小: {settings.chunkOverlap} 字符</Label>
              <Slider
                min={0}
                max={200}
                step={10}
                value={[settings.chunkOverlap]}
                onValueChange={(v) => updateSetting("chunkOverlap", v[0])}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>0</span>
                <span>200</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Embedding 配置 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Embedding 模型</CardTitle>
            <CardDescription>选择向量化模型</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label>模型</Label>
              <Select
                value={settings.embeddingModel}
                onValueChange={(v) => updateSetting("embeddingModel", v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {embeddingModels.map((model) => (
                    <SelectItem key={model.value} value={model.value}>
                      {model.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* 检索参数 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">检索参数</CardTitle>
            <CardDescription>默认检索行为配置</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 默认 Top-K */}
            <div className="space-y-2">
              <Label>默认 Top-K: {settings.defaultTopK}</Label>
              <Slider
                min={1}
                max={20}
                step={1}
                value={[settings.defaultTopK]}
                onValueChange={(v) => updateSetting("defaultTopK", v[0])}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>1</span>
                <span>20</span>
              </div>
            </div>

            {/* 相似度阈值 */}
            <div className="space-y-2">
              <Label>相似度阈值: {settings.similarityThreshold.toFixed(2)}</Label>
              <Slider
                min={0}
                max={1}
                step={0.05}
                value={[settings.similarityThreshold]}
                onValueChange={(v) => updateSetting("similarityThreshold", v[0])}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>0.00</span>
                <span>1.00</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 操作按钮 */}
        <div className="flex items-center gap-3">
          <Button onClick={handleSave} disabled={isSaving || !hasChanges}>
            {isSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            保存设置
          </Button>
          <Button variant="outline" onClick={handleReset} disabled={!hasChanges}>
            <RotateCcw className="h-4 w-4 mr-2" />
            重置
          </Button>
          <Button
            variant="destructive"
            className="ml-auto"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            删除知识库
          </Button>
        </div>
      </div>

      {/* 删除确认 AlertDialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除知识库</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要删除知识库「{knowledgeBase?.name}」吗？此操作将停用该知识库，所有关联文档将不再可用。此操作不可恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteKb}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </KnowledgeDetailLayout>
  );
}
