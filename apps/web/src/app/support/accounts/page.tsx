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
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Link2,
  Plus,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
  MoreHorizontal,
  Edit,
  Trash2,
  Globe,
  ShoppingBag,
  Store,
  Smartphone,
  MessageSquare,
  ExternalLink,
  Clock,
  Shield,
  Key,
  Settings,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Zap,
  Bot,
  AlertCircle,
  LogIn,
  LogOut,
  User,
  Link as LinkIcon,
  Unlink,
  Check,
  X,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// 平台配置
const PLATFORMS: Record<string, { name: string; icon: string; category: string; color: string; loginUrl?: string }> = {
  // 国内电商
  taobao: { name: "淘宝", icon: "🛒", category: "domestic_ecom", color: "text-orange-500", loginUrl: "https://login.taobao.com" },
  tmall: { name: "天猫", icon: "🛍️", category: "domestic_ecom", color: "text-red-500", loginUrl: "https://login.tmall.com" },
  jd: { name: "京东", icon: "📦", category: "domestic_ecom", color: "text-red-600", loginUrl: "https://passport.jd.com" },
  pdd: { name: "拼多多", icon: "🎁", category: "domestic_ecom", color: "text-red-500", loginUrl: "https://m.pinduoduo.com" },
  // 社交电商
  xiaohongshu: { name: "小红书", icon: "📕", category: "social_ecom", color: "text-red-500", loginUrl: "https://www.xiaohongshu.com" },
  douyin: { name: "抖音", icon: "🎵", category: "social_ecom", color: "text-black", loginUrl: "https://www.douyin.com" },
  // 新闻媒体
  toutiao: { name: "今日头条", icon: "📰", category: "news", color: "text-red-500", loginUrl: "https://www.toutiao.com" },
  // 社交媒体
  weibo: { name: "微博", icon: "📝", category: "social", color: "text-red-500", loginUrl: "https://weibo.com" },
  zhihu: { name: "知乎", icon: "💡", category: "social", color: "text-blue-500", loginUrl: "https://www.zhihu.com" },
  bilibili: { name: "哔哩哔哩", icon: "📺", category: "social", color: "text-pink-500", loginUrl: "https://www.bilibili.com" },
  // 海外电商
  amazon: { name: "Amazon", icon: "📦", category: "overseas_ecom", color: "text-orange-500", loginUrl: "https://www.amazon.com" },
  shopify: { name: "Shopify", icon: "🛒", category: "overseas_ecom", color: "text-green-500", loginUrl: "https://www.shopify.com" },
  // 自定义
  custom: { name: "自定义", icon: "⚙️", category: "other", color: "text-gray-500" },
};

// 账号状态
type AccountStatus = "active" | "expired" | "error";

// 账号数据类型
interface PlatformAccount {
  id: string;
  platform: string;
  accountName: string;
  accountId?: string;
  avatar?: string;
  status: AccountStatus;
  cookies?: string;
  cookiesJson?: Array<{name: string; value: string; domain?: string; path?: string}>;
  token?: string;
  permissions?: string[];
  lastUsedAt?: string;
  lastSyncAt?: string;
  autoSync?: boolean;
  metadata?: {
    userAgent?: string;
    notes?: string;
    loginUrl?: string;
    [key: string]: any;
  };
  createdAt: string;
  updatedAt?: string;
}

