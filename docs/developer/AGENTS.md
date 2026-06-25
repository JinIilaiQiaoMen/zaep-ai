[部分实现]

# 项目文件结构总览

本文档对智元企业AI中台（ZAEP）项目的所有文件进行归类整理，帮助开发者快速定位代码位置。

---

## 📁 目录结构

```
.
├── src/                    # 源代码目录
│   ├── app/               # Next.js App Router
│   ├── components/        # React 组件
│   ├── lib/               # 工具库
│   ├── storage/           # 数据存储层
│   ├── config/            # 配置文件
│   └── types/             # TypeScript 类型定义
├── docs/                   # 项目文档
├── data/                   # 数据文件
├── assets/                 # 静态资源
└── 配置文件                # 根目录配置
```

---

## 🔌 API 路由 (`src/app/api/`)

### 智能体管理 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `agents/route.ts` | 智能体列表/创建 | GET/POST |
| `agents/[id]/route.ts` | 智能体详情/更新/删除 | GET/PUT/DELETE |
| `agents/[id]/learn/route.ts` | 智能体学习知识 | POST |
| `agents/[id]/execute-apis/route.ts` | 执行智能体API配置 | POST |
| `agents/generate/route.ts` | AI生成智能体描述 | POST |
| `agents/status/route.ts` | 智能体状态查询 | GET |

### 智能体API配置
| 文件 | 功能 | 方法 |
|------|------|------|
| `agent-api-configs/route.ts` | API配置列表/创建 | GET/POST |
| `agent-api-configs/[id]/route.ts` | API配置详情/更新/删除 | GET/PUT/DELETE |
| `agent-api-configs/[id]/test/route.ts` | 测试API配置 | POST |
| `agent-api-configs/agent/[agentId]/route.ts` | 按智能体获取配置 | GET |

### AI能力 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `ai/chat/route.ts` | AI对话（流式） | POST |
| `ai/completion/route.ts` | AI补全 | POST |
| `ai/embeddings/route.ts` | 文本向量化 | POST |
| `ai/image-understand/route.ts` | 图像理解 | POST |
| `ai/search/route.ts` | AI搜索 | POST |
| `ai/route.ts` | AI能力概览 | GET |

### 智能体对话 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `agent/chat/route.ts` | 单智能体对话 | POST |
| `agent/chat-with-tools/route.ts` | 带工具的对话 | POST |
| `chat/route.ts` | 通用聊天 | POST |

### 多智能体协作（对话盒子）
| 文件 | 功能 | 方法 |
|------|------|------|
| `conversation-boxes/route.ts` | 对话盒子列表/创建 | GET/POST |
| `conversation-boxes/[id]/route.ts` | 盒子详情/更新/删除 | GET/PUT/DELETE |
| `conversation-boxes/[id]/agents/route.ts` | 盒子内的智能体 | GET/POST |
| `conversation-boxes/[id]/agents/[agentId]/route.ts` | 移除智能体 | DELETE |
| `conversation-boxes/[id]/chat/route.ts` | 多智能体对话 | POST |
| `conversation-boxes/[id]/messages/route.ts` | 盒子消息列表 | GET |

### 对话记录
| 文件 | 功能 | 方法 |
|------|------|------|
| `conversations/route.ts` | 对话记录列表 | GET/POST |
| `conversation-sessions/route.ts` | 会话记录管理 | GET/POST |

### 任务管理 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `tasks/[id]/assign/route.ts` | 任务分配 | POST |
| `tasks/[id]/auto-execute/route.ts` | 自动执行任务 | POST |
| `tasks/[id]/auto-execute-stream/route.ts` | 流式执行任务 | POST |
| `generate-task-description/route.ts` | AI生成任务描述 | POST |
| `classify-deliverable/route.ts` | 任务成果分类 | POST |

### 数据采集 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `crawler/route.ts` | 采集任务管理 | GET/POST |
| `crawler/agent/route.ts` | 智能体自动采集 | POST |
| `crawler/batch/route.ts` | 批量采集 | POST |

