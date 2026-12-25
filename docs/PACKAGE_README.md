[部分实现]

# 📦 ZAEP 项目部署包说明

## 📋 目录结构

```
zaep-deployment/
├── 📁 源代码
│   ├── src/                    # Next.js 应用源码
│   │   ├── app/               # App Router 路由和页面
│   │   ├── components/        # React 组件库
│   │   ├── lib/               # 工具库和核心逻辑
│   │   ├── storage/           # 数据存储层
│   │   ├── config/            # 配置文件
│   │   └── types/             # TypeScript 类型定义
│   ├── data/                   # 数据文件
│   ├── public/                 # 静态资源
│   └── docs/                   # 项目文档
│
├── 📁 配置文件
│   ├── .env.example           # 环境变量模板 ⭐
│   ├── Dockerfile             # Docker 镜像构建配置 ⭐
│   ├── docker-compose.yml     # Docker Compose 编排 ⭐
│   ├── .dockerignore          # Docker 忽略文件
│   ├── package.json           # NPM 依赖配置
│   ├── tsconfig.json          # TypeScript 配置
│   ├── next.config.ts         # Next.js 配置
│   ├── tailwind.config.ts     # Tailwind CSS 配置
│   ├── components.json        # shadcn/ui 配置
│   └── .coze                  # Coze CLI 配置
│
├── 📁 部署脚本
│   ├── scripts/
│   │   ├── install.sh         # 一键安装脚本 ⭐
│   │   ├── init-db.sql        # 数据库初始化 ⭐
│   │   ├── build.sh           # 构建脚本
│   │   ├── start.sh           # 启动脚本
│   │   ├── deploy-docker.sh   # Docker 部署脚本
│   │   ├── deploy-vercel.sh   # Vercel 部署脚本
│   │   ├── docker-entrypoint.sh # Docker 入口脚本
│   │   ├── prepare.sh         # 环境准备脚本
│   │   └── dev.sh             # 开发环境脚本
│   └── 📁 CI/CD
│       └── .github/
│           └── workflows/     # GitHub Actions 工作流
│
└── 📁 文档
    ├── README.md              # 项目说明
    ├── DEPLOYMENT.md          # 部署指南 ⭐
    ├── QUICK_START.md         # 快速开始
    ├── INTEGRATION_GUIDE.md   # 集成指南
    └── AGENTS.md              # 开发者文档
```

---

## ⚙️ 环境要求

### 运行环境
| 组件 | 版本要求 | 说明 |
|------|---------|------|
| Node.js | 18.17+ | 推荐使用 LTS 版本 |
| pnpm | 8.0+ | 必须使用 pnpm，不支持 npm/yarn |
| PostgreSQL | 15+ | 主数据库 |
| Redis | 7.0+ | 缓存和会话管理 |

