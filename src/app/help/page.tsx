"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  BookOpen,
  CreditCard,
  Settings,
  MessageSquare,
  Search,
  ChevronRight,
  HelpCircle,
  FileText,
  Zap,
  Shield,
  Users,
  ArrowRight,
} from "lucide-react";

const FAQ_CATEGORIES = [
  {
    id: "getting-started",
    title: "快速入门",
    icon: <Zap className="h-5 w-5" />,
    articles: [
      { q: "如何注册账号？", a: "点击页面右上角的\"免费试用\"按钮，填写邮箱、密码和组织名称即可完成注册。注册后自动获得免费版套餐。" },
      { q: "如何创建第一个智能体？", a: "登录后进入\"智能体控制台\"，点击\"创建智能体\"，选择模型、设定角色和系统提示词，即可开始对话。" },
      { q: "如何上传知识库文档？", a: "进入\"知识库\"页面，创建知识库后点击\"上传文档\"，支持PDF、Word、Excel、图片等格式。" },
      { q: "免费版有什么限制？", a: "免费版支持2个智能体、1个知识库、每日50次对话。如需更多功能，可升级到基础版或专业版。" },
    ],
  },
  {
    id: "billing",
    title: "计费与订阅",
    icon: <CreditCard className="h-5 w-5" />,
    articles: [
      { q: "如何升级套餐？", a: "进入\"订阅管理\"页面，选择目标套餐点击\"立即订阅\"。升级后立即生效，按比例计算差价。" },
      { q: "支持哪些支付方式？", a: "目前支持支付宝和微信支付。企业版支持对公转账。" },
      { q: "如何申请退款？", a: "订阅后7天内可申请全额退款。请提交工单或联系 support@zaep.com。" },
      { q: "发票如何开具？", a: "在\"订阅管理 > 账单记录\"中，点击对应账单的\"开具发票\"按钮，填写开票信息即可。" },
    ],
  },
  {
    id: "features",
    title: "功能使用",
    icon: <Bot className="h-5 w-5" />,
    articles: [
      { q: "智能体支持哪些AI模型？", a: "支持GPT-4、Claude、通义千问、文心一言等主流大模型，可在AI Hub中查看和管理。" },
      { q: "如何创建工作流？", a: "进入\"工作流\"页面，点击\"创建工作流\"，通过可视化拖拽编排任务节点、条件分支和并行执行。" },
      { q: "知识库支持哪些文档格式？", a: "支持PDF、Word(.docx)、Excel(.xlsx)、PowerPoint(.pptx)、纯文本(.txt/.md)、图片(OCR识别)和网页URL。" },
      { q: "如何使用RPA自动化？", a: "在\"发布\"模块中配置RPA任务，支持小红书自动回复、邮件自动处理等场景。" },
    ],
  },
  {
    id: "security",
    title: "安全与合规",
    icon: <Shield className="h-5 w-5" />,
    articles: [
      { q: "数据如何加密？", a: "所有敏感数据采用AES-256-GCM加密存储，传输使用TLS 1.3。密码使用PBKDF2哈希存储。" },
      { q: "支持多租户隔离吗？", a: "是的，每个组织的数据完全隔离，基于organizationId实现租户级别的数据访问控制。" },
      { q: "如何管理权限？", a: "系统支持5级角色（超级管理员/管理员/经理/用户/观察者），可在组织管理中分配角色。" },
      { q: "审计日志保留多久？", a: "审计日志默认保留90天，企业版可自定义保留期限。" },
    ],
  },
];

