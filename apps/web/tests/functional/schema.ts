// ZAEP 功能测试 — 测试案例 Schema
// 所有功能测试案例统一结构，支撑数据驱动生成与文档导出。

export type RouteType =
  | 'list'      // 列表页
  | 'detail'    // 详情页
  | 'form'      // 创建/编辑表单
  | 'chat'      // 对话流
  | 'dashboard' // 仪表盘/图表
  | 'wizard'    // 引导/分步
  | 'api'       // API 端点
  | 'auth'      // 鉴权页
  | 'settings'; // 配置页

export type CaseCategory =
  | 'normal'      // 正常主流程
  | 'boundary'    // 边界值
  | 'error'       // 异常/错误处理
  | 'auth'        // 鉴权/权限
  | 'empty'       // 空数据态
  | 'loading'     // 加载/超时态
  | 'validation'  // 输入校验
  | 'concurrency' // 并发/重复提交
  | 'filter'      // 排序/筛选/分页
  | 'regression'  // 回归/跨功能联动
  | 'accessibility' // 无障碍/键盘可达
  | 'responsive'  // 响应式/移动端布局
  | 'performance' // 性能/大数据量
  | 'i18n'        // 国际化/多语言
  | 'state';      // 状态持久化/刷新保持

export type Priority = 'P0' | 'P1' | 'P2';
export type TestType = 'e2e' | 'integration' | 'unit';

export interface TestCase {
  id: string;
  route: string;
  title: string;
  category: CaseCategory;
  priority: Priority;
  type: TestType;
  preconditions: string[];
  steps: string[];
  expected: string[];
  automated: boolean;
}

export const CASE_CATEGORIES: CaseCategory[] = [
  'normal', 'boundary', 'error', 'auth', 'empty',
  'loading', 'validation', 'concurrency', 'filter', 'regression',
  'accessibility', 'responsive', 'performance', 'i18n', 'state',
];

export const CATEGORY_LABEL: Record<CaseCategory, string> = {
  normal: '正常主流程',
  boundary: '边界值',
  error: '异常/错误处理',
  auth: '鉴权/权限',
  empty: '空数据态',
  loading: '加载/超时态',
  validation: '输入校验',
  concurrency: '并发/重复提交',
  filter: '排序/筛选/分页',
  regression: '回归/跨功能联动',
  accessibility: '无障碍/键盘可达',
  responsive: '响应式/移动端布局',
  performance: '性能/大数据量',
  i18n: '国际化/多语言',
  state: '状态持久化/刷新保持',
};
