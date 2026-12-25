[文档有误]

# 智元企业AI中台 (ZAEP) - 项目文档

## 项目概述

智元企业AI中台（ZAEP）是一个企业级AI智能化管理平台，采用「智能体对话 + 数据看板 + 手动操作」三位一体的设计理念。

### 核心特性
- 智能体管理系统：支持多角色智能体（CEO、CFO、CTO等）
- 任务路由引擎：关键词匹配 + 语义相似度 + 混合策略
- 工作流引擎：支持顺序、并行、决策、循环等步骤类型
- 多智能体协作：消息传递、任务分解、协作会话
- 遥测学习系统：数据收集、统计分析、权重优化

---

## 目录结构

```
.
├── data/                          # 数据目录
│   └── agent_skills/              # 智能体能力描述文件
│       ├── ceo.md                 # CEO智能体
│       ├── cfo.md                 # CFO智能体
│       ├── cto.md                 # CTO智能体
│       ├── marketing_director.md  # 营销总监
│       ├── sales_manager.md       # 销售经理
│       ├── hr_manager.md          # HR经理
│       └── operations_manager.md  # 运营经理
│
├── docs/                          # 文档目录
│   ├── api/                       # API文档
│   │   ├── README.md
│   │   └── crawler.md
│   ├── database/                  # 数据库文档
│   │   └── schema.md
│   ├── development/               # 开发指南
│   │   └── guide.md
│   ├── fixes/                     # 修复记录
│   │   ├── fix-log.md
│   │   └── fix-plan.md
│   └── overview/                  # 项目概览
│       ├── README.md
│       ├── architecture.md
│       └── modules.md
│
├── src/                           # 源代码目录
│   ├── app/                       # Next.js App Router
│   │   ├── api/                   # API路由
│   │   │   ├── router/            # 路由引擎API
│   │   │   ├── workflow/          # 工作流API
│   │   │   ├── collaboration/     # 协作API
│   │   │   ├── telemetry/         # 遥测API
│   │   │   ├── agents/            # 智能体管理
│   │   │   ├── knowledge-bases/   # 知识库
│   │   │   ├── enterprise/        # 企业管理
│   │   │   └── ...                # 其他API
│   │   │
│   │   ├── router-test/           # 路由测试页面
│   │   ├── monitoring/            # 监控仪表板
│   │   ├── agent-console/         # 智能体控制台
│   │   ├── enterprise/            # 企业管理页面
│   │   └── ...                    # 其他页面
│   │
│   ├── lib/                       # 核心库
│   │   ├── router/                # 路由引擎
│   │   │   ├── types.ts           # 类型定义
│   │   │   ├── parser.ts          # 能力描述解析器
│   │   │   ├── keyword-router.ts  # 关键词路由
│   │   │   ├── semantic-router.ts # 语义路由
│   │   │   └── hybrid-router.ts   # 混合路由
│   │   │
│   │   ├── workflow/              # 工作流引擎
│   │   │   ├── types.ts           # 类型定义
│   │   │   ├── executor.ts        # 执行器
│   │   │   └── collaboration.ts   # 协作模块
│   │   │
│   │   ├── telemetry/             # 遥测系统
│   │   │   ├── types.ts           # 类型定义
│   │   │   ├── collector.ts       # 数据收集器
│   │   │   └── learning.ts        # 学习引擎
│   │   │
│   │   ├── auth.ts                # 认证模块
│   │   ├── db.ts                  # 数据库连接
│   │   └── ...                    # 其他工具
│   │
│   └── components/                # React组件
│       ├── ui/                    # UI组件 (shadcn/ui)
│       ├── layout/                # 布局组件
│       └── ...                    # 业务组件
│
├── public/                        # 静态资源
├── .coze                          # Coze配置文件
├── package.json                   # 项目依赖
└── tsconfig.json                  # TypeScript配置
```

---

## 核心模块

### 1. 路由引擎 (src/lib/router/)

智能体任务路由系统，支持多策略路由：

| 文件 | 功能 |
|------|------|
| `types.ts` | 路由相关类型定义 |
| `parser.ts` | 智能体能力描述文件解析 |
| `keyword-router.ts` | 关键词精确/模糊匹配 |
| `semantic-router.ts` | 语义相似度匹配 (基于embedding) |
| `hybrid-router.ts` | 混合路由策略 |

**路由策略**：
- `keyword-first`: 关键词优先，置信度不足时语义匹配
- `semantic-first`: 语义优先，关键词验证
- `hybrid`: 同时进行两种匹配，加权合并
- `adaptive`: 根据输入特征自动选择策略

**API端点**：
- `POST /api/router/route`: 执行路由分析
- `GET /api/router/route`: 获取智能体列表或推荐

---

### 2. 工作流引擎 (src/lib/workflow/)

工作流定义、执行和状态管理：

| 文件 | 功能 |
|------|------|
| `types.ts` | 工作流类型定义 |
| `executor.ts` | 工作流执行器 |
| `collaboration.ts` | 多智能体协作 |

**支持的步骤类型**：
- `task`: 任务步骤
- `decision`: 决策步骤
- `parallel`: 并行步骤
- `loop`: 循环步骤
- `wait`: 等待步骤

**预定义工作流**：
- `task-routing`: 任务路由工作流
- `multi-agent-collaboration`: 多智能体协作工作流
- `sequential-review`: 顺序审核工作流

