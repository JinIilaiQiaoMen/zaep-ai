"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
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
import { toast } from "@/components/Toast";
import {
  Globe,
  Sparkles,
  FileText,
  Languages,
  Plus,
  RefreshCw,
  Loader2,
  Copy,
  Trash2,
  Eye,
  Music,
  Share2,
  Mail,
  Send,
  CheckCircle,
  Video,
  Play,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { PUBLISH_PLATFORMS } from "@/types/publish";
import { useForbidden } from "@/hooks/useForbidden";
import { NoPermission } from "@/components/PageState";

interface ContentItem {
  id: string;
  contentType: string;
  targetLanguage: string;
  languageName: string;
  productInfo: {
    name: string;
    category?: string;
    features?: string[];
    targetAudience?: string;
    keywords?: string[];
  };
  content: string;
  videoUrl?: string;
  createdAt: string;
}

interface Stats {
  total: number;
  monthly: number;
}

interface Language {
  name: string;
  nativeName: string;
}

interface ContentType {
  name: string;
  description: string;
  maxLength: number;
}

// 内容类型图标
const contentTypeIcons: Record<string, React.ReactNode> = {
  amazon_listing: <FileText className="h-4 w-4" />,
  tiktok_script: <Music className="h-4 w-4" />,
  social_post: <Share2 className="h-4 w-4" />,
  product_description: <FileText className="h-4 w-4" />,
  email_marketing: <Mail className="h-4 w-4" />,
};

export default function CrossBorderPage() {
  const { hasForbidden, latest } = useForbidden();
  // 数据状态
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, monthly: 0 });
  const [languages, setLanguages] = useState<Record<string, Language>>({});
  const [contentTypes, setContentTypes] = useState<Record<string, ContentType>>({});
  const [isLoading, setIsLoading] = useState(true);

  // 对话框状态
  const [isGenerateDialogOpen, setIsGenerateDialogOpen] = useState(false);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isPublishDialogOpen, setIsPublishDialogOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);

  // 表单状态
  const [form, setForm] = useState({
    contentType: "",
    targetLanguage: "",
    productName: "",
    category: "",
    features: "",
    targetAudience: "",
    keywords: "",
  });

  // AI智能填充状态
  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiFilling, setIsAiFilling] = useState(false);

  // 加载数据
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/marketing/cross-border");
      const result = await response.json();

      if (result.success) {
        setContents(result.contents);
        setStats(result.stats);
        setLanguages(result.languages);
        setContentTypes(result.contentTypes);
      }
    } catch (error) {
      console.error("Load cross-border content error:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // AI智能填充提示词
  const handleAiFill = async () => {
    if (!aiPrompt.trim()) {
      toast.error("请输入产品描述");
      return;
    }

    setIsAiFilling(true);
    try {
      const response = await fetch("/api/marketing/cross-border", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fillPrompt",
          prompt: aiPrompt,
        }),
      });

      const result = await response.json();
      if (result.success) {
        setForm({
          ...form,
          productName: result.data.productName || "",
          category: result.data.category || "",
          features: result.data.features?.join("，") || "",
          targetAudience: result.data.targetAudience || "",
          keywords: result.data.keywords?.join("，") || "",
        });
        toast.success("AI已填充产品信息");
        setAiPrompt("");
      } else {
        toast.error(result.error || "填充失败");
      }
    } catch (error) {
      console.error("AI fill error:", error);
      toast.error("网络错误，请重试");
    } finally {
      setIsAiFilling(false);
    }
  };

  // 生成内容
  const handleGenerate = async () => {
    if (!form.contentType || !form.targetLanguage || !form.productName) {
      toast.error("请填写必填项");
      return;
    }

    setIsGenerating(true);
    try {
      const response = await fetch("/api/marketing/cross-border", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType: form.contentType,
          targetLanguage: form.targetLanguage,
          productInfo: {
            name: form.productName,
            category: form.category,
            features: form.features.split(/[，,]/).filter(Boolean),
            targetAudience: form.targetAudience,
            keywords: form.keywords.split(/[，,]/).filter(Boolean),
          },
        }),
      });

      const result = await response.json();
      if (result.success) {
        toast.success("内容生成成功");
        loadData();
        setIsGenerateDialogOpen(false);
        setForm({
          contentType: "",
          targetLanguage: "",
          productName: "",
          category: "",
          features: "",
          targetAudience: "",
          keywords: "",
        });
      } else {
        toast.error(result.error || "生成失败");
      }
    } catch (error) {
      console.error("Generate content error:", error);
      toast.error("网络错误，请重试");
    } finally {
      setIsGenerating(false);
    }
  };

  // 删除内容
  const handleDelete = async (id: string) => {
    if (!confirm("确定要删除此内容吗？")) return;

    try {
      const response = await fetch(`/api/marketing/cross-border?id=${id}`, {
        method: "DELETE",
      });

      const result = await response.json();
      if (result.success) {
        toast.success("内容已删除");
        loadData();
      } else {
        toast.error(result.error || "删除失败");
      }
    } catch (error) {
      console.error("Delete content error:", error);
      toast.error("网络错误，请重试");
    }
  };

  // 发布到渠道
  const handlePublish = async (content: ContentItem, platforms: string[]) => {
    try {
      const response = await fetch("/api/publish/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fromCrossBorder",
          content: {
            title: content.productInfo.name,
            content: content.content,
            contentType: content.contentType,
            targetLanguage: content.targetLanguage,
            platforms,
            tags: content.productInfo.keywords || [],
          },
        }),
      });

      const result = await response.json();
      if (result.success) {
        toast.success(`已添加到发布队列，将发布到 ${platforms.length} 个平台`);
        return true;
      } else {
        toast.error(result.error || "发布失败");
        return false;
      }
    } catch (error) {
      console.error("Publish content error:", error);
      toast.error("网络错误，请重试");
      return false;
    }
  };

  // 复制内容
  const handleCopy = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("内容已复制到剪贴板");
    } catch {
      toast.error("复制失败");
    }
  };

  // 生成视频
  const handleGenerateVideo = async (content: ContentItem) => {
    setIsGeneratingVideo(true);
    toast.info("正在生成视频，请稍候...");
    
    try {
      // 从脚本内容中提取视频提示词
      const response = await fetch("/api/marketing/cross-border/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentId: content.id,
          script: content.content,
          productName: content.productInfo.name,
          language: content.targetLanguage,
        }),
      });

      const result = await response.json();
      if (result.success) {
        // 更新内容列表中的视频URL
        setContents(prev => prev.map(c => 
          c.id === content.id ? { ...c, videoUrl: result.videoUrl } : c
        ));
        toast.success("视频生成成功！");
      } else {
        toast.error(result.error || "视频生成失败");
      }
    } catch (error) {
      console.error("Generate video error:", error);
      toast.error("网络错误，请重试");
    } finally {
      setIsGeneratingVideo(false);
    }
  };

  // 根据内容类型推荐平台
  const getRecommendedPlatforms = (contentType: string): string[] => {
    const mapping: Record<string, string[]> = {
      amazon_listing: ["amazon"],
      tiktok_script: ["tiktok", "douyin"],
      social_post: ["xiaohongshu", "weibo", "tiktok"],
      product_description: ["amazon", "xiaohongshu"],
      email_marketing: [],
    };
    return mapping[contentType] || [];
  };

  // 切换平台选择
  const togglePlatform = (platformId: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platformId)
        ? prev.filter((p) => p !== platformId)
        : [...prev, platformId]
    );
  };

  // 确认发布
  const confirmPublish = async () => {
    if (!selectedContent || selectedPlatforms.length === 0) {
      toast.error("请选择要发布的平台");
      return;
    }

    setIsPublishing(true);
    try {
      const success = await handlePublish(selectedContent, selectedPlatforms);
      if (success) {
        setIsPublishDialogOpen(false);
        setSelectedPlatforms([]);
        // 显示成功提示，告诉用户去哪里查看
        toast.success("已添加到发布队列，请前往「全渠道发布」页面查看");
      }
    } finally {
      setIsPublishing(false);
    }
  };

  // 查看内容
  const handleView = (content: ContentItem) => {
    setSelectedContent(content);
    setIsViewDialogOpen(true);
  };

  // 403：无权限时给出明确提示，而不是留一个空白页
  if (hasForbidden) {
    return (
      <MainLayout title="跨境内容">
        <NoPermission
          resource={latest?.url}
          message={latest?.message}
          required={latest?.required}
        />
      </MainLayout>
    );
  }

  if (isLoading) {
    return (
      <MainLayout title="跨境内容">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="跨境内容">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-3">
          {Object.entries(contentTypes).slice(0, 3).map(([key, type]) => {
            const count = contents.filter(c => c.contentType === key).length;
            return (
              <Card key={key}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    {contentTypeIcons[key]}
                    {type.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-2xl font-bold">{count}</p>
                      <p className="text-sm text-muted-foreground">本月生成</p>
                    </div>
                    <Badge variant="outline">{Object.keys(languages).length}+ 语种</Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* 快捷操作 */}
        <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center">
                <Sparkles className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold mb-1">AI多语言内容生成</h3>
                <p className="text-sm text-muted-foreground">
                  一键生成亚马逊Listing、TikTok脚本、社媒帖子等多语种电商内容
                </p>
              </div>
              <Button data-testid="cross-border-start" className="gap-2" onClick={() => setIsGenerateDialogOpen(true)}>
                <Plus className="h-4 w-4" />
                开始生成
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 内容列表 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>生成记录</CardTitle>
                <CardDescription>
                  共 {stats.total} 条内容，本月 {stats.monthly} 条
                </CardDescription>
              </div>
              <Button data-testid="cross-border-refresh" variant="outline" size="sm" onClick={loadData}>
                <RefreshCw className="h-4 w-4 mr-2" />
                刷新
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {contents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Globe className="h-12 w-12 mx-auto mb-4" />
                <p>暂无内容，点击上方按钮开始生成</p>
              </div>
            ) : (
              <ScrollArea className="h-[500px]">
                <div className="space-y-3 pr-4">
                  {contents.map((content) => (
                    <div
                      key={content.id}
                      className="p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge variant="outline" className="gap-1">
                              {contentTypeIcons[content.contentType]}
                              {contentTypes[content.contentType]?.name || content.contentType}
                            </Badge>
                            <Badge variant="secondary">
                              {content.languageName}
                            </Badge>
                            {content.videoUrl && (
                              <Badge variant="default" className="gap-1 bg-green-600">
                                <Video className="h-3 w-3" />
                                已生成视频
                              </Badge>
                            )}
                          </div>
                          <h4 className="font-medium mb-1">{content.productInfo.name}</h4>
                          <p className="text-sm text-muted-foreground line-clamp-2">
                            {content.content.slice(0, 150)}...
                          </p>
                          <p className="text-xs text-muted-foreground mt-2">
                            {new Date(content.createdAt).toLocaleString("zh-CN")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 ml-4">
                          <Button data-testid="cross-border-detail"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleView(content)}
                            title="查看详情"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button data-testid="cross-border-copy"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleCopy(content.content)}
                            title="复制内容"
                          >
                            <Copy className="h-4 w-4" />
                          </Button>
                          {/* TikTok脚本显示生成视频按钮 */}
                          {content.contentType === "tiktok_script" && !content.videoUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1"
                              onClick={() => handleGenerateVideo(content)}
                              disabled={isGeneratingVideo}
                            >
                              {isGeneratingVideo ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Video className="h-4 w-4" />
                              )}
                              生成视频
                            </Button>
                          )}
                          {/* 已有视频显示播放按钮 */}
                          {content.videoUrl && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1"
                              onClick={() => {
                                setSelectedContent(content);
                                setIsViewDialogOpen(true);
                              }}
                            >
                              <Play className="h-4 w-4" />
                              播放视频
                            </Button>
                          )}
                          <Button data-testid="cross-border-publish"
                            variant="default"
                            size="sm"
                            className="gap-1"
                            onClick={() => {
                              setSelectedContent(content);
                              const recommendedPlatforms = getRecommendedPlatforms(content.contentType);
                              setSelectedPlatforms(recommendedPlatforms);
                              setIsPublishDialogOpen(true);
                            }}
                            title="发布到渠道"
                          >
                            <Send className="h-4 w-4" />
                            发布
                          </Button>
                          <Button data-testid="cross-border-delete"
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            onClick={() => handleDelete(content.id)}
                            title="删除"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      {/* 显示视频预览 */}
                      {content.videoUrl && (
                        <div className="mt-3 rounded-lg overflow-hidden bg-black">
                          <video
                            src={content.videoUrl}
                            controls
                            className="w-full max-h-[200px] object-contain"
                            preload="metadata"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        {/* 生成对话框 */}
        <Dialog open={isGenerateDialogOpen} onOpenChange={setIsGenerateDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5" />
                AI多语言内容生成
              </DialogTitle>
              <DialogDescription>
                选择内容类型和目标语言，AI将自动生成专业的电商内容
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {/* AI智能填充区域 */}
              <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <Label className="text-sm font-medium">AI智能填充</Label>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="输入产品描述，如：3D宠物建模玩具、亚马逊Listing、英语"
                    className="flex-1"
                    onKeyDown={(e) => e.key === "Enter" && handleAiFill()}
                  />
                  <Button 
                    onClick={handleAiFill} 
                    disabled={isAiFilling || !aiPrompt.trim()}
                    size="sm"
                  >
                    {isAiFilling ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "一键填充"
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  提示：描述产品、内容类型、目标语言，AI会自动生成完整的产品信息
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>内容类型 *</Label>
                  <Select
                    value={form.contentType}
                    onValueChange={(v) => setForm({ ...form, contentType: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择类型" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(contentTypes).map(([key, type]) => (
                        <SelectItem key={key} value={key}>
                          <div className="flex items-center gap-2">
                            {contentTypeIcons[key]}
                            {type.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>目标语言 *</Label>
                  <Select
                    value={form.targetLanguage}
                    onValueChange={(v) => setForm({ ...form, targetLanguage: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择语言" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(languages).map(([key, lang]) => (
                        <SelectItem key={key} value={key}>
                          {lang.name} ({lang.nativeName})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>产品名称 *</Label>
                <Input
                  value={form.productName}
                  onChange={(e) => setForm({ ...form, productName: e.target.value })}
                  placeholder="例如：智能手表Pro"
                />
              </div>
              <div className="space-y-2">
                <Label>产品类别</Label>
                <Input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  placeholder="例如：电子产品、服装、家居"
                />
              </div>
              <div className="space-y-2">
                <Label>核心卖点</Label>
                <Input
                  value={form.features}
                  onChange={(e) => setForm({ ...form, features: e.target.value })}
                  placeholder="用逗号分隔，例如：超长续航,防水设计,智能互联"
                />
              </div>
              <div className="space-y-2">
                <Label>目标受众</Label>
                <Input
                  value={form.targetAudience}
                  onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                  placeholder="例如：年轻职场人士、运动爱好者"
                />
              </div>
              <div className="space-y-2">
                <Label>关键词</Label>
                <Input
                  value={form.keywords}
                  onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                  placeholder="用逗号分隔，例如：智能手表,运动追踪,健康管理"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsGenerateDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleGenerate} disabled={isGenerating}>
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    生成中...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 mr-2" />
                    生成内容
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 查看内容对话框 */}
        <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle>
                {selectedContent?.productInfo.name}
              </DialogTitle>
              <div className="flex items-center gap-2 mt-2">
                <Badge variant="outline">
                  {contentTypes[selectedContent?.contentType || ""]?.name}
                </Badge>
                <Badge variant="secondary">
                  {selectedContent?.languageName}
                </Badge>
                {selectedContent?.videoUrl && (
                  <Badge variant="default" className="gap-1 bg-green-600">
                    <Video className="h-3 w-3" />
                    已生成视频
                  </Badge>
                )}
              </div>
            </DialogHeader>
            
            {/* 视频播放 */}
            {selectedContent?.videoUrl && (
              <div className="rounded-lg overflow-hidden bg-black">
                <video
                  src={selectedContent.videoUrl}
                  controls
                  className="w-full max-h-[300px] object-contain"
                />
              </div>
            )}
            
            <ScrollArea className="max-h-[30vh]">
              <pre className="text-sm whitespace-pre-wrap p-4 bg-muted rounded-lg">
                {selectedContent?.content}
              </pre>
            </ScrollArea>
            <DialogFooter className="flex-wrap gap-2">
              <Button variant="outline" onClick={() => setIsViewDialogOpen(false)}>
                关闭
              </Button>
              {/* TikTok脚本且没有视频时显示生成视频按钮 */}
              {selectedContent?.contentType === "tiktok_script" && !selectedContent?.videoUrl && (
                <Button
                  variant="outline"
                  onClick={() => {
                    if (selectedContent) {
                      handleGenerateVideo(selectedContent);
                    }
                  }}
                  disabled={isGeneratingVideo}
                >
                  {isGeneratingVideo ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Video className="h-4 w-4 mr-2" />
                  )}
                  生成视频
                </Button>
              )}
              <Button onClick={() => handleCopy(selectedContent?.content || "")}>
                <Copy className="h-4 w-4 mr-2" />
                复制内容
              </Button>
              <Button
                onClick={() => {
                  setIsViewDialogOpen(false);
                  if (selectedContent) {
                    const recommendedPlatforms = getRecommendedPlatforms(selectedContent.contentType);
                    setSelectedPlatforms(recommendedPlatforms);
                    setIsPublishDialogOpen(true);
                  }
                }}
              >
                <Send className="h-4 w-4 mr-2" />
                发布到渠道
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 发布到渠道对话框 */}
        <Dialog open={isPublishDialogOpen} onOpenChange={setIsPublishDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Share2 className="h-5 w-5" />
                发布到渠道
              </DialogTitle>
              <DialogDescription>
                选择要发布的平台，内容将添加到发布队列
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="p-3 bg-muted rounded-lg">
                <p className="text-sm font-medium mb-1">{selectedContent?.productInfo.name}</p>
                <p className="text-xs text-muted-foreground">
                  {contentTypes[selectedContent?.contentType || ""]?.name} · {selectedContent?.languageName}
                </p>
              </div>
              
              <div className="space-y-3">
                <Label>选择发布平台</Label>
                <div className="grid grid-cols-2 gap-3">
                  {PUBLISH_PLATFORMS.map((platform) => (
                    <div
                      key={platform.id}
                      className={cn(
                        "flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all",
                        selectedPlatforms.includes(platform.id)
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "hover:border-primary/50"
                      )}
                      onClick={() => togglePlatform(platform.id)}
                    >
                      <Checkbox
                        checked={selectedPlatforms.includes(platform.id)}
                        onCheckedChange={() => togglePlatform(platform.id)}
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{platform.icon}</span>
                          <span className="font-medium">{platform.name}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {platform.features.join(" · ")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {selectedPlatforms.length > 0 && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  已选择 {selectedPlatforms.length} 个平台
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsPublishDialogOpen(false)}>
                取消
              </Button>
              <Button
                onClick={confirmPublish}
                disabled={isPublishing || selectedPlatforms.length === 0}
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    发布中...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    确认发布
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