### 数据源 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `data-sources/route.ts` | 数据源列表/创建 | GET/POST |
| `data-sources/[id]/route.ts` | 数据源详情/删除 | GET/DELETE |
| `data-sources/analyze/route.ts` | 数据分析 | POST |

### 知识库 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `knowledge-bases/route.ts` | 知识库列表/创建 | GET/POST |
| `knowledge-bases/[id]/route.ts` | 知识库详情/更新/删除 | GET/PUT/DELETE |
| `knowledge-bases/[id]/documents/route.ts` | 知识库文档列表 | GET |
| `knowledge-bases/add-document/route.ts` | 添加文档到知识库 | POST |
| `knowledge-bases/search/route.ts` | 知识库搜索 | POST |
| `knowledge-bases/upload-file/route.ts` | 上传文件 | POST |
| `knowledge-bases/analyze-match/route.ts` | 文档匹配分析 | POST |
| `knowledge-bases/documents/[id]/route.ts` | 文档详情/删除 | GET/DELETE |
| `knowledge/route.ts` | 知识管理概览 | GET |
| `knowledge/bases/route.ts` | 知识库列表 | GET |
| `knowledge/documents/route.ts` | 文档列表 | GET/POST |
| `knowledge/documents/[id]/route.ts` | 文档详情 | GET |
| `knowledge/documents/[id]/vectorized/route.ts` | 文档向量化状态 | GET |
| `knowledge/upload/route.ts` | 上传知识文档 | POST |

### 企业管理 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `enterprise/organization/route.ts` | 组织架构 | GET |
| `enterprise/departments/route.ts` | 部门列表/创建 | GET/POST |
| `enterprise/departments/[id]/route.ts` | 部门详情/更新/删除 | GET/PUT/DELETE |
| `enterprise/employees/route.ts` | 员工列表/创建 | GET/POST |
| `enterprise/employees/[id]/route.ts` | 员工详情/更新/删除 | GET/PUT/DELETE |
| `enterprise/attendance/route.ts` | 考勤记录 | GET/POST |
| `enterprise/leaves/route.ts` | 请假管理 | GET/POST |
| `enterprise/leaves/[id]/route.ts` | 请假详情/审批 | GET/PUT |
| `enterprise/jobs/route.ts` | 职位管理 | GET/POST |
| `enterprise/jobs/[id]/route.ts` | 职位详情 | GET |
| `enterprise/recruitment/route.ts` | 招聘管理 | GET/POST |
| `enterprise/assets/route.ts` | 资产列表/创建 | GET/POST |
| `enterprise/assets/[id]/route.ts` | 资产详情/更新 | GET/PUT |
| `enterprise/assets/scan/route.ts` | 资产扫描 | POST |
| `enterprise/records/route.ts` | 企业记录 | GET/POST |
| `enterprise/records/[id]/route.ts` | 记录详情 | GET |

### 外贸业务 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `due-diligence/route.ts` | 尽职调查 | POST |
| `emails/analyze-intent/route.ts` | 邮件意图分析 | POST |
| `emails/generate-replies/route.ts` | 生成邮件回复 | POST |

### 智能营销 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `marketing/analytics/route.ts` | 营销分析 | GET/POST |
| `marketing/cross-border/route.ts` | 跨境内容管理 | GET/POST |
| `marketing/cross-border/video/route.ts` | 跨境视频生成 | POST |
| `marketing/supply-chain/route.ts` | 供应链管理 | GET/POST |

### 内容发布 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `publish/config/route.ts` | 发布配置 | GET/POST |
| `publish/content/route.ts` | 内容队列管理 | GET/POST |
| `publish/authorizations/route.ts` | 平台授权管理 | GET/POST |
| `publish/generate/route.ts` | AI生成发布内容 | POST |
| `publish/rpa/qrcode/route.ts` | 生成登录二维码 | GET |
| `publish/rpa/login/route.ts` | RPA登录 | POST |
| `publish/rpa/login/callback/route.ts` | 登录回调 | GET |
| `publish/rpa/publish/route.ts` | RPA发布内容 | POST |
| `publish/rpa/publish/callback/route.ts` | 发布回调 | GET |

