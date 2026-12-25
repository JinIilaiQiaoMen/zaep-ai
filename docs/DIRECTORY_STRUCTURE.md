[部分实现]

# 项目目录结构

本文档说明智元企业AI中台（ZAEP）项目的目录结构和文件组织方式。

---

## 📁 根目录结构

```
zaep/
├── 📄 配置文件
│   ├── .babelrc              # Babel 配置
│   ├── .coze                 # Coze CLI 配置
│   ├── .dockerignore         # Docker 忽略文件
│   ├── .env                  # 环境变量（不提交）
│   ├── .env.example          # 环境变量模板
│   ├── .env.docker.example   # Docker 环境变量模板
│   ├── .env.production.example # 生产环境变量模板
│   ├── .gitignore            # Git 忽略文件
│   ├── .npmrc                # NPM 配置
│   ├── .vercelignore         # Vercel 忽略文件
│   ├── Dockerfile            # Docker 镜像构建
│   ├── docker-compose.yml    # Docker 容器编排
│   ├── components.json       # shadcn/ui 组件配置
│   ├── eslint.config.mjs     # ESLint 配置
│   ├── netlify.toml          # Netlify 部署配置
│   ├── next.config.ts        # Next.js 配置
│   ├── package.json          # NPM 依赖配置
│   ├── pnpm-lock.yaml        # pnpm 依赖锁定
│   ├── postcss.config.mjs    # PostCSS 配置
│   ├── tsconfig.json         # TypeScript 配置
│   └── vercel.json           # Vercel 部署配置
│
├── 📄 项目文件
│   ├── README.md             # 项目说明（唯一保留在根目录）
│   ├── LICENSE               # 开源许可证
│   └── next-env.d.ts         # Next.js 类型定义
│
├── 📁 src/                   # 源代码目录
├── 📁 docs/                  # 项目文档目录
├── 📁 scripts/               # 脚本和工具目录
├── 📁 data/                  # 数据文件目录
├── 📁 public/                # 静态资源目录
├── 📁 gstack/                # GStack 工具集
└── 📁 .cozeproj/             # Coze 项目配置
```

---

## 📁 docs/ - 文档目录

所有项目文档都集中在这个目录下：

```
docs/
├── 📄 核心文档
│   ├── README.md                 # 文档索引
│   ├── PROJECT_OVERVIEW.md       # 项目概览
│   ├── FEATURE_MODULES.md        # 功能模块说明
│   └── QUICK_START.md            # 快速开始指南
│
├── 📄 架构设计
│   ├── ARCHITECTURE_V2.md        # 架构设计 V2
│   ├── ARCHITECTURE_V3.md        # 架构设计 V3
│   ├── MODULE_INTERACTION_DESIGN.md  # 模块交互设计
│   └── FEASIBILITY_ANALYSIS.md   # 可行性分析
│
├── 📄 开发指南
│   ├── INTEGRATION_GUIDE.md      # 集成指南
│   ├── API_CONFIG_MODULE.md      # API 配置模块
│   ├── API_RESPONSE_GUIDE.md     # API 响应指南
│   ├── ENVIRONMENT_VARIABLES.md  # 环境变量说明
│   └── CONFIGURATION_FILES.md    # 配置文件清单
│
├── 📄 部署文档
│   ├── DEPLOYMENT.md             # 部署指南
│   ├── DEPLOYMENT_GUIDE.md       # 详细部署指南
│   └── OPEN_SOURCE_GUIDE.md      # 开源准备指南
│
├── 📄 功能文档
│   ├── AGENTCOLLAB_FRAMEWORK.md  # 智能体协作框架
│   ├── AGENT_SKILL_SPEC.md       # 智能体能力描述规范
│   ├── AI_AGENT_INTEGRATION.md   # AI 智能体集成
│   ├── MULTI_AGENT_COLLABORATION.md  # 多智能体协作
│   ├── CONVERSATION_BOX_GUIDE.md # 对话盒子指南
│   ├── OPENCLAW_INTEGRATION.md   # OpenClaw 集成
│   ├── GSTACK_INTEGRATION.md     # GStack 集成
│   └── TASK_AUTO_EXECUTE_GUIDE.md # 任务自动执行指南
│
├── 📄 模板文档
│   ├── GO_TEMPLATE.md            # Go 后端模板
│   ├── VUE_TEMPLATE.md           # Vue 前端模板
│   └── MICROSERVICE_GUIDE.md     # 微服务指南
│
├── 📁 api/                       # API 文档子目录
├── 📁 database/                  # 数据库文档子目录
├── 📁 deployment/                # 部署文档子目录
├── 📁 developer/                 # 开发者文档子目录
├── 📁 development/               # 开发日志子目录
├── 📁 fixes/                     # 修复记录子目录
└── 📁 overview/                  # 概览文档子目录
```

