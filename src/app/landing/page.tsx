"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Bot,
  Brain,
  Building2,
  Zap,
  Shield,
  BarChart3,
  Globe,
  ArrowRight,
  Check,
  Sparkles,
  Crown,
  ChevronRight,
  MessageSquare,
  BookOpen,
  Workflow,
  Users,
  Lock,
} from "lucide-react";

const FEATURES = [
  {
    icon: <Bot className="h-8 w-8" />,
    title: "智能体引擎",
    description: "多模型智能体对话、工具调用、协作编排，让AI真正理解您的业务",
  },
  {
    icon: <BookOpen className="h-8 w-8" />,
    title: "企业知识库",
    description: "OCR识别、向量化检索、权限控制，构建企业专属知识体系",
  },
  {
    icon: <Workflow className="h-8 w-8" />,
    title: "工作流自动化",
    description: "可视化工作流编排，支持条件分支、并行执行、循环迭代",
  },
  {
    icon: <Globe className="h-8 w-8" />,
    title: "多平台集成",
    description: "小红书、飞书、邮件等平台一键对接，RPA自动化操作",
  },
  {
    icon: <Shield className="h-8 w-8" />,
    title: "企业级安全",
    description: "RBAC权限、多租户隔离、数据加密、审计日志，满足合规要求",
  },
  {
    icon: <BarChart3 className="h-8 w-8" />,
    title: "智能分析",
    description: "AI成本追踪、使用量分析、性能监控，数据驱动决策",
  },
];

const PLANS = [
  {
    id: "free",
    name: "免费版",
    price: "0",
    description: "适合个人体验",
    features: ["2个智能体", "1个知识库", "每日50次对话", "基础文档上传"],
    cta: "免费开始",
    popular: false,
  },
  {
    id: "basic",
    name: "基础版",
    price: "299",
    description: "小型企业日常使用",
    features: ["10个智能体", "5个知识库", "每日500次对话", "OCR图片识别", "邮件支持"],
    cta: "立即订阅",
    popular: false,
  },
  {
    id: "pro",
    name: "专业版",
    price: "999",
    description: "中型企业深度使用",
    features: ["50个智能体", "20个知识库", "每日5000次对话", "多租户管理", "优先技术支持"],
    cta: "立即订阅",
    popular: true,
  },
  {
    id: "enterprise",
    name: "企业版",
    price: "定制",
    description: "大型企业定制化部署",
    features: ["无限智能体", "无限知识库", "私有化部署", "SLA保障", "专属客户经理"],
    cta: "联系销售",
    popular: false,
  },
];

const STATS = [
  { value: "70+", label: "API接口" },
  { value: "25+", label: "功能页面" },
  { value: "6", label: "业务模块" },
  { value: "99.5%", label: "系统可用性" },
];