### OpenClaw 集成 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `openclaw/config/route.ts` | OpenClaw配置管理 | GET/POST |
| `openclaw/config/[id]/route.ts` | 配置详情 | GET/PUT/DELETE |
| `openclaw/execute/route.ts` | 执行OpenClaw任务 | POST |
| `openclaw/task-status/[taskId]/route.ts` | 任务状态查询 | GET |
| `openclaw/trigger-task/route.ts` | 触发任务 | POST |
| `openclaw/test/route.ts` | 测试连接 | POST |
| `openclaw/diagnose/route.ts` | 诊断工具 | GET |

### 支撑系统 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `accounts/route.ts` | 平台账号管理 | GET/POST/PUT/DELETE |
| `api-execution-logs/route.ts` | API执行日志 | GET |
| `documents/upload/route.ts` | 文档上传 | POST |
| `rpa/browser/route.ts` | RPA浏览器控制 | POST |
| `messages/xiaohongshu/fetch/route.ts` | 小红书消息获取 | GET |

### 仪表盘 API
| 文件 | 功能 | 方法 |
|------|------|------|
| `dashboard/stats/route.ts` | 统计数据 | GET |
| `dashboard/status/route.ts` | 系统状态 | GET |
| `dashboard/tasks/route.ts` | 任务概览 | GET |

### 健康检查
| 文件 | 功能 | 方法 |
|------|------|------|
| `health/route.ts` | 健康检查端点 | GET |

---

## 🖥️ 页面组件 (`src/app/`)

### 智能体控制台
| 文件 | 页面 | 路由 |
|------|------|------|
| `agent-console/agents/page.tsx` | 智能体管理 | `/agent-console/agents` |
| `agent-console/chat/page.tsx` | 智能体对话 | `/agent-console/chat` |
| `agent-console/workflows/page.tsx` | 工作流管理 | `/agent-console/workflows` |

### AI能力中台
| 文件 | 页面 | 路由 |
|------|------|------|
| `ai-hub/models/page.tsx` | 模型管理 | `/ai-hub/models` |
| `ai-hub/routing/page.tsx` | 模型路由 | `/ai-hub/routing` |
| `ai-hub/usage/page.tsx` | 使用统计 | `/ai-hub/usage` |
| `ai-hub/cost/page.tsx` | 成本分析 | `/ai-hub/cost` |

### 外贸业务
| 文件 | 页面 | 路由 |
|------|------|------|
| `trade/leads/page.tsx` | 线索管理 | `/trade/leads` |
| `trade/customers/page.tsx` | 客户管理 | `/trade/customers` |
| `trade/emails/page.tsx` | 邮件助手 | `/trade/emails` |
| `trade/due-diligence/page.tsx` | 尽职调查 | `/trade/due-diligence` |

### 企业管理
| 文件 | 页面 | 路由 |
|------|------|------|
| `enterprise/organization/page.tsx` | 组织架构 | `/enterprise/organization` |
| `enterprise/recruitment/page.tsx` | 招聘管理 | `/enterprise/recruitment` |
| `enterprise/attendance/page.tsx` | 考勤管理 | `/enterprise/attendance` |
| `enterprise/performance/page.tsx` | 绩效管理 | `/enterprise/performance` |
| `enterprise/salary/page.tsx` | 薪资管理 | `/enterprise/salary` |
| `enterprise/assets/page.tsx` | 资产管理 | `/enterprise/assets` |

