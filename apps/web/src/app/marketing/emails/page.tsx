"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Mail,
  Send,
  Clock,
  Eye,
  CheckCircle,
  XCircle,
  Sparkles,
  MoreHorizontal,
  Edit,
  Trash2,
  RefreshCw,
  Plus,
  MessageSquare,
  Bot,
  Settings,
  Bell,
  BellOff,
  Globe,
  ShoppingBag,
  Store,
  Smartphone,
  Link2,
  FileText,
  Zap,
  Pause,
  Play,
  Copy,
  ExternalLink,
  Loader2,
  AlertTriangle,
  Heart,
} from "lucide-react";
import { useState, useEffect } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// 平台配置
const PLATFORMS = {
  // 国内电商
  taobao: { name: "淘宝", icon: "🛒", category: "domestic_ecom", color: "text-orange-500" },
  tmall: { name: "天猫", icon: "🛍️", category: "domestic_ecom", color: "text-red-500" },
  jd: { name: "京东", icon: "📦", category: "domestic_ecom", color: "text-red-600" },
  pdd: { name: "拼多多", icon: "🎁", category: "domestic_ecom", color: "text-red-500" },
  // 社交电商
  xiaohongshu: { name: "小红书", icon: "📕", category: "social_ecom", color: "text-red-500" },
  douyin: { name: "抖音", icon: "🎵", category: "social_ecom", color: "text-black" },
  // 海外电商
  amazon: { name: "Amazon", icon: "📦", category: "overseas_ecom", color: "text-orange-500" },
  ebay: { name: "eBay", icon: "🏷️", category: "overseas_ecom", color: "text-blue-500" },
  shopify: { name: "Shopify", icon: "🛒", category: "overseas_ecom", color: "text-green-500" },
  aliexpress: { name: "AliExpress", icon: "🌍", category: "overseas_ecom", color: "text-orange-500" },
  lazada: { name: "Lazada", icon: "🏬", category: "overseas_ecom", color: "text-blue-500" },
  shopee: { name: "Shopee", icon: "🛍️", category: "overseas_ecom", color: "text-orange-500" },
  // 社交媒体
  facebook: { name: "Facebook", icon: "📘", category: "social", color: "text-blue-600" },
  twitter: { name: "Twitter/X", icon: "🐦", category: "social", color: "text-black" },
  instagram: { name: "Instagram", icon: "📷", category: "social", color: "text-pink-500" },
  whatsapp: { name: "WhatsApp", icon: "💬", category: "social", color: "text-green-500" },
  telegram: { name: "Telegram", icon: "✈️", category: "social", color: "text-blue-400" },
  linkedin: { name: "LinkedIn", icon: "💼", category: "social", color: "text-blue-700" },
  // 企业办公
  feishu: { name: "飞书", icon: "🚀", category: "enterprise", color: "text-blue-500" },
};

// 意图分析结果
interface IntentAnalysis {
  messageId: string;
  intent: string;
  sentiment: string;
  urgency: 'high' | 'medium' | 'low';
  category: string;
  keywords: string[];
  suggestedAction: string;
  confidence: number;
  language: string;
}

// AI生成的回复
interface GeneratedReply {
  messageId: string;
  customerName: string;
  platform: string;
  originalMessage: string;
  generatedReply: string;
  confidence: number;
  tone: string;
  intent?: string;
}

// 消息数据类型
interface Message {
  id: string;
  platform: keyof typeof PLATFORMS;
  customerId: string;
  customerName: string;
  customerAvatar?: string;
  subject: string;
  content: string;
  status: "unread" | "read" | "replied" | "pending";
  priority: "high" | "medium" | "low";
  receivedAt: string;
  repliedAt?: string;
  reply?: string;
  autoReplyEnabled: boolean;
  tags: string[];
  intentAnalysis?: IntentAnalysis;  // 添加意图分析结果
  // 小红书评论相关
  noteId?: string;        // 笔记ID
  noteImage?: string;     // 笔记图片
  commentId?: string;     // 评论ID
}

// 自动回复规则
interface AutoReplyRule {
  id: string;
  platform: keyof typeof PLATFORMS;
  name: string;
  keywords: string[];
  reply: string;
  enabled: boolean;
  priority: number;
}

// 消息模板
interface MessageTemplate {
  id: string;
  name: string;
  content: string;
  platform?: keyof typeof PLATFORMS;
  category: string;
}

// 初始消息数据
const initialMessages: Message[] = [
  {
    id: "1",
    platform: "taobao",
    customerId: "tb001",
    customerName: "买家小明",
    subject: "关于订单发货时间",
    content: "你好，请问我的订单什么时候能发货？已经下单两天了。",
    status: "unread",
    priority: "high",
    receivedAt: "2024-03-05 14:30",
    autoReplyEnabled: true,
    tags: ["发货", "订单"],
  },
  {
    id: "2",
    platform: "xiaohongshu",
    customerId: "xhs001",
    customerName: "小红书用户",
    subject: "产品咨询",
    content: "这款产品有什么颜色可选呀？适合什么肤质？",
    status: "pending",
    priority: "medium",
    receivedAt: "2024-03-05 13:20",
    autoReplyEnabled: true,
    tags: ["产品", "咨询"],
  },
  {
    id: "3",
    platform: "amazon",
    customerId: "amz001",
    customerName: "John Smith",
    subject: "Return Request",
    content: "I would like to return the product. It doesn't match the description.",
    status: "unread",
    priority: "high",
    receivedAt: "2024-03-05 12:15",
    autoReplyEnabled: false,
    tags: ["退货", "售后"],
  },
  {
    id: "4",
    platform: "facebook",
    customerId: "fb001",
    customerName: "Emma Wilson",
    subject: "Product Inquiry",
    content: "Hi, I'm interested in your products. Do you ship to the UK?",
    status: "replied",
    priority: "medium",
    receivedAt: "2024-03-05 10:00",
    repliedAt: "2024-03-05 10:30",
    reply: "Hi Emma! Yes, we do ship to the UK. Standard shipping takes 7-14 business days. Let me know if you have any other questions!",
    autoReplyEnabled: true,
    tags: ["国际", "物流"],
  },
  {
    id: "5",
    platform: "douyin",
    customerId: "dy001",
    customerName: "抖音用户A",
    subject: "直播问题",
    content: "直播间说的优惠券怎么领取啊？",
    status: "read",
    priority: "low",
    receivedAt: "2024-03-05 09:45",
    autoReplyEnabled: true,
    tags: ["直播", "优惠"],
  },
  {
    id: "6",
    platform: "whatsapp",
    customerId: "wa001",
    customerName: "+1 555 123 4567",
    subject: "Order Status",
    content: "Hello, can I check my order status? Order number: #12345",
    status: "unread",
    priority: "high",
    receivedAt: "2024-03-05 08:30",
    autoReplyEnabled: true,
    tags: ["订单", "状态"],
  },
];

// 初始自动回复规则
const initialAutoReplyRules: AutoReplyRule[] = [
  {
    id: "1",
    platform: "taobao",
    name: "发货时间回复",
    keywords: ["发货", "什么时候发", "几天发"],
    reply: "亲，您好！订单一般在付款后48小时内发货，如有特殊情况我们会提前通知。感谢您的耐心等待！",
    enabled: true,
    priority: 1,
  },
  {
    id: "2",
    platform: "xiaohongshu",
    name: "产品咨询回复",
    keywords: ["颜色", "尺码", "有什么"],
    reply: "亲，这款产品有多种颜色可选，适合各种肤质哦~ 具体可以点击商品详情查看，有任何问题随时联系我~",
    enabled: true,
    priority: 2,
  },
  {
    id: "3",
    platform: "amazon",
    name: "Return Auto Reply",
    keywords: ["return", "refund", "money back"],
    reply: "Thank you for contacting us. We're sorry to hear about your experience. Please provide your order number and we'll process your return request within 24 hours.",
    enabled: true,
    priority: 1,
  },
  {
    id: "4",
    platform: "whatsapp",
    name: "Order Status",
    keywords: ["order status", "order number", "tracking"],
    reply: "Thank you for your message! Please provide your order number and we'll check the status for you right away.",
    enabled: true,
    priority: 1,
  },
];

// 消息模板
const messageTemplates: MessageTemplate[] = [
  {
    id: "1",
    name: "欢迎语",
    content: "您好！欢迎光临我们的店铺，有什么可以帮助您的吗？",
    category: "问候",
  },
  {
    id: "2",
    name: "感谢购买",
    content: "感谢您的购买！我们会尽快为您安排发货，如有问题请随时联系我们。",
    category: "订单",
  },
  {
    id: "3",
    name: "物流查询",
    content: "您的订单已发货，快递单号：{tracking_number}，您可以在{platform}APP中查看物流详情。",
    category: "物流",
  },
  {
    id: "4",
    name: "English Welcome",
    content: "Hello! Thank you for your interest in our products. How can I help you today?",
    category: "International",
    platform: "amazon",
  },
  {
    id: "5",
    name: "Return Policy",
    content: "We offer a 30-day return policy. If you're not satisfied with your purchase, please contact us for a return authorization.",
    category: "International",
    platform: "amazon",
  },
];

const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  unread: { label: "未读", color: "text-red-600", bgColor: "bg-red-100" },
  read: { label: "已读", color: "text-gray-600", bgColor: "bg-gray-100" },
  replied: { label: "已回复", color: "text-green-600", bgColor: "bg-green-100" },
  pending: { label: "待处理", color: "text-amber-600", bgColor: "bg-amber-100" },
};