export default function LandingPage() {
  const [email, setEmail] = useState("");

  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <Brain className="h-8 w-8 text-primary" />
              <span className="text-xl font-bold">智元AI中台</span>
            </div>
            <div className="hidden md:flex items-center gap-6 text-sm">
              <a href="#features" className="text-muted-foreground hover:text-foreground transition-colors">功能</a>
              <a href="#pricing" className="text-muted-foreground hover:text-foreground transition-colors">定价</a>
              <a href="#about" className="text-muted-foreground hover:text-foreground transition-colors">关于</a>
              <Link href="/support/pricing" className="text-muted-foreground hover:text-foreground transition-colors">套餐详情</Link>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/login">
                <Button variant="ghost" size="sm">登录</Button>
              </Link>
              <Link href="/login">
                <Button size="sm">免费试用</Button>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/5" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32">
          <div className="text-center max-w-3xl mx-auto">
            <Badge variant="secondary" className="mb-6 px-4 py-1.5 text-sm">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              企业级AI智能化管理平台
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
              让AI成为企业的
              <span className="text-primary">核心竞争力</span>
            </h1>
            <p className="text-lg sm:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              智元企业AI中台，一站式智能体管理、知识库构建、工作流自动化平台。
              从对话到决策，让AI真正赋能业务。
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/login">
                <Button size="lg" className="text-base px-8">
                  免费开始使用
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link href="/support/pricing">
                <Button size="lg" variant="outline" className="text-base px-8">
                  查看定价方案
                </Button>
              </Link>
            </div>
          </div>

          {/* Stats */}
          <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-8 max-w-3xl mx-auto">
            {STATS.map((stat) => (
              <div key={stat.label} className="text-center">
                <div className="text-3xl font-bold text-primary">{stat.value}</div>
                <div className="text-sm text-muted-foreground mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">六大核心能力</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              覆盖企业AI应用的完整链路，从知识管理到智能决策
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feature) => (
              <Card key={feature.title} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="h-14 w-14 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-lg">{feature.title}</CardTitle>
                  <CardDescription>{feature.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">三步开启AI赋能</h2>
            <p className="text-lg text-muted-foreground">简单快速，即刻上手</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { step: "01", title: "创建知识库", desc: "上传文档、网页、图片，AI自动解析构建知识体系", icon: <BookOpen className="h-6 w-6" /> },
              { step: "02", title: "配置智能体", desc: "选择模型、设定角色、接入工具，打造专属AI助手", icon: <Bot className="h-6 w-6" /> },
              { step: "03", title: "自动化执行", desc: "工作流编排、定时任务、多平台联动，释放人力", icon: <Zap className="h-6 w-6" /> },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
                  {item.icon}
                </div>
                <div className="text-sm font-medium text-primary mb-2">{item.step}</div>
                <h3 className="text-lg font-semibold mb-2">{item.title}</h3>
                <p className="text-muted-foreground text-sm">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">灵活定价，按需选择</h2>
            <p className="text-lg text-muted-foreground">从免费版开始体验，随时升级获取更多功能</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
            {PLANS.map((plan) => (
              <Card
                key={plan.id}
                className={`relative ${plan.popular ? "ring-2 ring-primary shadow-lg" : ""}`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary">最受欢迎</Badge>
                  </div>
                )}
                <CardHeader className="text-center pb-2">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-center">
                    <span className="text-3xl font-bold">
                      {plan.price === "定制" ? "" : "¥"}
                      {plan.price}
                    </span>
                    {plan.price !== "定制" && plan.price !== "0" && (
                      <span className="text-muted-foreground text-sm">/月</span>
                    )}
                    {plan.price === "0" && (
                      <span className="text-muted-foreground text-sm">永久免费</span>
                    )}
                  </div>
                  <div className="space-y-2">
                    {plan.features.map((feature) => (
                      <div key={feature} className="flex items-center gap-2 text-sm">
                        <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                  <Link href={plan.id === "enterprise" ? "/about#contact" : "/login"}>
                    <Button
                      className="w-full"
                      variant={plan.popular ? "default" : "outline"}
                      size="sm"
                    >
                      {plan.cta}
                      <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">准备好开启AI赋能之旅了吗？</h2>
          <p className="text-lg text-muted-foreground mb-8">
            立即注册，免费体验智元企业AI中台的全部功能
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 max-w-md mx-auto">
            <input
              type="email"
              placeholder="输入您的工作邮箱"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="flex-1 w-full px-4 py-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <Link href="/login">
              <Button size="default" className="w-full sm:w-auto px-6">
                免费试用
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-4">无需信用卡 · 免费版永久可用 · 随时升级</p>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">关于智元AI中台</h2>
              <p className="text-muted-foreground mb-4">
                智元企业AI中台是面向企业的AI智能化管理平台，致力于让AI技术真正落地到企业业务场景中。
              </p>
              <p className="text-muted-foreground mb-6">
                我们提供从知识管理、智能体构建、工作流自动化到多平台集成的完整解决方案，
                帮助企业快速构建AI能力，降低AI应用门槛，实现业务智能化升级。
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { icon: <Lock className="h-5 w-5" />, text: "企业级安全" },
                  { icon: <Users className="h-5 w-5" />, text: "多租户架构" },
                  { icon: <Zap className="h-5 w-5" />, text: "高性能引擎" },
                  { icon: <Globe className="h-5 w-5" />, text: "多平台集成" },
                ].map((item) => (
                  <div key={item.text} className="flex items-center gap-2 text-sm">
                    <div className="text-primary">{item.icon}</div>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>
            <Card id="contact">
              <CardHeader>
                <CardTitle>联系我们</CardTitle>
                <CardDescription>获取专属解决方案与报价</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-muted-foreground mb-1">商务邮箱</div>
                    <div className="font-medium">sales@zaep.com</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">技术支持</div>
                    <div className="font-medium">support@zaep.com</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">客服热线</div>
                    <div className="font-medium">400-888-0000</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground mb-1">工作时间</div>
                    <div className="font-medium">周一至周五 9:00-18:00</div>
                  </div>
                </div>
                <Link href="/login">
                  <Button className="w-full" variant="outline">
                    <MessageSquare className="mr-2 h-4 w-4" />
                    预约演示
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Brain className="h-6 w-6 text-primary" />
                <span className="font-bold">智元AI中台</span>
              </div>
              <p className="text-sm text-muted-foreground">
                企业级AI智能化管理平台
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">产品</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><a href="#features" className="hover:text-foreground transition-colors">功能介绍</a></div>
                <div><Link href="/support/pricing" className="hover:text-foreground transition-colors">定价方案</Link></div>
                <div><Link href="/about" className="hover:text-foreground transition-colors">更新日志</Link></div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">支持</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><Link href="/support/knowledge" className="hover:text-foreground transition-colors">帮助中心</Link></div>
                <div><Link href="/support/compliance" className="hover:text-foreground transition-colors">合规说明</Link></div>
                <div><Link href="/privacy" className="hover:text-foreground transition-colors">隐私政策</Link></div>
                <div><Link href="/terms" className="hover:text-foreground transition-colors">服务条款</Link></div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">公司</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><a href="#about" className="hover:text-foreground transition-colors">关于我们</a></div>
                <div><a href="#about" className="hover:text-foreground transition-colors">联系方式</a></div>
              </div>
            </div>
          </div>
          <div className="border-t mt-8 pt-8 text-center text-sm text-muted-foreground">
            © {new Date().getFullYear()} 智元科技. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