### 智能营销
| 文件 | 页面 | 路由 |
|------|------|------|
| `marketing/analytics/page.tsx` | 营销分析 | `/marketing/analytics` |
| `marketing/cross-border/page.tsx` | 跨境电商 | `/marketing/cross-border` |
| `marketing/publish/page.tsx` | 内容发布 | `/marketing/publish` |
| `marketing/supply-chain/page.tsx` | 供应链管理 | `/marketing/supply-chain` |

### 数据获取
| 文件 | 页面 | 路由 |
|------|------|------|
| `data/crawler/page.tsx` | 智能采集 | `/data/crawler` |
| `data/batch/page.tsx` | 批量采集 | `/data/batch` |
| `data/extract/page.tsx` | 内容提取 | `/data/extract` |

### 支撑系统
| 文件 | 页面 | 路由 |
|------|------|------|
| `support/knowledge/page.tsx` | 知识库管理 | `/support/knowledge` |
| `support/accounts/page.tsx` | 平台账号 | `/support/accounts` |
| `support/monitoring/page.tsx` | 系统监控 | `/support/monitoring` |
| `support/compliance/page.tsx` | 合规管理 | `/support/compliance` |
| `support/governance/page.tsx` | 数据治理 | `/support/governance` |
| `support/workflows/page.tsx` | 工作流配置 | `/support/workflows` |

### 配置页面
| 文件 | 页面 | 路由 |
|------|------|------|
| `api-configs/page.tsx` | API配置 | `/api-configs` |
| `api-monitor/page.tsx` | API监控 | `/api-monitor` |

### OpenClaw 集成
| 文件 | 页面 | 路由 |
|------|------|------|
| `openclaw-integration/page.tsx` | 集成配置 | `/openclaw-integration` |
| `openclaw-integration/help/page.tsx` | 帮助文档 | `/openclaw-integration/help` |
| `openclaw-supervisor/page.tsx` | 任务监控 | `/openclaw-supervisor` |
| `openclaw-diagnose/page.tsx` | 诊断工具 | `/openclaw-diagnose` |

### 核心页面
| 文件 | 页面 | 路由 |
|------|------|------|
| `page.tsx` | 首页/仪表盘 | `/` |
| `layout.tsx` | 根布局 | - |
| `not-found.tsx` | 404页面 | - |
| `global-error.tsx` | 全局错误页 | - |

---

## 🧩 React 组件 (`src/components/`)

### 布局组件
| 文件 | 功能 |
|------|------|
| `layout/MainLayout.tsx` | 主布局容器 |
| `layout/Header.tsx` | 顶部导航栏 |
| `layout/Sidebar.tsx` | 侧边栏导航 |

### 业务组件
| 文件 | 功能 |
|------|------|
| `AgentTree.tsx` | 智能体树形结构 |
| `AgentDialog.tsx` | 智能体创建/编辑弹窗 |
| `AgentMonitorPanel.tsx` | 智能体监控面板 |
| `ChatPanel.tsx` | 对话面板组件 |
| `TaskList.tsx` | 任务列表组件 |
| `TaskDialog.tsx` | 任务创建弹窗 |
| `TaskDetailDialog.tsx` | 任务详情弹窗 |
| `task-execution.tsx` | 任务执行组件 |
| `conversation-box-chat.tsx` | 多智能体对话组件 |
| `KnowledgeBasePanel.tsx` | 知识库面板 |
| `DocumentSearch.tsx` | 文档搜索组件 |
| `DocumentUploadAndGenerate.tsx` | 文档上传生成 |
| `DragDropUpload.tsx` | 拖拽上传组件 |
| `ApiConfigForm.tsx` | API配置表单 |
| `ErrorBoundary.tsx` | 错误边界组件 |
| `Toast.tsx` | 提示消息组件 |

