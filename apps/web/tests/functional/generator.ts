// ZAEP 功能测试 — 路由类型驱动案例生成器
// 每个路由按 10 个分类产出 1 条结构化功能测试案例。

import { CATALOG, RouteEntry } from './catalog';
import {
  CaseCategory, CASE_CATEGORIES, CATEGORY_LABEL,
  Priority, TestCase, TestType,
} from './schema';

function testTypeOf(e: RouteEntry): TestType {
  return e.type === 'api' ? 'integration' : e.type === 'auth' || e.type === 'settings' ? 'e2e' : 'e2e';
}

function priorityOf(i: number): Priority {
  if (i === 0) return 'P0';
  if (i < 4) return 'P1';
  return 'P2';
}

// 各分类的预设步骤/预期（结合路由类型细化）
function buildCase(e: RouteEntry, cat: CaseCategory, i: number): TestCase {
  const t = e.title;
  const base = `进入 ${e.route}（${t}）`;
  const steps: string[] = [];
  const expected: string[] = [];
  const pre: string[] = [base, '已登录且具有对应权限（若需）'];

  switch (cat) {
    case 'normal':
      steps.push(`1. 打开 ${e.route}`);
      steps.push(`2. 执行 ${t} 的主流程操作（如查看/创建/提交）`);
      steps.push('3. 观察结果反馈');
      expected.push('页面/接口正常渲染并返回预期业务结果');
      expected.push('无未捕获异常，关键 UI 元素可见');
      break;
    case 'boundary':
      steps.push(`1. 在 ${t} 输入边界值（空字符串/超长文本/0/负数/最大页码）`);
      steps.push('2. 触发表单提交或查询');
      expected.push('系统按边界规则处理，不崩溃');
      expected.push('边界值给出合理提示或截断/兜底');
      break;
    case 'error':
      steps.push(`1. 在 ${t} 触发错误（断网/服务端 500/非法参数）`);
      steps.push('2. 观察错误态');
      expected.push('展示友好错误提示，不白屏');
      expected.push('提供重试/返回入口');
      break;
    case 'auth':
      steps.push(`1. 以未登录/低权限身份访问 ${e.route}`);
      steps.push('2. 尝试执行受限操作');
      expected.push('未登录跳转登录页；低权限给出无权限提示');
      expected.push('受保护 API 返回 401/403');
      break;
    case 'empty':
      steps.push(`1. 使 ${t} 关联数据为空（无记录/无会话）`);
      steps.push('2. 打开页面');
      expected.push('展示空状态插画/文案，无报错');
      expected.push('提供「新建/导入」引导入口');
      break;
    case 'loading':
      steps.push(`1. 打开 ${t} 并模拟慢网络`);
      steps.push('2. 观察加载过程');
      expected.push('展示加载态（骨架屏/spinner）');
      expected.push('加载完成或超时后给出明确状态');
      break;
    case 'validation':
      steps.push(`1. 在 ${t} 提交非法输入（错误邮箱/格式/必填缺失）`);
      steps.push('2. 触发表单提交');
      expected.push('前端校验拦截，字段级错误提示');
      expected.push('不发起非法请求或后端二次校验返回 422');
      break;
    case 'concurrency':
      steps.push(`1. 在 ${t} 快速重复提交（双击/并行请求）`);
      steps.push('2. 观察去重/锁机制');
      expected.push('仅生效一次，或出现「处理中」禁用态');
      expected.push('不产生重复数据');
      break;
    case 'filter':
      steps.push(`1. 在 ${t} 使用搜索/筛选/排序/分页`);
      steps.push('2. 切换多条件组合');
      expected.push('列表按条件正确过滤并保留分页状态');
      expected.push('结果数量与筛选条件一致');
      break;
    case 'regression':
      steps.push(`1. 在 ${t} 执行操作后跳转关联模块（如创建后到列表/详情）`);
      steps.push('2. 验证跨功能数据一致性');
      expected.push('关联模块即时反映变更');
      expected.push('无状态错乱或缓存脏读');
      break;
    case 'accessibility':
      steps.push(`1. 在 ${t} 仅用键盘 Tab/Enter 完成主操作`);
      steps.push('2. 检查焦点顺序与 ARIA 标签');
      expected.push('所有交互元素可聚焦且顺序合理');
      expected.push('关键图标按钮具备无障碍文本');
      break;
    case 'responsive':
      steps.push(`1. 在 ${t} 切换桌面/平板/手机视口宽度`);
      steps.push('2. 检查布局是否错位或溢出');
      expected.push('各断点下无横向滚动与遮挡');
      expected.push('核心操作在移动端仍可触达');
      break;
    case 'performance':
      steps.push(`1. 在 ${t} 载入大量数据（>500 条/大响应体）`);
      steps.push('2. 观察首屏与交互响应');
      expected.push('首屏渲染与列表滚动保持流畅');
      expected.push('必要时分页/虚拟滚动，无明显卡死');
      break;
    case 'i18n':
      steps.push(`1. 在 ${t} 切换界面语言（中/英）`);
      steps.push('2. 检查文案与格式化（日期/数字/货币）');
      expected.push('界面文案随语言切换且无残留原文');
      expected.push('金额/日期按区域格式正确展示');
      break;
    case 'state':
      steps.push(`1. 在 ${t} 修改筛选/表单/展开等局部状态`);
      steps.push('2. 刷新页面或重新进入');
      expected.push('关键状态被持久化或恢复默认且一致');
      expected.push('无闪烁或旧状态回弹');
      break;
  }

  return {
    id: `FUNC-${e.id}-${String(i + 1).padStart(2, '0')}`,
    route: e.route,
    title: `${t} - ${CATEGORY_LABEL[cat]}`,
    category: cat,
    priority: priorityOf(i),
    type: testTypeOf(e),
    preconditions: pre,
    steps,
    expected,
    automated: false,
  };
}

export function generateCases(e: RouteEntry): TestCase[] {
  return CASE_CATEGORIES.map((cat, i) => buildCase(e, cat, i));
}

export function generateAllCases(): TestCase[] {
  return CATALOG.flatMap((e) => generateCases(e));
}

// 供单测/运行器使用
export const ALL_CASES = generateAllCases();
