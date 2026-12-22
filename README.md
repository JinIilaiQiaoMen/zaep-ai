# 智元企业AI中台（ZAEP）

> 企业级AI智能化管理平台 —— 智能体引擎、知识库、工作流自动化、多平台集成

[![Next.js](https://img.shields.io/badge/Next.js-16-blue)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-blue)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-AGPL--3.0-blue)](LICENSE)
[![Commercial License](https://img.shields.io/badge/Commercial-Available-orange)](COMMERCIAL-LICENSE.md)

## 功能概览

| 模块 | 功能 |
|------|------|
| **AI 引擎** | 多模型智能体管理、AI 对话、文本嵌入、图像理解 |
| **知识库** | 企业知识库构建、文档上传、智能检索 |
| **工作流** | 可视化工作流编排、自动化执行、任务调度 |
| **外贸业务** | 贸易数据统计、客户管理、订单追踪、3D地球看板 |
| **企业管理** | 组织架构、员工/部门/考勤/招聘管理 |
| **营销发布** | 小红书自动运营、邮件智能回复、网页数据采集 |
| **RPA 自动化** | 浏览器自动化、飞书集成、OpenClaw 执行引擎 |

## 快速开始

### 前置要求

- **Node.js** 24+
- **pnpm** 9.0.0+

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

```bash
cp .env.example .env.local
```

编辑 `.env.local`，填写必要的环境变量（如数据库、AI API 密钥等）。

### 3. 启动开发服务

```bash
pnpm dev
```

打开浏览器访问 `http://localhost:5002`

### 4. API 测试

项目内置两套 API 测试工具：

| 方式 | 地址 | 特点 |
|------|------|------|
| **独立页面** | `http://localhost:5002/api-test.html` | 零依赖，支持跨域测试 |
| **集成页面** | `http://localhost:5002/api-test` | 与项目同构，自动读取运行配置 |

> 测试页面包含 **60+ 个 API 端点**，按模块分组，支持自定义 Base URL、Bearer Token、查询参数、请求 Body 和 Headers。

## 项目结构

```
├── src/
│   ├── app/              # Next.js App Router（页面 + API 路由）
│   ├── components/       # React 组件（shadcn/ui）
│   ├── lib/              # 工具库、数据库、API 客户端
│   └── hooks/            # React Hooks
├── public/               # 静态资源
├── scripts/              # 部署与工具脚本
├── data/                 # SQLite 数据库与种子数据
├── docs/                 # 项目文档
├── nginx/                # Nginx 配置
└── tests/                # 测试用例
```

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16 (App Router) |
| 前端 | React 19, TypeScript 5.9, Tailwind CSS 4 |
| UI 组件 | shadcn/ui, Radix UI, Lucide 图标 |
| 数据库 | SQLite (better-sqlite3), Drizzle ORM |
| 认证 | JWT (jose) + RBAC 权限 |
| AI 引擎 | 多模型支持（DeepSeek / OpenAI / Claude 等） |
| 3D 可视化 | Three.js (纯 Three.js) |
| 监控 | Sentry |
| 测试 | Vitest + Playwright |

## API 模块

项目提供 **60+ REST API 端点**，覆盖8大业务模块：

- **系统监控** — Health Check、遥测、告警、自动检查
- **认证权限** — 登录/注册、账号管理、租户、审计日志
- **AI 引擎** — 智能体管理、AI 对话、嵌入、多模型路由
- **知识库** — 知识条目、文档上传、数据源、数据提取
- **外贸业务** — 贸易统计、客户/订单/产品管理、3D看板
- **企业管理** — 组织架构、员工、考勤、招聘、账单
- **协作工作流** — 会话管理、工作流编排、任务、通知
- **营销发布** — 小红书运营、邮件智能、飞书、RPA

## 环境变量

| 变量 | 说明 | 必需 |
|------|------|------|
| `DATABASE_URL` | SQLite 数据库路径 | 是 |
| `JWT_SECRET` | JWT 签名密钥 | 是 |
| `NEXT_PUBLIC_BASE_URL` | 应用基础地址 | 是 |
| `DEEPSEEK_API_KEY` | DeepSeek API 密钥 | 否 |
| `OPENAI_API_KEY` | OpenAI API 密钥 | 否 |
| `SENTRY_DSN` | Sentry 监控 DSN | 否 |

详见 `.env.example`

## 部署

### Docker 部署

```bash
docker-compose up -d
```

### Vercel 部署

```bash
vercel --prod
```

### 手动部署

```bash
pnpm build
pnpm start
```

## 测试

```bash
# 单元测试
pnpm test

# E2E 测试
pnpm test:e2e

# 全量测试
pnpm test:all
```

## 许可证

本项目采用 **双重授权 (Dual License)** 模式：

### 开源版本 - AGPL-3.0

适用于个人学习、研究、非商业用途。如果您基于本项目进行修改或衍生，您的项目也必须以 AGPL-3.0 开源。

完整许可证请参阅 [LICENSE](LICENSE)。

### 商业授权

适用于商业用途、闭源项目、SaaS 服务等。购买商业授权后，您可以闭源使用和修改本项目，将本项目集成到您的商业产品中，提供基于本项目的 SaaS 服务而无需开源您的修改。

商业授权详情请参阅 [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)，或联系 deyizeavran@gmail.com 咨询。

---

> 让AI成为企业核心竞争力
