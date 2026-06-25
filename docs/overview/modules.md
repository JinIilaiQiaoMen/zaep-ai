[部分实现]

# 功能模块详细说明

## 模块概览

| 模块 | 路径 | 功能描述 |
|------|------|---------|
| 智能体控制台 | `/agent-console` | 智能体对话、管理、工作流 |
| 外贸业务 | `/trade` | 线索、客户、邮件管理 |
| 企业管理 | `/enterprise` | 人事、财务、资产管理 |
| 智能营销 | `/marketing` | 内容生成、多渠道发布 |
| 数据获取 | `/data` | 智能采集、批量采集 |
| AI能力中台 | `/ai-hub` | 模型管理、用量统计 |
| 支撑系统 | `/support` | 知识库、账号、监控 |

---

## 1. 智能体控制台

### 1.1 智能体对话 (`/agent-console/chat`)

**功能描述**：与智能体进行自然语言对话，发布任务并获取执行结果。

**核心特性**：
- 流式对话（SSE）
- 多轮对话上下文
- 任务自动识别和执行
- 结果格式化展示

**API 接口**：
- `POST /api/agent/chat` - 发送消息

**代码位置**：
- 页面：`src/app/agent-console/chat/page.tsx`
- API：`src/app/api/agent/chat/route.ts`
- 组件：`src/components/ChatPanel.tsx`

### 1.2 智能体管理 (`/agent-console/agents`)

**功能描述**：管理企业组织架构中的各级智能体。

**核心特性**：
- 树形结构展示
- 智能体创建/编辑/删除
- 能力配置
- 知识库关联

**数据存储**：文件存储（`data/agent_configs.json`）

**代码位置**：
- 页面：`src/app/agent-console/agents/page.tsx`
- API：`src/app/api/agents/route.ts`

### 1.3 工作流监控 (`/agent-console/workflows`)

**功能描述**：监控任务执行状态和历史记录。

**核心特性**：
- 任务状态实时更新
- 执行日志查看
- 结果导出

---

## 2. 外贸业务

### 2.1 线索管理 (`/trade/leads`)

**功能描述**：管理外贸销售线索。

**核心特性**：
- 线索录入和跟进
- 状态流转
- 转化分析

### 2.2 客户背调 (`/trade/due-diligence`)

**功能描述**：客户背景调查和风险评估。

**核心特性**：
- 企业信息查询
- 风险评估
- 报告生成

**API 接口**：
- `POST /api/due-diligence` - 执行背调

### 2.3 邮件管理 (`/trade/emails`)

**功能描述**：AI辅助生成商务邮件。

**核心特性**：
- 意图分析
- 邮件生成
- 回复建议

**API 接口**：
- `POST /api/emails/analyze-intent` - 分析邮件意图
- `POST /api/emails/generate-replies` - 生成回复

---

## 3. 企业管理

### 3.1 组织架构 (`/enterprise/organization`)

**功能描述**：管理部门和员工信息。

**核心特性**：
- 部门树形结构
- 员工信息管理
- 组织架构图

**数据表**：
- `departments` - 部门表
- `employees` - 员工表

**API 接口**：
- `GET/POST /api/enterprise/departments`
- `GET/POST /api/enterprise/employees`

### 3.2 资产管理 (`/enterprise/assets`)

**功能描述**：企业资产登记和盘点。

**核心特性**：
- 资产录入
- 领用归还
- 资产盘点

**数据表**：
- `enterprise_assets` - 资产表

### 3.3 考勤管理 (`/enterprise/attendance`)

**功能描述**：员工考勤记录。

### 3.4 招聘管理 (`/enterprise/recruitment`)

**功能描述**：招聘流程管理。

### 3.5 薪资管理 (`/enterprise/salary`)

**功能描述**：薪资计算和发放。

### 3.6 绩效管理 (`/enterprise/performance`)

**功能描述**：绩效考核管理。

---

## 4. 智能营销

### 4.1 内容发布 (`/marketing/publish`)

