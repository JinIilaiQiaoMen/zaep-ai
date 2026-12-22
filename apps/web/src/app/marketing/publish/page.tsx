"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Share2,
  CheckCircle,
  Clock,
  AlertTriangle,
  Bot,
  Settings,
  Play,
  Pause,
  RefreshCw,
  FileText,
  Eye,
  Edit,
  Trash2,
  Sparkles,
  Plus,
  X,
  Zap,
  TrendingUp,
  Target,
  ClockIcon,
  Link2,
  ExternalLink,
  Loader2,
  QrCode,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import {
  ContentAgentConfig,
  ContentItem,
  CONTENT_STYLES,
  CONTENT_LENGTHS,
  GENERALIZATION_LEVELS,
  PUBLISH_PLATFORMS,
  PLATFORM_AUTH_CONFIG,
  PlatformAuthorization,
  AuthMethod,
} from "@/types/publish";
import { useForbidden } from "@/hooks/useForbidden";
import { NoPermission } from "@/components/PageState";

export default function PublishPage() {
  const { hasForbidden, latest } = useForbidden();
  // 配置状态
  const [config, setConfig] = useState<ContentAgentConfig | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  
  // 内容队列状态
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    pending: 0,
    approved: 0,
    publishing: 0,
    published: 0,
    failed: 0,
  });
  
  // UI状态
  const [activeTab, setActiveTab] = useState("queue");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateProgress, setGenerateProgress] = useState(0);
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState<string>("all");
  
  // 授权状态
  const [authorizations, setAuthorizations] = useState<PlatformAuthorization[]>([]);
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);
  const [authPlatform, setAuthPlatform] = useState<string | null>(null);
  const [authMethod, setAuthMethod] = useState<AuthMethod>("password");
  const [authForm, setAuthForm] = useState({
    username: "",
    password: "",
    phone: "",
    verifyCode: "",
    apiKey: "",
    apiSecret: "",
  });
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  
  // 网页登录状态
  const [isWebLoginOpen, setIsWebLoginOpen] = useState(false);
  const [loginWindow, setLoginWindow] = useState<Window | null>(null);
  const [isWaitingLogin, setIsWaitingLogin] = useState(false);
  
  // 新关键词/受众输入
  const [newKeyword, setNewKeyword] = useState("");
  const [newAudience, setNewAudience] = useState("");

  // 加载配置
  const loadConfig = useCallback(async () => {
    try {
      const response = await fetch("/api/publish/config");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setConfig(data.config);
        }
      }
    } catch (error) {
      console.error("[Publish] Load config error:", error);
    } finally {
      setIsLoadingConfig(false);
    }
  }, []);

  // 加载内容队列
  const loadContents = useCallback(async () => {
    try {
      const response = await fetch("/api/publish/content");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setContents(data.contents);
          setStats(data.stats);
        }
      }
    } catch (error) {
      console.error("[Publish] Load contents error:", error);
    }
  }, []);

  // 初始化加载
  useEffect(() => {
    loadConfig();
    loadContents();
    loadAuthorizations();
  }, [loadConfig, loadContents]);
  
  // 加载授权
  const loadAuthorizations = useCallback(async () => {
    try {
      const response = await fetch("/api/publish/authorizations");
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setAuthorizations(data.authorizations);
        }
      }
    } catch (error) {
      console.error("[Publish] Load authorizations error:", error);
    }
  }, []);

  // 保存配置
  const saveConfig = async (updates: Partial<ContentAgentConfig>) => {
    if (!config) return;
    
    try {
      const response = await fetch("/api/publish/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...config, ...updates }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setConfig(data.config);
        }
      }
    } catch (error) {
      console.error("[Publish] Save config error:", error);
    }
  };

  // 启动/停止Agent
  const toggleAgent = async () => {
    if (!config) return;
    
    try {
      const response = await fetch("/api/publish/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: config.isActive ? "stop" : "start" }),
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setConfig(data.config);
        }
      }
    } catch (error) {
      console.error("[Publish] Toggle agent error:", error);
    }
  };

  // 生成内容
  const generateContent = async (count: number = 3) => {
    setIsGenerating(true);
    setGenerateProgress(10);
    
    try {
      setGenerateProgress(30);
      const response = await fetch("/api/publish/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count }),
      });
      
      setGenerateProgress(70);
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setGenerateProgress(100);
          // 刷新队列
          await loadContents();
          setTimeout(() => {
            setIsGenerating(false);
            setGenerateProgress(0);
          }, 1000);
          return;
        }
      }
      
      throw new Error("生成失败");
    } catch (error) {
      console.error("[Publish] Generate error:", error);
      setIsGenerating(false);
      setGenerateProgress(0);
    }
  };

  // 更新内容状态
  const updateContentStatus = async (id: string, status: ContentItem["status"]) => {
    try {
      const response = await fetch("/api/publish/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (response.ok) {
        await loadContents();
      }
    } catch (error) {
      console.error("[Publish] Update content error:", error);
    }
  };

  // 删除内容
  const deleteContent = async (id: string) => {
    try {
      const response = await fetch(`/api/publish/content?id=${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        await loadContents();
      }
    } catch (error) {
      console.error("[Publish] Delete content error:", error);
    }
  };

  // 添加关键词
  const addKeyword = () => {
    if (!newKeyword.trim() || !config) return;
    if (config.keywords.includes(newKeyword.trim())) return;
    saveConfig({ keywords: [...config.keywords, newKeyword.trim()] });
    setNewKeyword("");
  };

  // 移除关键词
  const removeKeyword = (keyword: string) => {
    if (!config) return;
    saveConfig({ keywords: config.keywords.filter(k => k !== keyword) });
  };

  // 添加受众
  const addAudience = () => {
    if (!newAudience.trim() || !config) return;
    if (config.targetAudience.includes(newAudience.trim())) return;
    saveConfig({ targetAudience: [...config.targetAudience, newAudience.trim()] });
    setNewAudience("");
  };

  // 移除受众
  const removeAudience = (audience: string) => {
    if (!config) return;
    saveConfig({ targetAudience: config.targetAudience.filter(a => a !== audience) });
  };

  // 切换渠道
  const toggleChannel = (platformId: string) => {
    if (!config) return;
    const updatedChannels = config.channels.map(c => 
      c.platform === platformId ? { ...c, enabled: !c.enabled } : c
    );
    saveConfig({ channels: updatedChannels });
  };
  
  // 打开授权对话框
  const openAuthDialog = (platformId: string) => {
    setAuthPlatform(platformId);
    const platformAuth = PLATFORM_AUTH_CONFIG[platformId];
    if (platformAuth && platformAuth.authMethods.length > 0) {
      setAuthMethod(platformAuth.authMethods[0].method);
    }
    setAuthForm({
      username: "",
      password: "",
      phone: "",
      verifyCode: "",
      apiKey: "",
      apiSecret: "",
    });
    setIsWebLoginOpen(false);
    setIsWaitingLogin(false);
    setIsAuthDialogOpen(true);
  };
  
  // 平台登录URL配置
  const PLATFORM_LOGIN_URLS: Record<string, string> = {
    xiaohongshu: "https://www.xiaohongshu.com",
    douyin: "https://www.douyin.com",
    weibo: "https://weibo.com",
    tiktok: "https://www.tiktok.com",
    wechat: "https://mp.weixin.qq.com",
    amazon: "https://sellercentral.amazon.com",
  };
  
  // 打开网页登录
  const openWebLogin = () => {
    if (!authPlatform) return;
    
    const loginUrl = PLATFORM_LOGIN_URLS[authPlatform];
    if (!loginUrl) {
      alert("暂不支持该平台网页登录");
      return;
    }
    
    // 打开新窗口
    const newWindow = window.open(loginUrl, "_blank", "width=1200,height=800,scrollbars=yes,resizable=yes");
    setLoginWindow(newWindow);
    setIsWebLoginOpen(true);
    setIsWaitingLogin(true);
  };
  
  // 确认登录完成
  const confirmLoginComplete = async () => {
    if (!authPlatform) return;
    
    setIsAuthenticating(true);
    
    try {
      // 创建授权记录
      const response = await fetch("/api/publish/authorizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: authPlatform,
          authMethod: "qrcode",
          accountName: `${PLATFORM_AUTH_CONFIG[authPlatform]?.name}用户`,
          accountId: `web_login_${Date.now()}`,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // 更新授权列表
          await loadAuthorizations();
          // 更新渠道配置
          if (config) {
            const updatedChannels = config.channels.map(c => 
              c.platform === authPlatform ? { 
                ...c, 
                authorized: true,
                accountId: data.authorization.accountId,
                accountName: data.authorization.accountName,
              } : c
            );
            saveConfig({ channels: updatedChannels });
          }
          
          // 关闭对话框
          setIsAuthDialogOpen(false);
          setIsWebLoginOpen(false);
          setIsWaitingLogin(false);
        }
      }
    } catch (error) {
      console.error("[Web Login] Confirm error:", error);
    } finally {
      setIsAuthenticating(false);
    }
  };
  
  // 取消网页登录
  const cancelWebLogin = () => {
    if (loginWindow && !loginWindow.closed) {
      loginWindow.close();
    }
    setLoginWindow(null);
    setIsWebLoginOpen(false);
    setIsWaitingLogin(false);
  };
  
  // RPA自动发布 - 使用真实的浏览器自动化
  const handleRPAPublish = async (content: ContentItem) => {
    if (!config) return;
    
    // 获取已授权的渠道
    const authorizedChannels = config.channels.filter(c => c.enabled && c.authorized);
    
    if (authorizedChannels.length === 0) {
      alert("请先在渠道管理中授权至少一个平台");
      return;
    }
    
    // 获取第一个已授权的平台
    const targetChannel = authorizedChannels[0];
    
    // 显示发布进度
    setIsGenerating(true);
    setGenerateProgress(10);
    
    try {
      setGenerateProgress(20);
      
      // 检查登录状态
      const statusResponse = await fetch(`/api/rpa/browser?action=status&platform=${targetChannel.platform}`);
      const statusData = await statusResponse.json();
      
      setGenerateProgress(40);
      
      if (!statusData.success || !statusData.status?.isLoggedIn) {
        alert("请先在浏览器中登录该平台账号");
        setIsGenerating(false);
        setGenerateProgress(0);
        // 打开登录页面
        const loginUrl = {
          xiaohongshu: "https://creator.xiaohongshu.com",
          douyin: "https://creator.douyin.com",
          weibo: "https://weibo.com",
          tiktok: "https://www.tiktok.com/creator-center",
        }[targetChannel.platform] || "#";
        
        window.open(loginUrl, "_blank");
        return;
      }
      
      setGenerateProgress(60);
      
      // 执行发布
      const publishResponse = await fetch("/api/rpa/browser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          platform: targetChannel.platform,
          content: {
            title: content.title,
            text: content.content,
            tags: content.tags,
          },
        }),
      });
      
      setGenerateProgress(80);
      
      if (publishResponse.ok) {
        const data = await publishResponse.json();
        
        setGenerateProgress(100);
        
        if (data.success) {
          alert(`发布成功！${data.postUrl ? `\n文章链接: ${data.postUrl}` : ""}`);
          setIsViewDialogOpen(false);
          // 更新内容状态为已发布
          updateContentStatus(content.id, "published");
        } else {
          alert(`发布失败: ${data.error || "未知错误"}`);
          updateContentStatus(content.id, "failed");
        }
      }
    } catch (error) {
      console.error("[RPA Publish] Error:", error);
      alert("发布失败，请稍后重试");
      updateContentStatus(content.id, "failed");
    } finally {
      setTimeout(() => {
        setIsGenerating(false);
        setGenerateProgress(0);
      }, 1000);
    }
  };
  
  // 提交授权
  const submitAuth = async () => {
    if (!authPlatform) return;
    
    setIsAuthenticating(true);
    
    try {
      const response = await fetch("/api/publish/authorizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: authPlatform,
          authMethod,
          ...authForm,
        }),
      });
      
      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // 更新授权列表
          await loadAuthorizations();
          // 更新渠道配置
          if (config) {
            const updatedChannels = config.channels.map(c => 
              c.platform === authPlatform ? { 
                ...c, 
                authorized: true,
                accountId: data.authorization.accountId,
                accountName: data.authorization.accountName,
              } : c
            );
            saveConfig({ channels: updatedChannels });
          }
          setIsAuthDialogOpen(false);
        }
      }
    } catch (error) {
      console.error("[Publish] Auth error:", error);
    } finally {
      setIsAuthenticating(false);
    }
  };
  
  // 取消授权
  const revokeAuth = async (platformId: string) => {
    try {
      const response = await fetch(`/api/publish/authorizations?platform=${platformId}`, {
        method: "DELETE",
      });
      
      if (response.ok) {
        await loadAuthorizations();
        // 更新渠道配置
        if (config) {
          const updatedChannels = config.channels.map(c => 
            c.platform === platformId ? { 
              ...c, 
              authorized: false,
              accountId: undefined,
              accountName: undefined,
            } : c
          );
          saveConfig({ channels: updatedChannels });
        }
      }
    } catch (error) {
      console.error("[Publish] Revoke auth error:", error);
    }
  };
  
  // 获取平台的授权状态
  const getAuthorization = (platformId: string) => {
    return authorizations.find(a => a.platform === platformId && a.status === "active");
  };

  // 过滤内容
  const filteredContents = contents.filter(c => {
    if (queueFilter === "all") return true;
    if (queueFilter === "pending") return c.status === "pending" || c.status === "approved";
    if (queueFilter === "published") return c.status === "published";
    if (queueFilter === "failed") return c.status === "failed";
    return true;
  });

  // 403：无权限时给出明确提示，而不是留一个空白页
  if (hasForbidden) {
    return (
      <MainLayout title="全渠道发布">
        <NoPermission
          resource={latest?.url}
          message={latest?.message}
          required={latest?.required}
        />
      </MainLayout>
    );
  }

  if (isLoadingConfig) {
    return (
      <MainLayout title="全渠道发布">
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="全渠道发布">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-5">
          <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setQueueFilter("all")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">全部内容</p>
                </div>
                <FileText className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setQueueFilter("pending")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.pending + stats.approved}</p>
                  <p className="text-sm text-muted-foreground">待发布</p>
                </div>
                <Clock className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setQueueFilter("published")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.published}</p>
                  <p className="text-sm text-muted-foreground">已发布</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setQueueFilter("failed")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.failed}</p>
                  <p className="text-sm text-muted-foreground">发布失败</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
          <Card className={cn("cursor-pointer hover:border-primary/50 transition-colors", config?.isActive && "border-primary/50")}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{config?.isActive ? "运行中" : "已停止"}</p>
                  <p className="text-sm text-muted-foreground">Agent状态</p>
                </div>
                <Bot className={cn("h-8 w-8", config?.isActive ? "text-green-500" : "text-muted-foreground")} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Agent状态控制 */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={cn(
                  "h-12 w-12 rounded-full flex items-center justify-center",
                  config?.isActive ? "bg-green-100 dark:bg-green-900" : "bg-muted"
                )}>
                  <Bot className={cn("h-6 w-6", config?.isActive ? "text-green-600" : "text-muted-foreground")} />
                </div>
                <div>
                  <h3 className="font-medium">{config?.name || "内容发布Agent"}</h3>
                  <p className="text-sm text-muted-foreground">
                    {config?.isActive ? `每日发布 ${config.dailyLimit} 条 · ${CONTENT_STYLES[config.contentStyle]?.name}风格` : "点击启动开始自动发布"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => generateContent(3)}
                  disabled={isGenerating || !config}
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      生成内容
                    </>
                  )}
                </Button>
                <Button data-testid="publish-stop"
                  className="gap-2"
                  onClick={toggleAgent}
                  variant={config?.isActive ? "destructive" : "default"}
                >
                  {config?.isActive ? (
                    <>
                      <Pause className="h-4 w-4" />
                      停止Agent
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      启动Agent
                    </>
                  )}
                </Button>
              </div>
            </div>
            {isGenerating && (
              <div className="mt-4">
                <Progress value={generateProgress} />
                <p className="text-sm text-muted-foreground text-center mt-2">
                  正在生成内容... {generateProgress}%
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 主内容区域 */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="queue" className="gap-2">
              <FileText className="h-4 w-4" />
              内容队列
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-2">
              <Settings className="h-4 w-4" />
              Agent配置
            </TabsTrigger>
            <TabsTrigger value="channels" className="gap-2">
              <Share2 className="h-4 w-4" />
              渠道管理
            </TabsTrigger>
          </TabsList>

          {/* 内容队列 */}
          <TabsContent value="queue" className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">筛选：</span>
                <Select value={queueFilter} onValueChange={setQueueFilter}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部</SelectItem>
                    <SelectItem value="pending">待发布</SelectItem>
                    <SelectItem value="published">已发布</SelectItem>
                    <SelectItem value="failed">失败</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button data-testid="publish-refresh" variant="outline" size="sm" onClick={loadContents}>
                <RefreshCw className="h-4 w-4 mr-2" />
                刷新
              </Button>
            </div>

            {filteredContents.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground mb-4">暂无内容</p>
                  <Button onClick={() => generateContent(3)} disabled={isGenerating}>
                    <Sparkles className="h-4 w-4 mr-2" />
                    生成内容
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="h-[500px]">
                <div className="space-y-3 pr-4">
                  {filteredContents.map((content) => (
                    <Card key={content.id} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-medium truncate">{content.title}</h4>
                              <Badge variant={
                                content.status === "published" ? "default" :
                                content.status === "pending" ? "secondary" :
                                content.status === "approved" ? "outline" :
                                content.status === "failed" ? "destructive" : "outline"
                              }>
                                {content.status === "pending" && "待审核"}
                                {content.status === "approved" && "已批准"}
                                {content.status === "published" && "已发布"}
                                {content.status === "failed" && "发布失败"}
                                {content.status === "publishing" && "发布中"}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {content.content}
                            </p>
                            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                              <span>{CONTENT_STYLES[content.style]?.name}</span>
                              <span>{CONTENT_LENGTHS[content.length]?.name}</span>
                              <span>{content.channels?.length || 0} 个渠道</span>
                              <span>{new Date(content.createdAt).toLocaleString("zh-CN")}</span>
                            </div>
                            {content.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {content.tags.map((tag, i) => (
                                  <Badge key={i} variant="outline" className="text-xs">
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedContent(content);
                                setIsViewDialogOpen(true);
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {content.status === "pending" && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-green-600 hover:text-green-700"
                                onClick={() => updateContentStatus(content.id, "approved")}
                              >
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                            )}
                            {content.status === "approved" && (
                              <Button data-testid="publish-publish"
                                variant="ghost"
                                size="icon"
                                className="text-blue-600 hover:text-blue-700"
                                onClick={() => handleRPAPublish(content)}
                                title="RPA自动发布"
                              >
                                <Zap className="h-4 w-4" />
                              </Button>
                            )}
                            {(content.status === "pending" || content.status === "approved") && (
                              <Button data-testid="publish-publish-2"
                                variant="ghost"
                                size="icon"
                                className="text-purple-600 hover:text-purple-700"
                                onClick={() => handleRPAPublish(content)}
                                title="一键发布到已授权平台"
                              >
                                <Share2 className="h-4 w-4" />
                              </Button>
                            )}
                            <Button data-testid="publish-config"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => deleteContent(content.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          {/* Agent配置 */}
          <TabsContent value="config" className="space-y-6">
            {config && (
              <>
                {/* 基础配置 */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Bot className="h-5 w-5" />
                      基础配置
                    </CardTitle>
                    <CardDescription>设置内容生成的核心参数</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* 每日发布条数 */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Label>每日发布条数</Label>
                        <span className="text-2xl font-bold text-primary">{config.dailyLimit}</span>
                      </div>
                      <Slider
                        value={[config.dailyLimit]}
                        onValueChange={([value]) => saveConfig({ dailyLimit: value })}
                        min={1}
                        max={50}
                        step={1}
                      />
                      <p className="text-sm text-muted-foreground">建议每天发布 10-20 条内容以保持活跃度</p>
                    </div>

                    {/* 内容风格 */}
                    <div className="space-y-3">
                      <Label>内容风格</Label>
                      <div className="grid grid-cols-3 gap-3">
                        {Object.entries(CONTENT_STYLES).map(([key, value]) => (
                          <div
                            key={key}
                            className={cn(
                              "p-3 rounded-lg border cursor-pointer transition-all",
                              config.contentStyle === key
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "hover:border-primary/50"
                            )}
                            onClick={() => saveConfig({ contentStyle: key as any })}
                          >
                            <p className="font-medium">{value.name}</p>
                            <p className="text-xs text-muted-foreground mt-1">{value.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 内容长度 */}
                    <div className="space-y-3">
                      <Label>内容长度</Label>
                      <div className="grid grid-cols-4 gap-3">
                        {Object.entries(CONTENT_LENGTHS).map(([key, value]) => (
                          <div
                            key={key}
                            className={cn(
                              "p-3 rounded-lg border cursor-pointer transition-all text-center",
                              config.contentLength === key
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "hover:border-primary/50"
                            )}
                            onClick={() => saveConfig({ contentLength: key as any })}
                          >
                            <p className="font-medium">{value.name}</p>
                            <p className="text-xs text-muted-foreground">{value.minWords}-{value.maxWords}字</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 泛化程度 */}
                    <div className="space-y-3">
                      <Label>泛化程度</Label>
                      <div className="grid grid-cols-3 gap-3">
                        {Object.entries(GENERALIZATION_LEVELS).map(([key, value]) => (
                          <div
                            key={key}
                            className={cn(
                              "p-3 rounded-lg border cursor-pointer transition-all",
                              config.generalization === key
                                ? "border-primary bg-primary/5 ring-1 ring-primary"
                                : "hover:border-primary/50"
                            )}
                            onClick={() => saveConfig({ generalization: key as any })}
                          >
                            <p className="font-medium">{value.name}</p>
                            <p className="text-xs text-muted-foreground mt-1">{value.description}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 关键词与受众 */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5" />
                      关键词与受众
                    </CardTitle>
                    <CardDescription>设置内容关键词和目标受众</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* 关键词 */}
                    <div className="space-y-3">
                      <Label>核心关键词（自动融入内容）</Label>
                      <div className="flex flex-wrap gap-2">
                        {config.keywords.map((keyword) => (
                          <Badge key={keyword} variant="secondary" className="gap-1">
                            {keyword}
                            <X
                              className="h-3 w-3 cursor-pointer hover:text-destructive"
                              onClick={() => removeKeyword(keyword)}
                            />
                          </Badge>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="输入关键词"
                          value={newKeyword}
                          onChange={(e) => setNewKeyword(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && addKeyword()}
                        />
                        <Button variant="outline" onClick={addKeyword}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* 目标受众 */}
                    <div className="space-y-3">
                      <Label>目标受众</Label>
                      <div className="flex flex-wrap gap-2">
                        {config.targetAudience.map((audience) => (
                          <Badge key={audience} variant="outline" className="gap-1">
                            {audience}
                            <X
                              className="h-3 w-3 cursor-pointer hover:text-destructive"
                              onClick={() => removeAudience(audience)}
                            />
                          </Badge>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="输入受众标签"
                          value={newAudience}
                          onChange={(e) => setNewAudience(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && addAudience()}
                        />
                        <Button data-testid="publish-publish-3" variant="outline" onClick={addAudience}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 发布时段 */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ClockIcon className="h-5 w-5" />
                      发布时段
                    </CardTitle>
                    <CardDescription>设置自动发布的时段分布</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {config.publishWindows.map((window, index) => (
                        <div key={index} className="flex items-center justify-between p-3 rounded-lg border">
                          <div className="flex items-center gap-4">
                            <span className="font-medium">{window.start} - {window.end}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-muted-foreground">权重：</span>
                              <Slider
                                value={[window.weight]}
                                onValueChange={([value]) => {
                                  const newWindows = [...config.publishWindows];
                                  newWindows[index] = { ...window, weight: value };
                                  saveConfig({ publishWindows: newWindows });
                                }}
                                min={1}
                                max={10}
                                step={1}
                                className="w-24"
                              />
                              <span className="text-sm font-medium w-6">{window.weight}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-sm text-muted-foreground mt-4">
                      💡 权重越高，该时段发布内容的概率越大
                    </p>
                  </CardContent>
                </Card>

                {/* 审核模式 */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Zap className="h-5 w-5" />
                      审核模式
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { key: "auto", name: "自动审核", desc: "无需人工干预，自动发布" },
                        { key: "manual", name: "人工审核", desc: "每条内容需人工批准" },
                        { key: "hybrid", name: "混合模式", desc: "敏感内容人工审核" },
                      ].map((mode) => (
                        <div
                          key={mode.key}
                          className={cn(
                            "p-3 rounded-lg border cursor-pointer transition-all",
                            config.reviewMode === mode.key
                              ? "border-primary bg-primary/5 ring-1 ring-primary"
                              : "hover:border-primary/50"
                          )}
                          onClick={() => saveConfig({ reviewMode: mode.key as any })}
                        >
                          <p className="font-medium">{mode.name}</p>
                          <p className="text-xs text-muted-foreground mt-1">{mode.desc}</p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          {/* 渠道管理 */}
          <TabsContent value="channels" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Share2 className="h-5 w-5" />
                  发布渠道
                </CardTitle>
                <CardDescription>选择并配置内容发布渠道</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {PUBLISH_PLATFORMS.map((platform) => {
                    const channelConfig = config?.channels.find(c => c.platform === platform.id);
                    const isEnabled = channelConfig?.enabled || false;
                    const authorization = getAuthorization(platform.id);
                    
                    return (
                      <Card key={platform.id} className={cn(
                        "relative overflow-hidden transition-all",
                        isEnabled && "border-primary/50 bg-primary/5"
                      )}>
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <span className="text-2xl">{platform.icon}</span>
                              <div>
                                <h4 className="font-medium">{platform.name}</h4>
                                <p className="text-xs text-muted-foreground">
                                  {platform.dailyLimit > 0 ? `每日${platform.dailyLimit}条` : "无限制"}
                                </p>
                              </div>
                            </div>
                            <Switch
                              checked={isEnabled}
                              onCheckedChange={() => toggleChannel(platform.id)}
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1">
                            {platform.features.map((feature) => (
                              <Badge key={feature} variant="outline" className="text-xs">
                                {feature}
                              </Badge>
                            ))}
                          </div>
                          {isEnabled && (
                            <div className="mt-3 pt-3 border-t space-y-2">
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-muted-foreground">授权状态</span>
                                {authorization ? (
                                  <div className="flex items-center gap-2">
                                    <Badge variant="default" className="gap-1">
                                      <CheckCircle className="h-3 w-3" />
                                      已授权
                                    </Badge>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 text-xs text-destructive hover:text-destructive"
                                      onClick={() => revokeAuth(platform.id)}
                                    >
                                      取消
                                    </Button>
                                  </div>
                                ) : (
                                  <Button 
                                    size="sm" 
                                    variant="outline"
                                    onClick={() => openAuthDialog(platform.id)}
                                  >
                                    <Link2 className="h-3 w-3 mr-1" />
                                    去授权
                                  </Button>
                                )}
                              </div>
                              {authorization && (
                                <div className="flex items-center gap-2 p-2 rounded bg-muted/50">
                                  {authorization.avatar ? (
                                    <img 
                                      src={authorization.avatar} 
                                      alt={authorization.accountName}
                                      className="w-6 h-6 rounded-full"
                                    />
                                  ) : (
                                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center">
                                      <span className="text-xs">{authorization.accountName[0]}</span>
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{authorization.accountName}</p>
                                    <p className="text-xs text-muted-foreground">
                                      已发布 {authorization.publishCount} 条
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* 内容预览对话框 */}
        <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle>{selectedContent?.title}</DialogTitle>
              <DialogDescription>
                {selectedContent && (
                  <div className="flex items-center gap-4 mt-2">
                    <span>{CONTENT_STYLES[selectedContent.style]?.name}风格</span>
                    <span>{CONTENT_LENGTHS[selectedContent.length]?.name}</span>
                    <Badge variant={
                      selectedContent.status === "published" ? "default" :
                      selectedContent.status === "pending" ? "secondary" : "outline"
                    }>
                      {selectedContent.status === "pending" && "待审核"}
                      {selectedContent.status === "approved" && "已批准"}
                      {selectedContent.status === "published" && "已发布"}
                    </Badge>
                  </div>
                )}
              </DialogDescription>
            </DialogHeader>
            {selectedContent && (
              <ScrollArea className="max-h-[50vh]">
                <div className="space-y-4">
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <p className="whitespace-pre-wrap">{selectedContent.content}</p>
                  </div>
                  {selectedContent.tags.length > 0 && (
                    <div>
                      <Label className="text-sm text-muted-foreground">标签</Label>
                      <div className="flex flex-wrap gap-1 mt-2">
                        {selectedContent.tags.map((tag, i) => (
                          <Badge key={i} variant="outline">{tag}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-4">
                    {selectedContent.status === "pending" && (
                      <>
                        <Button variant="outline" onClick={() => {
                          updateContentStatus(selectedContent.id, "approved");
                          setIsViewDialogOpen(false);
                        }}>
                          批准发布
                        </Button>
                        <Button onClick={() => {
                          handleRPAPublish(selectedContent);
                        }}>
                          <Zap className="h-4 w-4 mr-2" />
                          一键发布
                        </Button>
                        <Button variant="destructive" onClick={() => {
                          updateContentStatus(selectedContent.id, "rejected");
                          setIsViewDialogOpen(false);
                        }}>
                          拒绝
                        </Button>
                      </>
                    )}
                    {selectedContent.status === "approved" && (
                      <>
                        <Button variant="outline" onClick={() => {
                          updateContentStatus(selectedContent.id, "published");
                          setIsViewDialogOpen(false);
                        }}>
                          标记已发布
                        </Button>
                        <Button onClick={() => {
                          handleRPAPublish(selectedContent);
                        }}>
                          <Zap className="h-4 w-4 mr-2" />
                          RPA自动发布
                        </Button>
                      </>
                    )}
                    {selectedContent.status === "published" && (
                      <Badge variant="default" className="gap-1">
                        <CheckCircle className="h-3 w-3" />
                        已发布
                      </Badge>
                    )}
                  </div>
                </div>
              </ScrollArea>
            )}
          </DialogContent>
        </Dialog>

        {/* 授权登录对话框 */}
        <Dialog open={isAuthDialogOpen} onOpenChange={setIsAuthDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {authPlatform && PUBLISH_PLATFORMS.find(p => p.id === authPlatform)?.icon}
                {authPlatform && PLATFORM_AUTH_CONFIG[authPlatform]?.name} 授权
              </DialogTitle>
              <DialogDescription>
                授权后将自动发布内容到该平台
              </DialogDescription>
            </DialogHeader>
            
            {authPlatform && (
              <div className="space-y-4">
                {/* 授权方式选择 */}
                <div className="space-y-2">
                  <Label>授权方式</Label>
                  <div className="flex gap-2">
                    {PLATFORM_AUTH_CONFIG[authPlatform]?.authMethods.map((method) => (
                      <Button
                        key={method.method}
                        variant={authMethod === method.method ? "default" : "outline"}
                        size="sm"
                        onClick={() => setAuthMethod(method.method)}
                      >
                        {method.method === "qrcode" && <QrCode className="h-4 w-4 mr-1" />}
                        {method.method === "oauth" && <Link2 className="h-4 w-4 mr-1" />}
                        {method.method === "apikey" && <Settings className="h-4 w-4 mr-1" />}
                        {method.label}
                      </Button>
                    ))}
                  </div>
                </div>
                
                {/* 根据平台配置的字段显示表单 */}
                {authMethod === "password" && (
                  <div className="space-y-3">
                    {PLATFORM_AUTH_CONFIG[authPlatform]?.authMethods
                      .find(m => m.method === authMethod)?.fields.includes("username") && (
                      <div className="space-y-2">
                        <Label htmlFor="username">账号</Label>
                        <Input
                          id="username"
                          placeholder="请输入账号"
                          value={authForm.username}
                          onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
                        />
                      </div>
                    )}
                    {PLATFORM_AUTH_CONFIG[authPlatform]?.authMethods
                      .find(m => m.method === authMethod)?.fields.includes("phone") && (
                      <div className="space-y-2">
                        <Label htmlFor="phone">手机号</Label>
                        <Input
                          id="phone"
                          placeholder="请输入手机号"
                          value={authForm.phone}
                          onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                        />
                      </div>
                    )}
                    {PLATFORM_AUTH_CONFIG[authPlatform]?.authMethods
                      .find(m => m.method === authMethod)?.fields.includes("password") && (
                      <div className="space-y-2">
                        <Label htmlFor="password">密码</Label>
                        <Input
                          id="password"
                          type="password"
                          placeholder="请输入密码"
                          value={authForm.password}
                          onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                        />
                      </div>
                    )}
                    {PLATFORM_AUTH_CONFIG[authPlatform]?.authMethods
                      .find(m => m.method === authMethod)?.fields.includes("verifyCode") && (
                      <div className="space-y-2">
                        <Label htmlFor="verifyCode">验证码</Label>
                        <div className="flex gap-2">
                          <Input
                            id="verifyCode"
                            placeholder="请输入验证码"
                            value={authForm.verifyCode}
                            onChange={(e) => setAuthForm({ ...authForm, verifyCode: e.target.value })}
                          />
                          <Button variant="outline" size="sm">
                            获取验证码
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
                {/* API Key授权 */}
                {authMethod === "apikey" && (
                  <div className="space-y-3">
                    <div className="space-y-2">
                      <Label htmlFor="apiKey">API Key</Label>
                      <Input
                        id="apiKey"
                        placeholder="请输入API Key"
                        value={authForm.apiKey}
                        onChange={(e) => setAuthForm({ ...authForm, apiKey: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="apiSecret">API Secret</Label>
                      <Input
                        id="apiSecret"
                        type="password"
                        placeholder="请输入API Secret"
                        value={authForm.apiSecret}
                        onChange={(e) => setAuthForm({ ...authForm, apiSecret: e.target.value })}
                      />
                    </div>
                  </div>
                )}
                
                {/* OAuth授权 */}
                {authMethod === "oauth" && (
                  <div className="py-6 text-center">
                    <Button 
                      className="w-full"
                      onClick={() => {
                        // 跳转到OAuth授权页面
                        if (authPlatform) {
                          window.open(PLATFORM_AUTH_CONFIG[authPlatform]?.helpUrl, '_blank');
                        }
                      }}
                    >
                      <ExternalLink className="h-4 w-4 mr-2" />
                      前往授权
                    </Button>
                    <p className="text-sm text-muted-foreground mt-3">
                      点击后将跳转到平台授权页面
                    </p>
                  </div>
                )}
                
                {/* 扫码/网页登录授权 */}
                {authMethod === "qrcode" && (
                  <div className="py-4">
                    {/* 未打开登录页面 */}
                    {!isWebLoginOpen && (
                      <div className="text-center space-y-4">
                        <div className="w-48 h-48 mx-auto bg-primary/5 rounded-lg flex items-center justify-center border-2 border-dashed border-primary/20">
                          <div className="text-center">
                            <ExternalLink className="h-12 w-12 mx-auto text-primary/60 mb-2" />
                            <p className="text-sm text-muted-foreground">网页登录</p>
                          </div>
                        </div>
                        <Button 
                          onClick={openWebLogin}
                          className="w-full"
                        >
                          <ExternalLink className="h-4 w-4 mr-2" />
                          打开{PLATFORM_AUTH_CONFIG[authPlatform]?.name}登录页面
                        </Button>
                        <div className="bg-muted/50 rounded-lg p-3 text-left">
                          <p className="text-sm font-medium mb-2">登录步骤：</p>
                          <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                            <li>点击按钮打开登录页面</li>
                            <li>在新窗口中完成登录</li>
                            <li>登录成功后返回此页面</li>
                            <li>点击"已完成登录"按钮</li>
                          </ol>
                        </div>
                      </div>
                    )}
                    
                    {/* 等待用户登录完成 */}
                    {isWebLoginOpen && isWaitingLogin && (
                      <div className="text-center space-y-4">
                        <div className="w-16 h-16 mx-auto bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                          <Loader2 className="h-8 w-8 text-blue-600 dark:text-blue-400 animate-spin" />
                        </div>
                        <div>
                          <p className="font-medium">请在打开的窗口中完成登录</p>
                          <p className="text-sm text-muted-foreground mt-1">登录成功后请点击下方按钮</p>
                        </div>
                        
                        <div className="flex gap-2">
                          <Button 
                            variant="outline" 
                            className="flex-1"
                            onClick={openWebLogin}
                          >
                            <ExternalLink className="h-4 w-4 mr-2" />
                            重新打开
                          </Button>
                          <Button 
                            variant="outline" 
                            className="flex-1"
                            onClick={cancelWebLogin}
                          >
                            取消
                          </Button>
                        </div>
                        
                        <Button 
                          className="w-full"
                          onClick={confirmLoginComplete}
                          disabled={isAuthenticating}
                        >
                          {isAuthenticating ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              保存中...
                            </>
                          ) : (
                            <>
                              <CheckCircle className="h-4 w-4 mr-2" />
                              已完成登录
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                    
                    {/* 登录成功 */}
                    {isWebLoginOpen && !isWaitingLogin && (
                      <div className="text-center space-y-4">
                        <div className="w-16 h-16 mx-auto bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center">
                          <CheckCircle className="h-8 w-8 text-green-600 dark:text-green-400" />
                        </div>
                        <div>
                          <p className="font-medium text-green-600 dark:text-green-400">授权成功！</p>
                          <p className="text-sm text-muted-foreground mt-1">正在同步账号信息...</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                
                {/* 帮助链接 */}
                <div className="flex items-center justify-between text-sm">
                  <a
                    href={PLATFORM_AUTH_CONFIG[authPlatform]?.helpUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="h-3 w-3" />
                    如何获取授权?
                  </a>
                </div>
              </div>
            )}
            
            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setIsAuthDialogOpen(false);
                cancelWebLogin();
              }}>
                关闭
              </Button>
              {authMethod === "password" && (
                <Button 
                  onClick={submitAuth}
                  disabled={isAuthenticating}
                >
                  {isAuthenticating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  确认授权
                </Button>
              )}
              {authMethod === "apikey" && (
                <Button 
                  onClick={submitAuth}
                  disabled={isAuthenticating}
                >
                  {isAuthenticating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  确认授权
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
