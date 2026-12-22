"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  BarChart3,
  Bot,
  BookOpen,
  Brain,
  Briefcase,
  Check,
  ChevronRight,
  Clock,
  Globe,
  Layers,
  MessageSquare,
  Plug,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserCheck,
  Workflow,
  Zap,
} from "lucide-react";

const PAIN_POINTS = [
  {
    icon: <Search className="h-6 w-6" />,
    title: "知识散在各处",
    description: "制度在网盘、经验在聊天记录、客户资料在表格里，需要时找不到，新人只能靠问人。",
  },
  {
    icon: <Plug className="h-6 w-6" />,
    title: "工具各干各的",
    description: "对话、文档、表格和业务系统互不相通，AI 给出的结果还要人工复制、整理、再录入。",
  },
  {
    icon: <Layers className="h-6 w-6" />,
    title: "试点难以复用",
    description: "选模型、建知识库、搭智能体各自为战，一次试点做完，经验很难复制到下一个部门。",
  },
  {
    icon: <ShieldAlert className="h-6 w-6" />,
    title: "用了多少说不清",
    description: "谁在用、调用了多少次、效果如何缺少统一视图，无法判断该继续投入还是及时调整。",
  },
];

const FEATURES = [
  {
    icon: <Bot className="h-8 w-8" />,
    title: "智能体引擎",
    description:
      "按岗位创建企业智能体，选择模型、绑定工具、设定权限；复杂任务可以拆给多个智能体协作完成。",
    points: ["多模型接入", "工具与 API 调用", "多智能体协作"],
  },
  {
    icon: <BookOpen className="h-8 w-8" />,
    title: "企业知识库",
    description:
      "上传文档、网页和图片，自动解析、OCR 与向量化；回答附带原文出处，并按组织范围控制可见性。",
    points: ["文档解析与 OCR", "语义检索", "引用溯源与权限"],
  },
  {
    icon: <Workflow className="h-8 w-8" />,
    title: "工作流自动化",
    description:
      "可视化画布编排业务流程，支持条件分支、并行、循环与定时触发，把重复动作交给系统执行。",
    points: ["拖拽式画布", "条件 / 并行 / 循环", "定时与事件触发"],
  },
  {
    icon: <Briefcase className="h-8 w-8" />,
    title: "业务场景模块",
    description:
      "内置外贸客户与订单、人事行政、营销发布等模块，开箱可用，也能按自身业务继续扩展。",
    points: ["外贸客户与背调", "企业 HR 与资产", "营销内容与发布"],
  },
  {
    icon: <Globe className="h-8 w-8" />,
    title: "平台集成与 RPA",
    description:
      "对接飞书、邮件、小红书等平台，结合浏览器自动化完成数据采集、内容发布和评论回复等重复操作。",
    points: ["飞书 / 邮件集成", "网页数据采集", "小红书自动运营"],
  },
  {
    icon: <Shield className="h-8 w-8" />,
    title: "安全与可观测",
    description:
      "通过 RBAC 权限、多租户隔离、审计日志与 AI 用量分析，让每一项能力可控、可查、可核算。",
    points: ["RBAC 与多租户", "审计日志", "用量与成本分析"],
  },
];

const SCENARIOS = [
  {
    icon: <Globe className="h-6 w-6" />,
    title: "外贸客户开发",
    description:
      "从线索发现、企业背调、邮件触达到订单跟进，客户资料与沟通记录集中在一处，缩短成交周期。",
    tags: ["线索管理", "客户背调", "邮件触达", "订单跟进"],
  },
  {
    icon: <MessageSquare className="h-6 w-6" />,
    title: "企业知识问答",
    description:
      "把制度、产品资料和项目案例沉淀为知识库，员工用自然语言提问即可拿到带出处的答案，减少重复答疑。",
    tags: ["制度问答", "新人培训", "资料检索"],
  },
  {
    icon: <Sparkles className="h-6 w-6" />,
    title: "营销内容生产与发布",
    description:
      "生成多语言文案与产品内容，审核后定时发布到各渠道，并自动处理评论与私信回复。",
    tags: ["内容生成", "多平台发布", "自动回复"],
  },
  {
    icon: <Clock className="h-6 w-6" />,
    title: "重复流程自动化",
    description:
      "定时采集网页数据、汇总报表、推送通知或触发审批，把运营和职能团队从机械操作中释放出来。",
    tags: ["数据采集", "报表汇总", "通知审批"],
  },
];

