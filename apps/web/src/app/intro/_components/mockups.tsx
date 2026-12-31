"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Play, RotateCcw } from "lucide-react";

const CHIP =
  "zi-mono inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-400";

/* ---------------- AI 引擎 ---------------- */

export function AgentMockup() {
  return (
    <div className="space-y-5 p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-2">
        <span className={CHIP}>模型 · deepseek-chat</span>
        <span className={CHIP}>温度 0.3</span>
        <span className={CHIP}>知识库 · 外贸客户</span>
        <span className="zi-mono ml-auto text-[10px] text-slate-500">会话 #a91f</span>
      </div>

      <div className="flex justify-end">
        <p className="max-w-[86%] rounded-2xl rounded-br-md bg-[#132234] px-4 py-3 text-sm leading-relaxed text-slate-100">
          把这周需要跟进的外贸客户整理出来，按紧急程度排序，再给每个人写一句跟进话术。
        </p>
      </div>

      <div className="max-w-[94%] space-y-3">
        <div className="flex flex-wrap gap-2">
          <span className="zi-mono inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 text-[10px] text-cyan-200">
            检索知识库 · 命中 12 篇
          </span>
          <span className="zi-mono inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-400/10 px-2 py-1 text-[10px] text-violet-200">
            调用 GET /api/customers
          </span>
          <span className="zi-mono inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-[10px] text-emerald-200">
            套用话术模板
          </span>
        </div>

        <div className="rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-slate-300">
          <p>本周需要跟进 8 位客户，其中 3 位超过 7 天未回复，建议优先处理。</p>
          <p className="mt-2 text-slate-400">
            ① 确认样品进度（欧洲 2 家）② 同步最新报价（中东 1 家）③ 确认船期（东南亚 5 家）
          </p>
          <span className="zi-caret" />
        </div>

        <div className="zi-mono flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
          <span>tokens 1,284</span>
          <span>首字 0.9s</span>
          <span>总耗时 1.8s</span>
          <span>工具调用 2</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 知识库 ---------------- */

const DOCS = [
  { name: "2026 欧洲客户报价单.xlsx", kind: "表格", chunks: 42 },
  { name: "样品确认流程 SOP.pdf", kind: "文档", chunks: 18 },
  { name: "东南亚船期与关税.md", kind: "笔记", chunks: 9 },
  { name: "售后问题处理手册.docx", kind: "文档", chunks: 26 },
];

const HITS = [
  { title: "样品确认流程 SOP · 第 3 节", score: 92 },
  { title: "报价审批权限说明", score: 81 },
  { title: "欧洲客户常见异议应答", score: 67 },
];

export function KnowledgeMockup() {
  return (
    <div className="grid gap-4 p-5 sm:grid-cols-[1.05fr_1fr] sm:p-7">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="zi-mono text-[10px] uppercase tracking-widest text-slate-500">知识库 · 外贸业务</span>
          <span className="zi-mono text-[10px] text-slate-500">96 篇</span>
        </div>
        {DOCS.map((d) => (
          <div
            key={d.name}
            className="zi-cell flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] text-slate-200">{d.name}</p>
              <p className="zi-mono mt-0.5 text-[10px] text-slate-500">
                {d.kind} · {d.chunks} 个片段
              </p>
            </div>
            <span className="zi-mono shrink-0 rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">
              已索引
            </span>
          </div>
        ))}
      </div>

      <div className="space-y-2">
        <div className="rounded-lg border border-cyan-400/25 bg-cyan-400/[0.07] px-3 py-2.5">
          <p className="zi-mono text-[10px] text-cyan-200/80">检索问题</p>
          <p className="mt-1 text-[13px] text-slate-200">客户样品确认要走到哪一步才算完成？</p>
        </div>
        {HITS.map((h) => (
          <div key={h.title} className="zi-cell rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[13px] text-slate-300">{h.title}</p>
              <span className="zi-mono text-[10px] text-cyan-200">{h.score}%</span>
            </div>
            <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400"
                style={{ width: `${h.score}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 工作流 ---------------- */

const FLOW_NODES = [
  { id: "t", label: "定时触发 · 09:00", x: 14, y: 50 },
  { id: "k", label: "检索知识库", x: 36, y: 22 },
  { id: "a", label: "生成跟进摘要", x: 36, y: 78 },
  { id: "h", label: "人工审批", x: 60, y: 50 },
  { id: "p", label: "写入 CRM", x: 84, y: 50 },
];

const FLOW_EDGES = [
  ["t", "k"],
  ["t", "a"],
  ["k", "h"],
  ["a", "h"],
  ["h", "p"],
] as const;

const FLOW_ORDER = ["t", "k", "a", "h", "p"];

export function WorkflowMockup() {
  const [cursor, setCursor] = useState(-1);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (cursor >= FLOW_ORDER.length) {
      setRunning(false);
      return;
    }
    const timer = setTimeout(() => setCursor((c) => c + 1), cursor < 0 ? 200 : 620);
    return () => clearTimeout(timer);
  }, [running, cursor]);

  const start = () => {
    setCursor(0);
    setRunning(true);
  };
  const reset = () => {
    setRunning(false);
    setCursor(-1);
  };

  const stateOf = (id: string) => {
    if (cursor < 0) return "idle";
    const index = FLOW_ORDER.indexOf(id);
    const active = Math.min(cursor, FLOW_ORDER.length - 1);
    if (index < active) return "done";
    if (index === active) return cursor >= FLOW_ORDER.length ? "done" : "running";
    return "idle";
  };

  const point = (id: string) => FLOW_NODES.find((n) => n.id === id) ?? FLOW_NODES[0];

  return (
    <div className="space-y-4 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={CHIP}>工作流 · 每日客户跟进</span>
          <span className={CHIP}>5 个节点</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={start}
            className="zi-focus zi-mono inline-flex items-center gap-1.5 rounded-md border border-cyan-400/40 bg-cyan-400/15 px-2.5 py-1.5 text-[11px] text-cyan-100 hover:bg-cyan-400/25"
          >
            <Play className="h-3 w-3" />
            运行
          </button>
          <button
            type="button"
            onClick={reset}
            className="zi-focus zi-mono inline-flex items-center gap-1.5 rounded-md border border-white/15 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
          >
            <RotateCcw className="h-3 w-3" />
            重置
          </button>
        </div>
      </div>

      <div className="relative h-56 w-full overflow-hidden rounded-xl border border-white/10 bg-[#070c15] sm:h-64">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {FLOW_EDGES.map(([from, to]) => {
            const a = point(from);
            const b = point(to);
            return (
              <line
                key={`${from}-${to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="rgba(148,163,184,0.28)"
                strokeWidth={0.35}
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {FLOW_NODES.map((n) => {
          const state = stateOf(n.id);
          const tone =
            state === "done"
              ? "border-emerald-400/45 bg-emerald-400/10 text-emerald-100"
              : state === "running"
                ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-50"
                : "border-white/12 bg-white/[0.04] text-slate-300";
          return (
            <div
              key={n.id}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors duration-300 ${tone}`}
              style={{ left: `${n.x}%`, top: `${n.y}%` }}
            >
              <span className="zi-mono flex items-center gap-1.5 whitespace-nowrap">
                {state === "running" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : state === "done" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                )}
                {n.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="zi-mono flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
        <span>运行 #{cursor < 0 ? "—" : String(1024 + cursor)}</span>
        <span>单步耗时约 0.6s</span>
        <span>失败自动重试 2 次</span>
      </div>
    </div>
  );
}

/* ---------------- 外贸业务 ---------------- */

const ORDERS = [
  { no: "SO-2081", customer: "Nordwind GmbH", amount: "€ 42,800", state: "待确认" },
  { no: "SO-2079", customer: "Al Faisal Trading", amount: "$ 18,600", state: "生产中" },
  { no: "SO-2076", customer: "Siam Polymer", amount: "$ 9,240", state: "已出运" },
];

export function TradeMockup() {
  return (
    <div className="space-y-4 p-5 sm:p-7">
      <div className="grid gap-3 sm:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              { k: "本月询盘", v: "128", d: "+16" },
              { k: "待确认订单", v: "12", d: "3 紧急" },
              { k: "逾期应收", v: "3", d: "-1" },
            ].map((m) => (
              <div key={m.k} className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <p className="text-[10px] text-slate-500">{m.k}</p>
                <p className="zi-mono mt-1 text-lg text-slate-100">{m.v}</p>
                <p className="zi-mono text-[10px] text-cyan-200/80">{m.d}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-lg border border-white/10">
            <div className="zi-mono grid grid-cols-[1fr_1.4fr_0.9fr_0.7fr] gap-2 border-b border-white/10 bg-white/[0.03] px-3 py-2 text-[10px] text-slate-500">
              <span>订单号</span>
              <span>客户</span>
              <span>金额</span>
              <span>状态</span>
            </div>
            {ORDERS.map((o) => (
              <div
                key={o.no}
                className="zi-cell zi-mono grid grid-cols-[1fr_1.4fr_0.9fr_0.7fr] items-center gap-2 border-b border-white/5 px-3 py-2 text-[11px] text-slate-300 last:border-b-0"
              >
                <span className="text-slate-400">{o.no}</span>
                <span className="truncate">{o.customer}</span>
                <span>{o.amount}</span>
                <span
                  className={
                    o.state === "待确认"
                      ? "text-amber-300"
                      : o.state === "生产中"
                        ? "text-cyan-300"
                        : "text-slate-400"
                  }
                >
                  {o.state}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#070c15]">
          <svg viewBox="0 0 200 200" className="h-44 w-44" aria-hidden="true">
            <defs>
              <radialGradient id="zi-globe-fill" cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="rgba(62,224,239,0.28)" />
                <stop offset="70%" stopColor="rgba(56,189,248,0.06)" />
                <stop offset="100%" stopColor="rgba(5,7,13,0)" />
              </radialGradient>
            </defs>
            <circle cx="100" cy="100" r="78" fill="url(#zi-globe-fill)" stroke="rgba(148,163,184,0.25)" />
            <g className="zi-globe" stroke="rgba(62,224,239,0.45)" fill="none">
              <ellipse cx="100" cy="100" rx="28" ry="78" />
              <ellipse cx="100" cy="100" rx="54" ry="78" />
              <ellipse cx="100" cy="100" rx="78" ry="78" />
              <line x1="100" y1="22" x2="100" y2="178" />
            </g>
            <g stroke="rgba(148,163,184,0.35)" fill="none">
              <ellipse cx="100" cy="100" rx="78" ry="24" />
              <ellipse cx="100" cy="100" rx="78" ry="52" />
              <line x1="22" y1="100" x2="178" y2="100" />
            </g>
            <circle cx="143" cy="74" r="2.5" fill="#3ee0ef" />
            <circle cx="66" cy="118" r="2.5" fill="#a78bfa" />
            <circle cx="118" cy="146" r="2" fill="#9ae66e" />
          </svg>
          <div className="zi-mono absolute bottom-2 left-2 text-[10px] text-slate-500">全球订单热力 · 示意</div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 企业管理 ---------------- */

const DEPTS = [
  { name: "外贸事业部", people: 24, tone: "text-cyan-200 border-cyan-400/30 bg-cyan-400/10" },
  { name: "AI 技术部", people: 12, tone: "text-violet-200 border-violet-400/30 bg-violet-400/10" },
  { name: "运营中心", people: 9, tone: "text-emerald-200 border-emerald-400/30 bg-emerald-400/10" },
];

export function EnterpriseMockup() {
  return (
    <div className="space-y-4 p-5 sm:p-7">
      <div className="flex justify-center">
        <div className="rounded-lg border border-white/15 bg-white/[0.05] px-4 py-2 text-center">
          <p className="text-[13px] text-slate-100">智元科技</p>
          <p className="zi-mono text-[10px] text-slate-500">45 人 · 3 个部门</p>
        </div>
      </div>

      <div className="mx-auto h-4 w-px bg-white/15" />

      <div className="grid gap-3 sm:grid-cols-3">
        {DEPTS.map((d) => (
          <div key={d.name} className={`rounded-lg border px-3 py-2.5 ${d.tone}`}>
            <p className="text-[13px]">{d.name}</p>
            <p className="zi-mono mt-0.5 text-[10px] opacity-80">{d.people} 人</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="zi-mono text-[10px] uppercase tracking-widest text-slate-500">本月考勤</span>
          <span className="zi-mono text-[10px] text-slate-500">异常 2 人次</span>
        </div>
        <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
          {Array.from({ length: 28 }).map((_, i) => {
            const level = [0.12, 0.24, 0.42, 0.68][i % 4];
            return (
              <span
                key={i}
                className="aspect-square rounded-[3px]"
                style={{ backgroundColor: `rgba(62, 224, 239, ${level})` }}
              />
            );
          })}
        </div>
        <div className="zi-mono mt-2 flex items-center gap-2 text-[10px] text-slate-500">
          <span>少</span>
          <span className="h-2 w-16 rounded-full bg-gradient-to-r from-cyan-400/15 via-cyan-400/40 to-cyan-400/80" />
          <span>多</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 营销发布 ---------------- */

const PIPELINE = [
  {
    stage: "素材草稿",
    tone: "border-white/10",
    items: [
      { title: "秋季新品开箱脚本", channel: "小红书", note: "待润色" },
      { title: "老客户回访邮件", channel: "邮件", note: "待审核" },
    ],
  },
  {
    stage: "定时发布",
    tone: "border-cyan-400/25",
    items: [
      { title: "行业白皮书解读", channel: "小红书", note: "今天 18:30" },
      { title: "报价更新通知", channel: "邮件", note: "明天 09:00" },
    ],
  },
  {
    stage: "已发布",
    tone: "border-emerald-400/20",
    items: [
      { title: "展会现场直击", channel: "小红书", note: "互动 1.2k" },
      { title: "春节放假安排", channel: "飞书", note: "已送达 45 人" },
    ],
  },
];

export function MarketingMockup() {
  return (
    <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-7">
      {PIPELINE.map((col) => (
        <div key={col.stage} className={`rounded-xl border ${col.tone} bg-white/[0.02] p-3`}>
          <div className="mb-2 flex items-center justify-between">
            <span className="zi-mono text-[10px] uppercase tracking-widest text-slate-500">{col.stage}</span>
            <span className="zi-mono text-[10px] text-slate-500">{col.items.length}</span>
          </div>
          <div className="space-y-2">
            {col.items.map((it) => (
              <div key={it.title} className="zi-cell rounded-lg border border-white/10 bg-[#0a1220] px-3 py-2.5">
                <p className="text-[12.5px] leading-snug text-slate-200">{it.title}</p>
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="zi-mono text-[10px] text-slate-500">{it.channel}</span>
                  <span className="zi-mono text-[10px] text-cyan-200/80">{it.note}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- RPA 自动化 ---------------- */

const RPA_STEPS = [
  { label: "打开供应商后台", detail: "登录态复用 · 2.1s" },
  { label: "抓取库存与价格", detail: "27 个 SKU" },
  { label: "写入内部系统", detail: "调用 /api/inventory" },
  { label: "生成对账报表", detail: "xlsx · 1 份" },
  { label: "通知飞书群", detail: "已送达" },
];

export function RpaMockup() {
  return (
    <div className="grid gap-4 p-5 sm:grid-cols-[1fr_0.9fr] sm:p-7">
      <ol className="space-y-2">
        {RPA_STEPS.map((s, i) => (
          <li
            key={s.label}
            className="zi-cell flex items-start gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2"
          >
            <span
              className={`zi-mono mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                i === 4
                  ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
                  : "border-white/15 bg-white/[0.04] text-slate-400"
              }`}
            >
              {i === 4 ? <Check className="h-3 w-3" /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] text-slate-200">{s.label}</span>
              <span className="zi-mono block text-[10px] text-slate-500">{s.detail}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="rounded-lg border border-white/10 bg-[#070c15] p-3">
        <p className="zi-mono mb-2 text-[10px] uppercase tracking-widest text-slate-500">执行日志</p>
        <pre className="zi-mono overflow-x-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-slate-400">
          {`[09:00:02] browser.launch chromium
[09:00:05] goto supplier/portal
[09:00:11] scrape inventory -> 27 sku
[09:00:18] POST /api/inventory 200
[09:00:24] build report ok
[09:00:26] feishu.notify done`}
        </pre>
      </div>
    </div>
  );
}