// 状态配置
const statusConfig: Record<AccountStatus, { label: string; color: string; bgColor: string; icon: React.ElementType }> = {
  active: { label: "正常", color: "text-green-600", bgColor: "bg-green-100", icon: CheckCircle },
  expired: { label: "已过期", color: "text-amber-600", bgColor: "bg-amber-100", icon: Clock },
  error: { label: "异常", color: "text-red-600", bgColor: "bg-red-100", icon: AlertTriangle },
};

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<PlatformAccount[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<PlatformAccount | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // 登录状态
  const [isLoginDialogOpen, setIsLoginDialogOpen] = useState(false);
  const [isRegisterDialogOpen, setIsRegisterDialogOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ name: string; email: string } | null>(null);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ email: "", password: "", name: "" });
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // 对话框状态
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isCookieDialogOpen, setIsCookieDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 筛选状态
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // 表单状态
  const [formData, setFormData] = useState<{
    platform: string;
    accountName: string;
    accountId: string;
    cookies: string;
    cookiesJson?: Array<{name: string; value: string; domain?: string; path?: string}>;
    notes: string;
    loginUrl: string;
  }>({
    platform: "xiaohongshu",
    accountName: "",
    accountId: "",
    cookies: "",
    cookiesJson: undefined,
    notes: "",
    loginUrl: "",
  });
  const [showCookies, setShowCookies] = useState(false);

  // 账号链接状态
  const [accountLinks, setAccountLinks] = useState<any[]>([]);
  const [isLinkingAccount, setIsLinkingAccount] = useState<string | null>(null);
  const [isVerifyingAccount, setIsVerifyingAccount] = useState<string | null>(null);

  // 账号链接处理器
  const handleLinkAccount = async (accountId: string) => {
    setIsLinkingAccount(accountId);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ action: "link", accountId }),
      });
      const data = await response.json();
      if (data.success) {
        toast.success("账号关联成功");
        loadAccounts();
        loadAccountLinks();
      } else {
        toast.error(data.error || "关联失败");
      }
    } catch (error: any) {
      toast.error("关联失败: " + error.message);
    } finally {
      setIsLinkingAccount(null);
    }
  };

  const handleUnlinkAccount = async (linkId: string) => {
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ action: "unlink", linkId }),
      });
      const data = await response.json();
      if (data.success) {
        toast.success("解除关联成功");
        loadAccounts();
        loadAccountLinks();
      } else {
        toast.error(data.error || "解除关联失败");
      }
    } catch (error: any) {
      toast.error("解除关联失败: " + error.message);
    }
  };

  const handleVerifyAccount = async (accountId: string) => {
    setIsVerifyingAccount(accountId);
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ action: "verify", accountId }),
      });
      const data = await response.json();
      if (data.success) {
        if (data.data.valid) {
          toast.success("账号验证通过");
        } else {
          toast.warning("账号验证失败: " + data.data.message);
        }
        loadAccounts();
        loadAccountLinks();
      } else {
        toast.error(data.error || "验证失败");
      }
    } catch (error: any) {
      toast.error("验证失败: " + error.message);
    } finally {
      setIsVerifyingAccount(null);
    }
  };

  const loadAccountLinks = async () => {
    try {
      const response = await fetch("/api/accounts?includeLinks=true", {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setAccountLinks(data.data.links || []);
      }
    } catch (error) {
      console.error("加载关联列表失败:", error);
    }
  };

  // 检查登录状态：以服务端会话为准（令牌存于 HttpOnly Cookie）。
  //
  // 修复前这里只看 localStorage["user"] 缓存，导致：
  //   - 服务端会话仍有效、但本地缓存被清（换设备/清缓存/无痕模式）时，
  //     页面误判为未登录并弹出「登录账号」对话框；
  //   - 且该对话框当时被设为不可关闭，用户会被彻底卡在这一页。
  // 现改为先问服务端 GET /api/auth，服务端说已登录就直接放行，
  // 只有服务端确实没有会话时才提示登录（且弹窗允许关闭）。
  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch("/api/auth", { method: "GET" });
        const data = await response.json();
        const user = data?.data;
        if (!cancelled && response.ok && data?.success && user?.email) {
          setIsAuthenticated(true);
          setCurrentUser({ name: user.name, email: user.email });
          // 同步本地缓存，供其他依赖它的组件使用
          localStorage.setItem(
            "user",
            JSON.stringify({ name: user.name, email: user.email })
          );
          return;
        }
      } catch {
        /* 服务端不可达时回落到本地缓存判断 */
      }

      if (cancelled) return;

      // 服务端无有效会话：本地缓存也已失效，清掉后提示登录
      const userStr = localStorage.getItem("user");
      if (userStr) {
        try {
          const cached = JSON.parse(userStr);
          setIsAuthenticated(true);
          setCurrentUser({ name: cached.name, email: cached.email });
          return;
        } catch {
          localStorage.removeItem("user");
        }
      }
      setIsLoginDialogOpen(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 登录处理
  const handleLogin = async () => {
    if (!loginForm.email || !loginForm.password) {
      toast.error("请填写邮箱和密码");
      return;
    }
    setIsAuthSubmitting(true);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", ...loginForm }),
      });
      const data = await response.json();
      if (data.success) {
        localStorage.setItem("user", JSON.stringify(data.data.user));
        setIsAuthenticated(true);
        setCurrentUser({ name: data.data.user.name, email: data.data.user.email });
        setIsLoginDialogOpen(false);
        toast.success("登录成功");
        loadAccounts();
        loadAccountLinks();
      } else {
        toast.error(data.error || "登录失败");
      }
    } catch (error: any) {
      toast.error("登录失败: " + error.message);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  // 注册处理
  const handleRegister = async () => {
    if (!registerForm.email || !registerForm.password) {
      toast.error("请填写邮箱和密码");
      return;
    }
    if (registerForm.password.length < 6) {
      toast.error("密码长度至少为6位");
      return;
    }
    setIsAuthSubmitting(true);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", ...registerForm }),
      });
      const data = await response.json();
      if (data.success) {
        localStorage.setItem("user", JSON.stringify(data.data.user));
        setIsAuthenticated(true);
        setCurrentUser({ name: data.data.user.name, email: data.data.user.email });
        setIsRegisterDialogOpen(false);
        toast.success("注册成功");
        loadAccounts();
      } else {
        toast.error(data.error || "注册失败");
      }
    } catch (error: any) {
      toast.error("注册失败: " + error.message);
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  // 登出处理
  const handleLogout = () => {
    // 清除服务端 HttpOnly Cookie
    void fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => undefined);

    localStorage.removeItem("user");
    setIsAuthenticated(false);
    setCurrentUser(null);
    setAccounts([]);
    setIsLoginDialogOpen(true);
    toast.success("已退出登录");
  };

  // 认证由 HttpOnly Cookie 自动携带，无需手动拼装请求头
  const getAuthHeaders = (): Record<string, string> => ({});

  // 加载账号列表
  const loadAccounts = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/accounts", {
        headers: getAuthHeaders(),
      });
      const data = await response.json();
      if (data.success) {
        setAccounts(data.data.accounts || []);
      } else {
        if (data.code === "UNAUTHORIZED") {
          setIsLoginDialogOpen(true);
          setIsAuthenticated(false);
        }
        toast.error("加载账号失败: " + data.error);
      }
    } catch (error: any) {
      toast.error("加载账号失败: " + error.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadAccounts();
    }
  }, [isAuthenticated, loadAccounts]);

  // 统计数据
  const stats = {
    total: accounts.length,
    active: accounts.filter(a => a.status === "active").length,
    expired: accounts.filter(a => a.status === "expired").length,
    error: accounts.filter(a => a.status === "error").length,
  };

  // 筛选账号
  const filteredAccounts = accounts.filter((account) => {
    const matchesPlatform = platformFilter === "all" || account.platform === platformFilter;
    const matchesStatus = statusFilter === "all" || account.status === statusFilter;
    return matchesPlatform && matchesStatus;
  });

  // 添加账号
  const handleAddAccount = useCallback(async () => {
    if (!formData.accountName) {
      toast.error("请填写账号名称");
      return;
    }

    setIsSubmitting(true);
    try {
      const platform = PLATFORMS[formData.platform];
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: formData.platform,
          accountName: formData.accountName,
          accountId: formData.accountId || undefined,
          cookies: formData.cookies || undefined,
          cookiesJson: formData.cookies ? parseCookieString(formData.cookies) : undefined,
          metadata: {
            notes: formData.notes,
            loginUrl: formData.loginUrl || platform.loginUrl,
          },
          createdBy: "user",
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("账号添加成功");
        setIsAddDialogOpen(false);
        resetForm();
        loadAccounts();
      } else {
        toast.error("添加失败: " + data.error);
      }
    } catch (error: any) {
      toast.error("添加失败: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, loadAccounts]);

  // 更新账号
  const handleUpdateAccount = useCallback(async () => {
    if (!selectedAccount) return;

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedAccount.id,
          accountName: formData.accountName,
          accountId: formData.accountId || undefined,
          cookies: formData.cookies || undefined,
          cookiesJson: formData.cookies ? parseCookieString(formData.cookies) : undefined,
          metadata: {
            ...selectedAccount.metadata,
            notes: formData.notes,
            loginUrl: formData.loginUrl,
          },
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("账号更新成功");
        setIsEditDialogOpen(false);
        resetForm();
        loadAccounts();
      } else {
        toast.error("更新失败: " + data.error);
      }
    } catch (error: any) {
      toast.error("更新失败: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedAccount, formData, loadAccounts]);

  // 更新 Cookie
  const handleUpdateCookie = useCallback(async () => {
    if (!selectedAccount) return;

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/accounts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedAccount.id,
          cookies: formData.cookies || undefined,
          cookiesJson: formData.cookies ? parseCookieString(formData.cookies) : undefined,
          status: "active",
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("Cookie 更新成功");
        setIsCookieDialogOpen(false);
        resetForm();
        loadAccounts();
      } else {
        toast.error("更新失败: " + data.error);
      }
    } catch (error: any) {
      toast.error("更新失败: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedAccount, formData, loadAccounts]);

  // 删除账号
  const handleDeleteAccount = useCallback(async (accountId: string) => {
    if (!confirm("确定要删除此账号吗？删除后无法恢复。")) return;

    try {
      const response = await fetch(`/api/accounts?id=${accountId}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (data.success) {
        toast.success("账号删除成功");
        loadAccounts();
      } else {
        toast.error("删除失败: " + data.error);
      }
    } catch (error: any) {
      toast.error("删除失败: " + error.message);
    }
  }, [loadAccounts]);

  // 解析 Cookie 字符串
  const parseCookieString = (cookieString: string): Array<{name: string; value: string; domain?: string; path?: string}> => {
    const cookies: Array<{name: string; value: string; domain?: string; path?: string}> = [];
    const pairs = cookieString.split(';');
    
    for (const pair of pairs) {
      const trimmed = pair.trim();
      if (!trimmed) continue;
      
      const [name, ...valueParts] = trimmed.split('=');
      if (name && valueParts.length > 0) {
        cookies.push({
          name: name.trim(),
          value: valueParts.join('=').trim(),
        });
      }
    }
    
    return cookies;
  };

  // 重置表单
  const resetForm = () => {
    setFormData({
      platform: "xiaohongshu",
      accountName: "",
      accountId: "",
      cookies: "",
      cookiesJson: undefined,
      notes: "",
      loginUrl: "",
    });
    setShowCookies(false);
  };

  // 打开编辑对话框
  const openEditDialog = (account: PlatformAccount) => {
    setSelectedAccount(account);
    setFormData({
      platform: account.platform,
      accountName: account.accountName,
      accountId: account.accountId || "",
      cookies: "",
      notes: account.metadata?.notes || "",
      loginUrl: account.metadata?.loginUrl || PLATFORMS[account.platform]?.loginUrl || "",
    });
    setIsEditDialogOpen(true);
  };

  // 打开 Cookie 对话框
  const openCookieDialog = async (account: PlatformAccount) => {
    setSelectedAccount(account);
    setFormData({
      platform: account.platform,
      accountName: account.accountName,
      accountId: account.accountId || "",
      cookies: "", // 先设置为空，等待API返回
      notes: account.metadata?.notes || "",
      loginUrl: account.metadata?.loginUrl || "",
    });
    setIsCookieDialogOpen(true);
    
    // 获取解密后的Cookie
    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "getDetail",
          accountId: account.id,
        }),
      });
      const data = await response.json();
      if (data.success && data.data.cookies) {
        setFormData(prev => ({
          ...prev,
          cookies: data.data.cookies,
          cookiesJson: data.data.cookiesJson,
        }));
      }
    } catch (error) {
      console.error("获取账号详情失败:", error);
    }
  };

  // 按分类分组平台
  const platformsByCategory = {
    domestic_ecom: { title: "国内电商", platforms: ["taobao", "tmall", "jd", "pdd"] },
    social_ecom: { title: "社交电商", platforms: ["xiaohongshu", "douyin"] },
    news: { title: "新闻媒体", platforms: ["toutiao"] },
    social: { title: "社交媒体", platforms: ["weibo", "zhihu", "bilibili"] },
    overseas_ecom: { title: "海外电商", platforms: ["amazon", "shopify"] },
    other: { title: "其他", platforms: ["custom"] },
  };

  // Cookie 获取帮助
  const getCookieHelp = (platform: string): string => {
    const helps: Record<string, string> = {
      xiaohongshu: `获取小红书 Cookie 步骤：
1. 在浏览器打开 https://www.xiaohongshu.com 并登录
2. 按 F12 打开开发者工具
3. 切换到 "Application" 或 "应用程序" 标签
4. 在左侧展开 "Cookies" -> "https://www.xiaohongshu.com"
5. 复制所有 Cookie（建议复制：web_session, webId, a1 等）
6. 格式示例：web_session=xxx; webId=xxx; a1=xxx`,
      douyin: `获取抖音 Cookie 步骤：
1. 在浏览器打开 https://www.douyin.com 并登录
2. 按 F12 打开开发者工具
3. 切换到 "Application" 或 "应用程序" 标签
4. 在左侧展开 "Cookies" -> "https://www.douyin.com"
5. 复制必要的 Cookie`,
      toutiao: `获取今日头条 Cookie 步骤：
1. 在浏览器打开 https://www.toutiao.com 并登录
2. 按 F12 打开开发者工具
3. 切换到 "Application" 或 "应用程序" 标签
4. 在左侧展开 "Cookies"
5. 复制必要的 Cookie`,
      default: `获取 Cookie 步骤：
1. 在浏览器打开对应网站并登录
2. 按 F12 打开开发者工具
3. 切换到 "Application" 或 "应用程序" 标签
4. 在左侧展开 "Cookies"
5. 复制必要的 Cookie（格式：name=value; name2=value2）`,
    };
    return helps[platform] || helps.default;
  };

  return (
    <MainLayout title="账号链接管理">
      <div className="space-y-6">
        {/* 用户信息栏 */}
        {isAuthenticated && currentUser && (
          <div className="flex items-center justify-between bg-muted/30 rounded-lg px-4 py-2">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm">{currentUser.name || currentUser.email}</span>
              <span className="text-xs text-muted-foreground">({currentUser.email})</span>
            </div>
            <Button data-testid="accounts-logout" variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="h-4 w-4 mr-1" />
              退出
            </Button>
          </div>
        )}

        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">已配置账号</p>
                </div>
                <Link2 className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.active}</p>
                  <p className="text-sm text-muted-foreground">正常账号</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.expired}</p>
                  <p className="text-sm text-muted-foreground">已过期</p>
                </div>
                <Clock className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-red-600">{stats.error}</p>
                  <p className="text-sm text-muted-foreground">连接异常</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="accounts" className="space-y-4">
          <TabsList>
            <TabsTrigger value="accounts" className="gap-2">
              <Link2 className="h-4 w-4" />
              已配置账号
            </TabsTrigger>
            <TabsTrigger value="add" className="gap-2">
              <Plus className="h-4 w-4" />
              添加账号
            </TabsTrigger>
          </TabsList>

          {/* 已配置账号列表 */}
          <TabsContent value="accounts">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>已配置账号</CardTitle>
                    <CardDescription>管理所有平台账号的认证信息，用于数据采集</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select value={platformFilter} onValueChange={setPlatformFilter}>
                      <SelectTrigger className="w-36">
                        <SelectValue placeholder="平台" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部平台</SelectItem>
                        {Object.entries(PLATFORMS).map(([key, platform]) => (
                          <SelectItem key={key} value={key}>
                            {platform.icon} {platform.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="w-32">
                        <SelectValue placeholder="状态" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部状态</SelectItem>
                        <SelectItem value="active">正常</SelectItem>
                        <SelectItem value="expired">已过期</SelectItem>
                        <SelectItem value="error">异常</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="icon" onClick={loadAccounts}>
                      <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <ScrollArea className="h-[calc(100vh-28rem)]">
                    <div className="space-y-3">
                      {filteredAccounts.map((account) => {
                        const platform = PLATFORMS[account.platform] || PLATFORMS.custom;
                        const status = statusConfig[account.status];
                        
                        return (
                          <Card
                            key={account.id}
                            className={cn(
                              "transition-all hover:shadow-md",
                              account.status === "error" && "border-l-4 border-l-red-500",
                              account.status === "expired" && "border-l-4 border-l-amber-500"
                            )}
                          >
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between gap-4">
                                <div className="flex items-start gap-3 flex-1">
                                  <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center text-2xl">
                                    {platform.icon}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-semibold">{account.accountName}</span>
                                      <Badge variant="outline" className={cn("text-xs", platform.color)}>
                                        {platform.name}
                                      </Badge>
                                      <Badge className={cn("text-xs", status.bgColor, status.color, "border-0")}>
                                        <status.icon className="h-3 w-3 mr-1" />
                                        {status.label}
                                      </Badge>
                                      {account.cookies && (
                                        <Badge variant="secondary" className="text-xs">
                                          <Key className="h-3 w-3 mr-1" />
                                          已配置Cookie
                                        </Badge>
                                      )}
                                      {(account as any).linked && (
                                        <Badge className="text-xs bg-green-100 text-green-700 border-green-200">
                                          <LinkIcon className="h-3 w-3 mr-1" />
                                          已关联
                                        </Badge>
                                      )}
                                    </div>
                                    {account.accountId && (
                                      <p className="text-sm text-muted-foreground mt-1">ID: {account.accountId}</p>
                                    )}
                                    <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                      <span>创建: {account.createdAt}</span>
                                      {account.lastUsedAt && <span>最后使用: {account.lastUsedAt}</span>}
                                    </div>
                                    {account.metadata?.notes && (
                                      <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                                        备注: {account.metadata.notes}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openCookieDialog(account)}
                                  >
                                    <Key className="h-4 w-4 mr-1" />
                                    更新Cookie
                                  </Button>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button data-testid="accounts-edit" variant="ghost" size="icon">
                                        <MoreHorizontal className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem onClick={() => openEditDialog(account)}>
                                        <Edit className="mr-2 h-4 w-4" />
                                        编辑信息
                                      </DropdownMenuItem>
                                      <DropdownMenuItem onClick={() => openCookieDialog(account)}>
                                        <Key className="mr-2 h-4 w-4" />
                                        更新Cookie
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() => handleVerifyAccount(account.id)}
                                        disabled={isVerifyingAccount === account.id}
                                      >
                                        {isVerifyingAccount === account.id ? (
                                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        ) : (
                                          <Shield className="mr-2 h-4 w-4" />
                                        )}
                                        验证账号
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                      {(account as any).linked ? (
                                        <DropdownMenuItem
                                          className="text-orange-600"
                                          onClick={() => handleUnlinkAccount((account as any).linkId)}
                                        >
                                          <Unlink className="mr-2 h-4 w-4" />
                                          解除关联
                                        </DropdownMenuItem>
                                      ) : (
                                        <DropdownMenuItem
                                          className="text-green-600"
                                          onClick={() => handleLinkAccount(account.id)}
                                          disabled={isLinkingAccount === account.id}
                                        >
                                          {isLinkingAccount === account.id ? (
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                          ) : (
                                            <LinkIcon className="mr-2 h-4 w-4" />
                                          )}
                                          关联账号
                                        </DropdownMenuItem>
                                      )}
                                      {platform.loginUrl && (
                                        <DropdownMenuItem onClick={() => {
                                          const newWindow = window.open(platform.loginUrl, '_blank');
                                          if (!newWindow) {
                                            toast.warning('浏览器阻止了弹出窗口，请手动打开: ' + platform.loginUrl);
                                          }
                                        }}>
                                          <ExternalLink className="mr-2 h-4 w-4" />
                                          打开登录页
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        className="text-red-600"
                                        onClick={() => handleDeleteAccount(account.id)}
                                      >
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        删除账号
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                      
                      {filteredAccounts.length === 0 && (
                        <div className="text-center py-12 text-muted-foreground">
                          <Link2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p>暂无匹配的账号</p>
                          <Button data-testid="accounts-add"
                            variant="outline"
                            className="mt-4"
                            onClick={() => setIsAddDialogOpen(true)}
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            添加账号
                          </Button>
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 添加账号 */}
          <TabsContent value="add">
            <Card>
              <CardHeader>
                <CardTitle>添加平台账号</CardTitle>
                <CardDescription>
                  配置平台账号的认证信息，用于智能数据采集。Cookie 可以后续更新。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {Object.entries(platformsByCategory).map(([categoryKey, category]) => (
                    <div key={categoryKey}>
                      <h3 className="font-semibold mb-3 flex items-center gap-2">
                        {categoryKey === "domestic_ecom" && <Store className="h-5 w-5" />}
                        {categoryKey === "social_ecom" && <Smartphone className="h-5 w-5" />}
                        {categoryKey === "news" && <Globe className="h-5 w-5" />}
                        {categoryKey === "social" && <MessageSquare className="h-5 w-5" />}
                        {categoryKey === "overseas_ecom" && <Globe className="h-5 w-5" />}
                        {categoryKey === "other" && <Settings className="h-5 w-5" />}
                        {category.title}
                      </h3>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                        {category.platforms.map((platformId) => {
                          const platform = PLATFORMS[platformId];
                          const existingCount = accounts.filter(a => a.platform === platformId).length;
                          
                          return (
                            <Card key={platformId} className="p-4 hover:shadow-md transition-shadow cursor-pointer"
                              onClick={() => {
                                setFormData(prev => ({ ...prev, platform: platformId }));
                                setIsAddDialogOpen(true);
                              }}
                            >
                              <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <span className="text-2xl">{platform.icon}</span>
                                  <span className="font-medium">{platform.name}</span>
                                </div>
                                {existingCount > 0 && (
                                  <Badge variant="secondary" className="text-xs">
                                    {existingCount}个
                                  </Badge>
                                )}
                              </div>
                              <Button data-testid="accounts-add-2"
                                className="w-full"
                                variant={existingCount > 0 ? "outline" : "default"}
                              >
                                <Plus className="h-4 w-4 mr-2" />
                                {existingCount > 0 ? "添加账号" : "配置账号"}
                              </Button>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* 添加账号对话框 */}
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Plus className="h-5 w-5" />
                添加 {PLATFORMS[formData.platform]?.name || "平台"} 账号
              </DialogTitle>
              <DialogDescription>
                配置账号信息，Cookie 可以后续更新
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>平台</Label>
                  <Select 
                    value={formData.platform} 
                    onValueChange={(v) => setFormData(prev => ({ ...prev, platform: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(PLATFORMS).map(([key, platform]) => (
                        <SelectItem key={key} value={key}>
                          {platform.icon} {platform.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>账号名称 *</Label>
                  <Input
                    value={formData.accountName}
                    onChange={(e) => setFormData(prev => ({ ...prev, accountName: e.target.value }))}
                    placeholder="例如：品牌官方号"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label>账号ID（可选）</Label>
                <Input
                  value={formData.accountId}
                  onChange={(e) => setFormData(prev => ({ ...prev, accountId: e.target.value }))}
                  placeholder="平台账号标识"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Cookie（可选）</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCookies(!showCookies)}
                  >
                    {showCookies ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
                    {showCookies ? "隐藏" : "显示"}
                  </Button>
                </div>
                <Textarea
                  value={formData.cookies}
                  onChange={(e) => setFormData(prev => ({ ...prev, cookies: e.target.value }))}
                  placeholder="name=value; name2=value2"
                  className={cn("font-mono text-sm", !showCookies && "blur-sm")}
                  rows={3}
                />
                <div className="bg-muted/50 rounded-lg p-3 text-sm">
                  <pre className="whitespace-pre-wrap text-muted-foreground">
                    {getCookieHelp(formData.platform)}
                  </pre>
                </div>
              </div>

              <div className="space-y-2">
                <Label>备注（可选）</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="备注信息"
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button data-testid="accounts-cancel" variant="outline" onClick={() => { setIsAddDialogOpen(false); resetForm(); }}>
                取消
              </Button>
              <Button data-testid="accounts-add-3" onClick={handleAddAccount} disabled={isSubmitting || !formData.accountName}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                添加账号
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 编辑账号对话框 */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>编辑账号信息</DialogTitle>
              <DialogDescription>
                更新账号基本信息
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>账号名称</Label>
                <Input
                  value={formData.accountName}
                  onChange={(e) => setFormData(prev => ({ ...prev, accountName: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>账号ID</Label>
                <Input
                  value={formData.accountId}
                  onChange={(e) => setFormData(prev => ({ ...prev, accountId: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>备注</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={() => { setIsEditDialogOpen(false); resetForm(); }}>
                取消
              </Button>
              <Button onClick={handleUpdateAccount} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                保存
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 更新 Cookie 对话框 */}
        <Dialog open={isCookieDialogOpen} onOpenChange={setIsCookieDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                更新 Cookie - {selectedAccount?.accountName}
              </DialogTitle>
              <DialogDescription>
                更新账号的 Cookie 认证信息
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-2">
                <AlertCircle className="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-amber-700">
                  <p className="font-medium">注意事项：</p>
                  <ul className="list-disc list-inside mt-1 space-y-1">
                    <li>Cookie 可能会过期，需要定期更新</li>
                    <li>请确保登录状态有效后再复制 Cookie</li>
                    <li>不要将 Cookie 分享给他人</li>
                  </ul>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Cookie</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCookies(!showCookies)}
                  >
                    {showCookies ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
                    {showCookies ? "隐藏" : "显示"}
                  </Button>
                </div>
                <Textarea
                  value={formData.cookies}
                  onChange={(e) => setFormData(prev => ({ ...prev, cookies: e.target.value }))}
                  placeholder="name=value; name2=value2"
                  className={cn("font-mono text-sm", !showCookies && "blur-sm")}
                  rows={5}
                />
                <div className="bg-muted/50 rounded-lg p-3 text-sm">
                  <pre className="whitespace-pre-wrap text-muted-foreground">
                    {getCookieHelp(selectedAccount?.platform || "default")}
                  </pre>
                </div>
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={() => { setIsCookieDialogOpen(false); resetForm(); }}>
                取消
              </Button>
              <Button onClick={handleUpdateCookie} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                更新 Cookie
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 登录对话框 */}
        <Dialog open={isLoginDialogOpen} onOpenChange={setIsLoginDialogOpen}>
          <DialogContent className="max-w-md" showCloseButton>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <LogIn className="h-5 w-5" />
                登录账号
              </DialogTitle>
              <DialogDescription>
                输入您的邮箱和密码登录系统
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>邮箱</Label>
                <Input
                  type="email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="your@email.com"
                />
              </div>
              <div className="space-y-2">
                <Label>密码</Label>
                <Input
                  type="password"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="••••••••"
                />
              </div>
              <div className="text-sm text-muted-foreground text-center">
                还没有账号？{" "}
                <button
                  type="button"
                  className="text-primary hover:underline"
                  onClick={() => {
                    setIsLoginDialogOpen(false);
                    setIsRegisterDialogOpen(true);
                  }}
                >
                  立即注册
                </button>
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button onClick={handleLogin} disabled={isAuthSubmitting}>
                {isAuthSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                登录
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* 注册对话框 */}
        <Dialog open={isRegisterDialogOpen} onOpenChange={(open) => {
          if (!open) setIsRegisterDialogOpen(false);
        }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                注册账号
              </DialogTitle>
              <DialogDescription>
                创建一个新账号来管理系统
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>邮箱</Label>
                <Input
                  type="email"
                  value={registerForm.email}
                  onChange={(e) => setRegisterForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="your@email.com"
                />
              </div>
              <div className="space-y-2">
                <Label>密码</Label>
                <Input
                  type="password"
                  value={registerForm.password}
                  onChange={(e) => setRegisterForm(prev => ({ ...prev, password: e.target.value }))}
                  placeholder="至少6位字符"
                />
              </div>
              <div className="space-y-2">
                <Label>名称（可选）</Label>
                <Input
                  value={registerForm.name}
                  onChange={(e) => setRegisterForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="您的名称"
                />
              </div>
              <div className="text-sm text-muted-foreground text-center">
                已有账号？{" "}
                <button
                  type="button"
                  className="text-primary hover:underline"
                  onClick={() => {
                    setIsRegisterDialogOpen(false);
                    setIsLoginDialogOpen(true);
                  }}
                >
                  立即登录
                </button>
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button onClick={handleRegister} disabled={isAuthSubmitting}>
                {isAuthSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                注册
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