const AUDIENCES = [
  {
    icon: <Briefcase className="h-6 w-6" />,
    title: "中小企业管理者",
    description: "人手有限但想多做业务，需要一套看得见效果、算得清投入的 AI 落地方案。",
  },
  {
    icon: <Globe className="h-6 w-6" />,
    title: "外贸 / 跨境团队",
    description: "客户开发、背调、邮件与订单跟进链路长，适合用智能体和自动化减少重复劳动。",
  },
  {
    icon: <TrendingUp className="h-6 w-6" />,
    title: "运营 / 营销团队",
    description: "内容生产、多平台发布、数据采集与评论回复高度重复，需要稳定的自动化执行。",
  },
  {
    icon: <UserCheck className="h-6 w-6" />,
    title: "HR / 行政 / IT",
    description: "制度问答、招聘考勤、资产管理和内部系统集成需求明确，适合统一到同一平台。",
  },
];

const VALUES = [
  {
    icon: <TrendingUp className="h-5 w-5" />,
    title: "人效提升",
    description: "重复工作由智能体与自动化流程承担，减少人工搬运、等待和跨系统切换。",
  },
  {
    icon: <Layers className="h-5 w-5" />,
    title: "知识沉淀",
    description: "文档、提示词、流程与任务成果持续积累，成为可复用的企业知识资产。",
  },
  {
    icon: <Shield className="h-5 w-5" />,
    title: "可控可审计",
    description: "RBAC 权限、多租户隔离与审计日志，让数据边界和使用过程清晰可查。",
  },
  {
    icon: <BarChart3 className="h-5 w-5" />,
    title: "成本可核算",
    description: "用量按模型、团队和会话统计，投入产出有据可依，便于持续优化。",
  },
];

const PLANS = [
  {
    id: "free",
    name: "免费版",
    price: "0",
    description: "适合个人和小团队验证想法",
    features: ["2个智能体", "1个知识库", "每日50次对话", "基础文档上传"],
    cta: "免费开始",
    popular: false,
  },
  {
    id: "basic",
    name: "基础版",
    price: "299",
    description: "适合小型企业日常使用",
    features: ["10个智能体", "5个知识库", "每日500次对话", "OCR图片识别", "邮件支持"],
    cta: "立即订阅",
    popular: false,
  },
  {
    id: "pro",
    name: "专业版",
    price: "999",
    description: "适合中型企业多团队协作",
    features: ["50个智能体", "20个知识库", "每日5000次对话", "多租户管理", "优先技术支持"],
    cta: "立即订阅",
    popular: true,
  },
  {
    id: "enterprise",
    name: "企业版",
    price: "定制",
    description: "适合大型企业私有化与定制",
    features: ["无限智能体", "无限知识库", "私有化部署", "SLA保障", "专属客户经理"],
    cta: "联系销售",
    popular: false,
  },
];

