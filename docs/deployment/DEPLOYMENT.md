[文档有误]

# 部署指南

本文档提供了将智元企业AI中台（ZAEP）部署到不同平台的完整指南。

## 目录

- [快速开始](#快速开始)
- [项目打包](#项目打包)
- [环境变量配置](#环境变量配置)
- [Vercel 部署](#vercel-部署推荐)
- [Netlify 部署](#netlify-部署)
- [Docker 部署](#docker-部署)
- [云服务器部署](#云服务器部署)
- [部署前检查清单](#部署前检查清单)
- [故障排查](#故障排查)

---

## 快速开始

### 部署方案对比

| 需求场景 | 推荐平台 | 成本 | 难度 |
|---------|---------|------|------|
| 快速上线，无需运维 | **Vercel** | 免费版充足 | ⭐ 简单 |
| 需要更多自定义 | **Netlify** | 免费版充足 | ⭐ 简单 |
| 需要完全控制 | **Docker + 云服务器** | 按需付费 | ⭐⭐⭐ 中等 |

### 一键部署准备（10分钟）

需要以下服务的账号（全部免费）：

| 服务 | 用途 | 获取方式 |
|------|------|---------|
| **GitHub** | 代码托管 | https://github.com |
| **Vercel** | 网页托管 | https://vercel.com |
| **Supabase** | PostgreSQL 数据库 | https://supabase.com |
| **Coze** | AI 模型服务 | https://www.coze.cn |

---

## 项目打包

### 为什么需要打包？

在部署前，需要将项目打包为可传输的压缩包，包含所有必要的源码、配置文件和部署脚本。

### 一键打包

项目提供了自动打包脚本，可以快速生成部署包：

```bash
# 在项目根目录执行
chmod +x scripts/package.sh
./scripts/package.sh
```

### 打包内容

打包脚本会自动包含以下内容：

#### ✅ 源代码
- `src/` - 完整的应用源码
- `data/` - 数据文件
- `public/` - 静态资源

#### ✅ 配置文件
- `.env.example` - 环境变量模板
- `Dockerfile` - Docker 构建配置
- `docker-compose.yml` - 容器编排配置
- `package.json` - 依赖配置
- `tsconfig.json` - TypeScript 配置
- `next.config.ts` - Next.js 配置
- `tailwind.config.ts` - Tailwind 配置
- 其他构建配置文件

#### ✅ 部署脚本
- `scripts/install.sh` - 一键安装脚本
- `scripts/init-db.sql` - 数据库初始化
- `scripts/build.sh` - 构建脚本
- `scripts/start.sh` - 启动脚本
- `scripts/deploy-docker.sh` - Docker 部署脚本

#### ✅ 文档
- `README.md` - 项目说明
- `DEPLOYMENT.md` - 部署指南
- `docs/` - 完整文档目录

### 打包输出

脚本执行后会生成：

```
zaep-1.0.0-20240101_120000.tar.gz  # 压缩包（约 5-20MB）
```

### 手动打包

如果需要自定义打包内容：

```bash
# 创建打包目录
mkdir -p zaep-package

# 复制必要文件
cp -r src data public zaep-package/
cp -r scripts zaep-package/
cp .env.example Dockerfile docker-compose.yml package.json zaep-package/
cp tsconfig.json next.config.ts tailwind.config.ts zaep-package/
cp -r docs zaep-package/
cp README.md DEPLOYMENT.md AGENTS.md zaep-package/

# 创建压缩包
tar -czf zaep-package.tar.gz zaep-package
```

### 安全注意事项

⚠️ **打包时请注意以下安全事项：**

1. **不要包含 `.env` 文件** - 包含敏感信息
2. **不要包含 `node_modules/`** - 可通过 `pnpm install` 安装
3. **不要包含 `.next/`** - 构建产物，可重新生成
4. **不要包含日志文件** - 可能包含敏感信息
5. **确认 `.gitignore` 配置正确** - 防止意外包含敏感文件

### 打包后验证

解压并检查打包内容：

```bash
# 解压
tar -xzf zaep-*.tar.gz

# 检查内容
cd zaep-*
ls -la

# 应包含以下目录和文件
# src/  data/  public/  scripts/  docs/
# .env.example  Dockerfile  docker-compose.yml
# package.json  tsconfig.json  next.config.ts
```

---

## 环境变量配置

### 必需配置项

| 变量名 | 说明 | 示例值 | 敏感度 |
|--------|------|--------|--------|
| `DATABASE_URL` | PostgreSQL 连接字符串 | `postgresql://user:pass@host:5432/dbname` | 🔴 高 |
| `COZE_API_KEY` | Coze API 密钥 | `your-coze-api-key` | 🔴 高 |
| `COZE_LLM_API_KEY` | 大模型 API 密钥 | `your-llm-api-key` | 🔴 高 |
| `COZE_LLM_BASE_URL` | 大模型 API 地址 | `https://api.example.com` | 🟡 中 |
| `COZE_BUCKET_ENDPOINT_URL` | 对象存储端点 | `https://s3.example.com` | 🟡 中 |
| `COZE_BUCKET_NAME` | 存储桶名称 | `my-bucket` | 🟢 低 |
| `COZE_BUCKET_REGION` | 存储区域 | `us-east-1` | 🟢 低 |

### 可选配置项

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `PORT` | 服务端口 | `5000` |
| `REDIS_URL` | Redis 连接字符串 | - |
| `LOG_LEVEL` | 日志级别 | `info` |

### 获取配置值

#### Supabase 数据库
1. 访问 https://supabase.com 创建项目
2. 进入 `Settings` → `Database`
3. 复制 `Connection string`

#### Coze API
1. 访问 https://www.coze.cn
2. 进入工作区 → `设置` → `API Tokens`
3. 创建并复制 Token

#### S3 存储
1. AWS S3：创建 Bucket 和 IAM 用户
2. 阿里云 OSS：创建 AccessKey 和 Bucket
3. 腾讯云 COS：创建密钥和存储桶

---

## Vercel 部署（推荐）

### 为什么选择 Vercel？

- ✅ Next.js 官方推荐平台
- ✅ 全球 CDN 加速
- ✅ 自动 HTTPS
- ✅ 免费版：100GB 带宽/月
- ✅ 零配置部署

### 方式 1: Dashboard 部署（推荐新手）

#### Step 1: 推送代码到 GitHub

```bash
# 在项目目录下执行
git remote add origin https://github.com/YOUR_USERNAME/agent-management-system.git
git push -u origin main
```

#### Step 2: 导入到 Vercel

1. 登录 https://vercel.com
2. 点击 `Add New` → `Project`
3. 选择你的 GitHub 仓库
4. 点击 `Import`

#### Step 3: 配置环境变量

在 `Environment Variables` 部分添加所有必需变量：

| Key | Value |
|-----|-------|
| `DATABASE_URL` | Supabase 连接字符串 |
| `COZE_API_KEY` | Coze API Token |
| `COZE_LLM_API_KEY` | LLM API Key |
| `COZE_BUCKET_ENDPOINT_URL` | S3 端点 |
| `COZE_BUCKET_NAME` | Bucket 名称 |
| `COZE_BUCKET_REGION` | 区域 |

#### Step 4: 部署

点击 `Deploy` 按钮，等待 2-3 分钟完成部署。

### 方式 2: CLI 部署（推荐开发者）

```bash
# 安装 Vercel CLI
npm install -g vercel

# 登录
vercel login

# 部署
vercel --prod
```

### 自定义域名（可选）

1. 进入 `Settings` → `Domains`
2. 添加你的域名
3. 按提示配置 DNS 记录

---

## Netlify 部署

### 部署步骤

**Step 1: 连接 GitHub 仓库**

1. 登录 https://app.netlify.com/
2. 点击 `Add new site` → `Import an existing project`
3. 选择你的 GitHub 仓库

**Step 2: 配置构建设置**

```
Build command: pnpm install && pnpm build
Publish directory: .next
```

**Step 3: 添加环境变量**

进入 `Site settings` → `Environment variables`，添加所有必需变量。

**Step 4: 部署**

推送代码到 `main` 分支会自动部署。

---

## Docker 部署

### 方式 1: Docker Compose（推荐）

#### 1. 准备环境变量

```bash
cp .env.docker.example .env
nano .env  # 编辑配置
```

#### 2. 启动服务

```bash
# 构建并启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f app
```

#### 3. 访问应用

- **应用地址**: http://localhost:5000
- **数据库**: localhost:5432
- **Redis**: localhost:6379

### 方式 2: 单容器部署

```bash
# 构建镜像
docker build -t zaep:latest .

# 运行容器
docker run -d \
  --name zaep \
  -p 5000:5000 \
  --env-file .env \
  --restart unless-stopped \
  zaep:latest
```

### 方式 3: 推送到 Docker Hub

```bash
# 登录
docker login

# 标记镜像
docker tag zaep:latest your-username/zaep:latest

# 推送
docker push your-username/zaep:latest
```

---

## 云服务器部署

### 推荐云服务商

| 服务商 | 适合场景 | 价格区间 |
|--------|---------|---------|
| **阿里云** | 国内业务 | ¥50-500/月 |
| **腾讯云** | 国内业务 | ¥50-500/月 |
| **AWS** | 全球业务 | $5-50/月 |
| **DigitalOcean** | 简单易用 | $4-20/月 |

### 部署步骤（Ubuntu）

**Step 1: 安装 Docker**

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

**Step 2: 克隆项目**

```bash
git clone https://github.com/YOUR_USERNAME/zaep.git
cd zaep
```

**Step 3: 配置并启动**

```bash
cp .env.docker.example .env
nano .env
docker-compose up -d
```

**Step 4: 配置 Nginx 反向代理**

```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

**Step 5: 配置 HTTPS**

```bash
# 安装 Certbot
apt install certbot python3-certbot-nginx -y

# 获取证书
certbot --nginx -d yourdomain.com
```

---

## 部署前检查清单

### 系统环境检查

- [ ] 操作系统为 Linux (Ubuntu 20.04+) / macOS 10.15+ / Windows 10+
- [ ] CPU 至少 2 核心
- [ ] 内存至少 4GB
- [ ] 磁盘可用空间至少 20GB
- [ ] 已安装 Docker 20.10 或更高版本（如使用 Docker）

### 配置文件检查

- [ ] 已复制 `.env.example` 为 `.env`
- [ ] 已填写数据库连接字符串 `DATABASE_URL`
- [ ] 已填写 Coze API 配置
- [ ] 已填写对象存储配置
- [ ] 已修改默认密码（生产环境必须）

### 安全配置检查（生产环境）

- [ ] 已使用强密码
- [ ] 已配置 SSL 证书
- [ ] 已配置防火墙规则
- [ ] 已设置自动备份计划

### 网络配置检查

- [ ] 端口 5000 未被占用
- [ ] 端口 5432 未被占用（PostgreSQL）
- [ ] 端口 6379 未被占用（Redis）

---

## 故障排查

### Vercel 部署问题

**问题：构建失败**

```bash
# 检查构建日志
vercel logs

# 常见原因：
# 1. 环境变量未配置 → 检查 Dashboard
# 2. 依赖安装失败 → 检查 package.json
```

**问题：环境变量不生效**

```bash
# 重新设置环境变量
vercel env rm DATABASE_URL production
vercel env add DATABASE_URL production
vercel --prod
```

### Docker 部署问题

**问题：容器无法启动**

```bash
# 查看容器日志
docker-compose logs -f app

# 检查环境变量
docker-compose config
```

**问题：数据库连接失败**

```bash
# 检查数据库是否运行
docker-compose ps postgres

# 进入数据库容器
docker-compose exec postgres psql -U postgres -d agentdb
```

### 端口冲突

```bash
# 检查端口占用
netstat -tlnp | grep -E '5000|5432|6379'

# 修改端口映射
# 编辑 docker-compose.yml
ports:
  - "8080:5000"
```

---

## 监控和维护

### 查看资源使用

```bash
# 查看容器资源使用
docker stats

# 查看磁盘使用
df -h
```

### 备份数据

```bash
# 备份数据库
docker-compose exec postgres pg_dump -U agent_user agent_management > backup.sql

# 恢复数据库
docker-compose exec -T postgres psql -U agent_user agent_management < backup.sql
```

### 更新应用

```bash
# 拉取最新代码
git pull origin main

# 重新构建并启动
docker-compose up -d --build
```

---

## 安全建议

1. **使用强密码**：所有密钥和密码至少 32 个字符
2. **限制网络访问**：使用防火墙限制外部访问
3. **定期更新**：定期更新依赖包和 Docker 镜像
4. **启用 HTTPS**：使用 Let's Encrypt 免费证书
5. **备份策略**：定期备份数据库和配置文件

---

## 参考资源

- [Next.js 部署文档](https://nextjs.org/docs/deployment)
- [Vercel 官方文档](https://vercel.com/docs)
- [Docker 官方文档](https://docs.docker.com/)
- [Supabase 快速开始](https://supabase.com/docs/guides/getting-started)

---

**祝部署顺利！** 🚀
