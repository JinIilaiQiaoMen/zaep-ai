/**
 * ZAEP 全岗位员工工作流端到端测试
 *
 * 目的：模拟公司各岗位员工真实使用 ZAEP 的完整工作流，逐岗位执行端到端验证。
 * 方式：以真实 HTTP 请求打到运行中的服务（默认 http://127.0.0.1:5002），
 *       每个岗位按「日常动线」编排若干步骤，记录状态码、耗时、返回摘要。
 *
 * 用法：
 *   node scripts/position-workflow-test.mjs [--base=http://127.0.0.1:5002] [--out=<json路径>]
 *
 * 依赖：Node 18+（内置 fetch）。零外部依赖。
 */

const BASE = (process.argv.find(a => a.startsWith('--base=')) || '--base=http://127.0.0.1:5002').split('=')[1];
const OUT = (process.argv.find(a => a.startsWith('--out=')) || '--out=').split('=')[1] || null;
const EMAIL = process.env.ZAEP_EMAIL || 'smoke-test@zaep.local';
const PASSWORD = process.env.ZAEP_PASSWORD || 'Smoke0PshPW_rp7rz!2026';

let TOKEN = '';

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 统一请求：返回 {status, latencyMs, body, ok, snippet} */
async function call(method, path, body, { timeoutMs = 120000, sse = false } = {}) {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const latencyMs = Date.now() - started;
    const text = await res.text();

    let parsed = null;
    let snippet = text.slice(0, 240);

    if (sse) {
      // 解析 SSE：抽取 content 片段拼成完整回复
      let content = '';
      let sawError = null;
      for (const line of text.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          if (j.type === 'error') sawError = j.content || 'error';
          if (typeof j.content === 'string') content += j.content;
        } catch { /* 忽略非 JSON 行 */ }
      }
      if (sawError) {
        parsed = { __sseError: sawError };
        snippet = sawError.slice(0, 240);
      } else {
        parsed = { __sseContent: content };
        snippet = content.slice(0, 240) || '(空回复)';
      }
    } else {
      try { parsed = JSON.parse(text); } catch { /* 非 JSON 响应 */ }
      if (parsed && typeof parsed === 'object') {
        // 优先给出业务语义摘要
        if (parsed.success === false) snippet = `业务失败: ${parsed.error || parsed.code || ''}`.slice(0, 240);
        else if (parsed.__sseError) snippet = parsed.__sseError;
      }
    }

    return { status: res.status, latencyMs, ok: res.status < 400, snippet, raw: text };
  } catch (err) {
    return {
      status: 0,
      latencyMs: Date.now() - started,
      ok: false,
      snippet: `请求异常: ${err.name === 'AbortError' ? `超时(${timeoutMs}ms)` : err.message}`,
      raw: '',
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 登录拿 token */
async function login() {
  const r = await fetch(BASE + '/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', email: EMAIL, password: PASSWORD }),
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.success || !j.data?.accessToken) {
    throw new Error(`登录失败: ${JSON.stringify(j).slice(0, 300)}`);
  }
  TOKEN = j.data.accessToken;
  return j.data.user;
}

