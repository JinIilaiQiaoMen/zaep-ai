# 智元企业AI中台（ZAEP）项目文档

## 文档导航

| 文档 | 说明 |
|------|------|
| [项目介绍](./overview/PROJECT_INTRODUCTION.md) | 项目背景、目标、核心功能、系统架构、技术栈 |
| [部署指南](./deployment/DEPLOYMENT.md) | 环境配置、多平台部署、故障排查 |

---

## 快速开始

```bash
# 安装依赖
pnpm install

# 配置环境变量
cp .env.example .env

# 启动开发服务
pnpm dev
```

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16 (App Router) |
| 前端 | React 19, TypeScript 5 |
| UI | shadcn/ui, Tailwind CSS 4 |
| 数据库 | PostgreSQL, Drizzle ORM |
| AI | 豆包大模型 |
| 自动化 | Playwright |
