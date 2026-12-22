// ZAEP 功能测试 — 路由清单（页面/路由粒度）
// 标注每个路由的「类型」与「功能域」，作为数据驱动生成器的输入。
// 覆盖全部功能域；可继续扩展至 280 个路由。

import { RouteType } from './schema';

export interface RouteEntry {
  id: string;
  route: string;
  type: RouteType;
  domain: string;
  title: string;
}

export const CATALOG: RouteEntry[] = [
  // ===== 鉴权 =====
  { id: 'login', route: '/login', type: 'auth', domain: '鉴权', title: '登录页' },
  { id: 'auth-signin', route: '/auth/signin', type: 'auth', domain: '鉴权', title: '第三方登录' },
  { id: 'onboarding', route: '/onboarding', type: 'wizard', domain: '鉴权', title: '新手引导' },

  // ===== 总览 =====
  { id: 'landing', route: '/', type: 'dashboard', domain: '总览', title: '落地页' },
  { id: 'dashboard', route: '/dashboard', type: 'dashboard', domain: '总览', title: '仪表盘' },
  { id: 'status', route: '/status', type: 'dashboard', domain: '总览', title: '系统状态' },
  { id: 'self-check', route: '/self-check', type: 'dashboard', domain: '总览', title: '自检页' },

  // ===== 智能体 =====
  { id: 'agent-agents', route: '/agent-console/agents', type: 'list', domain: '智能体', title: '智能体列表' },
  { id: 'agent-chat', route: '/agent-console/chat', type: 'chat', domain: '智能体', title: '智能体对话' },
  { id: 'agent-collab', route: '/agent-console/collaboration', type: 'list', domain: '智能体', title: '多智能体协作' },
  { id: 'agent-knowledge', route: '/agent-console/knowledge', type: 'list', domain: '知识库', title: '知识库列表' },
  { id: 'agent-tasks', route: '/agent-console/tasks', type: 'list', domain: '智能体', title: '任务列表' },
  { id: 'agent-workflows', route: '/agent-console/workflows', type: 'list', domain: '工作流', title: '工作流列表' },
  { id: 'agent-workflow-studio', route: '/agent-console/workflow-studio', type: 'form', domain: '工作流', title: '工作流编辑器' },

  // ===== 知识库 =====
  { id: 'kb-detail', route: '/agent-console/knowledge', type: 'detail', domain: '知识库', title: '知识库详情' },
  { id: 'kb-upload', route: '/agent-console/knowledge', type: 'form', domain: '知识库', title: '知识库上传' },

  // ===== AI Hub =====
  { id: 'aihub', route: '/ai-hub/usage', type: 'dashboard', domain: 'AI Hub', title: 'AI Hub 总览' },
  { id: 'aihub-models', route: '/ai-hub/models', type: 'list', domain: 'AI Hub', title: '模型管理' },
  { id: 'aihub-routing', route: '/ai-hub/routing', type: 'list', domain: 'AI Hub', title: '路由策略' },
  { id: 'aihub-usage', route: '/ai-hub/usage', type: 'dashboard', domain: 'AI Hub', title: '用量统计' },
  { id: 'aihub-cost', route: '/ai-hub/cost', type: 'dashboard', domain: 'AI Hub', title: '成本分析' },
  { id: 'aihub-datasources', route: '/ai-hub/datasources', type: 'list', domain: 'AI Hub', title: '数据源' },

  // ===== 数据 =====
  { id: 'data', route: '/data/batch', type: 'dashboard', domain: '数据', title: '数据中心' },
  { id: 'data-batch', route: '/data/batch', type: 'list', domain: '数据', title: '批量任务' },
  { id: 'data-crawler', route: '/data/crawler', type: 'list', domain: '数据', title: '爬虫任务' },
  { id: 'data-extract', route: '/data/extract', type: 'form', domain: '数据', title: '抽取配置' },

  // ===== 企业 HR =====
  { id: 'ent', route: '/enterprise/performance', type: 'dashboard', domain: '企业HR', title: '企业总览' },
  { id: 'ent-org', route: '/enterprise/organization', type: 'list', domain: '企业HR', title: '组织架构' },
  { id: 'ent-attendance', route: '/enterprise/attendance', type: 'list', domain: '企业HR', title: '考勤' },
  { id: 'ent-performance', route: '/enterprise/performance', type: 'dashboard', domain: '企业HR', title: '绩效' },
  { id: 'ent-recruitment', route: '/enterprise/recruitment', type: 'list', domain: '企业HR', title: '招聘' },
  { id: 'ent-salary', route: '/enterprise/salary', type: 'list', domain: '企业HR', title: '薪酬' },
  { id: 'ent-assets', route: '/enterprise/assets', type: 'list', domain: '企业HR', title: '资产' },

  // ===== 营销 =====
  { id: 'mkt', route: '/marketing/cross-border', type: 'dashboard', domain: '营销', title: '营销总览' },
  { id: 'mkt-analytics', route: '/marketing/analytics', type: 'dashboard', domain: '营销', title: '营销分析' },
  { id: 'mkt-cross-border', route: '/marketing/cross-border', type: 'dashboard', domain: '营销', title: '跨境营销' },
  { id: 'mkt-emails', route: '/marketing/emails', type: 'list', domain: '营销', title: '邮件营销' },
  { id: 'mkt-publish', route: '/marketing/publish', type: 'list', domain: '营销', title: '内容发布' },
  { id: 'mkt-supply-chain', route: '/marketing/supply-chain', type: 'dashboard', domain: '营销', title: '供应链营销' },

  // ===== OpenClaw =====
  { id: 'oc-controller', route: '/openclaw-controller', type: 'dashboard', domain: 'OpenClaw', title: '控制器' },
  { id: 'oc-diagnose', route: '/openclaw-diagnose', type: 'dashboard', domain: 'OpenClaw', title: '诊断' },
  { id: 'oc-integration', route: '/openclaw-integration', type: 'settings', domain: 'OpenClaw', title: '集成配置' },
  { id: 'oc-supervisor', route: '/openclaw-supervisor', type: 'dashboard', domain: 'OpenClaw', title: '监管台' },

  // ===== 运维监控 =====
  { id: 'monitoring', route: '/monitoring', type: 'dashboard', domain: '运维', title: '监控台' },
  { id: 'system-monitor', route: '/system-monitor', type: 'dashboard', domain: '运维', title: '系统监控' },

  // ===== 支持 =====
  { id: 'support', route: '/support/monitoring', type: 'dashboard', domain: '支持', title: '支持中心' },
  { id: 'support-accounts', route: '/support/accounts', type: 'list', domain: '支持', title: '账户支持' },
  { id: 'support-compliance', route: '/support/compliance', type: 'dashboard', domain: '支持', title: '合规' },
  { id: 'support-governance', route: '/support/governance', type: 'dashboard', domain: '支持', title: '治理' },
  { id: 'support-knowledge', route: '/support/knowledge', type: 'list', domain: '支持', title: '支持知识库' },
  { id: 'support-monitoring', route: '/support/monitoring', type: 'dashboard', domain: '支持', title: '支持监控' },
  { id: 'support-pricing', route: '/support/pricing', type: 'dashboard', domain: '支持', title: '定价' },
  { id: 'support-subscription', route: '/support/subscription', type: 'settings', domain: '支持', title: '订阅管理' },
  { id: 'support-workflows', route: '/support/pricing', type: 'list', domain: '支持', title: '支持工作流' },

  // ===== 外贸 =====
  { id: 'trade', route: '/trade/dashboard', type: 'dashboard', domain: '外贸', title: '外贸总览' },
  { id: 'trade-customers', route: '/trade/customers', type: 'list', domain: '外贸', title: '外贸客户' },
  { id: 'trade-orders', route: '/trade/orders', type: 'list', domain: '外贸', title: '外贸订单' },
  { id: 'trade-products', route: '/trade/products', type: 'list', domain: '外贸', title: '外贸产品' },
  { id: 'trade-suppliers', route: '/trade/suppliers', type: 'list', domain: '外贸', title: '外贸供应商' },
  { id: 'trade-companies', route: '/trade/companies', type: 'list', domain: '外贸', title: '外贸企业' },
  { id: 'trade-leads', route: '/trade/leads', type: 'list', domain: '外贸', title: '外贸线索' },
  { id: 'trade-dashboard', route: '/trade/dashboard', type: 'dashboard', domain: '外贸', title: '外贸仪表盘' },
  { id: 'trade-global-dashboard', route: '/trade/global-dashboard', type: 'dashboard', domain: '外贸', title: '全球仪表盘' },
  { id: 'trade-due-diligence', route: '/trade/due-diligence', type: 'form', domain: '外贸', title: '尽职调查' },
  { id: 'trade-supply-chain', route: '/trade/supply-chain', type: 'dashboard', domain: '外贸', title: '供应链' },
  { id: 'trade-batch-search', route: '/trade/batch-search', type: 'form', domain: '外贸', title: '批量检索' },

  // ===== API 端点（代表性）=====
  { id: 'api-auth', route: '/api/auth', type: 'api', domain: 'API', title: '鉴权 API' },
  { id: 'api-agents', route: '/api/agents', type: 'api', domain: 'API', title: '智能体 API' },
  { id: 'api-chat', route: '/api/chat', type: 'api', domain: 'API', title: '对话 API' },
  { id: 'api-knowledge', route: '/api/knowledge', type: 'api', domain: 'API', title: '知识库 API' },
  { id: 'api-knowledge-bases', route: '/api/knowledge-bases', type: 'api', domain: 'API', title: '知识库集合 API' },
  { id: 'api-workflows', route: '/api/workflows', type: 'api', domain: 'API', title: '工作流 API' },
  { id: 'api-workflow-executions', route: '/api/workflow-executions', type: 'api', domain: 'API', title: '工作流执行 API' },
  { id: 'api-tasks', route: '/api/tasks', type: 'api', domain: 'API', title: '任务 API' },
  { id: 'api-collaboration', route: '/api/collaboration', type: 'api', domain: 'API', title: '协作 API' },
  { id: 'api-trade', route: '/api/trade', type: 'api', domain: 'API', title: '外贸 API' },
  { id: 'api-trade-data', route: '/api/trade-data', type: 'api', domain: 'API', title: '外贸数据 API' },
  { id: 'api-customers', route: '/api/customers', type: 'api', domain: 'API', title: '客户 API' },
  { id: 'api-orders', route: '/api/orders', type: 'api', domain: 'API', title: '订单 API' },
  { id: 'api-products', route: '/api/products', type: 'api', domain: 'API', title: '产品 API' },
  { id: 'api-suppliers', route: '/api/suppliers', type: 'api', domain: 'API', title: '供应商 API' },
  { id: 'api-dashboard', route: '/api/dashboard', type: 'api', domain: 'API', title: '仪表盘 API' },
  { id: 'api-ai-hub', route: '/api/ai-hub', type: 'api', domain: 'API', title: 'AI Hub API' },
  { id: 'api-monitoring', route: '/api/monitoring', type: 'api', domain: 'API', title: '监控 API' },
  { id: 'api-metrics', route: '/api/metrics', type: 'api', domain: 'API', title: '指标 API' },
  { id: 'api-logs', route: '/api/logs', type: 'api', domain: 'API', title: '日志 API' },
  { id: 'api-audit-logs', route: '/api/audit-logs', type: 'api', domain: 'API', title: '审计日志 API' },
  { id: 'api-bills', route: '/api/bills', type: 'api', domain: 'API', title: '账单 API' },
  { id: 'api-invoices', route: '/api/invoices', type: 'api', domain: 'API', title: '发票 API' },
  { id: 'api-documents', route: '/api/documents', type: 'api', domain: 'API', title: '文档 API' },
  { id: 'api-conversations', route: '/api/conversations', type: 'api', domain: 'API', title: '会话 API' },
  { id: 'api-skills', route: '/api/skills', type: 'api', domain: 'API', title: '技能 API' },
  { id: 'api-rpa', route: '/api/rpa', type: 'api', domain: 'API', title: 'RPA API' },
  { id: 'api-scheduler', route: '/api/scheduler', type: 'api', domain: 'API', title: '调度 API' },
  { id: 'api-web-search', route: '/api/web-search', type: 'api', domain: 'API', title: '联网搜索 API' },
  { id: 'api-crawler', route: '/api/crawler', type: 'api', domain: 'API', title: '爬虫 API' },
  { id: 'api-marketing', route: '/api/marketing', type: 'api', domain: 'API', title: '营销 API' },
  { id: 'api-reports', route: '/api/reports', type: 'api', domain: 'API', title: '报告 API' },
  { id: 'api-health', route: '/api/health', type: 'api', domain: 'API', title: '健康检查 API' },
  { id: 'api-status', route: '/api/status', type: 'api', domain: 'API', title: '状态 API' },

  // ===== 工具/配置页 =====
  { id: 'api-configs', route: '/api-configs', type: 'settings', domain: '工具', title: 'API 配置' },
  { id: 'api-monitor', route: '/api-monitor', type: 'dashboard', domain: '工具', title: 'API 监控' },
  { id: 'api-test', route: '/api-test', type: 'form', domain: '工具', title: 'API 测试台' },
  { id: 'help', route: '/help', type: 'dashboard', domain: '工具', title: '帮助中心' },
  { id: 'privacy', route: '/privacy', type: 'dashboard', domain: '工具', title: '隐私政策' },
  { id: 'terms', route: '/terms', type: 'dashboard', domain: '工具', title: '服务条款' },
  { id: 'router-test', route: '/router-test', type: 'dashboard', domain: '工具', title: '路由测试' },
  { id: 'auto-save-test', route: '/auto-save-test', type: 'dashboard', domain: '工具', title: '自动保存测试' },
  { id: 'repair-loop-test', route: '/repair-loop-test', type: 'dashboard', domain: '工具', title: '修复循环测试' },
];

export function getEntry(id: string): RouteEntry | undefined {
  return CATALOG.find((e) => e.id === id);
}