---

## 📁 scripts/ - 脚本目录

所有脚本和工具都集中在这个目录下：

```
scripts/
├── 📄 部署脚本
│   ├── deploy.sh             # Linux/Mac 部署脚本
│   ├── deploy.bat            # Windows 部署脚本
│   ├── deploy-docker.sh      # Docker 部署脚本
│   ├── deploy-vercel.sh      # Vercel 部署脚本
│   └── push-to-github.sh     # GitHub 推送脚本
│
├── 📄 构建和运行
│   ├── build.sh              # 构建脚本
│   ├── dev.sh                # 开发环境启动
│   ├── start.sh              # 生产环境启动
│   ├── prepare.sh            # 环境准备脚本
│   └── docker-entrypoint.sh  # Docker 入口脚本
│
├── 📄 安装和配置
│   ├── install.sh            # 一键安装脚本
│   ├── package.sh            # 项目打包脚本
│   └── validate-env.mjs      # 环境变量验证
│
├── 📄 工具脚本
│   ├── generate-api-report.ts    # API 报告生成
│   ├── migrate-api-routes.mjs    # API 路由迁移
│   ├── test-api-routes.mjs       # API 路由测试
│   └── test_toutiao.mjs          # 头条测试脚本
│
└── 📁 sql/                   # SQL 脚本子目录
    ├── init-db.sql               # 数据库初始化
    ├── init-api-configs-tables.sql  # API 配置表
    ├── init-conversation-boxes.sql  # 对话盒子表
    ├── init-crawler-tables.sql      # 爬虫表
    └── init-data-sources-tables.sql # 数据源表
```

---

## 📁 src/ - 源代码目录

```
src/
├── 📁 app/                   # Next.js App Router
│   ├── 📁 api/              # API 路由
│   └── 📁 (pages)/          # 页面组件
│
├── 📁 components/            # React 组件
│   ├── 📁 ui/               # UI 基础组件 (shadcn/ui)
│   └── 📁 layout/           # 布局组件
│
├── 📁 lib/                   # 工具库
│   ├── api-utils.ts         # API 工具
│   ├── auth.ts              # 认证工具
│   └── ...
│
├── 📁 storage/              # 数据存储层
│   └── 📁 database/         # 数据库管理
│
├── 📁 types/                # TypeScript 类型定义
│   ├── agent.ts
│   ├── task.ts
│   └── index.ts
│
└── 📁 config/               # 配置文件
```

---

## 📁 public/ - 静态资源目录

```
public/
├── 📁 images/               # 图片资源
├── 📁 icons/                # 图标资源
└── 📁 fonts/                # 字体资源
```

---

## 📁 data/ - 数据文件目录

```
data/
├── agent_configs.json       # 智能体配置
├── knowledge_bases.json     # 知识库数据
└── ...                      # 其他数据文件
```

---

## 📝 文件命名规范

### Markdown 文档
- 使用大写字母和下划线：`FEATURE_MODULES.md`
- 或使用小写字母和连字符：`cleanup-plan.md`
- 文件名应能清楚表达内容

### 脚本文件
- Shell 脚本：`deploy.sh`、`build.sh`
- 批处理脚本：`deploy.bat`
- JavaScript 脚本：`validate-env.mjs`
- TypeScript 脚本：`generate-api-report.ts`

### SQL 文件
- 初始化脚本：`init-*.sql`
- 迁移脚本：`migrate-*.sql`
- 种子数据：`seed-*.sql`

---

## 🔗 相关文档

- [AGENTS.md](./developer/AGENTS.md) - 开发者指南
- [README.md](../README.md) - 项目说明
- [QUICK_START.md](./QUICK_START.md) - 快速开始