/** 岗位工作流定义 */
function positions() {
  return [
    {
      id: 'P01',
      name: 'CEO / 首席执行官',
      dept: '管理层',
      agentId: '1783135106069',
      scene: '看经营大盘 → 向 CEO 智能体问战略 → 看组织架构 → 看任务全景 → 看 AI 成本',
      steps: [
        { name: '查看经营看板', method: 'GET', path: '/api/dashboard/stats' },
        { name: '向 CEO 智能体做战略咨询', method: 'POST', path: '/api/chat', body: { agentId: '1783135106069', message: '一句话说明本季度公司最重要的三件事' }, sse: true },
        { name: '查看组织架构', method: 'GET', path: '/api/enterprise/organization' },
        { name: '查看任务全景', method: 'GET', path: '/api/tasks' },
        { name: '查看 AI 调用成本', method: 'GET', path: '/api/ai-hub/cost' },
      ],
    },
    {
      id: 'P02',
      name: 'CTO / 技术研发总监',
      dept: '技术研发部',
      agentId: '1785777920312',
      scene: '看团队智能体 → 向开发总监智能体问技术方案 → 看工作流编排 → 看监控指标 → 看技能库',
      steps: [
        { name: '查看研发团队智能体', method: 'GET', path: '/api/agents?limit=100' },
        { name: '向技术开发总监问方案', method: 'POST', path: '/api/chat', body: { agentId: '1785777920312', message: '一句话说明如何设计企业级 Agent 的可观测性' }, sse: true },
        { name: '查看工作流编排', method: 'GET', path: '/api/workflows' },
        { name: '查看监控指标', method: 'GET', path: '/api/monitoring/metrics' },
        { name: '查看技能库', method: 'GET', path: '/api/skills' },
      ],
    },
    {
      id: 'P03',
      name: 'HR / 人力资源总监',
      dept: '人事部',
      scene: '看部门 → 看花名册 → 看招聘岗位 → 看招聘流程 → 看考勤 → 看请假',
      steps: [
        { name: '查看部门列表', method: 'GET', path: '/api/enterprise/departments' },
        { name: '查看员工花名册', method: 'GET', path: '/api/enterprise/employees' },
        { name: '查看招聘岗位', method: 'GET', path: '/api/enterprise/jobs' },
        { name: '查看招聘流程', method: 'GET', path: '/api/enterprise/recruitment' },
        { name: '查看考勤记录', method: 'GET', path: '/api/enterprise/attendance' },
        { name: '查看请假申请', method: 'GET', path: '/api/enterprise/leaves' },
      ],
    },
    {
      id: 'P04',
      name: 'CFO / 财务总监',
      dept: '财务部',
      scene: '看账单 → 看发票 → 看报表 → 看月度营收 → 看 AI 成本与用量',
      steps: [
        { name: '查看账单', method: 'GET', path: '/api/bills' },
        { name: '查看发票', method: 'GET', path: '/api/invoices' },
        { name: '查看财务报表', method: 'GET', path: '/api/reports' },
        { name: '查看月度营收', method: 'GET', path: '/api/trade-data/monthly-revenue' },
        { name: '查看 AI 成本', method: 'GET', path: '/api/ai-hub/cost' },
        { name: '查看 AI 用量', method: 'GET', path: '/api/ai-hub/usage' },
      ],
    },
    {
      id: 'P05',
      name: '销售总监',
      dept: '销售部',
      scene: '看客户 → 看客户统计 → 看订单 → 看订单统计 → 看外贸大盘 → 新建订单',
      steps: [
        { name: '查看客户列表', method: 'GET', path: '/api/customers' },
        { name: '查看客户统计', method: 'GET', path: '/api/customers/stats' },
        { name: '查看订单列表', method: 'GET', path: '/api/orders' },
        { name: '查看订单统计', method: 'GET', path: '/api/orders/stats' },
        { name: '查看外贸经营大盘', method: 'GET', path: '/api/trade/dashboard-data' },
        { name: '新建一笔订单', method: 'POST', path: '/api/trade/orders', body: { orderNumber: `E2E-${Date.now()}`, customerName: 'E2E测试客户', items: [{ name: '测试商品', quantity: 1, price: 199.5 }], totalAmount: 199.5, status: 'pending', paymentStatus: 'unpaid' } },
      ],
    },
    {
      id: 'P06',
      name: '市场营销经理',
      dept: '市场部',
      scene: '看营销分析 → 看供应链 → 看跨境 → 看内容队列 → 看发布配置',
      steps: [
        { name: '查看营销分析', method: 'GET', path: '/api/marketing/analytics' },
        { name: '查看供应链数据', method: 'GET', path: '/api/marketing/supply-chain' },
        { name: '查看跨境数据', method: 'GET', path: '/api/marketing/cross-border' },
        { name: '查看内容发布队列', method: 'GET', path: '/api/publish/content' },
        { name: '查看发布配置', method: 'GET', path: '/api/publish/config' },
      ],
    },
    {
      id: 'P07',
      name: '平台运营经理',
      dept: '运维保障部',
      agentId: '1785777920348',
      scene: '看监控指标 → 看告警 → 创建自动化工作流 → 看遥测 → 看日志 → 问运营智能体',
      steps: [
        { name: '查看监控指标', method: 'GET', path: '/api/monitoring/metrics' },
        { name: '查看告警', method: 'GET', path: '/api/monitoring/alerts' },
        { name: '创建自动化工作流', method: 'POST', path: '/api/workflows', body: { name: `E2E运营流程-${Date.now()}`, description: '岗位工作流测试自动创建', status: 'active', nodes: [{ id: 'trigger', type: 'webhook', name: '触发器', position: { x: 0, y: 0 } }, { id: 'start', type: 'start', name: '开始', position: { x: 200, y: 0 } }, { id: 'end', type: 'end', name: '结束', position: { x: 400, y: 0 } }], edges: [{ id: 'e1', source: 'trigger', target: 'start' }, { id: 'e2', source: 'start', target: 'end' }] } },
        { name: '查看遥测数据', method: 'GET', path: '/api/telemetry' },
        { name: '查看系统日志', method: 'GET', path: '/api/logs' },
        { name: '向平台运营智能体提问', method: 'POST', path: '/api/chat', body: { agentId: '1785777920348', message: '一句话说明平台运营的日常重点' }, sse: true },
      ],
    },
    {
      id: 'P08',
      name: '数据分析师',
      dept: '数据工程部',
      scene: '看贸易统计 → 看洞察 → 看销售趋势 → 看数据源 → 看抽取统计',
      steps: [
        { name: '查看贸易统计', method: 'GET', path: '/api/trade-data/stats' },
        { name: '查看业务洞察', method: 'GET', path: '/api/trade-data/insights' },
        { name: '查看销售数据', method: 'GET', path: '/api/trade-data/sales' },
        { name: '查看数据源', method: 'GET', path: '/api/data-sources' },
        { name: '查看抽取统计', method: 'GET', path: '/api/extract/stats' },
      ],
    },
    {
      id: 'P09',
      name: '安全合规负责人',
      dept: '安全合规部',
      agentId: '1785777920317',
      scene: '看审计日志 → 看系统日志 → 问安全智能体 → 看告警 → 看 API 执行日志',
      steps: [
        { name: '查看审计日志', method: 'GET', path: '/api/audit-logs' },
        { name: '查看系统日志', method: 'GET', path: '/api/logs' },
        { name: '向安全合规智能体提问', method: 'POST', path: '/api/chat', body: { agentId: '1785777920317', message: '一句话说明企业 AI 中台最关键的合规风险' }, sse: true },
        { name: '查看监控告警', method: 'GET', path: '/api/monitoring/alerts' },
        { name: '查看 API 执行日志', method: 'GET', path: '/api/api-execution-logs' },
      ],
    },
    {
      id: 'P10',
      name: '一线工程师（普通员工）',
      dept: '技术研发部',
      agentId: '1785777920320',
      scene: '看我的任务 → 向大模型开发智能体求助 → 查知识库 → 看我的考勤 → 看我的请假 → 看通知',
      steps: [
        { name: '查看我的任务', method: 'GET', path: '/api/tasks' },
        { name: '向大模型应用开发智能体求助', method: 'POST', path: '/api/chat', body: { agentId: '1785777920320', message: '一句话说明 RAG 检索召回率低的排查思路' }, sse: true },
        { name: '查询知识库', method: 'GET', path: '/api/knowledge/bases' },
        { name: '查看我的考勤', method: 'GET', path: '/api/enterprise/attendance' },
        { name: '查看我的请假', method: 'GET', path: '/api/enterprise/leaves' },
        { name: '查看我的通知', method: 'GET', path: '/api/notifications' },
      ],
    },
    {
      id: 'P11',
      name: '客服专员',
      dept: '客服部',
      scene: '看工单 → 看会话 → 看会话盒子 → 看社媒评论',
      steps: [
        { name: '查看客服工单', method: 'GET', path: '/api/support/tickets' },
        { name: '查看历史会话', method: 'GET', path: '/api/conversations' },
        { name: '查看会话盒子', method: 'GET', path: '/api/conversation-boxes' },
        { name: '查看社媒评论', method: 'GET', path: '/api/xiaohongshu/comments' },
      ],
    },
  ];
}

