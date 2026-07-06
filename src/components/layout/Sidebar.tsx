"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Bot,
  Globe,
  Building2,
  Megaphone,
  Database,
  Settings,
  Brain,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Home,
  MessageSquare,
  Users,
  Briefcase,
  FileText,
  Mail,
  UserCheck,
  DollarSign,
  Package,
  TrendingUp,
  Share2,
  Truck,
  Cpu,
  BookOpen,
  Activity,
  Shield,
  Zap,
  Layers,
  Link2,
  GitBranch,
  Network,
  ShoppingCart,
  Warehouse,
  FileSpreadsheet,
  ClipboardList,
  PieChart,
  Receipt,
  DatabaseZap,
} from "lucide-react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface NavItem {
  title: string;
  href?: string;
  icon: React.ElementType;
  children?: NavItem[];
  badge?: number;
}

const navigation: NavItem[] = [
  {
    title: "首页",
    href: "/",
    icon: Home,
  },
  {
    title: "智能体控制台",
    icon: Bot,
    children: [
      { title: "对话面板", href: "/agent-console/chat", icon: MessageSquare },
      { title: "Agent管理", href: "/agent-console/agents", icon: Users },
      { title: "任务管理", href: "/agent-console/tasks", icon: ClipboardList },
      { title: "工作流创作", href: "/agent-console/workflow-studio", icon: GitBranch },
      { title: "工作流监控", href: "/agent-console/workflows", icon: Activity },
      { title: "多智能体协作", href: "/agent-console/collaboration", icon: Users },
    ],
  },
  {
    title: "外贸业务",
    icon: Globe,
    children: [
      { title: "全球3D看板", href: "/trade/global-dashboard", icon: Globe },
      { title: "数据分析", href: "/trade/dashboard", icon: PieChart },
      { title: "客户看板", href: "/trade/customers", icon: Users },
      { title: "产品报价", href: "/trade/products", icon: ShoppingCart },
      { title: "订单管理", href: "/trade/orders", icon: ClipboardList },
      { title: "供应商", href: "/trade/suppliers", icon: Warehouse },
      { title: "供应链智能", href: "/trade/supply-chain", icon: Truck },
      { title: "邮件看板", href: "/trade/emails", icon: Mail },
      { title: "智能背调", href: "/trade/due-diligence", icon: FileText },
      { title: "批量客户搜索", href: "/trade/batch-search", icon: Globe },
    ],
  },
  {
    title: "企业管理",
    icon: Building2,
    children: [
      { title: "组织管理", href: "/enterprise/organization", icon: Users },
      { title: "智能招聘", href: "/enterprise/recruitment", icon: UserCheck },
      { title: "考勤系统", href: "/enterprise/attendance", icon: Activity },
      { title: "绩效管理", href: "/enterprise/performance", icon: BarChart3 },
      { title: "薪资管理", href: "/enterprise/salary", icon: DollarSign },
      { title: "资产管理", href: "/enterprise/assets", icon: Package },
    ],
  },
  {
    title: "智能营销",
    icon: Megaphone,
    children: [
      { title: "小红书评论", href: "/marketing/xiaohongshu-comments", icon: MessageSquare },
      { title: "供应链智能", href: "/marketing/supply-chain", icon: Truck },
      { title: "跨境内容", href: "/marketing/cross-border", icon: Globe },
      { title: "全渠道发布", href: "/marketing/publish", icon: Share2 },
      { title: "数据分析", href: "/marketing/analytics", icon: TrendingUp },
    ],
  },
  {
    title: "数据采集",
    icon: Database,
    children: [
      { title: "采集中心", href: "/data/crawler", icon: Cpu },
    ],
  },
  {
    title: "支撑系统",
    icon: Settings,
    children: [
      { title: "知识库管理", href: "/support/knowledge", icon: BookOpen },
      { title: "账号链接", href: "/support/accounts", icon: Link2 },
      { title: "系统监控", href: "/support/monitoring", icon: Activity },
      { title: "数据治理", href: "/support/governance", icon: Database },
      { title: "合规审核", href: "/support/compliance", icon: Shield },
    ],
  },
  {
    title: "AI能力中台",
    icon: Brain,
    children: [
      { title: "模型管理", href: "/ai-hub/models", icon: Cpu },
      { title: "数据源配置", href: "/ai-hub/datasources", icon: DatabaseZap },
      { title: "路由配置", href: "/ai-hub/routing", icon: Share2 },
      { title: "用量统计", href: "/ai-hub/usage", icon: BarChart3 },
      { title: "成本分析", href: "/ai-hub/cost", icon: DollarSign },
    ],
  },

];

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => pathname === href;
  const isChildActive = (children?: NavItem[]) =>
    children?.some((child) => child.href && pathname.startsWith(child.href));

  const initialOpenItems = navigation
    .filter((item) => item.children && isChildActive(item.children))
    .map((item) => item.title);

  const [openItems, setOpenItems] = useState<string[]>(initialOpenItems);

  const toggleItem = (title: string) => {
    setOpenItems((prev) =>
      prev.includes(title)
        ? prev.filter((item) => item !== title)
        : [...prev, title]
    );
  };

  useEffect(() => {
    navigation.forEach((item) => {
      if (item.children && isChildActive(item.children) && !openItems.includes(item.title)) {
        setOpenItems((prev) => [...prev, item.title]);
      }
    });
  }, [pathname]);

  return (
    <div className={cn("flex h-full w-64 flex-col border-r border-border bg-card", className)}>
      {/* Logo */}
      <div className="flex h-16 items-center gap-3 border-b border-border px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground font-semibold text-sm shadow-sm">
          Z
        </div>
        <div className="flex flex-col">
          <span className="font-semibold text-sm text-foreground">智元企业AI中台</span>
          <span className="text-xs text-muted-foreground">ZAEP</span>
        </div>
      </div>

      {/* Navigation */}
      <ScrollArea className="flex-1 py-4">
        <nav className="space-y-0.5 px-3">
          {navigation.map((item) => (
            <div key={item.title}>
              {item.children ? (
                <Collapsible
                  open={openItems.includes(item.title)}
                  onOpenChange={() => toggleItem(item.title)}
                >
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className={cn(
                        "w-full justify-start gap-2.5 px-3 py-2 h-10 text-sm font-medium rounded-lg transition-colors",
                        isChildActive(item.children) 
                          ? "bg-primary/10 text-primary" 
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      )}
                    >
                      <item.icon className={cn("h-4 w-4", isChildActive(item.children) && "text-primary")} />
                      <span className="flex-1 text-left">{item.title}</span>
                      {openItems.includes(item.title) ? (
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pl-4 pt-1 space-y-0.5">
                    {item.children.map((child) => (
                      <Button
                        key={child.href}
                        asChild
                        variant="ghost"
                        className={cn(
                          "w-full justify-start gap-2.5 px-3 py-1.5 h-8 text-sm rounded-lg transition-colors",
                          isActive(child.href!) 
                            ? "bg-primary/10 text-primary" 
                            : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}
                      >
                        <Link href={child.href!}>
                          <child.icon className={cn("h-3.5 w-3.5", isActive(child.href!) && "text-primary")} />
                          <span>{child.title}</span>
                          {child.badge && (
                            <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground font-medium">
                              {child.badge}
                            </span>
                          )}
                        </Link>
                      </Button>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              ) : (
                <Button
                  asChild
                  variant="ghost"
                  className={cn(
                    "w-full justify-start gap-2.5 px-3 py-2 h-10 text-sm font-medium rounded-lg transition-colors",
                    isActive(item.href!) 
                      ? "bg-primary/10 text-primary" 
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  <Link href={item.href!}>
                    <item.icon className={cn("h-4 w-4", isActive(item.href!) && "text-primary")} />
                    <span>{item.title}</span>
                    {item.badge && (
                      <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground font-medium">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </Button>
              )}
            </div>
          ))}
        </nav>
      </ScrollArea>

      {/* User info */}
      <div className="border-t border-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-foreground">
            <Users className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">CEO</span>
            <span className="text-xs text-muted-foreground">管理员</span>
          </div>
        </div>
      </div>
    </div>
  );
}