**功能描述**：AI生成内容并多渠道发布。

**核心特性**：
- AI内容生成
- 多平台发布
- 发布状态追踪

**API 接口**：
- `POST /api/publish/generate` - 生成内容
- `POST /api/publish/content` - 保存内容

### 4.2 跨境电商 (`/marketing/cross-border`)

**功能描述**：跨境电商数据分析。

### 4.3 供应链 (`/marketing/supply-chain`)

**功能描述**：供应链数据管理。

### 4.4 数据分析 (`/marketing/analytics`)

**功能描述**：营销数据分析。

---

## 5. 数据获取

### 5.1 数据采集中心 (`/data/crawler`)

**功能描述**：统一的数据采集入口，包含智能采集、批量采集、内容提取。

**核心特性**：
- 智能采集：AI理解需求自动采集
- 批量采集：批量URL采集
- 内容提取：结构化数据提取
- 账号管理：Cookie管理支持登录态采集

**数据表**：
- `crawler_tasks` - 采集任务表
- `crawler_results` - 采集结果表
- `platform_accounts` - 平台账号表

**API 接口**：
- `GET/POST /api/crawler` - 任务管理
- `POST /api/crawler/agent` - 智能采集
- `POST /api/crawler/batch` - 批量采集

**代码位置**：
- 页面：`src/app/data/crawler/page.tsx`
- API：`src/app/api/crawler/route.ts`

### 5.2 批量采集 (`/data/batch`)

**功能描述**：批量URL数据采集。

### 5.3 内容提取 (`/data/extract`)

**功能描述**：从网页中提取结构化数据。

---

## 6. AI能力中台

### 6.1 模型管理 (`/ai-hub/models`)

**功能描述**：管理AI模型配置。

### 6.2 路由配置 (`/ai-hub/routing`)

**功能描述**：配置AI请求路由策略。

### 6.3 用量统计 (`/ai-hub/usage`)

**功能描述**：AI调用统计分析。

### 6.4 成本分析 (`/ai-hub/cost`)

**功能描述**：AI使用成本分析。

---

## 7. 支撑系统

### 7.1 知识库 (`/support/knowledge`)

**功能描述**：企业知识库管理。

**核心特性**：
- 文档上传
- 向量化处理
- 语义检索

**API 接口**：
- `GET/POST /api/knowledge-bases`
- `POST /api/knowledge/upload`
- `GET /api/knowledge/search`

### 7.2 账号管理 (`/support/accounts`)

**功能描述**：平台账号和Cookie管理。

**核心特性**：
- 账号配置
- Cookie管理
- Token管理

**数据表**：
- `platform_accounts` - 平台账号表

**API 接口**：
- `GET/POST/PUT/DELETE /api/accounts`

### 7.3 监控告警 (`/support/monitoring`)

**功能描述**：系统监控和告警配置。

### 7.4 合规管理 (`/support/compliance`)

**功能描述**：合规性检查管理。

### 7.5 治理策略 (`/support/governance`)

**功能描述**：数据治理策略配置。

### 7.6 工作流引擎 (`/support/workflows`)

**功能描述**：自动化工作流配置。

---

## 模块依赖关系

```
智能体控制台
    │
    ├──▶ 知识库（支撑系统）
    │
    └──▶ AI能力中台

数据获取
    │
    └──▶ 账号管理（支撑系统）

智能营销
    │
    ├──▶ 数据获取
    │
    └──▶ AI能力中台

企业管理
    │
    └──▶ 数据库（独立）
```

## 公共组件

| 组件 | 位置 | 用途 |
|------|------|------|
| MainLayout | `components/layout/` | 主布局 |
| Header | `components/layout/` | 顶部导航 |
| Sidebar | `components/layout/` | 侧边栏 |
| ChatPanel | `components/` | 对话面板 |
| AgentDialog | `components/` | 智能体对话框 |
| TaskDialog | `components/` | 任务对话框 |
| Toast | `components/` | 消息提示 |
