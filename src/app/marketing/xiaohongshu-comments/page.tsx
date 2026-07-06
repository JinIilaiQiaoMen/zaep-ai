"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MessageSquare,
  Heart,
  Send,
  RefreshCw,
  Bot,
  Settings,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Bookmark,
  Zap,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Sparkles,
  ThumbsUp,
  Reply,
  ExternalLink,
  Link2,
  Key,
} from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// 评论数据类型
interface Comment {
  id: string;
  noteId: string;
  noteTitle: string;
  noteImage?: string;
  commentId: string;
  commentContent: string;
  commentTime: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  isRead: boolean;
  isReplied: boolean;
  isLiked?: boolean;
}

// 统计数据
interface Stats {
  total: number;
  unread: number;
  replied: number;
  pending: number;
}

export default function XiaohongshuCommentsPage() {
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [selectedComment, setSelectedComment] = useState<Comment | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [isReplying, setIsReplying] = useState(false);
  const [showReplyDialog, setShowReplyDialog] = useState(false);
  
  // 自动回复设置
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoReplyTemplate, setAutoReplyTemplate] = useState("感谢您的关注和支持！如有任何问题，欢迎随时私信我～");
  const [autoLikeEnabled, setAutoLikeEnabled] = useState(false);
  
  // AI智能回复设置
  const [aiReplyEnabled, setAiReplyEnabled] = useState(true);
  const [aiPersonality, setAiPersonality] = useState<'friendly' | 'professional' | 'humorous' | 'warm' | 'concise'>('friendly');
  const [aiCustomInstructions, setAiCustomInstructions] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  
  // 定时任务状态
  const [schedulerStatus, setSchedulerStatus] = useState<{
    isRunning: boolean;
    todayRepliedCount: number;
  }>({ isRunning: false, todayRepliedCount: 0 });
  
  // 统计数据
  const [stats, setStats] = useState<Stats>({
    total: 0,
    unread: 0,
    replied: 0,
    pending: 0,
  });
  
  // 账号状态
  const [accountStatus, setAccountStatus] = useState<{
    connected: boolean;
    accountName?: string;
    lastSync?: string;
  }>({ connected: false });

  // 同步评论
  const syncComments = useCallback(async () => {
    setIsSyncing(true);
    try {
      const response = await fetch("/api/xiaohongshu/auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fetchComments" }),
      });
      
      const data = await response.json();
      
      if (data.needAccount) {
        toast.error("请先在支撑系统 > 账号管理中添加小红书账号");
        return;
      }
      
      if (data.success) {
        setComments(data.comments || []);
        setAccountStatus({
          connected: true,
          accountName: data.accountName,
          lastSync: new Date().toLocaleString(),
        });
        
        // 计算统计
        const total = data.comments?.length || 0;
        const unread = data.comments?.filter((c: Comment) => !c.isRead).length || 0;
        const replied = data.comments?.filter((c: Comment) => c.isReplied).length || 0;
        setStats({ total, unread, replied, pending: total - replied });
        
        toast.success(`同步成功，获取到 ${total} 条评论`);
      } else {
        toast.error(data.error || "同步失败");
      }
    } catch (error: any) {
      toast.error("同步失败: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // 回复评论
  const handleReply = async () => {
    if (!selectedComment || !replyContent.trim()) {
      toast.error("请输入回复内容");
      return;
    }
    
    setIsReplying(true);
    try {
      const response = await fetch("/api/xiaohongshu/auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "replyComment",
          noteId: selectedComment.noteId,
          commentId: selectedComment.commentId,
          content: replyContent,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        toast.success("回复成功");
        // 更新评论状态
        setComments(prev => prev.map(c => 
          c.id === selectedComment.id ? { ...c, isReplied: true } : c
        ));
        setShowReplyDialog(false);
        setReplyContent("");
        setSelectedComment(null);
      } else {
        toast.error(data.error || "回复失败");
      }
    } catch (error: any) {
      toast.error("回复失败: " + error.message);
    } finally {
      setIsReplying(false);
    }
  };

  // 点赞评论
  const handleLike = async (comment: Comment) => {
    try {
      const response = await fetch("/api/xiaohongshu/auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "likeComment",
          noteId: comment.noteId,
          commentId: comment.commentId,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        toast.success("点赞成功");
        setComments(prev => prev.map(c => 
          c.id === comment.id ? { ...c, isLiked: true } : c
        ));
      } else {
        toast.error(data.error || "点赞失败");
      }
    } catch (error: any) {
      toast.error("点赞失败: " + error.message);
    }
  };

  // 自动回复所有
  const handleAutoReplyAll = async () => {
    const unrepliedComments = comments.filter(c => !c.isReplied);
    if (unrepliedComments.length === 0) {
      toast.info("没有待回复的评论");
      return;
    }
    
    if (!confirm(`确定要自动回复 ${unrepliedComments.length} 条评论吗？${aiReplyEnabled ? '（AI智能回复）' : '（模板回复）'}`)) {
      return;
    }
    
    setIsSyncing(true);
    try {
      const response = await fetch("/api/xiaohongshu/auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "autoReply",
          autoReplyContent: autoReplyTemplate,
          useAI: aiReplyEnabled,
          personality: aiPersonality,
          customInstructions: aiCustomInstructions,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        toast.success(data.message);
        syncComments();
      } else {
        toast.error(data.error || "自动回复失败");
      }
    } catch (error: any) {
      toast.error("自动回复失败: " + error.message);
    } finally {
      setIsSyncing(false);
    }
  };

  // 生成AI回复
  const generateAIReply = async (comment: Comment) => {
    if (!aiReplyEnabled) {
      const templates = [
        `感谢${comment.userName}的关注和支持！如有任何问题，欢迎随时私信我～`,
        `谢谢${comment.userName}的评论！我们会持续为您带来更多优质内容✨`,
        `感谢亲的认可！您的支持是我们最大的动力💕`,
      ];
      setReplyContent(templates[Math.floor(Math.random() * templates.length)]);
      return;
    }

    setIsGenerating(true);
    try {
      const response = await fetch("/api/xiaohongshu/auto-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generateReply",
          comment: {
            id: comment.id,
            noteId: comment.noteId,
            commentId: comment.commentId,
            commentContent: comment.commentContent,
            userName: comment.userName,
            noteTitle: comment.noteTitle,
          },
          useAI: true,
          personality: aiPersonality,
          customInstructions: aiCustomInstructions,
        }),
      });

      const data = await response.json();

      if (data.success && data.reply) {
        setReplyContent(data.reply);
        toast.success("AI回复已生成");
      } else {
        toast.error(data.error || "生成失败，使用模板回复");
        const templates = [
          `感谢${comment.userName}的关注和支持！如有任何问题，欢迎随时私信我～`,
          `谢谢${comment.userName}的评论！我们会持续为您带来更多优质内容✨`,
        ];
        setReplyContent(templates[Math.floor(Math.random() * templates.length)]);
      }
    } catch (error: any) {
      toast.error("生成失败: " + error.message);
      const templates = [
        `感谢${comment.userName}的关注和支持！如有任何问题，欢迎随时私信我～`,
      ];
      setReplyContent(templates[0]);
    } finally {
      setIsGenerating(false);
    }
  };

  // 打开回复对话框
  const openReplyDialog = (comment: Comment) => {
    setSelectedComment(comment);
    setReplyContent("");
    setShowReplyDialog(true);
  };

  return (
    <MainLayout title="小红书评论管理">
      <div className="space-y-6">
        {/* 顶部状态栏 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-red-500" />
              小红书评论管理
            </h1>
            <p className="text-muted-foreground mt-1">
              自动化管理小红书评论，支持自动回复、点赞等功能
            </p>
          </div>
          <div className="flex items-center gap-3">
            {accountStatus.connected && (
              <Badge variant="outline" className="gap-1">
                <CheckCircle className="h-3 w-3 text-green-500" />
                {accountStatus.accountName}
              </Badge>
            )}
            <Button 
              onClick={syncComments} 
              disabled={isSyncing}
              variant="outline"
            >
              {isSyncing ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4 mr-2" />
              )}
              同步评论
            </Button>
          </div>
        </div>

        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">总评论数</p>
                </div>
                <MessageSquare className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-blue-600">{stats.unread}</p>
                  <p className="text-sm text-muted-foreground">未读</p>
                </div>
                <Clock className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.replied}</p>
                  <p className="text-sm text-muted-foreground">已回复</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.pending}</p>
                  <p className="text-sm text-muted-foreground">待回复</p>
                </div>
                <Reply className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* 评论列表 */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>评论列表</CardTitle>
                  <CardDescription>管理所有评论，支持一键回复和点赞</CardDescription>
                </div>
                <Button 
                  onClick={handleAutoReplyAll}
                  disabled={isSyncing || stats.pending === 0}
                  className="gap-2"
                >
                  <Bot className="h-4 w-4" />
                  一键自动回复
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {!accountStatus.connected ? (
                <div className="text-center py-12">
                  <Link2 className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground mb-4">请先连接小红书账号</p>
                  <Button onClick={syncComments}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    连接账号
                  </Button>
                </div>
              ) : comments.length === 0 ? (
                <div className="text-center py-12">
                  <MessageSquare className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">暂无评论数据</p>
                  <p className="text-sm text-muted-foreground mt-2">点击"同步评论"获取最新数据</p>
                </div>
              ) : (
                <ScrollArea className="h-[600px]">
                  <div className="space-y-4">
                    {comments.map((comment) => (
                      <Card 
                        key={comment.id}
                        className={cn(
                          "transition-all hover:shadow-md",
                          !comment.isRead && "border-l-4 border-l-blue-500",
                          comment.isReplied && "bg-green-50/50"
                        )}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start gap-4">
                            {/* 用户头像 */}
                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                              {comment.userAvatar ? (
                                <img 
                                  src={comment.userAvatar} 
                                  alt={comment.userName}
                                  className="h-10 w-10 rounded-full object-cover"
                                />
                              ) : (
                                <User className="h-5 w-5 text-muted-foreground" />
                              )}
                            </div>
                            
                            {/* 评论内容 */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold">{comment.userName}</span>
                                <Badge variant="outline" className="text-xs">
                                  小红书
                                </Badge>
                                {comment.isReplied && (
                                  <Badge className="bg-green-100 text-green-700 text-xs">
                                    <CheckCircle className="h-3 w-3 mr-1" />
                                    已回复
                                  </Badge>
                                )}
                              </div>
                              
                              <p className="mt-1 text-sm">{comment.commentContent}</p>
                              
                              {comment.noteTitle && (
                                <p className="text-xs text-muted-foreground mt-1 truncate">
                                  笔记：{comment.noteTitle}
                                </p>
                              )}
                              
                              <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {comment.commentTime}
                                </span>
                              </div>
                            </div>
                            
                            {/* 操作按钮 */}
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleLike(comment)}
                                disabled={comment.isLiked}
                                className={cn(
                                  "gap-1",
                                  comment.isLiked && "text-red-500"
                                )}
                              >
                                <Heart className={cn("h-4 w-4", comment.isLiked && "fill-current")} />
                                {comment.isLiked ? "已赞" : "点赞"}
                              </Button>
                              <Button
                                size="sm"
                                variant={comment.isReplied ? "outline" : "default"}
                                onClick={() => openReplyDialog(comment)}
                                className="gap-1"
                              >
                                <Reply className="h-4 w-4" />
                                {comment.isReplied ? "再次回复" : "回复"}
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          {/* 自动回复设置 */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                自动回复设置
              </CardTitle>
              <CardDescription>配置自动回复和点赞规则</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* 自动回复开关 */}
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="flex items-center gap-2">
                    <Bot className="h-4 w-4" />
                    自动回复
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    自动回复所有新评论
                  </p>
                </div>
                <Switch
                  checked={autoReplyEnabled}
                  onCheckedChange={setAutoReplyEnabled}
                />
              </div>
              
              <Separator />
              
              {/* 自动点赞开关 */}
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="flex items-center gap-2">
                    <Heart className="h-4 w-4" />
                    自动点赞
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    自动点赞所有评论
                  </p>
                </div>
                <Switch
                  checked={autoLikeEnabled}
                  onCheckedChange={setAutoLikeEnabled}
                />
              </div>
              
              <Separator />
              
              {/* AI智能回复开关 */}
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    AI智能回复
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    使用大模型生成个性化回复
                  </p>
                </div>
                <Switch
                  checked={aiReplyEnabled}
                  onCheckedChange={setAiReplyEnabled}
                />
              </div>

              {aiReplyEnabled && (
                <>
                  <Separator />
                  
                  {/* AI回复风格 */}
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Bot className="h-4 w-4" />
                      回复风格
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: 'friendly', label: '亲切友好', icon: '😊' },
                        { value: 'professional', label: '专业正式', icon: '💼' },
                        { value: 'humorous', label: '幽默风趣', icon: '😄' },
                        { value: 'warm', label: '温暖贴心', icon: '💕' },
                        { value: 'concise', label: '简洁明了', icon: '✨' },
                      ].map((style) => (
                        <Button
                          key={style.value}
                          variant={aiPersonality === style.value ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setAiPersonality(style.value as any)}
                          className="gap-1"
                        >
                          <span>{style.icon}</span>
                          {style.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  
                  <Separator />
                  
                  {/* 自定义指令 */}
                  <div className="space-y-2">
                    <Label>自定义指令（可选）</Label>
                    <Textarea
                      value={aiCustomInstructions}
                      onChange={(e) => setAiCustomInstructions(e.target.value)}
                      placeholder="例如：强调产品特点、引导用户私信咨询、使用特定话术..."
                      rows={3}
                      className="text-sm"
                    />
                  </div>
                </>
              )}
              
              <Separator />
              
              {/* 回复模板 */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  回复模板
                </Label>
                <Textarea
                  value={autoReplyTemplate}
                  onChange={(e) => setAutoReplyTemplate(e.target.value)}
                  placeholder="输入自动回复的模板内容..."
                  rows={4}
                />
                <p className="text-xs text-muted-foreground">
                  支持 {"{userName}"} 占位符，将自动替换为用户名
                </p>
              </div>
              
              <Separator />
              
              {/* 快捷回复模板 */}
              <div className="space-y-2">
                <Label>快捷回复模板</Label>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    "感谢关注！如有问题欢迎私信～",
                    "谢谢支持！我们会继续加油💪",
                    "感谢您的评论！",
                    "收到！感谢反馈～",
                  ].map((template, i) => (
                    <Button
                      key={i}
                      variant="outline"
                      size="sm"
                      className="justify-start text-left h-auto py-2"
                      onClick={() => setAutoReplyTemplate(template)}
                    >
                      {template}
                    </Button>
                  ))}
                </div>
              </div>
              
              <Separator />
              
              {/* 使用说明 */}
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>使用说明</AlertTitle>
                <AlertDescription className="text-xs">
                  <ol className="list-decimal list-inside space-y-1 mt-2">
                    <li>在支撑系统 &gt; 账号管理中添加小红书账号</li>
                    <li>配置账号的Cookie认证信息</li>
                    <li>点击"同步评论"获取最新评论</li>
                    <li>选择回复或使用自动回复功能</li>
                  </ol>
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        </div>

        {/* 回复对话框 */}
        <Dialog open={showReplyDialog} onOpenChange={setShowReplyDialog}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Reply className="h-5 w-5" />
                回复评论
              </DialogTitle>
              <DialogDescription>
                回复 {selectedComment?.userName} 的评论
              </DialogDescription>
            </DialogHeader>
            
            {selectedComment && (
              <div className="space-y-4">
                {/* 原评论 */}
                <div className="bg-muted/50 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <User className="h-4 w-4" />
                    <span className="font-medium">{selectedComment.userName}</span>
                    <span className="text-xs text-muted-foreground">{selectedComment.commentTime}</span>
                  </div>
                  <p className="text-sm">{selectedComment.commentContent}</p>
                </div>
                
                {/* 回复输入 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>回复内容</Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => generateAIReply(selectedComment)}
                      disabled={isGenerating}
                      className="gap-1"
                    >
                      {isGenerating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      AI生成
                    </Button>
                  </div>
                  <Textarea
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    placeholder="输入回复内容..."
                    rows={4}
                  />
                </div>
              </div>
            )}
            
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setShowReplyDialog(false)}>
                取消
              </Button>
              <Button onClick={handleReply} disabled={isReplying || !replyContent.trim()}>
                {isReplying && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                <Send className="h-4 w-4 mr-2" />
                发送回复
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
