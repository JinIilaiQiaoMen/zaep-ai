# ============================================
# 智元企业AI中台（ZAEP）生产镜像
# Node.js 20（node:20-bookworm-slim）+ pnpm 9.15.9 + monorepo 多阶段构建
# 运行产物：Next.js standalone（server.js 位于 apps/web/server.js）
# ============================================

# --------------------------------------------
# 阶段 1：deps —— 按 lockfile 安装 workspace 依赖
# --------------------------------------------
FROM node:20-bookworm-slim AS deps

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0

# better-sqlite3 仅为一次性导入工具的开发依赖，但其原生模块安装时仍需编译工具链
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# corepack 固定 pnpm 9.15.9，与根 apps/web package.json 的 packageManager 一致
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

# monorepo：只复制 workspace 清单以最大化层缓存
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/package.json

RUN pnpm install --frozen-lockfile

# --------------------------------------------
# 阶段 2：builder —— 构建 Next.js standalone
# --------------------------------------------
FROM node:20-bookworm-slim AS builder

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

# 复用 deps 阶段安装的 workspace 依赖
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=deps /app/package.json ./package.json
COPY --from=deps /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=deps /app/apps/web/package.json ./apps/web/package.json

# 仅复制构建所需源码，避免宿主机 node_modules/.next/data 进入构建层
COPY tsconfig.base.json ./
COPY apps/web/tsconfig.json ./apps/web/tsconfig.json
COPY apps/web/next-env.d.ts ./apps/web/next-env.d.ts
COPY apps/web/next.config.ts ./apps/web/next.config.ts
COPY apps/web/postcss.config.mjs ./apps/web/postcss.config.mjs
COPY apps/web/instrumentation.ts ./apps/web/instrumentation.ts
COPY apps/web/instrumentation-client.ts ./apps/web/instrumentation-client.ts
COPY apps/web/sentry.config.ts ./apps/web/sentry.config.ts
COPY apps/web/sentry.edge.config.ts ./apps/web/sentry.edge.config.ts
COPY apps/web/sentry.server.config.ts ./apps/web/sentry.server.config.ts
COPY apps/web/drizzle.config.ts ./apps/web/drizzle.config.ts
COPY apps/web/drizzle ./apps/web/drizzle
COPY apps/web/scripts ./apps/web/scripts
COPY apps/web/public ./apps/web/public
COPY apps/web/src ./apps/web/src

WORKDIR /app/apps/web

RUN pnpm build

# --------------------------------------------
# 阶段 3：runner —— 仅含 standalone 运行产物，非 root（uid 1001）
# --------------------------------------------
FROM node:20-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8000

RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs --create-home --shell /usr/sbin/nologin nextjs

# outputFileTracingRoot 为仓库根，standalone 内 server.js 位于 apps/web/server.js，
# 并包含运行所需的 node_modules；静态资源与 public 需单独复制。
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

USER nextjs

EXPOSE 8000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["sh", "-c", "exec node apps/web/server.js"]

# --------------------------------------------
# 阶段 4：migrate —— 一次性版本化迁移（不进入 Web 请求路径）
# p6 依赖：需提供独立 CLI apps/web/scripts/migrate-postgres.mjs，
# 复用 src/lib/db/postgres-migrations.ts 的 advisory lock + checksum 版本化入口。
# CLI 落地前迁移服务会失败并阻断 Web 启动，这是有意的 fail-fast。
# --------------------------------------------
FROM builder AS migrate

WORKDIR /app/apps/web

ENV NODE_ENV=production

CMD ["node", "scripts/migrate-postgres.mjs"]

# --------------------------------------------
# 阶段 5：runner-browser —— 常驻容器，含 Chromium（RPA / 爬虫）
#
# 与 runner 的唯一差异是基础镜像：Playwright 官方镜像已预装 Chromium 与系统依赖，
# 因此 RPA 登录、网页采集、扫码登录可在该容器内真实执行。
#
# 启用方式（二选一）：
#   docker build -f apps/web/Dockerfile --target runner-browser -t zaep-app:browser .
#   docker compose --profile browser up -d zaep-app-browser
#
# 注意：
#   - 镜像体积约 2.5 GB，且需要能从 mcr.microsoft.com 拉取。
#   - 仅适用于自托管常驻环境；云函数形态无法使用该镜像。
# --------------------------------------------
FROM mcr.microsoft.com/playwright:v1.58.2-noble AS runner-browser

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=8000 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public
COPY --from=builder /app/apps/web/scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["sh", "-c", "exec node apps/web/server.js"]