**API端点**：
- `GET /api/workflow`: 获取工作流模板
- `POST /api/workflow`: 执行工作流

---

### 3. 多智能体协作 (src/lib/workflow/collaboration.ts)

智能体间的消息传递和协作：

| 类 | 功能 |
|------|------|
| `MessageBus` | 消息总线，异步消息传递 |
| `CollaborationManager` | 协作会话管理 |
| `TaskDecomposer` | 任务分解器 |

**API端点**：
- `GET/POST /api/collaboration`: 协作会话管理、消息传递、任务分解

---

### 4. 遥测系统 (src/lib/telemetry/)

数据收集、统计分析和学习机制：

| 文件 | 功能 |
|------|------|
| `types.ts` | 遥测事件类型定义 |
| `collector.ts` | 遥测数据收集器 |
| `learning.ts` | 学习引擎 |

**事件类型**：
- `routing_decision`: 路由决策事件
- `task_execution`: 任务执行事件
- `user_feedback`: 用户反馈事件
- `agent_action`: 智能体动作事件
- `error`: 错误事件

**API端点**：
- `GET /api/telemetry`: 获取遥测统计
- `POST /api/telemetry`: 记录事件或提交反馈

---

### 5. 智能体能力描述 (data/agent_skills/)

采用 YAML frontmatter + Markdown 格式：

```yaml
---
name: cfo
version: 1.0.0
role: C-Level
department: finance
description: |
  首席财务官智能体，负责财务分析、预算管理...
capabilities:
  - financial-analysis
  - budget-planning
routing-rules:
  - keywords: [预算, 支出]
    action: budget_analysis
    priority: high
escalation:
  - condition: 单笔支出超过10万
    action: 上报 CEO 审批
constraints:
  - 只能读取财务数据，不能直接修改
---
```

---

## API 路由列表

### 路由引擎
| 方法 | 路径 | 功能 |
|------|------|------|
| POST | /api/router/route | 执行路由分析 |
| GET | /api/router/route | 获取智能体列表/推荐 |

### 工作流引擎
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/workflow | 获取工作流模板 |
| POST | /api/workflow | 执行工作流 |

### 多智能体协作
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/collaboration | 获取协作状态 |
| POST | /api/collaboration | 创建会话/发送消息/分解任务 |

### 遥测系统
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/telemetry | 获取遥测统计 |
| POST | /api/telemetry | 记录事件/提交反馈 |

### 智能体管理
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/agents | 获取智能体列表 |
| POST | /api/agents | 创建智能体 |
| GET | /api/agents/[id] | 获取智能体详情 |
| POST | /api/agents/[id]/execute-apis | 执行智能体API |

### 知识库
| 方法 | 路径 | 功能 |
|------|------|------|
| GET | /api/knowledge-bases | 获取知识库列表 |
| POST | /api/knowledge-bases | 创建知识库 |
| GET | /api/knowledge-bases/search | 搜索知识库 |

---

## 页面列表

| 路径 | 功能 |
|------|------|
| `/` | 首页/仪表板 |
| `/router-test` | 路由引擎测试页面 |
| `/monitoring` | 系统监控仪表板 |
| `/agent-console/agents` | 智能体管理 |
| `/agent-console/chat` | 智能体对话 |
| `/agent-console/workflows` | 工作流管理 |
| `/enterprise/organization` | 组织架构 |
| `/enterprise/recruitment` | 招聘管理 |
| `/support/knowledge` | 知识库管理 |

---

## 技术栈

### 前端
- **框架**: Next.js 16 (App Router)
- **UI库**: React 19 + shadcn/ui
- **样式**: Tailwind CSS 4
- **状态管理**: React Query + Zustand

### 后端
- **运行时**: Node.js
- **语言**: TypeScript
- **数据库**: PostgreSQL (通过 Prisma ORM)
- **缓存**: Redis

### AI 能力
- **LLM**: 通过 coze-coding-dev-sdk 集成
- **Embedding**: doubao-embedding-vision-251215
- **向量搜索**: 语义相似度匹配

---

## 快速开始

### 开发环境
```bash
# 安装依赖
pnpm install

# 启动开发服务器
coze dev

# 访问
http://localhost:5000
```

### 核心功能测试
```bash
# 测试路由引擎
curl -X POST http://localhost:5000/api/router/route \
  -H "Content-Type: application/json" \
  -d '{"input":"查询财务报表","strategy":"hybrid"}'

# 测试工作流
curl -X POST http://localhost:5000/api/workflow \
  -H "Content-Type: application/json" \
  -d '{"workflowId":"task-routing","inputs":{"task":"测试任务"}}'

# 测试任务分解
curl -X POST http://localhost:5000/api/collaboration \
  -H "Content-Type: application/json" \
  -d '{"action":"decompose-task","task":"制定市场推广计划"}'
```

---

## 关键设计决策

1. **智能体能力描述**: 采用 gstack 的 SKILL.md 标准（YAML frontmatter + Markdown）
2. **路由策略**: 三层路由优先级 → 关键词精确匹配 → 语义相似度匹配 → 人工确认
3. **工作流引擎**: 支持多种步骤类型，自动依赖解析
4. **协作模式**: 消息总线 + 协作会话，支持异步消息传递
5. **学习机制**: 基于用户反馈优化路由权重，支持权重衰减

---

## 文件统计

- TypeScript 文件: ~300+
- 页面组件: 40+
- API 路由: 100+
- 文档文件: 10+
- 总计: 364 个文件