export default function HelpCenterPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedArticle, setExpandedArticle] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const filteredCategories = searchQuery
    ? FAQ_CATEGORIES.map(cat => ({
        ...cat,
        articles: cat.articles.filter(
          a => a.q.toLowerCase().includes(searchQuery.toLowerCase()) ||
               a.a.toLowerCase().includes(searchQuery.toLowerCase())
        ),
      })).filter(cat => cat.articles.length > 0)
    : FAQ_CATEGORIES;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-gradient-to-b from-primary/5 to-background py-16">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h1 className="text-3xl font-bold mb-4">帮助中心</h1>
          <p className="text-muted-foreground mb-8">查找常见问题解答、使用指南和技术支持</p>
          <div className="relative max-w-lg mx-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              placeholder="搜索问题，如：如何创建智能体"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 h-12 text-base"
            />
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="max-w-4xl mx-auto px-4 -mt-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { icon: <Bot className="h-5 w-5" />, label: "智能体指南", href: "/agent-console/agents" },
            { icon: <BookOpen className="h-5 w-5" />, label: "知识库指南", href: "/support/knowledge" },
            { icon: <FileText className="h-5 w-5" />, label: "提交工单", href: "/support/tickets" },
            { icon: <MessageSquare className="h-5 w-5" />, label: "联系客服", href: "mailto:support@zaep.com" },
          ].map((item) => (
            <Link key={item.label} href={item.href}>
              <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
                <CardContent className="pt-4 pb-3 text-center">
                  <div className="text-primary mb-2">{item.icon}</div>
                  <p className="text-sm font-medium">{item.label}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* FAQ Sections */}
      <div className="max-w-4xl mx-auto px-4 py-12">
        <h2 className="text-xl font-bold mb-6">常见问题</h2>
        <div className="space-y-6">
          {filteredCategories.map((category) => (
            <Card key={category.id}>
              <CardHeader
                className="cursor-pointer"
                onClick={() => setActiveCategory(activeCategory === category.id ? null : category.id)}
              >
                <CardTitle className="text-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {category.icon}
                    {category.title}
                    <Badge variant="secondary" className="text-xs">{category.articles.length}</Badge>
                  </div>
                  <ChevronRight className={`h-4 w-4 transition-transform ${activeCategory === category.id ? "rotate-90" : ""}`} />
                </CardTitle>
              </CardHeader>
              {(activeCategory === category.id || searchQuery) && (
                <CardContent className="pt-0">
                  <div className="space-y-3">
                    {category.articles.map((article, idx) => {
                      const articleKey = `${category.id}-${idx}`;
                      const isExpanded = expandedArticle === articleKey;
                      return (
                        <div key={articleKey} className="border rounded-lg">
                          <button
                            className="w-full text-left p-3 flex items-center justify-between hover:bg-muted/50"
                            onClick={() => setExpandedArticle(isExpanded ? null : articleKey)}
                          >
                            <span className="font-medium text-sm flex items-center gap-2">
                              <HelpCircle className="h-4 w-4 text-primary flex-shrink-0" />
                              {article.q}
                            </span>
                            <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                          </button>
                          {isExpanded && (
                            <div className="px-3 pb-3 pt-0">
                              <p className="text-sm text-muted-foreground pl-6">{article.a}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              )}
            </Card>
          ))}
        </div>

        {filteredCategories.length === 0 && searchQuery && (
          <div className="text-center py-12">
            <HelpCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">未找到相关问题</p>
            <p className="text-sm text-muted-foreground mt-2">尝试换个关键词，或<Link href="/support/tickets" className="text-primary hover:underline">提交工单</Link>获取帮助</p>
          </div>
        )}
      </div>

      {/* Contact Section */}
      <div className="bg-muted/30 py-12">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-xl font-bold mb-2">没有找到答案？</h2>
          <p className="text-muted-foreground mb-6">我们的支持团队随时为您服务</p>
          <div className="flex items-center justify-center gap-4">
            <Link href="/support/tickets">
              <Button>
                <FileText className="mr-2 h-4 w-4" />
                提交工单
              </Button>
            </Link>
            <a href="mailto:support@zaep.com">
              <Button variant="outline">
                <MessageSquare className="mr-2 h-4 w-4" />
                发送邮件
              </Button>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