### AI 服务（至少配置一个）
| 服务 | 用途 | 获取方式 |
|------|------|---------|
| 豆包大模型 | AI 对话/推理 | [火山引擎](https://console.volcengine.com/ark) |
| DeepSeek | AI 对话/推理 | [DeepSeek 官网](https://platform.deepseek.com/) |
| Kimi | AI 对话/推理 | [Moonshot AI](https://platform.moonshot.cn/) |
| OpenAI | AI 对话/推理 | [OpenAI Platform](https://platform.openai.com/) |

### 可选服务
| 服务 | 用途 |
|------|------|
| 对象存储 | 文件上传/存储 |
| 知识库服务 | RAG 文档检索 |

---

## 🔧 配置文件详解

### 1. 环境变量配置 (`.env`)

```bash
# ============================================
# 核心配置 - 必填项
# ============================================

# 应用配置
NODE_ENV=production
PORT=5000
NEXT_PUBLIC_APP_NAME=智元企业AI中台
NEXT_PUBLIC_APP_URL=https://your-domain.com

# 数据库配置
DATABASE_URL=postgresql://zaep:password@localhost:5432/zaep_db

# Redis 配置
REDIS_URL=redis://localhost:6379

# ============================================
# AI 服务配置 - 至少配置一个
# ============================================

# 豆包大模型（推荐）
ARK_API_KEY=your_ark_api_key
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
ARK_MODEL_ID=your_model_endpoint_id

# DeepSeek
DEEPSEEK_API_KEY=your_deepseek_api_key
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1

# Kimi
KIMI_API_KEY=your_kimi_api_key
KIMI_BASE_URL=https://api.moonshot.cn/v1

# OpenAI
OPENAI_API_KEY=your_openai_api_key
OPENAI_BASE_URL=https://api.openai.com/v1

# ============================================
# 认证配置
# ============================================

# JWT 密钥（生产环境请使用强密码）
JWT_SECRET=your_super_secret_jwt_key_at_least_32_chars
JWT_EXPIRES_IN=7d

# 开发环境跳过认证（生产环境设为 false）
SKIP_AUTH=false

# ============================================
# 对象存储配置（可选）
# ============================================

# AWS S3 兼容存储
S3_ACCESS_KEY_ID=your_access_key
S3_SECRET_ACCESS_KEY=your_secret_key
S3_BUCKET=zaep-files
S3_REGION=cn-north-1
S3_ENDPOINT=https://s3.cn-north-1.amazonaws.com

# ============================================
# 知识库配置（可选）
# ============================================

KNOWLEDGE_BASE_ENABLED=true

# ============================================
# 日志配置
# ============================================

LOG_LEVEL=info
LOG_FORMAT=json

# ============================================
# 监控配置（可选）
# ============================================

# Sentry 错误监控
SENTRY_DSN=your_sentry_dsn

# Prometheus 指标
METRICS_ENABLED=true
METRICS_PORT=9090
```

### 2. Docker Compose 配置

`docker-compose.yml` 已包含以下服务：
- **zaep-app**: 主应用服务（端口 5000）
- **postgres**: PostgreSQL 数据库（端口 5432）
- **redis**: Redis 缓存（端口 6379）

### 3. 数据库初始化

`scripts/init-db.sql` 会自动：
- 创建必要的数据库扩展
- 设置默认时区
- 初始化基础数据

---

## 🚀 部署方式

### 方式一：Docker 部署（推荐）

```bash
# 1. 克隆项目
git clone <repository-url> zaep
cd zaep

# 2. 复制并配置环境变量
cp .env.example .env
nano .env  # 编辑配置

# 3. 一键部署
docker-compose up -d

# 4. 查看日志
docker-compose logs -f zaep-app
```

### 方式二：脚本安装

```bash
# 1. 下载项目
wget <repository-archive>
tar -xzf zaep.tar.gz
cd zaep

# 2. 运行安装脚本
chmod +x scripts/install.sh
sudo ./scripts/install.sh

# 3. 按提示完成配置
```

### 方式三：手动部署

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量
cp .env.example .env
nano .env

# 3. 初始化数据库
psql -U postgres -f scripts/init-db.sql

# 4. 构建项目
pnpm run build

# 5. 启动服务
pnpm run start
```

---

## 📦 打包清单

### 必须包含的文件

#### 源代码
- [x] `src/` - 完整源代码目录
- [x] `data/` - 数据文件
- [x] `public/` - 静态资源

#### 配置文件
- [x] `.env.example` - 环境变量模板
- [x] `Dockerfile` - Docker 构建配置
- [x] `docker-compose.yml` - 容器编排配置
- [x] `.dockerignore` - Docker 忽略规则
- [x] `package.json` - 依赖配置
- [x] `package-lock.json` / `pnpm-lock.yaml` - 依赖锁定
- [x] `tsconfig.json` - TypeScript 配置
- [x] `next.config.ts` - Next.js 配置
- [x] `tailwind.config.ts` - Tailwind 配置
- [x] `components.json` - shadcn/ui 配置
- [x] `postcss.config.mjs` - PostCSS 配置
- [x] `.eslintrc` / `eslint.config.mjs` - ESLint 配置
- [x] `.coze` - Coze CLI 配置

#### 部署脚本
- [x] `scripts/install.sh` - 一键安装
- [x] `scripts/init-db.sql` - 数据库初始化
- [x] `scripts/build.sh` - 构建脚本
- [x] `scripts/start.sh` - 启动脚本
- [x] `scripts/deploy-docker.sh` - Docker 部署
- [x] `scripts/docker-entrypoint.sh` - Docker 入口

#### 文档
- [x] `README.md` - 项目说明
- [x] `DEPLOYMENT.md` - 部署指南
- [x] `QUICK_START.md` - 快速开始
- [x] `AGENTS.md` - 开发者文档
- [x] `INTEGRATION_GUIDE.md` - 集成指南

#### CI/CD（可选）
- [x] `.github/workflows/` - GitHub Actions

### 不应包含的文件

- [ ] `.env` - 实际环境变量（包含敏感信息）
- [ ] `node_modules/` - 依赖目录（通过 pnpm install 生成）
- [ ] `.next/` - 构建产物（通过 pnpm build 生成）
- [ ] `dist/` - 构建产物
- [ ] `*.log` - 日志文件
- [ ] `.DS_Store` - 系统文件
- [ ] `.git/` - Git 历史（通常不需要）

---

## 🔒 安全检查清单

部署前请确认：

- [ ] 已修改所有默认密码
- [ ] JWT_SECRET 使用强随机字符串（至少 32 字符）
- [ ] 数据库密码足够复杂
- [ ] 生产环境 `SKIP_AUTH=false`
- [ ] API Key 未暴露在前端代码中
- [ ] `.env` 文件已添加到 `.gitignore`
- [ ] 敏感端口未对外开放（仅开放 80/443）

---

## 📊 部署验证

### 1. 健康检查

```bash
# 应用健康检查
curl http://localhost:5000/api/health

# 预期响应
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "version": "1.0.0"
}
```

### 2. 数据库连接

```bash
# 检查数据库连接
docker exec -it zaep-postgres psql -U zaep -d zaep_db -c "SELECT version();"
```

### 3. Redis 连接

```bash
# 检查 Redis 连接
docker exec -it zaep-redis redis-cli ping
# 预期响应: PONG
```

### 4. AI 服务

```bash
# 测试 AI 对话接口
curl -X POST http://localhost:5000/api/ai/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"你好"}]}'
```

---

## 🛠️ 常见问题

### Q1: 端口被占用怎么办？

```bash
# 查看端口占用
lsof -i:5000

# 修改 docker-compose.yml 中的端口映射
ports:
  - "5001:5000"  # 改为其他端口
```

### Q2: 数据库连接失败？

检查以下项：
1. PostgreSQL 服务是否启动
2. DATABASE_URL 格式是否正确
3. 防火墙是否开放 5432 端口
4. 数据库用户是否有足够权限

### Q3: AI 调用失败？

检查以下项：
1. API Key 是否正确配置
2. 账户余额是否充足
3. 网络是否能访问 AI 服务
4. 检查日志 `/app/work/logs/bypass/app.log`

### Q4: 构建失败？

```bash
# 清理缓存重新构建
rm -rf .next node_modules pnpm-lock.yaml
pnpm install
pnpm run build
```

---

## 📞 技术支持

- **文档**: 查看 `docs/` 目录获取详细文档
- **问题反馈**: 提交 GitHub Issue
- **开发者指南**: 参考 `AGENTS.md`

---

## 📜 版本历史

| 版本 | 日期 | 变更说明 |
|------|------|---------|
| v1.0.0 | 2024-01 | 初始版本发布 |

---

**打包时间**: $(date)
**打包版本**: v1.0.0