### UI基础组件 (shadcn/ui)
| 组件 | 功能 |
|------|------|
| `button.tsx` | 按钮 |
| `input.tsx` | 输入框 |
| `select.tsx` | 下拉选择 |
| `textarea.tsx` | 文本域 |
| `checkbox.tsx` | 复选框 |
| `radio-group.tsx` | 单选组 |
| `switch.tsx` | 开关 |
| `slider.tsx` | 滑块 |
| `form.tsx` | 表单 |
| `dialog.tsx` | 对话框 |
| `sheet.tsx` | 抽屉 |
| `popover.tsx` | 弹出框 |
| `dropdown-menu.tsx` | 下拉菜单 |
| `tabs.tsx` | 标签页 |
| `accordion.tsx` | 手风琴 |
| `card.tsx` | 卡片 |
| `table.tsx` | 表格 |
| `badge.tsx` | 徽章 |
| `avatar.tsx` | 头像 |
| `progress.tsx` | 进度条 |
| `spinner.tsx` | 加载动画 |
| `skeleton.tsx` | 骨架屏 |
| `alert.tsx` | 警告提示 |
| `tooltip.tsx` | 提示信息 |
| `calendar.tsx` | 日历 |
| `chart.tsx` | 图表 |
| `command.tsx` | 命令面板 |
| `sidebar.tsx` | 侧边栏 |

---

## 📚 工具库 (`src/lib/`)

### 核心工具
| 文件 | 功能 |
|------|------|
| `utils.ts` | 通用工具函数 |
| `api-utils.ts` | API响应工具、错误处理 |
| `api-response.ts` | API响应格式化 |
| `api.ts` | API客户端封装 |
| `auth.ts` | JWT认证、Token管理 |
| `crypto.ts` | AES加密/解密工具 |
| `validation.ts` | 输入验证、XSS过滤 |
| `llm-utils.ts` | LLM工具函数、流式响应处理 |
| `task-queue.ts` | 任务队列、并发控制 |
| `rate-limit.ts` | 速率限制 |

### 浏览器相关
| 文件 | 功能 |
|------|------|
| `browser.ts` | Playwright浏览器工具 |
| `crawler-executor.ts` | 采集执行器 |
| `global-error-handler.ts` | 全局错误处理 |
| `login-sessions.ts` | 登录会话管理 |

### API封装
| 文件 | 功能 |
|------|------|
| `api/auth.ts` | 认证API封装 |
| `api-executor.ts` | API执行器 |

### RPA自动化
| 文件 | 功能 |
|------|------|
| `rpa/browser.ts` | RPA浏览器控制 |
| `rpa/xiaohongshu.ts` | 小红书RPA操作 |

### 智能体协作框架
| 文件 | 功能 |
|------|------|
| `agent-collab/index.ts` | 框架入口 |
| `agent-collab/BaseAgent.ts` | 智能体基类 |
| `agent-collab/Coordinator.ts` | 协调器 |
| `agent-collab/Memory.ts` | 记忆系统 |
| `agent-collab/MessageBus.ts` | 消息总线 |
| `agent-collab/ToolRegistry.ts` | 工具注册 |
| `agent-collab/types.ts` | 类型定义 |

---

## 💾 数据存储层 (`src/storage/`)

### 数据库管理器
| 文件 | 功能 |
|------|------|
| `database/index.ts` | 数据库入口、导出 |
| `database/agentManager.ts` | 智能体CRUD操作 |
| `database/taskManager.ts` | 任务CRUD操作 |
| `database/conversationManager.ts` | 对话记录管理 |
| `database/conversationSessionManager.ts` | 会话管理 |
| `database/conversationBoxManager.ts` | 对话盒子管理 |
| `database/knowledgeBaseManager.ts` | 知识库管理 |
| `database/documentManager.ts` | 文档管理 |
| `database/documentCategoryManager.ts` | 文档分类管理 |
| `database/dataSourceManager.ts` | 数据源管理 |
| `database/enterpriseManager.ts` | 企业数据管理 |
| `database/taskDeliverableManager.ts` | 任务成果管理 |

### Schema定义
| 文件 | 功能 |
|------|------|
| `database/shared/schema.ts` | 数据库表结构定义 |
| `database/shared/relations.ts` | 表关系定义 |

---

