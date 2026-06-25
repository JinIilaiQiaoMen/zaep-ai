[部分实现]

# 开发指南

## 环境要求

- Node.js 20+
- pnpm 8+
- PostgreSQL 15+

## 快速开始

### 1. 克隆项目

```bash
git clone <repository-url>
cd zaep
```

### 2. 安装依赖

```bash
pnpm install
```

### 3. 配置环境变量

创建 `.env.local` 文件：

```env
# 数据库
DATABASE_URL=postgresql://user:password@localhost:5432/zaep

# AI
COZE_API_KEY=your-api-key

# 其他
COZE_WORKSPACE_PATH=/workspace/projects
DEPLOY_RUN_PORT=5000
```

### 4. 启动开发服务

```bash
coze dev
```

访问 http://localhost:5000

### 5. 构建生产版本

```bash
coze build
coze start
```

---

## 项目结构

```
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/               # API Routes
│   │   ├── [module]/          # 功能模块页面
│   │   └── layout.tsx         # 根布局
│   ├── components/            # React 组件
│   │   ├── ui/               # shadcn/ui 组件
│   │   └── layout/           # 布局组件
│   ├── lib/                   # 工具库
│   └── storage/              # 数据存储层
├── docs/                      # 项目文档
├── public/                    # 静态资源
└── scripts/                   # 脚本文件
```

---

## 开发规范

### 命名规范

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件名 | kebab-case | `user-profile.tsx` |
| 组件名 | PascalCase | `UserProfile` |
| 函数名 | camelCase | `getUserProfile` |
| 常量 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT` |
| CSS类 | kebab-case | `user-profile-card` |

### 目录规范

```
feature/
├── page.tsx           # 页面组件
├── components/        # 页面专用组件
│   ├── Header.tsx
│   └── List.tsx
├── hooks/            # 页面专用 Hooks
│   └── useFeature.ts
├── types.ts          # 类型定义
└── utils.ts          # 工具函数
```

### API 路由规范

```
api/
├── resources/
│   ├── route.ts       # GET, POST
│   └── [id]/
│       └── route.ts   # GET, PUT, DELETE
```

### 组件规范

```tsx
// 组件文件结构
import { FC } from 'react';

interface Props {
  title: string;
  onClick?: () => void;
}

export const Component: FC<Props> = ({ title, onClick }) => {
  return (
    <div className="component">
      <h1>{title}</h1>
      <button onClick={onClick}>Click</button>
    </div>
  );
};
```

---

## 常用命令

### 开发

```bash
# 启动开发服务
coze dev

# 类型检查
npx tsc --noEmit

# 代码格式化
pnpm lint
```

### 数据库

```bash
# 生成迁移
pnpm drizzle-kit generate

# 执行迁移
pnpm drizzle-kit migrate

# 查看数据库
pnpm drizzle-kit studio
```

---

## 调试技巧

### 1. 日志调试

```typescript
// 使用结构化日志
console.log('[Module]', 'Action:', data);
console.error('[Module] Error:', error);
```

### 2. API 调试

```bash
# 使用 curl 测试
curl -X POST http://localhost:5000/api/endpoint \
  -H "Content-Type: application/json" \
  -d '{"key": "value"}'
```

### 3. 数据库调试

```sql
-- 查看最近记录
SELECT * FROM table_name ORDER BY created_at DESC LIMIT 10;
```

---

## 常见问题

### Q: 端口被占用？
```bash
# 查看端口占用
ss -tuln | grep 5000

# 杀死进程
kill -9 <pid>
```

### Q: 数据库连接失败？
检查 `.env.local` 中的 `DATABASE_URL` 配置。

### Q: Playwright 启动失败？
确保已安装浏览器依赖：
```bash
npx playwright install chromium
```

---

## 部署流程

### 1. 构建

```bash
coze build
```

### 2. 启动

```bash
coze start
```

### 3. 健康检查

```bash
curl http://localhost:5000/api/health
```
