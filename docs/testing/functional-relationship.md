# ZAEP 功能关联图

> 方法：以页面/路由为粒度（catalog 共 109 条目，覆盖 15 个功能域；可扩展至全部 280 路由）。
> 关联判定依据：共享基础设施依赖（`src/lib/*`）、前端 `fetch('/api/...')` 调用耦合、以及功能域间的业务依赖。

## 1. 功能域分布（catalog 覆盖）

| 功能域 | 路由数 | 代表路由 |
|--------|-------|----------|
| API | 34 | /api/tasks, /api/workflows, /api/trade, /api/ai-hub ... |
| 外贸 | 12 | /trade/customers, /trade/orders, /trade/products, /trade/suppliers |
| 支持 | 9 | /support/monitoring, /support/governance, /support/knowledge |
| 工具 | 9 | /api-configs, /api-test, /router-test |
| 企业HR | 7 | /enterprise/salary, /enterprise/recruitment, /enterprise/org |
| AI Hub | 6 | /ai-hub/models, /ai-hub/routing, /ai-hub/usage |
| 营销 | 6 | /marketing/emails, /marketing/publish, /marketing/analytics |
| 总览 | 4 | /dashboard, /status, /self-check |
| 智能体 | 4 | /agent-console/chat, /agent-console/agents |
| 数据 | 4 | /data/batch, /data/crawler, /data/extract |
| OpenClaw | 4 | /openclaw-controller, /openclaw-diagnose |
| 鉴权 | 3 | /login, /auth/signin, /onboarding |
| 知识库 | 3 | /agent-console/knowledge, /kb-detail, /kb-upload |
| 工作流 | 2 | /agent-console/workflows, /agent-console/workflow-studio |
| 运维 | 2 | /monitoring, /system-monitor |

## 2. 跨功能耦合（共享基础设施）

| 共享服务 | 被引用文件数 | 说明 |
|----------|------------|------|
| `auth` | 83 | 鉴权/权限横切几乎所有功能域，是最高耦合点 |
| `monitoring` | 11 | 运维/支持/总览共享监控能力 |
| `db-client` | 10 | 数据持久化核心，外贸/HR/知识库共享 |
| `scheduler` | 4 | 任务/工作流/营销共享调度 |
| `export-utils` | 4 | 报告/贸易/知识库共享导出 |

**结论**：`auth` 是全局单点依赖 —— 任一鉴权回归都会影响 83 个文件的关联功能，必须在回归测试中优先覆盖（对应本方案的 `auth` 分类案例）。

## 3. 高频被调用 API（前端耦合热点）

| API 端点 | 前端调用次数 | 关联功能域 |
|----------|------------|-----------|
| /api/tasks | 13 | 智能体、工作流、调度 |
| /api/ai-hub/models | 8 | AI Hub、智能体 |
| /api/xiaohongshu/auto-reply | 7 | 营销、OpenClaw |
| /api/workflows | 7 | 工作流、智能体 |
| /api/notifications | 7 | 全局通知 |
| /api/collaboration | 7 | 多智能体协作 |
| /api/knowledge-bases | 6 | 知识库、支持 |
| /api/openclaw/controller | 6 | OpenClaw |

**结论**：`tasks` / `workflows` / `collaboration` 是连接「智能体 ↔ 工作流 ↔ 调度」三大域的枢纽 API，其缺陷会级联影响多个域，应作为集成测试（integration）重点。

## 4. 功能关联图（Mermaid）

```mermaid
graph TD
  AUTH[鉴权 /auth<br/>83 files] -->|保护| ALL[全部功能域]
  DB[(db-client<br/>10 files)] --> TRADE[外贸]
  DB --> HR[企业HR]
  DB --> KB[知识库]
  SCHED[scheduler] --> TASKS[智能体/任务]
  SCHED --> WF[工作流]
  SCHED --> MKT[营销]

  TASKSAPI[/api/tasks x13/] --> TASKS
  WFAPI[/api/workflows x7/] --> WF
  COLLABAPI[/api/collaboration x7/] --> TASKS
  MODELAPI[/api/ai-hub/models x8/] --> AGENT[智能体]
  MODELAPI --> AIHUB[AI Hub]
  KBASEAPI[/api/knowledge-bases x6/] --> KB
  KBASEAPI --> SUPPORT[支持]
  XHS[/api/xiaohongshu/auto-reply x7/] --> MKT
  XHS --> OC[OpenClaw]

  MON[monitoring x11] --> OPS[运维/支持]
  EXPORT[export-utils] --> REPORT[报告]
  EXPORT --> TRADE
```

## 5. 关联驱动测试策略

1. **枢纽优先**：`tasks` / `workflows` / `collaboration` / `knowledge-bases` / `ai-hub/models` 作为集成测试重点（对应 10 分类中的 `regression`）。
2. **单点依赖防护**：`auth` 的 `auth`/`regression` 案例需覆盖全部受保护域的入口。
3. **数据一致性**：外贸/HR/知识库共享 `db-client`，其 `regression` 案例需验证跨页数据同步。
4. **扇入扇出热点**：上述高频 API 的 `concurrency` / `error` 案例防止级联故障。
