"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentType, KeyboardEvent } from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  Brain,
  Database,
  Globe2,
  Layers,
  Megaphone,
  Play,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Terminal,
  Users,
  Workflow,
} from "lucide-react";
import {
  AgentMockup,
  EnterpriseMockup,
  KnowledgeMockup,
  MarketingMockup,
  RpaMockup,
  TradeMockup,
  WorkflowMockup,
} from "./mockups";

type ModuleItem = {
  id: string;
  name: string;
  tagline: string;
  icon: ComponentType<{ className?: string }>;
  bullets: string[];
  Mockup: ComponentType;
};

const MODULES: ModuleItem[] = [
  {
    id: "agent",
    name: "AI 引擎",
    tagline: "多模型智能体、对话与工具调用",
    icon: Bot,
    bullets: ["按任务自动路由到不同模型", "检索知识与调用接口在同一次对话里完成", "保留每一步工具调用记录"],
    Mockup: AgentMockup,
  },
  {
    id: "knowledge",
    name: "知识库",
    tagline: "文档上传、切分索引与语义检索",
    icon: Database,
    bullets: ["表格、文档、笔记统一入库并切分", "检索命中带相关性评分", "知识片段可回溯到原始文件"],
    Mockup: KnowledgeMockup,
  },
  {
    id: "workflow",
    name: "工作流",
    tagline: "可视化编排、自动执行与人工审批",
    icon: Workflow,
    bullets: ["节点拖拽编排，支持定时与事件触发", "关键步骤插入人工审批", "失败重试与执行日志可追踪"],
    Mockup: WorkflowMockup,
  },
  {
    id: "trade",
    name: "外贸业务",
    tagline: "客户、订单、报价与全球看板",
    icon: Globe2,
    bullets: ["询盘到订单的全流程台账", "3D 地球看板查看订单分布", "应收与逾期自动提醒"],
    Mockup: TradeMockup,
  },
  {
    id: "enterprise",
    name: "企业管理",
    tagline: "组织架构、员工、考勤与招聘",
    icon: Users,
    bullets: ["部门与人员关系一处维护", "考勤异常自动汇总", "招聘流程与入职材料在线流转"],
    Mockup: EnterpriseMockup,
  },
  {
    id: "marketing",
    name: "营销发布",
    tagline: "小红书运营、邮件触达与内容排期",
    icon: Megaphone,
    bullets: ["素材草稿到定时发布统一排队", "邮件与群消息模板化触达", "发布结果与互动数据回写"],
    Mockup: MarketingMockup,
  },
  {
    id: "rpa",
    name: "RPA 自动化",
    tagline: "浏览器自动化与跨系统搬运",
    icon: TrendingIcon,
    bullets: ["复用登录态执行网页操作", "抓取结果直接写入内部接口", "每步执行留日志，便于排查"],
    Mockup: RpaMockup,
  },
];

function TrendingIcon({ className }: { className?: string }) {
  return <Activity className={className} />;
}

const CONSOLE_LINES = [
  { mark: "$", text: 'zaep agent run --task "本周外贸客户跟进"', tone: "text-slate-400" },
  { mark: "·", text: "载入知识库 · 12 篇文档", tone: "text-slate-400" },
  { mark: "·", text: "自动路由模型 · deepseek-chat", tone: "text-slate-400" },
  { mark: "·", text: "调用 GET /api/customers?status=active", tone: "text-slate-400" },
  { mark: "✓", text: "生成 8 条跟进计划 · 2 条待人工确认", tone: "text-emerald-300" },
];

const SPECS = [
  "Next.js 16.1.1",
  "React 19.2.3",
  "TypeScript 5.9",
  "Tailwind CSS 4",
  "PostgreSQL + Drizzle",
  "Three.js",
];

const API_GROUPS = [
  { title: "系统监控", icon: Activity, paths: ["/api/health", "/api/status", "/api/metrics"] },
  { title: "认证权限", icon: ShieldCheck, paths: ["/api/auth", "/api/accounts", "/api/audit-logs"] },
  { title: "AI 引擎", icon: Brain, paths: ["/api/chat", "/api/agents", "/api/ai"] },
  { title: "知识库", icon: Database, paths: ["/api/knowledge", "/api/documents", "/api/data-sources"] },
  { title: "外贸业务", icon: Globe2, paths: ["/api/customers", "/api/orders", "/api/products"] },
  { title: "企业管理", icon: Users, paths: ["/api/organizations", "/api/enterprise", "/api/bills"] },
  { title: "协作工作流", icon: Layers, paths: ["/api/conversations", "/api/collaboration", "/api/scheduler"] },
  { title: "营销发布", icon: Megaphone, paths: ["/api/marketing", "/api/publish", "/api/emails"] },
];