async function main() {
  const startedAt = new Date();
  console.log('='.repeat(78));
  console.log('ZAEP 全岗位员工工作流端到端测试');
  console.log(`服务地址: ${BASE}   开始时间: ${startedAt.toLocaleString('zh-CN')}`);
  console.log('='.repeat(78));

  const user = await login();
  console.log(`登录成功: ${user?.email || EMAIL} (role=${user?.role || '-'})\n`);

  const results = [];
  for (const pos of positions()) {
    console.log(`\n【${pos.id}】${pos.name}  ·  ${pos.dept}`);
    console.log(`  动线: ${pos.scene}`);
    const steps = [];
    for (const s of pos.steps) {
      const r = await call(s.method, s.path, s.body, { sse: !!s.sse });
      // 业务层判定：HTTP < 400 且返回体不是 success:false
      let bizOk = r.ok;
      try {
        const j = JSON.parse(r.raw);
        if (j && j.success === false) bizOk = false;
      } catch { /* 非 JSON（如 SSE）以 HTTP 状态为准 */ }
      if (s.sse && r.snippet.includes('错误') && r.snippet.includes('LLM')) bizOk = false;

      steps.push({
        name: s.name,
        method: s.method,
        path: s.path,
        status: r.status,
        latencyMs: r.latencyMs,
        ok: bizOk,
        snippet: r.snippet,
      });
      const mark = bizOk ? 'PASS' : 'FAIL';
      console.log(`   [${mark}] ${String(r.status).padEnd(3)} ${String(r.latencyMs).padStart(6)}ms  ${s.name}`);
      if (!bizOk) console.log(`         ↳ ${r.snippet}`);
      await sleep(120); // 轻微节流，避免限流
    }
    const passed = steps.filter(s => s.ok).length;
    results.push({ ...pos, steps, passed, total: steps.length, allPass: passed === steps.length });
  }

  const totalSteps = results.reduce((a, r) => a + r.total, 0);
  const passedSteps = results.reduce((a, r) => a + r.passed, 0);
  const passPositions = results.filter(r => r.allPass).length;
  const endedAt = new Date();

  console.log('\n' + '='.repeat(78));
  console.log('汇总');
  console.log('='.repeat(78));
  for (const r of results) {
    console.log(`${r.allPass ? 'PASS' : 'FAIL'}  ${r.id} ${r.name.padEnd(16)} ${r.passed}/${r.total}`);
  }
  console.log('-'.repeat(78));
  console.log(`岗位: ${passPositions}/${results.length} 全通过    步骤: ${passedSteps}/${totalSteps} 通过`);
  console.log(`耗时: ${((endedAt - startedAt) / 1000).toFixed(1)}s`);
  console.log('='.repeat(78));

  const report = {
    meta: {
      base: BASE,
      account: EMAIL,
      startedAt: startedAt.toISOString(),
      endedAt: endedAt.toISOString(),
      durationMs: endedAt - startedAt,
      nodeVersion: process.version,
    },
    summary: {
      positions: results.length,
      positionsPassed: passPositions,
      steps: totalSteps,
      stepsPassed: passedSteps,
    },
    positions: results,
  };

  if (OUT) {
    const fs = await import('fs');
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2), 'utf-8');
    console.log(`\nJSON 报告已写入: ${OUT}`);
  }
  return report;
}

main().then(r => {
  process.exit(r.summary.stepsPassed === r.summary.steps ? 0 : 1);
}).catch(e => {
  console.error('执行失败:', e.message);
  process.exit(2);
});
