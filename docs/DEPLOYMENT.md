[文档有误]

# 部署指南

## 快速部署（推荐新手）

### 一键安装

适用于 Ubuntu、Debian、CentOS 等Linux系统：

```bash
# 下载并运行安装脚本
curl -fsSL https://raw.githubusercontent.com/your-org/zaep/main/scripts/install.sh | bash
```

安装完成后访问 `http://服务器IP:5000`

---

## Docker 部署

### 前置条件

- Docker 20.0+
- Docker Compose 2.0+

### 部署步骤

```bash
# 1. 克隆项目
git clone https://github.com/your-org/zaep.git
cd zaep

# 2. 配置环境变量
cp .env.example .env

# 编辑 .env 文件，填写以下必填项：
# - COZE_API_KEY: AI服务密钥
# - POSTGRES_PASSWORD: 数据库密码（建议修改）

# 3. 启动服务
docker-compose up -d

# 4. 查看日志
docker-compose logs -f

# 5. 检查状态
docker-compose ps
```

### 访问应用

- HTTP: `http://localhost:5000`
- 如配置了Nginx: `http://localhost`

---

## 手动部署

### 环境要求

| 软件 | 版本 |
|------|------|
| Node.js | >= 18.0.0 |
| pnpm | >= 8.0.0 |
| PostgreSQL | >= 14.0 |

### 安装步骤

```bash
# 1. 安装 Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. 安装 pnpm
npm install -g pnpm

# 3. 安装 PostgreSQL
sudo apt-get install postgresql postgresql-contrib

# 4. 创建数据库
sudo -u postgres psql
CREATE DATABASE zaep;
CREATE USER zaep WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE zaep TO zaep;
\q

# 5. 克隆项目
git clone https://github.com/your-org/zaep.git
cd zaep

# 6. 安装依赖
pnpm install

# 7. 配置环境变量
cp .env.example .env
# 编辑 .env 文件

# 8. 初始化数据库
pnpm db:push

# 9. 构建项目
pnpm build

# 10. 启动服务
pnpm start
```

---

## 环境变量配置

### 必填配置

| 变量 | 说明 | 示例 |
|------|------|------|
| DATABASE_URL | 数据库连接 | postgresql://user:pass@localhost:5432/zaep |
| COZE_API_KEY | AI服务密钥 | your_api_key |
| ENCRYPTION_KEY | 加密密钥(32字节) | your-32-bytes-key |

### 可选配置

| 变量 | 说明 |
|------|------|
| S3_ACCESS_KEY_ID | 对象存储 |
| S3_SECRET_ACCESS_KEY | 对象存储 |
| REDIS_URL | Redis缓存 |

---

## 常见问题

### Q: 数据库连接失败？

检查 PostgreSQL 服务状态：
```bash
sudo systemctl status postgresql
```

检查连接配置是否正确。

### Q: AI功能不工作？

确保已配置 `COZE_API_KEY` 环境变量。

### Q: Playwright 浏览器问题？

Docker 镜像已包含 Playwright。如手动部署，需运行：
```bash
pnpm exec playwright install
```

---

## 常用命令

```bash
# Docker
docker-compose up -d          # 启动
docker-compose down           # 停止
docker-compose logs -f        # 查看日志
docker-compose restart        # 重启

# 手动部署
pnpm dev                      # 开发模式
pnpm build                    # 构建
pnpm start                    # 生产运行
```

---

## 技术支持

如遇问题，请提交 [Issue](https://github.com/your-org/zaep/issues)