const STATS = [
  { value: "8", label: "业务模块" },
  { value: "70+", label: "开放接口" },
  { value: "25+", label: "功能页面" },
  { value: "99.5%", label: "服务可用性" },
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
              <a href="#features" className="text-muted-foreground hover:text-foreground transition-colors">核心能力</a>
              <a href="#scenarios" className="text-muted-foreground hover:text-foreground transition-colors">使用场景</a>
              <a href="#value" className="text-muted-foreground hover:text-foreground transition-colors">项目价值</a>
              <a href="#pricing" className="text-muted-foreground hover:text-foreground transition-colors">定价</a>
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
              企业级 AI 智能体与流程自动化中台
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
              一个平台，让 AI 智能体
              <br className="hidden sm:block" />
              <span className="text-primary">接手企业的重复工作</span>
            </h1>
            <p className="text-lg sm:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
              ZAEP（智元企业 AI 中台）是一个可私有化部署的企业 AI 平台：
              把企业知识库、AI 智能体、可视化工作流和业务系统连在一起。
              员工用自然语言交代任务，智能体负责检索资料、调用工具、协同执行，
              管理者在同一处查看进度、权限与成本。
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/login">
                <Button size="lg" className="text-base px-8">
                  免费开始使用
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <a href="#features">
                <Button size="lg" variant="outline" className="text-base px-8">
                  了解核心能力
                </Button>
              </a>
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

      {/* Problem & Solution Section */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16 max-w-3xl mx-auto">
            <h2 className="text-3xl font-bold mb-4">AI 工具不缺，缺的是把它用进业务的方式</h2>
            <p className="text-lg text-muted-foreground">
              模型越来越多、工具越来越散，真正阻碍落地的，往往是知识、流程和系统之间的断点。
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {PAIN_POINTS.map((item) => (
              <Card key={item.title} className="border-0 shadow-sm">
                <CardHeader>
                  <div className="h-12 w-12 rounded-lg bg-muted text-muted-foreground flex items-center justify-center mb-3">
                    {item.icon}
                  </div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                  <CardDescription>{item.description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
          <div className="mt-12 rounded-2xl border bg-primary/5 px-6 py-8 sm:px-10">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div>
                <div className="text-sm font-medium text-primary mb-2">ZAEP 的答案</div>
                <p className="text-lg font-semibold mb-2">
                  用一个平台，把知识、智能体、流程和系统串起来
                </p>
                <p className="text-sm text-muted-foreground">
                  让 AI 从一次性的问答，变成可复用、可管理、可审计的企业生产力。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span className="rounded-full bg-background border px-3 py-1.5">企业知识</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="rounded-full bg-background border px-3 py-1.5">AI 智能体</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="rounded-full bg-background border px-3 py-1.5">工作流</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="rounded-full bg-background border px-3 py-1.5">业务系统</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 bg-muted/30 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">六项核心能力，覆盖从知识到执行的完整链路</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              先有可检索的知识，再有能干活的智能体，最后用工作流把过程自动化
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
                  <div className="space-y-1.5 pt-2">
                    {feature.points.map((point) => (
                      <div key={point} className="flex items-center gap-2 text-sm">
                        <Check className="h-3.5 w-3.5 text-green-500 flex-shrink-0" />
                        <span>{point}</span>
                      </div>
                    ))}
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases Section */}
      <section id="scenarios" className="py-24 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">可以直接落到岗位上的用法</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              不是抽象的 AI 概念，而是能对应到具体角色和业务流程的用法
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {SCENARIOS.map((scenario) => (
              <Card key={scenario.title} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="h-11 w-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      {scenario.icon}
                    </div>
                    <CardTitle className="text-lg">{scenario.title}</CardTitle>
                  </div>
                  <CardDescription>{scenario.description}</CardDescription>
                  <div className="flex flex-wrap gap-2 pt-3">
                    {scenario.tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="font-normal">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Audience Section */}
      <section className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">哪些团队适合用</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              从几个人的小团队，到需要统一管理多个 AI 试点的组织，都可以先从一个具体场景开始
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {AUDIENCES.map((audience) => (
              <Card key={audience.title} className="border-0 shadow-sm">
                <CardHeader>
                  <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3">
                    {audience.icon}
                  </div>
                  <CardTitle className="text-base">{audience.title}</CardTitle>
                  <CardDescription>{audience.description}</CardDescription>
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
            <h2 className="text-3xl font-bold mb-4">三步开始用起来</h2>
            <p className="text-lg text-muted-foreground">从一个具体场景切入，先看到效果再扩展</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { step: "01", title: "接入知识与系统", desc: "上传企业文档，或连接数据源与业务 API，先把资料变成可检索的知识底座。", icon: <BookOpen className="h-6 w-6" /> },
              { step: "02", title: "配置智能体与流程", desc: "选择模型、设定角色与权限、绑定工具，再编排需要自动化的业务流程。", icon: <Bot className="h-6 w-6" /> },
              { step: "03", title: "在业务中运行", desc: "通过对话、定时任务或事件触发执行，过程可查看，结果自动留痕。", icon: <Zap className="h-6 w-6" /> },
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

      {/* Value Section */}
      <section id="value" className="py-24 bg-muted/30 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">项目价值：让 AI 投入看得见、也算得清</h2>
              <p className="text-muted-foreground mb-4">
                ZAEP 不只是一个聊天入口，而是企业 AI 能力的统一底座。
                分散的知识、模型、工具和业务流程在这里汇合，
                团队可以持续构建、复用和治理自己的 AI 能力。
              </p>
              <p className="text-muted-foreground mb-8">
                从一个小场景开始试点，验证效果后再扩展到更多部门和流程，
                避免一次性大投入带来的不确定性。
              </p>
              <div className="grid sm:grid-cols-2 gap-6">
                {VALUES.map((item) => (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      {item.icon}
                    </div>
                    <div>
                      <div className="font-semibold mb-1">{item.title}</div>
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <Card id="contact" className="scroll-mt-20">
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

      {/* Pricing Section */}
      <section id="pricing" className="py-24 scroll-mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold mb-4">按团队规模选择</h2>
            <p className="text-lg text-muted-foreground">
              免费版可长期使用，随使用深度逐步升级
            </p>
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
                  <Link href={plan.id === "enterprise" ? "/landing#contact" : "/login"}>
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
      <section className="py-24 bg-muted/30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">从一个具体场景开始，把 AI 用进业务</h2>
          <p className="text-lg text-muted-foreground mb-8">
            注册即可体验智能体、知识库与工作流，验证有效后再逐步扩展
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
      <section id="about" className="py-24 scroll-mt-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold mb-4">关于智元科技</h2>
          <p className="text-lg text-muted-foreground mb-4">
            智元科技专注于企业级 AI 平台的研发与落地。我们打造 ZAEP 的初衷，
            是让没有庞大算法团队的企业，也能把 AI 稳定地用进日常业务。
          </p>
          <p className="text-muted-foreground mb-8">
            从知识管理、智能体构建到流程自动化，ZAEP 帮助团队从一个具体场景开始试点，
            再逐步扩展为组织级的 AI 能力。项目同时提供开源版本与商业授权，支持私有化部署。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {["开源 + 商业双授权", "支持私有化部署", "数据与权限可控", "持续迭代的企业级平台"].map((item) => (
              <Badge key={item} variant="secondary" className="font-normal">
                {item}
              </Badge>
            ))}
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
                企业级 AI 智能体与流程自动化中台
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">产品</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><a href="#features" className="hover:text-foreground transition-colors">核心能力</a></div>
                <div><a href="#scenarios" className="hover:text-foreground transition-colors">使用场景</a></div>
                <div><a href="#pricing" className="hover:text-foreground transition-colors">定价方案</a></div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">支持</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><Link href="/help" className="hover:text-foreground transition-colors">帮助中心</Link></div>
                <div><Link href="/status" className="hover:text-foreground transition-colors">服务状态</Link></div>
                <div><Link href="/privacy" className="hover:text-foreground transition-colors">隐私政策</Link></div>
                <div><Link href="/terms" className="hover:text-foreground transition-colors">服务条款</Link></div>
              </div>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm">公司</h4>
              <div className="space-y-2 text-sm text-muted-foreground">
                <div><a href="#about" className="hover:text-foreground transition-colors">关于我们</a></div>
                <div><a href="#contact" className="hover:text-foreground transition-colors">联系方式</a></div>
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