const ARCHITECTURE = [
  {
    title: "交付与运行",
    icon: Terminal,
    points: ["Next.js App Router + standalone 产物", "Node.js 20 运行时，单进程启动", "构建脚本与启动脚本随仓库版本管理"],
  },
  {
    title: "数据与权限",
    icon: Database,
    points: ["PostgreSQL + Drizzle ORM", "JWT 会话与 RBAC 权限", "操作审计日志留痕"],
  },
  {
    title: "智能与自动化",
    icon: Sparkles,
    points: ["多模型路由，按任务选择模型", "知识检索增强回答", "工作流与 RPA 串联业务系统"],
  },
];

export default function IntroExperience() {
  const [activeId, setActiveId] = useState(MODULES[0].id);
  const [visibleLines, setVisibleLines] = useState(0);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const active = MODULES.find((m) => m.id === activeId) ?? MODULES[0];

  const replay = useCallback(() => {
    setVisibleLines(0);
  }, []);

  useEffect(() => {
    if (visibleLines >= CONSOLE_LINES.length) return;
    const timer = setTimeout(() => setVisibleLines((n) => n + 1), visibleLines === 0 ? 420 : 760);
    return () => clearTimeout(timer);
  }, [visibleLines]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const last = MODULES.length - 1;
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = last;
    const target = MODULES[next];
    setActiveId(target.id);
    tabRefs.current[target.id]?.focus();
  };

  return (
    <div className="zi-root min-h-screen">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#05070d]/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/intro" className="zi-focus flex items-center gap-2.5 rounded-md">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-400/10">
              <span className="h-2 w-2 rounded-sm bg-cyan-300" />
              <span className="absolute inset-0 rounded-lg border border-cyan-300/20" />
            </span>
            <span className="text-sm font-semibold tracking-wide text-slate-100">
              ZAEP<span className="ml-2 font-normal text-slate-500">智元企业 AI 中台</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] md:flex" aria-label="页面导航">
            <a className="zi-link" href="#demo">
              模块演示
            </a>
            <a className="zi-link" href="#stack">
              架构
            </a>
            <a className="zi-link" href="#api">
              接口
            </a>
            <a className="zi-link" href="#license">
              授权
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/landing" className="zi-focus zi-mono hidden rounded-md px-2 py-1.5 text-[12px] text-slate-400 hover:text-slate-100 sm:block">
              营销页
            </Link>
            <Link href="/login" className="zi-btn zi-btn-ghost zi-focus text-[13px]">
              进入控制台
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 sm:pt-24">
          <div className="zi-rise">
            <span className="zi-eyebrow zi-mono">
              <span className="zi-pulse-dot h-1.5 w-1.5 rounded-full bg-cyan-300 text-cyan-300" />
              v5.0.0 · 企业级 AI 智能化管理平台
            </span>
          </div>

          <div className="mt-7 grid gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
            <div>
              <h1 className="zi-rise zi-rise-2 text-balance text-4xl leading-[1.15] font-semibold tracking-tight text-slate-50 sm:text-5xl lg:text-[3.4rem]">
                把企业知识、智能体与流程
                <span className="mt-2 block bg-gradient-to-r from-cyan-200 via-sky-300 to-violet-300 bg-clip-text text-transparent">
                  装进同一个中台
                </span>
              </h1>
              <p className="zi-rise zi-rise-3 mt-6 max-w-xl text-[15px] leading-relaxed text-slate-400">
                智元企业 AI 中台（ZAEP）把知识库、AI 智能体、可视化工作流和业务系统连在一起。员工用自然语言交代任务，
                智能体负责检索资料、调用接口、协同执行；管理者在同一处查看进度、权限与成本。
              </p>

              <div className="zi-rise zi-rise-3 mt-9 flex flex-wrap items-center gap-3">
                <a href="#demo" className="zi-btn zi-btn-primary zi-focus">
                  看模块演示
                  <Play className="h-3.5 w-3.5" />
                </a>
                <Link href="/login" className="zi-btn zi-btn-ghost zi-focus">
                  进入控制台
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <dl className="mt-12 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
                {[
                  { v: "7", k: "核心模块" },
                  { v: "70+", k: "REST 路由" },
                  { v: "16", k: "Next.js 版本" },
                ].map((s) => (
                  <div key={s.k}>
                    <dt className="zi-mono text-2xl text-slate-100">{s.v}</dt>
                    <dd className="mt-1 text-[12px] text-slate-500">{s.k}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* 运行示意终端 */}
            <div className="zi-panel zi-rise zi-rise-3 overflow-hidden rounded-xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/70" />
                </div>
                <span className="zi-mono text-[10px] text-slate-500">agent · 运行示意</span>
                <button
                  type="button"
                  onClick={replay}
                  className="zi-focus zi-mono inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-slate-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  重放
                </button>
              </div>
              <div className="min-h-[220px] space-y-2 p-4">
                {CONSOLE_LINES.slice(0, visibleLines).map((line) => (
                  <p key={line.text} className={`zi-mono zi-fade text-[11.5px] leading-relaxed ${line.tone}`}>
                    <span className="mr-2 inline-block w-2 text-slate-600">{line.mark}</span>
                    {line.text}
                  </p>
                ))}
                {visibleLines < CONSOLE_LINES.length && <span className="zi-caret" />}
              </div>
              <div className="zi-mono border-t border-white/10 px-4 py-2 text-[10px] text-slate-600">
                界面示意，非真实运行结果
              </div>
            </div>
          </div>

          <div className="zi-rise zi-rise-3 mt-14 overflow-hidden rounded-lg border border-white/10 bg-white/[0.02]">
            <div className="zi-mono flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-[11px] text-slate-500">
              {SPECS.map((s) => (
                <span key={s} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-cyan-300/70" />
                  {s}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 交互演示 */}
        <section id="demo" className="scroll-mt-20 border-t border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="zi-mono text-[11px] uppercase tracking-[0.2em] text-cyan-300/80">Interactive preview</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100 sm:text-3xl">七个模块，点开就是一个界面</h2>
              <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
                左侧切换模块，右侧是对应界面形态。演示里的数据仅用于说明布局与交互，不代表真实业务数据。
              </p>
            </div>

            <div className="mt-9 grid gap-4 lg:grid-cols-[280px_1fr]">
              <div role="tablist" aria-label="模块演示" aria-orientation="vertical" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
                {MODULES.map((m, i) => {
                  const isActive = m.id === activeId;
                  return (
                    <button
                      key={m.id}
                      ref={(el) => {
                        tabRefs.current[m.id] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`zi-tab-${m.id}`}
                      aria-selected={isActive}
                      aria-controls={`zi-panel-${m.id}`}
                      tabIndex={isActive ? 0 : -1}
                      data-active={isActive}
                      onClick={() => setActiveId(m.id)}
                      onKeyDown={(e) => onTabKeyDown(e, i)}
                      className="zi-tab zi-focus shrink-0 rounded-lg border border-white/10 bg-white/[0.02] px-3.5 py-3 text-left lg:w-full"
                    >
                      <span className="flex items-center gap-2.5">
                        <m.icon className={`h-4 w-4 ${isActive ? "text-cyan-300" : "text-slate-500"}`} />
                        <span className={`text-[13.5px] ${isActive ? "text-slate-50" : "text-slate-300"}`}>{m.name}</span>
                      </span>
                      <span className="mt-1.5 block pl-6.5 text-[11.5px] leading-relaxed text-slate-500 lg:block">
                        {m.tagline}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="zi-panel overflow-hidden rounded-xl">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                    <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  </div>
                  <span className="zi-mono text-[10px] text-slate-500">zaep · {active.name}</span>
                  <span className="zi-mono text-[10px] text-slate-600">界面示意</span>
                </div>

                <div
                  key={active.id}
                  id={`zi-panel-${active.id}`}
                  role="tabpanel"
                  aria-labelledby={`zi-tab-${active.id}`}
                  className="zi-fade"
                >
                  <active.Mockup />
                </div>

                <ul className="grid gap-2 border-t border-white/10 px-5 py-4 sm:grid-cols-3 sm:px-7">
                  {active.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-400">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-300/70" />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 架构 */}
        <section id="stack" className="scroll-mt-20 border-t border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-xl">
                <p className="zi-mono text-[11px] uppercase tracking-[0.2em] text-violet-300/80">Architecture</p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-100 sm:text-3xl">一套代码，覆盖交付、数据与智能</h2>
              </div>
              <span className="zi-mono text-[11px] text-slate-500">单仓单应用 · 一条构建链路</span>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {ARCHITECTURE.map((a) => (
                <div key={a.title} className="zi-panel rounded-xl p-5">
                  <a.icon className="h-5 w-5 text-cyan-300" />
                  <h3 className="mt-4 text-[15px] font-medium text-slate-100">{a.title}</h3>
                  <ul className="mt-3 space-y-2">
                    {a.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-400">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-500" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-4 overflow-hidden rounded-xl border border-white/10">
              <div className="zi-mono grid grid-cols-2 divide-x divide-white/10 text-[11.5px] sm:grid-cols-4">
                {[
                  ["框架", "Next.js 16 · React 19"],
                  ["语言/样式", "TypeScript 5.9 · Tailwind 4"],
                  ["数据层", "Drizzle ORM · PostgreSQL"],
                  ["认证与监控", "jose · Sentry 10"],
                ].map(([k, v]) => (
                  <div key={k} className="px-4 py-3">
                    <p className="text-slate-600">{k}</p>
                    <p className="mt-1 text-slate-300">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 接口 */}
        <section id="api" className="scroll-mt-20 border-t border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="zi-mono text-[11px] uppercase tracking-[0.2em] text-cyan-300/80">API surface</p>
              <h2 className="mt-3 text-2xl font-semibold text-slate-100 sm:text-3xl">70+ 个路由，按模块分组</h2>
              <p className="mt-3 text-[14px] leading-relaxed text-slate-400">
                页面与接口同仓同源，权限、审计与限流在同一层生效，方便把能力接到已有系统里。
              </p>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {API_GROUPS.map((g) => (
                <div key={g.title} className="zi-panel zi-cell rounded-lg p-4">
                  <div className="flex items-center gap-2">
                    <g.icon className="h-4 w-4 text-slate-400" />
                    <h3 className="text-[13px] text-slate-200">{g.title}</h3>
                  </div>
                  <ul className="zi-mono mt-2.5 space-y-1 text-[10.5px] text-slate-500">
                    {g.paths.map((p) => (
                      <li key={p} className="truncate">
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 授权 */}
        <section id="license" className="scroll-mt-20 border-t border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="zi-panel rounded-xl p-6">
                <span className="zi-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">Open source</span>
                <h3 className="mt-3 text-lg font-medium text-slate-100">AGPL-3.0</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
                  适合个人学习、研究与内部非商业使用。基于本项目修改或衍生时，衍生作品需同样以 AGPL-3.0 开源。
                </p>
              </div>
              <div className="zi-panel rounded-xl border-cyan-400/25 p-6">
                <span className="zi-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300/80">Commercial</span>
                <h3 className="mt-3 text-lg font-medium text-slate-100">商业授权</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
                  适合商业产品、闭源交付与 SaaS 服务：可闭源修改与集成，无需按 AGPL 开放你的改动。
                </p>
              </div>
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-white/10 bg-gradient-to-r from-cyan-400/[0.07] via-transparent to-violet-400/[0.07] px-6 py-7 sm:flex-row sm:items-center">
              <div>
                <p className="text-[15px] text-slate-100">想直接看看界面和交互？</p>
                <p className="mt-1 text-[13px] text-slate-400">进入控制台体验登录后的完整模块，或回到营销页了解定价。</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link href="/login" className="zi-btn zi-btn-primary zi-focus">
                  进入控制台
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link href="/landing" className="zi-btn zi-btn-ghost zi-focus">
                  查看营销页
                  <ScrollText className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 text-[12px] text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© 2026 智元科技 · ZAEP v5.0.0</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link className="zi-link" href="/landing">
              营销页
            </Link>
            <Link className="zi-link" href="/privacy">
              隐私政策
            </Link>
            <Link className="zi-link" href="/terms">
              服务条款
            </Link>
            <Link className="zi-link" href="/login">
              控制台
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