const priorityConfig: Record<string, { label: string; color: string }> = {
  high: { label: "高", color: "text-red-600" },
  medium: { label: "中", color: "text-amber-600" },
  low: { label: "低", color: "text-gray-600" },
};

export default function EmailsPage() {
  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("emails_messages");
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return initialMessages;
  });
  const [autoReplyRules, setAutoReplyRules] = useState<AutoReplyRule[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("emails_rules");
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return initialAutoReplyRules;
  });
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  
  // 持久化消息到 localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("emails_messages", JSON.stringify(messages));
    }
  }, [messages]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("emails_rules", JSON.stringify(autoReplyRules));
    }
  }, [autoReplyRules]);
  
  // 对话框状态
  const [isReplyDialogOpen, setIsReplyDialogOpen] = useState(false);
  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
  const [isRuleDialogOpen, setIsRuleDialogOpen] = useState(false);
  const [isPlatformDialogOpen, setIsPlatformDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // 回复表单
  const [replyContent, setReplyContent] = useState("");
  
  // 新规则表单
  const [newRule, setNewRule] = useState({
    platform: "taobao" as keyof typeof PLATFORMS,
    name: "",
    keywords: "",
    reply: "",
  });

  // 已连接的平台
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("emails_platforms");
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return ["taobao", "xiaohongshu", "amazon", "facebook", "whatsapp"];
  });

  // 自动回复总开关
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(true);

  // 飞书配置相关状态
  const [isFeishuConfigOpen, setIsFeishuConfigOpen] = useState(false);
  const [feishuConfigs, setFeishuConfigs] = useState<Record<string, {
    id: string;
    name: string;
    appId: string;
    appSecret: string;
    webhookUrl?: string;
    defaultReceiveId?: string;
    sendType: 'api' | 'webhook';
  }>>({});
  const [feishuForm, setFeishuForm] = useState({
    id: '',
    name: '',
    appId: '',
    appSecret: '',
    webhookUrl: '',
    defaultReceiveId: '',
    sendType: 'webhook' as 'api' | 'webhook',
  });
  const [isSendingToFeishu, setIsSendingToFeishu] = useState(false);
  const [sendToFeishu, setSendToFeishu] = useState(false); // 是否同步发送到飞书

  // 小红书Cookie相关状态
  const [isXHSCookieDialogOpen, setIsXHSCookieDialogOpen] = useState(false);
  const [xhsCookie, setXHSCookie] = useState('');
  const [xhsUserInfo, setXHSUserInfo] = useState<{ userId?: string; userName?: string } | null>(null);
  const [isSavingXHSCookie, setIsSavingXHSCookie] = useState(false);

  // 小红书评论专项功能状态
  const [aiReplyEnabled, setAiReplyEnabled] = useState(true);
  const [aiPersonality, setAiPersonality] = useState<'friendly' | 'professional' | 'humorous' | 'warm' | 'concise'>('friendly');
  const [aiCustomInstructions, setAiCustomInstructions] = useState("");
  const [autoReplyTemplate, setAutoReplyTemplate] = useState("感谢您的关注和支持！如有任何问题，欢迎随时私信我～");
  const [autoLikeEnabled, setAutoLikeEnabled] = useState(false);
  const [isAutoReplyingAll, setIsAutoReplyingAll] = useState(false);
  const [likedMessages, setLikedMessages] = useState<Set<string>>(new Set());
  
  // 手动添加评论对话框状态
  const [isManualCommentDialogOpen, setIsManualCommentDialogOpen] = useState(false);
  const [manualComment, setManualComment] = useState({
    noteUrl: '',
    userName: '',
    content: '',
  });
  
  // 手动添加评论处理函数
  const handleAddManualComment = () => {
    if (!manualComment.noteUrl.trim() || !manualComment.userName.trim() || !manualComment.content.trim()) {
      alert('请填写完整信息');
      return;
    }
    
    // 从URL提取笔记ID
    const noteIdMatch = manualComment.noteUrl.match(/explore\/([^/?]+)/);
    const noteId = noteIdMatch?.[1] || '';
    
    if (!noteId) {
      alert('笔记链接格式不正确，请使用类似 https://www.xiaohongshu.com/explore/xxx 的链接');
      return;
    }
    
    const newMessage: Message = {
      id: `manual_xhs_${Date.now()}`,
      platform: 'xiaohongshu',
      customerId: 'manual',
      customerName: manualComment.userName,
      subject: '评论了你的笔记（手动添加）',
      content: manualComment.content,
      status: 'unread',
      priority: 'medium',
      receivedAt: new Date().toLocaleString(),
      autoReplyEnabled: true,
      tags: ['评论', '手动添加'],
      noteId,
    };
    
    setMessages(prev => [newMessage, ...prev]);
    setManualComment({ noteUrl: '', userName: '', content: '' });
    setIsManualCommentDialogOpen(false);
    alert('评论已添加！点击该消息可以跳转到小红书回复。');
  };

  // AI智能回复相关状态
  const [isAIBatchDialogOpen, setIsAIBatchDialogOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingReplies, setIsGeneratingReplies] = useState(false);
  const [intentResults, setIntentResults] = useState<IntentAnalysis[]>([]);
  const [generatedReplies, setGeneratedReplies] = useState<GeneratedReply[]>([]);
  const [streamingReplies, setStreamingReplies] = useState<Map<string, string>>(new Map());
  const [currentReplyIndex, setCurrentReplyIndex] = useState(0);

  const filteredMessages = messages.filter((msg) => {
    const matchesPlatform = platformFilter === "all" || msg.platform === platformFilter;
    const matchesStatus = statusFilter === "all" || msg.status === statusFilter;
    return matchesPlatform && matchesStatus;
  });

  const stats = {
    total: messages.length,
    unread: messages.filter((m) => m.status === "unread").length,
    replied: messages.filter((m) => m.status === "replied").length,
    pending: messages.filter((m) => m.status === "pending").length,
  };

  // AI批量意图分析
  const handleAIAnalyzeIntents = async () => {
    const messagesToAnalyze = filteredMessages.filter(m => m.status !== 'replied');
    if (messagesToAnalyze.length === 0) {
      alert('没有需要分析的消息');
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/emails/analyze-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messagesToAnalyze.map(m => ({
            id: m.id,
            content: m.content,
            platform: m.platform,
            customerName: m.customerName,
            subject: m.subject,
          })),
        }),
      });

      const data = await response.json();
      if (data.success) {
        setIntentResults(data.data.results);
        // 更新消息的意图分析结果
        setMessages(messages.map(m => {
          const result = data.data.results.find((r: IntentAnalysis) => r.messageId === m.id);
          return result ? { ...m, intentAnalysis: result } : m;
        }));
      } else {
        alert('意图分析失败: ' + data.error);
      }
    } catch (error) {
      console.error('Intent analysis error:', error);
      alert('意图分析请求失败');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // AI批量生成回复（流式）
  const handleAIGenerateReplies = async () => {
    const messagesToReply = filteredMessages.filter(m => m.status !== 'replied');
    if (messagesToReply.length === 0) {
      alert('没有需要回复的消息');
      return;
    }

    setIsGeneratingReplies(true);
    setGeneratedReplies([]);
    setStreamingReplies(new Map());
    setCurrentReplyIndex(0);

    try {
      const response = await fetch('/api/emails/generate-replies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messagesToReply.map(m => ({
            id: m.id,
            content: m.content,
            platform: m.platform,
            customerName: m.customerName,
            subject: m.subject,
            intent: m.intentAnalysis?.intent,
          })),
          stream: true,
        }),
      });

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('无法读取响应流');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value);
        const lines = text.split('\n').filter(line => line.trim());

        for (const line of lines) {
          try {
            const event = JSON.parse(line);

            switch (event.type) {
              case 'start':
                setCurrentReplyIndex(prev => prev + 1);
                setStreamingReplies(prev => new Map(prev).set(event.messageId, ''));
                break;

              case 'chunk':
                setStreamingReplies(prev => {
                  const newMap = new Map(prev);
                  const current = newMap.get(event.messageId) || '';
                  newMap.set(event.messageId, current + event.content);
                  return newMap;
                });
                break;

              case 'complete':
                setGeneratedReplies(prev => [...prev, {
                  messageId: event.messageId,
                  customerName: event.customerName || '',
                  platform: event.platform || '',
                  originalMessage: event.originalMessage || '',
                  generatedReply: event.generatedReply,
                  confidence: event.confidence,
                  tone: event.tone,
                }]);
                setStreamingReplies(prev => {
                  const newMap = new Map(prev);
                  newMap.delete(event.messageId);
                  return newMap;
                });
                break;

              case 'error':
                console.error(`Error for message ${event.messageId}:`, event.error);
                break;

              case 'done':
                break;
            }
          } catch (e) {
            // 忽略解析错误
          }
        }
      }
    } catch (error) {
      console.error('Generate replies error:', error);
      alert('生成回复失败');
    } finally {
      setIsGeneratingReplies(false);
    }
  };

  // 应用AI生成的回复
  const applyGeneratedReply = (reply: GeneratedReply) => {
    setMessages(messages.map(m =>
      m.id === reply.messageId
        ? { ...m, reply: reply.generatedReply, status: 'replied' as const, repliedAt: new Date().toLocaleString() }
        : m
    ));
    setGeneratedReplies(generatedReplies.filter(r => r.messageId !== reply.messageId));
  };

  // 编辑AI生成的回复
  const editGeneratedReply = (reply: GeneratedReply) => {
    const message = messages.find(m => m.id === reply.messageId);
    if (message) {
      setSelectedMessage(message);
      setReplyContent(reply.generatedReply);
      setIsReplyDialogOpen(true);
    }
    setGeneratedReplies(generatedReplies.filter(r => r.messageId !== reply.messageId));
  };

  // 发送回复
  const handleSendReply = () => {
    if (!selectedMessage || !replyContent.trim()) {
      alert("请输入回复内容");
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setMessages(messages.map((m) =>
        m.id === selectedMessage.id
          ? { ...m, status: "replied" as const, reply: replyContent, repliedAt: new Date().toLocaleString() }
          : m
      ));
      setIsReplyDialogOpen(false);
      setReplyContent("");
      setSelectedMessage(null);
      setIsSubmitting(false);
    }, 1000);
  };

  // 标记为已读
  const handleMarkAsRead = (messageId: string) => {
    setMessages(messages.map((m) =>
      m.id === messageId ? { ...m, status: "read" as const } : m
    ));
  };

  // 删除消息
  const handleDeleteMessage = (messageId: string) => {
    if (confirm("确定要删除这条消息吗？")) {
      setMessages(messages.filter((m) => m.id !== messageId));
    }
  };

  // 添加自动回复规则
  const handleAddRule = () => {
    if (!newRule.name || !newRule.keywords || !newRule.reply) {
      alert("请填写完整的规则信息");
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const rule: AutoReplyRule = {
        id: Date.now().toString(),
        platform: newRule.platform,
        name: newRule.name,
        keywords: newRule.keywords.split(",").map((k) => k.trim()),
        reply: newRule.reply,
        enabled: true,
        priority: autoReplyRules.length + 1,
      };
      setAutoReplyRules([...autoReplyRules, rule]);
      setIsRuleDialogOpen(false);
      setNewRule({ platform: "taobao", name: "", keywords: "", reply: "" });
      setIsSubmitting(false);
    }, 500);
  };

  // 切换规则状态
  const toggleRuleEnabled = (ruleId: string) => {
    setAutoReplyRules(autoReplyRules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r
    ));
  };

  // 删除规则
  const handleDeleteRule = (ruleId: string) => {
    if (confirm("确定要删除这条规则吗？")) {
      setAutoReplyRules(autoReplyRules.filter((r) => r.id !== ruleId));
    }
  };

  // 飞书配置保存
  const handleSaveFeishuConfig = async () => {
    if (!feishuForm.name || (!feishuForm.webhookUrl && !feishuForm.appId)) {
      alert('请填写配置名称和至少一种发送方式');
      return;
    }

    try {
      const response = await fetch('/api/feishu/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(feishuForm),
      });
      const data = await response.json();
      
      if (data.success) {
        setFeishuConfigs(prev => ({
          ...prev,
          [data.data.id]: { ...feishuForm, id: data.data.id },
        }));
        setIsFeishuConfigOpen(false);
        setFeishuForm({
          id: '',
          name: '',
          appId: '',
          appSecret: '',
          webhookUrl: '',
          defaultReceiveId: '',
          sendType: 'webhook',
        });
        alert('飞书配置保存成功！');
      } else {
        alert('保存失败: ' + data.error);
      }
    } catch (error) {
      console.error('Save Feishu config error:', error);
      alert('保存配置失败');
    }
  };

  // 设置小红书Cookie
  const handleSaveXHSCookie = async () => {
    if (!xhsCookie.trim()) {
      alert('请输入Cookie');
      return;
    }

    setIsSavingXHSCookie(true);
    try {
      const response = await fetch('/api/xiaohongshu/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setCookie',
          cookie: xhsCookie,
        }),
      });
      const data = await response.json();
      
      if (data.success) {
        setXHSUserInfo(data.user);
        setIsXHSCookieDialogOpen(false);
        alert(`Cookie设置成功！\n用户: ${data.user?.userName || data.user?.userId || '未知'}`);
      } else {
        alert('Cookie验证失败: ' + (data.error || '请检查Cookie是否正确'));
      }
    } catch (error) {
      console.error('Save XHS cookie error:', error);
      alert('保存Cookie失败');
    } finally {
      setIsSavingXHSCookie(false);
    }
  };

  // 检查小红书Cookie状态
  const checkXHSCookie = async () => {
    try {
      const response = await fetch('/api/xiaohongshu/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkCookie' }),
      });
      const data = await response.json();
      
      if (data.valid) {
        setXHSUserInfo(data.user);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Check XHS cookie error:', error);
      return false;
    }
  };

  // 发送消息到飞书
  const handleSendToFeishu = async (content: string, configId?: string) => {
    const config = configId ? feishuConfigs[configId] : Object.values(feishuConfigs)[0];
    if (!config) {
      alert('请先配置飞书');
      return;
    }

    setIsSendingToFeishu(true);
    try {
      const response = await fetch('/api/feishu/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          sendType: config.sendType,
          appId: config.appId,
          appSecret: config.appSecret,
          webhookUrl: config.webhookUrl,
          receiveId: config.defaultReceiveId,
          msgType: 'text',
        }),
      });
      const data = await response.json();
      
      if (data.success) {
// // console.log('Feishu message sent:', data.data);
        return true;
      } else {
        throw new Error(data.error || '发送失败');
      }
    } catch (error: any) {
      console.error('Send to Feishu error:', error);
      throw error;
    } finally {
      setIsSendingToFeishu(false);
    }
  };

  // 发送回复（支持飞书同步和真实平台回复）
  const handleSendReplyWithFeishu = async () => {
    if (!selectedMessage || !replyContent.trim()) {
      alert("请输入回复内容");
      return;
    }

    setIsSubmitting(true);
    try {
      // 如果是小红书评论，尝试调用API回复
      if (selectedMessage.platform === 'xiaohongshu') {
        // 构建请求体,如果noteId为空,使用通知页方式回复
        const requestBody: any = {
          action: 'replyComment',
          content: replyContent,
          commentId: selectedMessage.commentId || selectedMessage.id,
        };

        if (selectedMessage.noteId) {
          requestBody.noteId = selectedMessage.noteId;
        } else {
          // noteId为空,使用通知页方式(API会自动从通知中查找)
          requestBody.userName = selectedMessage.customerName;
          requestBody.commentContent = selectedMessage.content;
        }

        const response = await fetch('/api/xiaohongshu/auto-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        });
        const data = await response.json();

        if (data.success) {
          // 回复成功,更新本地状态
          setMessages(messages.map((m) =>
            m.id === selectedMessage.id
              ? { ...m, status: "replied" as const, reply: replyContent, repliedAt: new Date().toLocaleString() }
              : m
          ));
        } else if (data.needAccount) {
          // 需要先配置账号
          alert(
            '⚠️ 请先配置小红书账号\n\n' +
            '请前往:支撑系统 > 账号管理\n' +
            '添加小红书账号并配置Cookie'
          );
          setIsReplyDialogOpen(false);
          setReplyContent("");
          setSelectedMessage(null);
          setIsSubmitting(false);
          return;
        } else {
          // 回复失败,提供跳转选项
          const noteUrl = selectedMessage.noteId
            ? `https://www.xiaohongshu.com/explore/${selectedMessage.noteId}`
            : 'https://www.xiaohongshu.com';
          const shouldOpen = confirm(
            '⚠️ 自动回复失败: ' + (data.error || '未知错误') + '\n\n' +
            '点击"确定"打开小红书页面进行手动回复\n' +
            '回复内容将复制到剪贴板:\n' + replyContent
          );

          if (shouldOpen) {
            await navigator.clipboard.writeText(replyContent);
            window.open(noteUrl, '_blank');
          }

          // 即使失败也更新本地状态(用户可手动操作)
          setMessages(messages.map((m) =>
            m.id === selectedMessage.id
              ? { ...m, status: "replied" as const, reply: replyContent, repliedAt: new Date().toLocaleString() }
              : m
          ));
          setIsReplyDialogOpen(false);
          setReplyContent("");
          setSelectedMessage(null);
          setIsSubmitting(false);
          return;
        }
      } else {
        // 非小红书消息,直接更新本地状态
        setMessages(messages.map((m) =>
          m.id === selectedMessage.id
            ? { ...m, status: "replied" as const, reply: replyContent, repliedAt: new Date().toLocaleString() }
            : m
        ));
      }

      // 如果勾选了发送到飞书
      if (sendToFeishu && Object.keys(feishuConfigs).length > 0) {
        const feishuContent = `【${PLATFORMS[selectedMessage.platform].name}消息回复】\n客户: ${selectedMessage.customerName}\n原始消息: ${selectedMessage.content}\n\n回复内容: ${replyContent}`;
        await handleSendToFeishu(feishuContent);
        alert(selectedMessage.platform === 'xiaohongshu'
          ? '回复已发送到小红书并同步到飞书!'
          : '回复已发送并同步到飞书!');
      } else if (selectedMessage.platform === 'xiaohongshu') {
        alert('回复已发送到小红书!');
      }

      setIsReplyDialogOpen(false);
      setReplyContent("");
      setSelectedMessage(null);
    } catch (error: any) {
      alert('发送失败: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 加载飞书配置
  const loadFeishuConfigs = async () => {
    try {
      const response = await fetch('/api/feishu/config');
      const data = await response.json();
      if (data.success) {
        setFeishuConfigs(data.data || {});
      }
    } catch (error) {
      console.error('Load Feishu configs error:', error);
    }
  };

  // 在组件挂载时加载飞书配置
  useEffect(() => {
    loadFeishuConfigs();
  }, []);

  // 平台登录状态
  const [platformLoginStatus, setPlatformLoginStatus] = useState<Record<string, { isLoggedIn: boolean; username?: string }>>({});
  const [isSyncingMessages, setIsSyncingMessages] = useState(false);
  const [isPlatformLoginOpen, setIsPlatformLoginOpen] = useState(false);
  const [loginPlatform, setLoginPlatform] = useState<string>('');
  const [loginQRCode, setLoginQRCode] = useState<string>('');
  const [isCheckingLogin, setIsCheckingLogin] = useState(false);

  // 检查平台登录状态
  const checkPlatformLogin = async (platformId: string) => {
    setIsCheckingLogin(true);
    try {
      const response = await fetch('/api/messages/xiaohongshu/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkLogin' }),
      });
      const data = await response.json();
      
      setPlatformLoginStatus(prev => ({
        ...prev,
        [platformId]: {
          isLoggedIn: data.data?.isLoggedIn || false,
          username: data.data?.username,
        }
      }));
      
      return data.data?.isLoggedIn || false;
    } catch (error) {
      console.error('Check login error:', error);
      return false;
    } finally {
      setIsCheckingLogin(false);
    }
  };

  // 打开平台登录对话框
  const openPlatformLogin = async (platformId: string) => {
    setLoginPlatform(platformId);
    setIsPlatformLoginOpen(true);
    setLoginQRCode('');
    
    try {
      const response = await fetch('/api/messages/xiaohongshu/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'getQRCode' }),
      });
      const data = await response.json();
      
      if (data.success && data.qrCodeImage) {
        setLoginQRCode(data.qrCodeImage);
      } else {
        // 使用登录URL方式
        setLoginQRCode('');
      }
    } catch (error) {
      console.error('Get QR code error:', error);
    }
  };

  // 确认登录完成 - 直接信任用户确认
  const confirmLoginComplete = async () => {
    // 直接标记为已登录，因为用户在浏览器中登录，服务器Playwright实例是独立的
    setConnectedPlatforms(prev => {
      if (!prev.includes(loginPlatform)) {
        return [...prev, loginPlatform];
      }
      return prev;
    });
    
    setPlatformLoginStatus(prev => ({
      ...prev,
      [loginPlatform]: {
        isLoggedIn: true,
        username: '已登录',
      }
    }));
    
    setIsPlatformLoginOpen(false);
    alert(`${PLATFORMS[loginPlatform as keyof typeof PLATFORMS]?.name || loginPlatform} 登录成功！现在可以同步消息了。`);
  };

  // 同步平台消息
  const syncPlatformMessages = async (platformId: string) => {
    setIsSyncingMessages(true);
    try {
      // 对于小红书，使用自动化API获取评论
      if (platformId === 'xiaohongshu') {
        // 使用自动化API获取评论通知（自动从账号管理获取Cookie）
        const commentsResponse = await fetch('/api/xiaohongshu/auto-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            action: 'fetchComments',
          }),
        });
        const commentsData = await commentsResponse.json();
        
        if (commentsData.needAccount) {
          // 需要先在账号管理中添加账号
          alert(
            '⚠️ 请先配置小红书账号\n\n' +
            '请前往：支撑系统 > 账号管理\n' +
            '添加小红书账号并配置Cookie'
          );
          setIsSyncingMessages(false);
          return;
        }
        
        if (commentsData.success && commentsData.comments?.length > 0) {
          // 将评论转换为消息格式
          const commentMessages: Message[] = commentsData.comments.map((comment: any, index: number) => {
            return {
              id: `xhs_comment_${comment.id || index}`,
              platform: 'xiaohongshu' as keyof typeof PLATFORMS,
              customerId: comment.userId || '',
              customerName: comment.userName || '用户',
              customerAvatar: comment.userAvatar,
              subject: '评论了你的笔记',
              content: comment.commentContent || '',
              status: comment.isRead ? 'read' : 'unread',
              priority: 'medium',
              receivedAt: comment.commentTime || new Date().toLocaleString(),
              autoReplyEnabled: true,
              tags: ['评论', '笔记'],
              noteId: comment.noteId || '',
              noteImage: comment.noteImage,
              commentId: comment.commentId || comment.id,
            };
          });
          
          // 合并评论到消息列表
          setMessages(prev => {
            const existingIds = new Set(prev.map(m => m.id));
            const filtered = commentMessages.filter(m => !existingIds.has(m.id));
            return [...filtered, ...prev];
          });
          
          // 标记小红书为已连接
          if (!connectedPlatforms.includes('xiaohongshu')) {
            setConnectedPlatforms(prev => [...prev, 'xiaohongshu']);
          }
          
          alert(`✅ 成功同步 ${commentMessages.length} 条评论！\n\n账号：${commentsData.accountName || '未知'}`);
        } else {
          alert('暂无评论数据\n\n' + (commentsData.error || '可能还没有收到评论，或者Cookie已过期'));
        }
      } else {
        // 其他平台的处理逻辑
        const response = await fetch('/api/messages/xiaohongshu/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            action: 'fetchConversations',
            maxConversations: 20,
          }),
        });
        const data = await response.json();
        
        if (data.success && data.data?.conversations) {
          const newMessages: Message[] = data.data.conversations.map((conv: any, index: number) => ({
            id: `real_${conv.id || index}`,
            platform: platformId as keyof typeof PLATFORMS,
            customerId: conv.userId,
            customerName: conv.userName || '用户',
            customerAvatar: conv.avatar,
            subject: '私信消息',
            content: conv.lastMessage || '',
            status: conv.unreadCount > 0 ? 'unread' : 'read',
            priority: conv.unreadCount > 0 ? 'high' : 'medium',
            receivedAt: conv.lastMessageTime || new Date().toLocaleString(),
            autoReplyEnabled: true,
            tags: [],
          }));
          
          setMessages(prev => {
            const existingIds = new Set(prev.map(m => m.customerId));
            const filtered = newMessages.filter(m => !existingIds.has(m.customerId));
            return [...filtered, ...prev];
          });
          
          alert(`成功同步 ${newMessages.length} 条消息！`);
        } else {
          alert('获取消息失败: ' + (data.error || '未知错误'));
        }
      }
    } catch (error) {
      console.error('Sync messages error:', error);
      alert('同步消息失败');
    } finally {
      setIsSyncingMessages(false);
    }
  };

  // 连接平台（更新为真实流程）
  const handleConnectPlatform = async (platformId: string) => {
    if (connectedPlatforms.includes(platformId)) {
      if (confirm("确定要断开该平台的连接吗？")) {
        setConnectedPlatforms(connectedPlatforms.filter((p) => p !== platformId));
        setPlatformLoginStatus(prev => {
          const newStatus = { ...prev };
          delete newStatus[platformId];
          return newStatus;
        });
      }
    } else {
      // 小红书：直接同步消息（Cookie从账号管理中获取）
      if (platformId === 'xiaohongshu') {
        syncPlatformMessages(platformId);
        return;
      }
      
      // 其他平台：检查是否已登录
      const isLoggedIn = await checkPlatformLogin(platformId);
      if (isLoggedIn) {
        setConnectedPlatforms([...connectedPlatforms, platformId]);
        // 自动同步消息
        syncPlatformMessages(platformId);
      } else {
        // 打开登录对话框
        openPlatformLogin(platformId);
      }
    }
  };

  // 使用模板
  const applyTemplate = (template: MessageTemplate) => {
    setReplyContent(template.content);
    setIsTemplateDialogOpen(false);
  };

  // AI生成回复
  const generateAIReply = () => {
    if (!selectedMessage) return;
    // 模拟AI生成回复
    const aiReplies: Record<string, string> = {
      taobao: "亲，您好！感谢您的咨询。关于您的问题，我会尽快为您核实并回复。请稍等片刻~",
      xiaohongshu: "亲爱的，感谢您的关注！这款产品确实很受欢迎呢~ 具体信息我已经私信您了，有任何问题随时找我哦~",
      amazon: "Thank you for your message. We appreciate your patience. We'll look into your request and get back to you within 24 hours.",
      facebook: "Hi there! Thanks for reaching out. We're here to help! Let me check on that for you right away.",
      default: "感谢您的消息！我们会尽快处理您的请求，如有任何问题请随时联系我们。",
    };
    setReplyContent(aiReplies[selectedMessage.platform] || aiReplies.default);
  };

  // 点赞小红书评论
  const handleLikeComment = async (message: Message) => {
    if (!message.noteId) {
      alert('该消息缺少笔记ID,无法点赞');
      return;
    }

    try {
      const response = await fetch('/api/xiaohongshu/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'likeComment',
          noteId: message.noteId,
          commentId: message.commentId || message.id,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setLikedMessages(prev => new Set(prev).add(message.id));
        alert('点赞成功！');
      } else {
        alert('点赞失败: ' + (data.error || '未知错误'));
      }
    } catch (error: any) {
      console.error('Like comment error:', error);
      alert('点赞失败: ' + error.message);
    }
  };

  // 小红书AI回复生成(调用API)
  const handleGenerateXHSReply = async () => {
    if (!selectedMessage || selectedMessage.platform !== 'xiaohongshu') {
      generateAIReply();
      return;
    }

    setIsGeneratingReplies(true);
    try {
      const response = await fetch('/api/xiaohongshu/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generateReply',
          comment: {
            id: selectedMessage.id,
            noteId: selectedMessage.noteId,
            commentId: selectedMessage.commentId,
            commentContent: selectedMessage.content,
            userName: selectedMessage.customerName,
            noteTitle: selectedMessage.subject,
          },
          useAI: aiReplyEnabled,
          personality: aiPersonality,
          customInstructions: aiCustomInstructions,
        }),
      });

      const data = await response.json();

      if (data.success && data.reply) {
        setReplyContent(data.reply);
      } else {
        alert('AI生成失败: ' + (data.error || '未知错误'));
        generateAIReply();
      }
    } catch (error: any) {
      console.error('Generate XHS reply error:', error);
      alert('AI生成失败: ' + error.message);
      generateAIReply();
    } finally {
      setIsGeneratingReplies(false);
    }
  };

  // 一键自动回复所有未回复的小红书评论
  const handleAutoReplyAllXHS = async () => {
    const xhsMessages = messages.filter(
      m => m.platform === 'xiaohongshu' && m.status !== 'replied'
    );

    if (xhsMessages.length === 0) {
      alert('没有需要自动回复的小红书评论');
      return;
    }

    if (!confirm(`确定要自动回复 ${xhsMessages.length} 条小红书评论吗?${aiReplyEnabled ? '(AI智能回复)' : '(模板回复)'}`)) {
      return;
    }

    setIsAutoReplyingAll(true);
    try {
      const response = await fetch('/api/xiaohongshu/auto-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'autoReply',
          autoReplyContent: autoReplyTemplate,
          useAI: aiReplyEnabled,
          personality: aiPersonality,
          customInstructions: aiCustomInstructions,
        }),
      });

      const data = await response.json();

      if (data.success) {
        alert(`已处理 ${data.repliedCount || xhsMessages.length} 条评论`);

        // 标记消息为已回复
        setMessages(prev => prev.map(m =>
          m.platform === 'xiaohongshu' && m.status !== 'replied'
            ? { ...m, status: 'replied' as const, repliedAt: new Date().toLocaleString() }
            : m
        ));

        // 重新同步评论
        syncPlatformMessages('xiaohongshu');
      } else {
        alert('自动回复失败: ' + (data.error || '未知错误'));
      }
    } catch (error: any) {
      console.error('Auto reply all error:', error);
      alert('自动回复失败: ' + error.message);
    } finally {
      setIsAutoReplyingAll(false);
    }
  };

  return (
    <MainLayout title="消息中心">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">消息总数</p>
                </div>
                <Mail className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-red-600">{stats.unread}</p>
                  <p className="text-sm text-muted-foreground">未读消息</p>
                </div>
                <Bell className="h-8 w-8 text-red-500" />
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
                  <p className="text-sm text-muted-foreground">待处理</p>
                </div>
                <Clock className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">自动回复</p>
                    <Switch
                      checked={autoReplyEnabled}
                      onCheckedChange={setAutoReplyEnabled}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {autoReplyEnabled ? "已开启" : "已关闭"}
                  </p>
                </div>
                <Bot className="h-8 w-8 text-primary" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 主内容 */}
        <Tabs defaultValue="messages" className="space-y-4">
          <TabsList>
            <TabsTrigger value="messages" data-testid="emails-tab-messages" className="gap-2">
              <MessageSquare className="h-4 w-4" />
              消息列表
            </TabsTrigger>
            <TabsTrigger value="platforms" data-testid="emails-tab-platforms" className="gap-2">
              <Globe className="h-4 w-4" />
              平台管理
            </TabsTrigger>
            <TabsTrigger value="autoReply" data-testid="emails-tab-autoreply" className="gap-2">
              <Bot className="h-4 w-4" />
              自动回复
            </TabsTrigger>
            <TabsTrigger value="templates" data-testid="emails-tab-templates" className="gap-2">
              <FileText className="h-4 w-4" />
              消息模板
            </TabsTrigger>
          </TabsList>

          {/* 消息列表 */}
          <TabsContent value="messages">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>消息列表</CardTitle>
                    <CardDescription>管理来自各平台的消息，支持AI智能分析和回复</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {/* AI功能按钮组 */}
                    <div className="flex items-center gap-1 mr-2 p-1 bg-primary/5 rounded-lg">
                      <Button
                        variant="ghost"
                        size="sm"
                        data-testid="emails-ai-analyze"
                        onClick={handleAIAnalyzeIntents}
                        disabled={isAnalyzing}
                        className="gap-1"
                      >
                        {isAnalyzing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        AI分析意图
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => setIsAIBatchDialogOpen(true)}
                        className="gap-1"
                      >
                        <Bot className="h-4 w-4" />
                        AI批量回复
                      </Button>
                    </div>
                    <Select value={platformFilter} onValueChange={setPlatformFilter}>
                      <SelectTrigger className="w-36">
                        <SelectValue placeholder="平台" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部平台</SelectItem>
                        <SelectItem value="taobao">淘宝</SelectItem>
                        <SelectItem value="xiaohongshu">小红书</SelectItem>
                        <SelectItem value="douyin">抖音</SelectItem>
                        <SelectItem value="amazon">Amazon</SelectItem>
                        <SelectItem value="facebook">Facebook</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="feishu">飞书</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-32">
                        <SelectValue placeholder="状态" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部状态</SelectItem>
                        <SelectItem value="unread">未读</SelectItem>
                        <SelectItem value="read">已读</SelectItem>
                        <SelectItem value="replied">已回复</SelectItem>
                        <SelectItem value="pending">待处理</SelectItem>
                      </SelectContent>
                    </Select>
                    {platformFilter === "xiaohongshu" && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={handleAutoReplyAllXHS}
                        disabled={isAutoReplyingAll}
                        className="gap-1"
                      >
                        {isAutoReplyingAll ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Bot className="h-4 w-4" />
                        )}
                        一键自动回复小红书
                      </Button>
                    )}
                    <Button variant="outline" size="icon" onClick={() => setMessages(messages.map((m) => ({ ...m, status: "read" as const })))}>
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[calc(100vh-26rem)]">
                  <div className="space-y-3">
                    {filteredMessages.map((message) => {
                      const platform = PLATFORMS[message.platform];
                      const status = statusConfig[message.status];
                      
                      return (
                        <Card
                          key={message.id}
                          className={cn(
                            "cursor-pointer transition-all hover:shadow-md",
                            message.status === "unread" && "border-l-4 border-l-red-500"
                          )}
                          onClick={() => {
                            setSelectedMessage(message);
                            setReplyContent("");
                            if (message.status === "unread") {
                              handleMarkAsRead(message.id);
                            }
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1">
                                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-xl">
                                  {platform.icon}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium">{message.customerName}</span>
                                    <Badge variant="outline" className={cn("text-xs", platform.color)}>
                                      {platform.name}
                                    </Badge>
                                    <Badge className={cn("text-xs", status.bgColor, status.color, "border-0")}>
                                      {status.label}
                                    </Badge>
                                    {message.priority === "high" && (
                                      <Badge variant="destructive" className="text-xs">紧急</Badge>
                                    )}
                                  </div>
                                  <p className="text-sm font-medium mt-1 truncate">{message.subject}</p>
                                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{message.content}</p>
                                  <div className="flex items-center gap-3 mt-2">
                                    <span className="text-xs text-muted-foreground">{message.receivedAt}</span>
                                    {message.tags.map((tag) => (
                                      <Badge key={tag} variant="secondary" className="text-xs">{tag}</Badge>
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                {message.platform === "xiaohongshu" && message.noteId && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLikeComment(message);
                                    }}
                                    disabled={likedMessages.has(message.id)}
                                    className={cn(
                                      "gap-1",
                                      likedMessages.has(message.id) && "text-red-500"
                                    )}
                                  >
                                    <Heart className={cn("h-4 w-4", likedMessages.has(message.id) && "fill-current")} />
                                    {likedMessages.has(message.id) ? "已赞" : "点赞"}
                                  </Button>
                                )}
                                {message.status !== "replied" && (
                                  <Button
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedMessage(message);
                                      setReplyContent("");
                                      setIsReplyDialogOpen(true);
                                    }}
                                  >
                                    <Send className="h-4 w-4 mr-1" />
                                    回复
                                  </Button>
                                )}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" onClick={(e) => e.stopPropagation()}>
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => {
                                      setSelectedMessage(message);
                                      setReplyContent("");
                                      setIsReplyDialogOpen(true);
                                    }}>
                                      <Send className="mr-2 h-4 w-4" />
                                      回复
                                    </DropdownMenuItem>
                                    {message.platform === "xiaohongshu" && message.noteId && (
                                      <DropdownMenuItem onClick={() => handleLikeComment(message)}>
                                        <Heart className="mr-2 h-4 w-4" />
                                        点赞评论
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem onClick={() => handleMarkAsRead(message.id)}>
                                      <Eye className="mr-2 h-4 w-4" />
                                      标记已读
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-red-600"
                                      onClick={() => handleDeleteMessage(message.id)}
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      删除
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                            {message.reply && (
                              <div className="mt-3 p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                                <div className="flex items-center gap-2 text-sm text-green-700 dark:text-green-300 mb-1">
                                  <CheckCircle className="h-4 w-4" />
                                  已回复 · {message.repliedAt}
                                </div>
                                <p className="text-sm">{message.reply}</p>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 平台管理 */}
          <TabsContent value="platforms">
            <div className="space-y-6">
              {/* 提示卡片 */}
              <Card className="border-primary/20 bg-primary/5">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <Bot className="h-5 w-5 text-primary mt-0.5" />
                    <div className="flex-1">
                      <p className="font-medium">智能消息获取说明</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        点击平台卡片上的"连接平台"按钮，使用RPA自动化技术登录并获取真实私信消息。
                        系统会自动分析消息意图并生成智能回复建议。
                      </p>
                    </div>
                    {connectedPlatforms.length > 0 && (
                      <Button data-testid="emails-sync" 
                        variant="default" 
                        size="sm" 
                        onClick={() => syncPlatformMessages(connectedPlatforms[0])}
                        disabled={isSyncingMessages}
                      >
                        {isSyncingMessages ? (
                          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4 mr-1" />
                        )}
                        同步消息
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
              
              {/* 国内电商 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Store className="h-5 w-5" />
                    国内电商平台
                  </CardTitle>
                  <CardDescription>连接淘宝、天猫、京东、拼多多等国内电商平台</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(["taobao", "tmall", "jd", "pdd"] as const).map((platformId) => {
                      const platform = PLATFORMS[platformId];
                      const isConnected = connectedPlatforms.includes(platformId);
                      return (
                        <Card key={platformId} className="p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-2xl">{platform.icon}</span>
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <Badge variant={isConnected ? "default" : "outline"}>
                              {isConnected ? "已连接" : "未连接"}
                            </Badge>
                          </div>
                          <Button
                            className="w-full"
                            variant={isConnected ? "outline" : "default"}
                            onClick={() => handleConnectPlatform(platformId)}
                          >
                            {isConnected ? "断开连接" : "连接平台"}
                          </Button>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* 社交电商 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Smartphone className="h-5 w-5" />
                    社交电商平台
                  </CardTitle>
                  <CardDescription>连接小红书、抖音等社交电商平台</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(["xiaohongshu", "douyin"] as const).map((platformId) => {
                      const platform = PLATFORMS[platformId];
                      const isConnected = connectedPlatforms.includes(platformId);
                      const loginStatus = platformLoginStatus[platformId];
                      
                      return (
                        <Card key={platformId} className="p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-2xl">{platform.icon}</span>
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <Badge variant={isConnected ? "default" : "outline"}>
                              {isConnected ? (loginStatus?.username || "已连接") : "未连接"}
                            </Badge>
                          </div>
                          
                          {/* 显示登录状态 */}
                          {isConnected && loginStatus?.isLoggedIn && (
                            <div className="text-xs text-green-600 mb-2 flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" />
                              已登录
                              {loginStatus.username && ` - ${loginStatus.username}`}
                            </div>
                          )}
                          
                          <div className="space-y-2">
                            {isConnected ? (
                              <>
                                <Button data-testid="emails-sync-2"
                                  className="w-full"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => syncPlatformMessages(platformId)}
                                  disabled={isSyncingMessages}
                                >
                                  {isSyncingMessages ? (
                                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                                  ) : (
                                    <RefreshCw className="h-4 w-4 mr-1" />
                                  )}
                                  同步消息
                                </Button>
                                <Button
                                  className="w-full"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleConnectPlatform(platformId)}
                                >
                                  断开连接
                                </Button>
                              </>
                            ) : (
                              <Button
                                className="w-full"
                                size="sm"
                                onClick={() => handleConnectPlatform(platformId)}
                                disabled={isCheckingLogin}
                              >
                                {isCheckingLogin ? (
                                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                                ) : (
                                  <Link2 className="h-4 w-4 mr-1" />
                                )}
                                连接平台
                              </Button>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* 海外电商 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    海外电商平台
                  </CardTitle>
                  <CardDescription>连接Amazon、eBay、Shopify等海外电商平台</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(["amazon", "ebay", "shopify", "aliexpress", "lazada", "shopee"] as const).map((platformId) => {
                      const platform = PLATFORMS[platformId];
                      const isConnected = connectedPlatforms.includes(platformId);
                      return (
                        <Card key={platformId} className="p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-2xl">{platform.icon}</span>
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <Badge variant={isConnected ? "default" : "outline"}>
                              {isConnected ? "已连接" : "未连接"}
                            </Badge>
                          </div>
                          <Button
                            className="w-full"
                            variant={isConnected ? "outline" : "default"}
                            onClick={() => handleConnectPlatform(platformId)}
                          >
                            {isConnected ? "断开连接" : "连接平台"}
                          </Button>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* 社交媒体 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5" />
                    社交媒体平台
                  </CardTitle>
                  <CardDescription>连接Facebook、Twitter、Instagram、WhatsApp等社交媒体</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(["facebook", "twitter", "instagram", "whatsapp", "telegram", "linkedin"] as const).map((platformId) => {
                      const platform = PLATFORMS[platformId];
                      const isConnected = connectedPlatforms.includes(platformId);
                      return (
                        <Card key={platformId} className="p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-2xl">{platform.icon}</span>
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <Badge variant={isConnected ? "default" : "outline"}>
                              {isConnected ? "已连接" : "未连接"}
                            </Badge>
                          </div>
                          <Button
                            className="w-full"
                            variant={isConnected ? "outline" : "default"}
                            onClick={() => handleConnectPlatform(platformId)}
                          >
                            {isConnected ? "断开连接" : "连接平台"}
                          </Button>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* 企业办公平台 - 飞书 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    企业办公平台
                  </CardTitle>
                  <CardDescription>连接飞书等企业办公平台，实现消息实时同步</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(["feishu"] as const).map((platformId) => {
                      const platform = PLATFORMS[platformId];
                      const hasConfig = Object.keys(feishuConfigs).length > 0;
                      
                      return (
                        <Card key={platformId} className="p-4">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-2xl">{platform.icon}</span>
                              <span className="font-medium">{platform.name}</span>
                            </div>
                            <Badge variant={hasConfig ? "default" : "outline"}>
                              {hasConfig ? `${Object.keys(feishuConfigs).length}个配置` : "未配置"}
                            </Badge>
                          </div>
                          <div className="space-y-2">
                            <Button data-testid="emails-config"
                              className="w-full"
                              variant="default"
                              onClick={() => setIsFeishuConfigOpen(true)}
                            >
                              <Settings className="h-4 w-4 mr-1" />
                              配置飞书
                            </Button>
                            {hasConfig && (
                              <div className="text-xs text-muted-foreground space-y-1">
                                {Object.values(feishuConfigs).map(config => (
                                  <div key={config.id} className="flex items-center justify-between p-1 bg-muted rounded">
                                    <span className="truncate">{config.name}</span>
                                    <span className="text-green-600">✓</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 自动回复 */}
          <TabsContent value="autoReply">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>自动回复规则</CardTitle>
                    <CardDescription>设置关键词触发自动回复</CardDescription>
                  </div>
                  <Button data-testid="emails-add" onClick={() => setIsRuleDialogOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    添加规则
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[calc(100vh-22rem)]">
                  <div className="space-y-3">
                    {autoReplyRules.map((rule) => {
                      const platform = PLATFORMS[rule.platform];
                      return (
                        <Card key={rule.id} className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <span className="text-xl">{platform.icon}</span>
                                <span className="font-medium">{rule.name}</span>
                                <Badge variant="outline" className={platform.color}>
                                  {platform.name}
                                </Badge>
                                <Badge variant={rule.enabled ? "default" : "secondary"}>
                                  {rule.enabled ? "已启用" : "已禁用"}
                                </Badge>
                              </div>
                              <div className="space-y-1 text-sm">
                                <div>
                                  <span className="text-muted-foreground">关键词：</span>
                                  <span>{rule.keywords.join(", ")}</span>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">回复：</span>
                                  <span className="line-clamp-2">{rule.reply}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={rule.enabled}
                                onCheckedChange={() => toggleRuleEnabled(rule.id)}
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-red-600"
                                onClick={() => handleDeleteRule(rule.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 消息模板 */}
          <TabsContent value="templates">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>消息模板</CardTitle>
                    <CardDescription>管理常用回复模板</CardDescription>
                  </div>
                  <Button data-testid="emails-add-2">
                    <Plus className="h-4 w-4 mr-2" />
                    添加模板
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2">
                  {messageTemplates.map((template) => (
                    <Card key={template.id} className="p-4 cursor-pointer hover:border-primary transition-colors">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="font-medium">{template.name}</h4>
                          <Badge variant="outline" className="mt-1">{template.category}</Badge>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon">
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon">
                            <Edit className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{template.content}</p>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* 回复对话框 */}
      <Dialog open={isReplyDialogOpen} onOpenChange={setIsReplyDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle>回复消息</DialogTitle>
            <DialogDescription>
              回复 {selectedMessage?.customerName} 的消息
            </DialogDescription>
          </DialogHeader>
          {selectedMessage && (
            <>
              <div className="p-3 bg-muted rounded-lg text-sm">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">{PLATFORMS[selectedMessage.platform].icon}</span>
                  <span className="font-medium">{PLATFORMS[selectedMessage.platform].name}</span>
                  {selectedMessage.platform === "xiaohongshu" && selectedMessage.noteId && (
                    <Badge variant="outline" className="text-xs">
                      笔记ID: {selectedMessage.noteId.slice(0, 12)}...
                    </Badge>
                  )}
                </div>
                <p className="text-muted-foreground">{selectedMessage.content}</p>
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="flex items-center justify-between mb-2">
                  <Label>回复内容</Label>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setIsTemplateDialogOpen(true)}>
                      <FileText className="h-4 w-4 mr-1" />
                      模板
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={selectedMessage.platform === "xiaohongshu" ? handleGenerateXHSReply : generateAIReply}
                      disabled={isGeneratingReplies}
                    >
                      {isGeneratingReplies ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 mr-1" />
                      )}
                      AI生成
                    </Button>
                  </div>
                </div>
                <Textarea
                  rows={6}
                  value={replyContent}
                  onChange={(e) => setReplyContent(e.target.value)}
                  placeholder="输入回复内容..."
                />

                {/* 小红书AI风格选择 */}
                {selectedMessage.platform === "xiaohongshu" && (
                  <div className="mt-3 p-3 bg-red-50 dark:bg-red-950 rounded-lg border border-red-200 dark:border-red-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        <span className="text-sm font-medium text-red-700 dark:text-red-300">小红书AI智能回复</span>
                      </div>
                      <Switch
                        checked={aiReplyEnabled}
                        onCheckedChange={setAiReplyEnabled}
                      />
                    </div>
                    {aiReplyEnabled && (
                      <>
                        <div className="space-y-1">
                          <Label className="text-xs">回复风格</Label>
                          <div className="grid grid-cols-3 gap-1">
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
                                className="gap-1 h-8 text-xs"
                              >
                                <span>{style.icon}</span>
                                {style.label}
                              </Button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">自定义指令(可选)</Label>
                          <Textarea
                            value={aiCustomInstructions}
                            onChange={(e) => setAiCustomInstructions(e.target.value)}
                            placeholder="例如:强调产品特点、引导用户私信咨询..."
                            rows={2}
                            className="text-sm"
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* 飞书同步选项 */}
                {Object.keys(feishuConfigs).length > 0 && (
                  <div className="flex items-center gap-2 mt-3 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
                    <Switch
                      checked={sendToFeishu}
                      onCheckedChange={setSendToFeishu}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                        同步发送到飞书
                      </p>
                      <p className="text-xs text-blue-600 dark:text-blue-400">
                        回复内容将同时发送到飞书群聊/机器人
                      </p>
                    </div>
                    <Badge variant="outline" className="text-blue-600">
                      🚀 {Object.keys(feishuConfigs).length}个配置
                    </Badge>
                  </div>
                )}
              </div>
            </>
          )}
          <DialogFooter className="flex items-center gap-2">
            {Object.keys(feishuConfigs).length === 0 && (
              <Button data-testid="emails-config-2" 
                variant="outline" 
                size="sm"
                onClick={() => {
                  setIsReplyDialogOpen(false);
                  setIsFeishuConfigOpen(true);
                }}
              >
                🚀 配置飞书
              </Button>
            )}
            <div className="flex-1" />
            <Button variant="outline" onClick={() => setIsReplyDialogOpen(false)}>
              取消
            </Button>
            <Button 
              onClick={handleSendReplyWithFeishu} 
              disabled={isSubmitting || isSendingToFeishu}
            >
              {(isSubmitting || isSendingToFeishu) && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              <Send className="h-4 w-4 mr-2" />
              {sendToFeishu ? '发送并同步飞书' : '发送'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 添加规则对话框 */}
      <Dialog open={isRuleDialogOpen} onOpenChange={setIsRuleDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>添加自动回复规则</DialogTitle>
            <DialogDescription>设置关键词触发的自动回复</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>平台</Label>
              <Select
                value={newRule.platform}
                onValueChange={(v) => setNewRule({ ...newRule, platform: v as keyof typeof PLATFORMS })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PLATFORMS).map(([id, platform]) => (
                    <SelectItem key={id} value={id}>
                      {platform.icon} {platform.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>规则名称</Label>
              <Input
                value={newRule.name}
                onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                placeholder="例如：发货时间回复"
              />
            </div>
            <div className="grid gap-2">
              <Label>触发关键词（多个用逗号分隔）</Label>
              <Input
                value={newRule.keywords}
                onChange={(e) => setNewRule({ ...newRule, keywords: e.target.value })}
                placeholder="例如：发货,什么时候发"
              />
            </div>
            <div className="grid gap-2">
              <Label>自动回复内容</Label>
              <Textarea
                rows={4}
                value={newRule.reply}
                onChange={(e) => setNewRule({ ...newRule, reply: e.target.value })}
                placeholder="输入自动回复的内容..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRuleDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleAddRule} disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 模板选择对话框 */}
      <Dialog open={isTemplateDialogOpen} onOpenChange={setIsTemplateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>选择模板</DialogTitle>
            <DialogDescription>选择一个消息模板</DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-[400px]">
            <div className="grid gap-3">
              {messageTemplates.map((template) => (
                <Card
                  key={template.id}
                  className="p-4 cursor-pointer hover:border-primary transition-colors"
                  onClick={() => applyTemplate(template)}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h4 className="font-medium">{template.name}</h4>
                      <Badge variant="outline" className="mt-1">{template.category}</Badge>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{template.content}</p>
                </Card>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* AI批量智能回复对话框 */}
      <Dialog open={isAIBatchDialogOpen} onOpenChange={setIsAIBatchDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              AI智能批量回复
            </DialogTitle>
            <DialogDescription>
              AI将自动分析消息意图并为每条消息生成个性化回复
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-hidden flex flex-col gap-4">
            {/* 操作按钮 */}
            <div className="flex items-center gap-2">
              <Button
                onClick={handleAIAnalyzeIntents}
                disabled={isAnalyzing || isGeneratingReplies}
                variant="outline"
              >
                {isAnalyzing ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-2" />
                )}
                分析意图
              </Button>
              <Button
                onClick={handleAIGenerateReplies}
                disabled={isAnalyzing || isGeneratingReplies}
              >
                {isGeneratingReplies ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                生成回复
              </Button>
              <div className="flex-1" />
              <Badge variant="secondary">
                待处理: {filteredMessages.filter(m => m.status !== 'replied').length} 条
              </Badge>
            </div>

            {/* 意图分析结果概览 */}
            {intentResults.length > 0 && (
              <Card className="p-3 bg-muted/50">
                <div className="text-sm font-medium mb-2">意图分析结果</div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(intentResults.reduce((acc, r) => {
                    acc[r.intent] = (acc[r.intent] || 0) + 1;
                    return acc;
                  }, {} as Record<string, number>)).map(([intent, count]) => (
                    <Badge key={intent} variant="outline">
                      {intent}: {count}
                    </Badge>
                  ))}
                </div>
              </Card>
            )}

            {/* 回复列表 */}
            <ScrollArea className="flex-1">
              <div className="space-y-3 pr-4">
                {/* 正在生成的回复（打字机效果） */}
                {Array.from(streamingReplies.entries()).map(([messageId, content]) => {
                  const msg = messages.find(m => m.id === messageId);
                  if (!msg) return null;
                  const platform = PLATFORMS[msg.platform];
                  
                  return (
                    <Card key={messageId} className="p-4 border-primary/50 animate-pulse">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-xl">
                          {platform.icon}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium">{msg.customerName}</span>
                            <Badge variant="outline" className={platform.color}>{platform.name}</Badge>
                            <Badge variant="secondary" className="animate-pulse">
                              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              生成中...
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">{msg.content}</p>
                          <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                            <p className="text-sm">{content}<span className="animate-pulse">▊</span></p>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}

                {/* 已生成的回复 */}
                {generatedReplies.map((reply) => {
                  const msg = messages.find(m => m.id === reply.messageId);
                  if (!msg) return null;
                  const platform = PLATFORMS[msg.platform as keyof typeof PLATFORMS];
                  
                  return (
                    <Card key={reply.messageId} className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-xl">
                          {platform.icon}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium">{reply.customerName}</span>
                            <Badge variant="outline" className={platform.color}>{platform.name}</Badge>
                            {msg.intentAnalysis && (
                              <Badge variant="secondary">{msg.intentAnalysis.intent}</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mb-2">{reply.originalMessage}</p>
                          <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800 mb-3">
                            <div className="flex items-center gap-2 text-xs text-green-600 dark:text-green-400 mb-1">
                              <Sparkles className="h-3 w-3" />
                              AI生成回复 · 置信度: {(reply.confidence * 100).toFixed(0)}% · 语气: {reply.tone}
                            </div>
                            <p className="text-sm">{reply.generatedReply}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => applyGeneratedReply(reply)}>
                              <CheckCircle className="h-4 w-4 mr-1" />
                              采用并发送
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => editGeneratedReply(reply)}>
                              <Edit className="h-4 w-4 mr-1" />
                              编辑后发送
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost" 
                              className="text-red-600"
                              onClick={() => setGeneratedReplies(generatedReplies.filter(r => r.messageId !== reply.messageId))}
                            >
                              <XCircle className="h-4 w-4 mr-1" />
                              忽略
                            </Button>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}

                {/* 空状态 */}
                {generatedReplies.length === 0 && streamingReplies.size === 0 && (
                  <div className="text-center py-12 text-muted-foreground">
                    <Bot className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>点击"生成回复"按钮，AI将为所有待处理消息生成智能回复</p>
                    <p className="text-sm mt-2">系统会根据消息意图、平台特点自动调整回复风格</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              已生成: {generatedReplies.length} 条回复
            </div>
            <Button variant="outline" onClick={() => {
              setIsAIBatchDialogOpen(false);
              setGeneratedReplies([]);
              setStreamingReplies(new Map());
            }}>
              关闭
            </Button>
            {generatedReplies.length > 0 && (
              <Button onClick={() => {
                // 一键采用所有回复
                generatedReplies.forEach(reply => {
                  setMessages(prev => prev.map(m =>
                    m.id === reply.messageId
                      ? { ...m, reply: reply.generatedReply, status: 'replied' as const, repliedAt: new Date().toLocaleString() }
                      : m
                  ));
                });
                setGeneratedReplies([]);
              }}>
                <CheckCircle className="h-4 w-4 mr-2" />
                一键采用全部
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 平台登录对话框 */}
      <Dialog open={isPlatformLoginOpen} onOpenChange={setIsPlatformLoginOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-primary" />
              连接 {loginPlatform ? PLATFORMS[loginPlatform as keyof typeof PLATFORMS]?.name : '平台'}
            </DialogTitle>
            <DialogDescription>
              使用RPA自动化技术登录平台账号
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* 登录说明 */}
            <Card className="p-3 bg-muted/50">
              <p className="text-sm text-muted-foreground">
                点击下方按钮，系统将打开一个新的浏览器窗口进行登录。
                请在弹出的窗口中完成登录操作，然后返回此页面点击"确认登录完成"。
              </p>
            </Card>
            
            {/* 二维码显示 */}
            {loginQRCode && (
              <div className="flex flex-col items-center gap-3">
                <p className="text-sm text-muted-foreground">请扫描二维码登录</p>
                <div className="border rounded-lg p-2 bg-white">
                  <img src={loginQRCode} alt="登录二维码" className="w-48 h-48" />
                </div>
              </div>
            )}
            
            {/* 登录步骤 */}
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="rounded-full w-6 h-6 p-0 flex items-center justify-center">1</Badge>
                <span>点击"打开登录页面"按钮</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="rounded-full w-6 h-6 p-0 flex items-center justify-center">2</Badge>
                <span>在打开的页面中完成登录</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="rounded-full w-6 h-6 p-0 flex items-center justify-center">3</Badge>
                <span>返回此页面点击"确认登录完成"</span>
              </div>
            </div>
          </div>
          
          <DialogFooter className="flex-col gap-2">
            <Button
              className="w-full"
              onClick={() => {
                window.open(loginPlatform === 'xiaohongshu' 
                  ? 'https://www.xiaohongshu.com' 
                  : 'https://www.douyin.com', '_blank');
              }}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              打开登录页面
            </Button>
            <div className="flex gap-2 w-full">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setIsPlatformLoginOpen(false)}
              >
                取消
              </Button>
              <Button
                className="flex-1"
                onClick={confirmLoginComplete}
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                确认登录完成
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 小红书Cookie配置对话框 */}
      <Dialog open={isXHSCookieDialogOpen} onOpenChange={setIsXHSCookieDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="text-2xl">📕</span>
              配置小红书Cookie
            </DialogTitle>
            <DialogDescription>
              配置Cookie后可以自动获取评论并进行真实回复
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* 说明 */}
            <Card className="bg-muted/50">
              <CardContent className="p-4 text-sm space-y-2">
                <p className="font-medium">📱 如何获取Cookie：</p>
                <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                  <li>打开浏览器，访问 <a href="https://www.xiaohongshu.com" target="_blank" className="text-primary underline">小红书网页版</a></li>
                  <li>登录你的小红书账号</li>
                  <li>按 F12 打开开发者工具</li>
                  <li>切换到 Network（网络）标签</li>
                  <li>刷新页面，找到任意请求</li>
                  <li>在请求头中找到 Cookie 字段并复制完整内容</li>
                </ol>
              </CardContent>
            </Card>
            
            {/* Cookie输入 */}
            <div className="space-y-2">
              <Label htmlFor="xhs-cookie">Cookie内容</Label>
              <Textarea
                id="xhs-cookie"
                placeholder="粘贴完整的Cookie内容..."
                value={xhsCookie}
                onChange={(e) => setXHSCookie(e.target.value)}
                rows={6}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Cookie示例：a1=xxx; webId=xxx; web_session=xxx; ...
              </p>
            </div>
            
            {/* 安全提示 */}
            <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-950 rounded-lg border border-amber-200 dark:border-amber-800">
              <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-amber-800 dark:text-amber-200">安全提示</p>
                <p className="text-amber-700 dark:text-amber-300">
                  Cookie包含敏感信息，请勿分享给他人。系统会安全加密存储。
                </p>
              </div>
            </div>
          </div>
          
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setIsXHSCookieDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleSaveXHSCookie} disabled={!xhsCookie.trim()}>
              {xhsCookie.trim() ? '✅ 保存并连接' : '请输入Cookie'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 手动添加评论对话框 */}
      <Dialog open={isManualCommentDialogOpen} onOpenChange={setIsManualCommentDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="text-2xl">📝</span>
              手动添加评论
            </DialogTitle>
            <DialogDescription>
              手动添加小红书评论信息进行管理
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* 笔记链接 */}
            <div className="space-y-2">
              <Label htmlFor="note-url">笔记链接 *</Label>
              <Input
                id="note-url"
                placeholder="https://www.xiaohongshu.com/explore/xxx"
                value={manualComment.noteUrl}
                onChange={(e) => setManualComment({ ...manualComment, noteUrl: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                打开小红书笔记页面，复制浏览器地址栏的链接
              </p>
            </div>
            
            {/* 评论用户名 */}
            <div className="space-y-2">
              <Label htmlFor="comment-user">评论用户名 *</Label>
              <Input
                id="comment-user"
                placeholder="输入评论者的用户名"
                value={manualComment.userName}
                onChange={(e) => setManualComment({ ...manualComment, userName: e.target.value })}
              />
            </div>
            
            {/* 评论内容 */}
            <div className="space-y-2">
              <Label htmlFor="comment-content">评论内容 *</Label>
              <Textarea
                id="comment-content"
                placeholder="输入评论的具体内容..."
                value={manualComment.content}
                onChange={(e) => setManualComment({ ...manualComment, content: e.target.value })}
                rows={3}
              />
            </div>
            
            {/* 提示 */}
            <div className="p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-blue-700 dark:text-blue-300">
                💡 添加后，点击消息可跳转到小红书笔记页面进行回复。
              </p>
            </div>
          </div>
          
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setIsManualCommentDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={handleAddManualComment}>
              ✅ 添加评论
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 飞书配置对话框 */}
      <Dialog open={isFeishuConfigOpen} onOpenChange={setIsFeishuConfigOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              🚀 配置飞书消息发送
            </DialogTitle>
            <DialogDescription>
              配置飞书应用以支持消息发送到飞书群聊或私聊
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* 配置说明 */}
            <Card className="p-3 bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
              <div className="text-sm space-y-2">
                <p className="font-medium text-blue-700 dark:text-blue-300">配置方式说明</p>
                <ul className="text-xs text-blue-600 dark:text-blue-400 space-y-1 list-disc pl-4">
                  <li><strong>Webhook方式：</strong>在飞书群聊中添加机器人，获取Webhook地址，无需App ID</li>
                  <li><strong>API方式：</strong>创建飞书应用，获取App ID和App Secret，支持私聊和群聊</li>
                </ul>
              </div>
            </Card>

            {/* 发送方式选择 */}
            <div className="grid gap-2">
              <Label>发送方式</Label>
              <Select
                value={feishuForm.sendType}
                onValueChange={(v) => setFeishuForm({ ...feishuForm, sendType: v as 'webhook' | 'api' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="webhook">Webhook（机器人推送）</SelectItem>
                  <SelectItem value="api">API（应用消息）</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* 配置名称 */}
            <div className="grid gap-2">
              <Label>配置名称</Label>
              <Input
                value={feishuForm.name}
                onChange={(e) => setFeishuForm({ ...feishuForm, name: e.target.value })}
                placeholder="例如：客服群机器人"
              />
            </div>

            {/* Webhook方式配置 */}
            {feishuForm.sendType === 'webhook' && (
              <div className="grid gap-2">
                <Label>Webhook URL</Label>
                <Input
                  value={feishuForm.webhookUrl}
                  onChange={(e) => setFeishuForm({ ...feishuForm, webhookUrl: e.target.value })}
                  placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/xxx"
                />
                <p className="text-xs text-muted-foreground">
                  在飞书群聊中添加自定义机器人，获取Webhook地址
                </p>
              </div>
            )}

            {/* API方式配置 */}
            {feishuForm.sendType === 'api' && (
              <>
                <div className="grid gap-2">
                  <Label>App ID</Label>
                  <Input
                    value={feishuForm.appId}
                    onChange={(e) => setFeishuForm({ ...feishuForm, appId: e.target.value })}
                    placeholder="cli_xxx"
                  />
                </div>
                <div className="grid gap-2">
                  <Label>App Secret</Label>
                  <Input
                    type="password"
                    value={feishuForm.appSecret}
                    onChange={(e) => setFeishuForm({ ...feishuForm, appSecret: e.target.value })}
                    placeholder="输入App Secret"
                  />
                </div>
                <div className="grid gap-2">
                  <Label>默认接收者ID（可选）</Label>
                  <Input
                    value={feishuForm.defaultReceiveId}
                    onChange={(e) => setFeishuForm({ ...feishuForm, defaultReceiveId: e.target.value })}
                    placeholder="用户ID或群ID"
                  />
                  <p className="text-xs text-muted-foreground">
                    留空则在发送时手动选择接收者
                  </p>
                </div>
              </>
            )}

            {/* 已有配置列表 */}
            {Object.keys(feishuConfigs).length > 0 && (
              <div className="space-y-2">
                <Label>已有配置</Label>
                <div className="space-y-2">
                  {Object.values(feishuConfigs).map(config => (
                    <div key={config.id} className="flex items-center justify-between p-2 bg-muted rounded-lg">
                      <div>
                        <p className="font-medium">{config.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {config.sendType === 'webhook' ? 'Webhook' : 'API'} · {config.appId || config.webhookUrl?.slice(0, 30) + '...'}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600"
                        onClick={() => {
                          const newConfigs = { ...feishuConfigs };
                          delete newConfigs[config.id];
                          setFeishuConfigs(newConfigs);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsFeishuConfigOpen(false)}>
              取消
            </Button>
            <Button onClick={handleSaveFeishuConfig}>
              <Settings className="h-4 w-4 mr-2" />
              保存配置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
