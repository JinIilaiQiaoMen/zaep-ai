[部分实现]

# 项目配置文件清单

本文档列出智元企业AI中台（ZAEP）项目所有的配置文件及其用途。

---

## 📋 配置文件总览

### 核心配置文件（必须）

| 文件名 | 用途 | 重要性 | 是否包含敏感信息 |
|--------|------|--------|-----------------|
| `.env` | 环境变量配置 | ⭐⭐⭐ | 🔴 是（不提交到 Git） |
| `.env.example` | 环境变量模板 | ⭐⭐⭐ | 🟢 否 |
| `package.json` | NPM 依赖配置 | ⭐⭐⭐ | 🟢 否 |
| `tsconfig.json` | TypeScript 配置 | ⭐⭐⭐ | 🟢 否 |
| `next.config.ts` | Next.js 配置 | ⭐⭐⭐ | 🟢 否 |

### Docker 配置文件

| 文件名 | 用途 | 重要性 |
|--------|------|--------|
| `Dockerfile` | Docker 镜像构建配置 | ⭐⭐⭐ |
| `docker-compose.yml` | Docker Compose 编排配置 | ⭐⭐⭐ |
| `.dockerignore` | Docker 构建忽略文件 | ⭐⭐ |

### 样式配置文件

| 文件名 | 用途 | 重要性 |
|--------|------|--------|
| `tailwind.config.ts` | Tailwind CSS 配置 | ⭐⭐ |
| `postcss.config.mjs` | PostCSS 配置 | ⭐⭐ |
| `components.json` | shadcn/ui 组件配置 | ⭐⭐ |

### 代码质量配置文件

| 文件名 | 用途 | 重要性 |
|--------|------|--------|
| `eslint.config.mjs` | ESLint 配置 | ⭐⭐ |
| `.prettierrc` | Prettier 配置 | ⭐ |

### Git 配置文件

| 文件名 | 用途 | 重要性 |
|--------|------|--------|
| `.gitignore` | Git 忽略文件配置 | ⭐⭐⭐ |

### 其他配置文件

| 文件名 | 用途 | 重要性 |
|--------|------|--------|
| `.coze` | Coze CLI 配置 | ⭐⭐⭐ |
| `README.md` | 项目说明文档 | ⭐⭐ |
| `LICENSE` | 开源许可证 | ⭐ |

---

## 🔧 配置文件详解

### 1. 环境变量配置 (`.env`)

**位置**: 项目根目录
**用途**: 存储所有敏感信息和环境相关配置

**示例内容**:
```bash
# 应用配置
NODE_ENV=production
PORT=5000
NEXT_PUBLIC_APP_NAME=智元企业AI中台

# 数据库
DATABASE_URL=postgresql://zaep:password@localhost:5432/zaep_db

# Redis
REDIS_URL=redis://localhost:6379

# AI 服务
ARK_API_KEY=your_ark_api_key
DEEPSEEK_API_KEY=your_deepseek_api_key

# JWT
JWT_SECRET=your_jwt_secret
```

**注意事项**:
- ⚠️ **绝不要提交到 Git**
- ⚠️ **生产环境使用强密码**
- ✅ 基于 `.env.example` 创建

---

### 2. 环境变量模板 (`.env.example`)

**位置**: 项目根目录
**用途**: 环境变量模板，用于参考和初始化

**注意事项**:
- ✅ 提交到 Git
- ✅ 不包含真实密钥
- ✅ 包含所有必需变量的说明

---

### 3. Docker 配置文件

#### Dockerfile

**位置**: 项目根目录
**用途**: 定义 Docker 镜像构建过程

**关键配置**:
```dockerfile
# 构建阶段
FROM node:18-alpine AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm && pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

# 运行阶段
FROM node:18-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 5000
CMD ["node", "server.js"]
```

#### docker-compose.yml

**位置**: 项目根目录
**用途**: 定义多容器 Docker 应用

**关键服务**:
```yaml
services:
  zaep-app:
    build: .
    ports:
      - "5000:5000"
    environment:
      - NODE_ENV=production
    depends_on:
      - postgres
      - redis
      
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: zaep_db
      POSTGRES_USER: zaep
      POSTGRES_PASSWORD: password
    volumes:
      - postgres_data:/var/lib/postgresql/data
      
  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
```

---

### 4. TypeScript 配置 (`tsconfig.json`)

**位置**: 项目根目录
**用途**: TypeScript 编译配置

**关键配置**:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
```

---

### 5. Next.js 配置 (`next.config.ts`)

**位置**: 项目根目录
**用途**: Next.js 框架配置

**关键配置**:
```typescript
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  images: {
    domains: ['localhost', 'your-domain.com'],
  },
  env: {
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  },
};

export default nextConfig;
```

---

### 6. Tailwind CSS 配置 (`tailwind.config.ts`)

**位置**: 项目根目录
**用途**: Tailwind CSS 样式配置

**关键配置**:
```typescript
import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
      },
    },
  },
  plugins: [],
};

export default config;
```

---

### 7. Coze CLI 配置 (`.coze`)

**位置**: 项目根目录
**用途**: Coze 平台部署配置

**关键配置**:
```toml
[project]
requires = ["nodejs-24"]

[dev]
build = ["pnpm", "install"]
run = ["pnpm", "run", "dev"]

[deploy]
build = ["pnpm", "run", "build"]
run = ["pnpm", "run", "start"]
```

---

## 📦 部署脚本

### scripts/install.sh

**用途**: 一键安装脚本，自动安装所有依赖服务

**功能**:
- 检测操作系统
- 安装 Node.js、pnpm、Docker、PostgreSQL、Redis
- 初始化数据库
- 配置环境变量
- 启动服务

### scripts/init-db.sql

**用途**: 数据库初始化 SQL 脚本

**功能**:
- 创建数据库扩展
- 初始化表结构
- 插入初始数据

### scripts/build.sh

**用途**: 构建脚本

**执行步骤**:
1. 安装依赖
2. 运行类型检查
3. 运行代码检查
4. 构建生产版本

### scripts/start.sh

**用途**: 启动脚本

**执行步骤**:
1. 检查环境变量
2. 检查数据库连接
3. 启动应用服务

---

## 🔒 安全配置检查清单

在部署前，请确认以下配置：

### 环境变量
- [ ] `.env` 文件未被提交到 Git
- [ ] 所有密钥已替换为真实值
- [ ] JWT_SECRET 使用强随机字符串（至少 32 字符）
- [ ] 数据库密码足够复杂

### Docker 配置
- [ ] 生产环境不使用默认密码
- [ ] 敏感信息通过环境变量传递
- [ ] 数据卷正确配置

### 网络安全
- [ ] 只开放必要端口（5000）
- [ ] 数据库端口（5432）不对外开放
- [ ] Redis 端口（6379）不对外开放

### 日志配置
- [ ] 生产环境 `LOG_LEVEL=warn` 或 `error`
- [ ] 日志不包含敏感信息

---

## 📚 相关文档

- [部署指南](./DEPLOYMENT.md) - 完整部署流程
- [快速开始](./QUICK_START.md) - 快速上手指南
- [打包说明](./PACKAGE_README.md) - 项目打包指南
