[文档有误]

# 智元企业AI中台（ZAEP）项目文档

## 文档导航

### 📋 概览文档
- [项目介绍](./overview/README.md) - 项目背景、目标和核心功能
- [技术架构](./overview/architecture.md) - 系统架构设计
- [模块说明](./overview/modules.md) - 功能模块详细说明

### 🔌 API 文档
- [API 概览](./api/README.md) - API 设计规范和通用说明
- [智能体 API](./api/agents.md) - 智能体管理接口
- [数据采集 API](./api/crawler.md) - 数据采集接口
- [企业管理 API](./api/enterprise.md) - 企业管理接口
- [知识库 API](./api/knowledge.md) - 知识库管理接口

### 🗄️ 数据库文档
- [数据库设计](./database/schema.md) - 数据库表结构设计
- [ER 图](./database/er-diagram.md) - 实体关系图

### 🚀 部署运维文档
- [部署指南](./deployment/deployment.md) - 生产环境部署
- [环境配置](./deployment/environment.md) - 环境变量配置
- [监控告警](./deployment/monitoring.md) - 系统监控配置

### 💻 开发规范文档
- [开发指南](./development/guide.md) - 开发环境搭建
- [代码规范](./development/code-standards.md) - 编码规范
- [Git 规范](./development/git-standards.md) - Git 提交规范

### 🔧 修复文档
- [缺陷分析报告](./fixes/defect-analysis.md) - 项目缺陷分析
- [修复计划](./fixes/fix-plan.md) - 详细修复计划
- [修复日志](./fixes/fix-log.md) - 修复执行记录

---

## 快速开始

```bash
# 安装依赖
pnpm install

# 启动开发服务
coze dev

# 构建生产版本
coze build

# 启动生产服务
coze start
```

## 项目结构

```
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/               # API Routes
│   │   ├── agent-console/     # 智能体控制台页面
│   │   ├── enterprise/        # 企业管理页面
│   │   ├── data/              # 数据采集页面
│   │   └── ...
│   ├── components/            # React 组件
│   │   ├── ui/               # UI 基础组件 (shadcn/ui)
│   │   └── layout/           # 布局组件
│   ├── lib/                   # 工具库
│   └── storage/              # 数据存储层
│       └── database/         # 数据库相关
├── docs/                      # 项目文档
├── public/                    # 静态资源
└── scripts/                   # 脚本文件
```

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16 (App Router) |
| 前端 | React 19, TypeScript 5 |
| UI | shadcn/ui, Tailwind CSS 4 |
| 数据库 | PostgreSQL, Drizzle ORM |
| AI | 豆包大模型 (coze-coding-dev-sdk) |
| 自动化 | Playwright |
| 主题 | vintage-grey |

---

## 版本历史

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0.0 | 2024-03 | 初始版本 |
| v1.1.0 | 2024-03 | 添加数据采集模块 |
| v1.2.0 | 2024-03 | 添加账号Cookie管理 |