## ⚙️ 配置文件 (`src/config/`)

| 文件 | 功能 |
|------|------|
| `platforms.ts` | 平台配置（淘宝、京东、小红书等） |

---

## 📝 类型定义 (`src/types/`)

| 文件 | 功能 |
|------|------|
| `crawler.ts` | 数据采集相关类型 |
| `publish.ts` | 内容发布相关类型 |

---

## 📖 项目文档 (`docs/`)

### 概览文档
| 文件 | 内容 |
|------|------|
| `README.md` | 文档入口 |
| `overview/README.md` | 项目概览 |
| `overview/architecture.md` | 架构设计 |
| `overview/modules.md` | 模块说明 |

### API文档
| 文件 | 内容 |
|------|------|
| `api/README.md` | API概览 |
| `api/crawler.md` | 数据采集API |

### 数据库文档
| 文件 | 内容 |
|------|------|
| `database/schema.md` | 数据库设计 |

### 开发文档
| 文件 | 内容 |
|------|------|
| `development/guide.md` | 开发指南 |
| `fixes/fix-plan.md` | 修复计划 |
| `fixes/fix-log.md` | 修复日志 |

### 功能文档
| 文件 | 内容 |
|------|------|
| `API_CONFIG_MODULE.md` | API配置模块 |
| `API_RESPONSE_GUIDE.md` | API响应指南 |
| `ENVIRONMENT_VARIABLES.md` | 环境变量 |
| `SMART_CONTENT_PUBLISH_DESIGN.md` | 智能发布设计 |

---

## 📊 数据文件 (`data/`)

| 文件 | 内容 |
|------|------|
| `agent_configs.json` | 智能体配置数据 |
| `knowledge_bases.json` | 知识库数据 |
| `knowledge_documents.json` | 知识文档数据 |
| `marketing_analytics.json` | 营销分析数据 |
| `cross_border_content.json` | 跨境内容数据 |
| `supply_chain.json` | 供应链数据 |
| `publish_tasks.json` | 发布任务数据 |
| `publish_content_queue.json` | 内容队列数据 |
| `publish_authorizations.json` | 平台授权数据 |
| `publish_agent_config.json` | 发布智能体配置 |
| `user_activity.json` | 用户活动数据 |

---

## ⚙️ 根目录配置文件

| 文件 | 功能 |
|------|------|
| `.coze` | Coze CLI配置 |
| `package.json` | NPM包配置 |
| `tsconfig.json` | TypeScript配置 |
| `next.config.ts` | Next.js配置 |
| `tailwind.config.ts` | Tailwind CSS配置 |
| `components.json` | shadcn/ui配置 |
| `eslint.config.mjs` | ESLint配置 |
| `.env` | 环境变量 |
| `.env.example` | 环境变量示例 |
| `.gitignore` | Git忽略配置 |
| `Dockerfile` | Docker构建配置 |
| `docker-compose.yml` | Docker Compose配置 |

---

## 📝 根目录文档

| 文件 | 内容 |
|------|------|
| `README.md` | 项目说明 |
| `DEPLOYMENT.md` | 部署指南 |
| `QUICK_START.md` | 快速开始 |
| `PROJECT_INTRODUCTION.md` | 项目介绍 |
| `FEATURE_MODULES.md` | 功能模块 |
| `INTEGRATION_GUIDE.md` | 集成指南 |
| `OPENCLAW_INTEGRATION.md` | OpenClaw集成 |
| `MULTI_AGENT_COLLABORATION.md` | 多智能体协作 |
| `CONVERSATION_BOX_GUIDE.md` | 对话盒子指南 |

---

## 📊 文件统计

| 类型 | 数量 |
|------|------|
| API路由 | 95+ |
| 页面组件 | 40+ |
| React组件 | 60+ |
| 工具模块 | 25+ |
| 数据管理器 | 13 |
| 类型定义 | 2 |
| 配置文件 | 1 |
| 文档文件 | 50+ |
