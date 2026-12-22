#!/bin/sh
# ============================================
# ZAEP 构建脚本（POSIX sh，Node.js 20）
# FunctionWeb nodejs20 部署契约
# - 远程 build：pnpm install --frozen-lockfile && pnpm build
# - 输出目录：dist（Next.js standalone）
# - 运行时：dist/run.sh source dist/runtime-config 然后 server.js
# ============================================
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
WEB_DIR=$(CDPATH= cd -- "${SCRIPT_DIR}/.." && pwd)
REPO_ROOT=$(CDPATH= cd -- "${WEB_DIR}/../.." && pwd)

export NEXT_TELEMETRY_DISABLED=1
export HOSTNAME="${HOSTNAME:-0.0.0.0}"
export PORT="${PORT:-8000}"

echo "[build] repo=${REPO_ROOT}"
echo "[build] web=${WEB_DIR}"
echo "[build] port=${PORT}"

cd "${WEB_DIR}"

# --- 构建期注入的密钥（从环境变量读取，脚本本身不硬编码） ---
# 平台部署时通过环境变量注入：DATABASE_URL / JWT_SECRET / ENCRYPTION_KEY /
# API_SECRET_KEY / SESSION_SECRET_KEY / PASSWORD_SALT。本地开发用 .env.local。
DB_URL="${DATABASE_URL:?DATABASE_URL must be set in environment}"
export DATABASE_URL="$DB_URL"
export PGSSLMODE="${PGSSLMODE:-require}"
export PGSSL_REJECT_UNAUTHORIZED="${PGSSL_REJECT_UNAUTHORIZED:-false}"

export JWT_SECRET="${JWT_SECRET:?JWT_SECRET must be set in environment}"
export ENCRYPTION_KEY="${ENCRYPTION_KEY:?ENCRYPTION_KEY must be set in environment}"
export API_SECRET_KEY="${API_SECRET_KEY:?API_SECRET_KEY must be set in environment}"
export SESSION_SECRET_KEY="${SESSION_SECRET_KEY:?SESSION_SECRET_KEY must be set in environment}"
export PASSWORD_SALT="${PASSWORD_SALT:?PASSWORD_SALT must be set in environment}"

# 可选：S3 / Embedding 等（当前未配置，先留空）
export S3_ENDPOINT=''
export S3_ACCESS_KEY=''
export S3_SECRET_KEY=''
export S3_BUCKET=''
export EMBEDDING_API_URL=''
export OLLAMA_BASE_URL=''

# --- 安装依赖 + 构建 ---
export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
echo "[build] step=install start"
# 官方源偶发不可达时切镜像重试，避免构建在安装阶段直接失败
pnpm install --frozen-lockfile --registry='https://registry.npmjs.org/' \
  || pnpm install --frozen-lockfile --registry='https://registry.npmmirror.com/'
echo "[build] step=install done"
echo "[build] step=next-build start"
pnpm build
echo "[build] step=next-build done"

# --- 打包 standalone 到 dist/ ---
rm -rf dist
mkdir -p dist

STANDALONE="${WEB_DIR}/.next/standalone/apps/web"

# Next standalone 目录结构：.next/standalone/apps/web/
# 包含 server.js、static/、public/、package.json
if [ -d "${STANDALONE}" ]; then
  cp -R "${STANDALONE}/." dist/
else
  echo "[build] ERROR: standalone not found at ${STANDALONE}"
  exit 1
fi

# 复制根 .next/static（standalone 里不包含，必须手动复制）
if [ -d "${WEB_DIR}/.next/static" ]; then
  mkdir -p dist/.next
  cp -R "${WEB_DIR}/.next/static" dist/.next/static
fi

# 复制 public/
if [ -d "${WEB_DIR}/public" ]; then
  cp -R "${WEB_DIR}/public" dist/public
fi

# 复制根配置文件（next.config.js 等可能被 standalone 引用）
if [ -f "${WEB_DIR}/next.config.mjs" ]; then
  cp "${WEB_DIR}/next.config.mjs" dist/next.config.mjs
fi
if [ -f "${WEB_DIR}/next.config.js" ]; then
  cp "${WEB_DIR}/next.config.js" dist/next.config.js
fi
if [ -f "${WEB_DIR}/postcss.config.js" ]; then
  cp "${WEB_DIR}/postcss.config.js" dist/postcss.config.js
fi
if [ -f "${WEB_DIR}/tailwind.config.ts" ]; then
  cp "${WEB_DIR}/tailwind.config.ts" dist/tailwind.config.ts
fi

# --- 生成 runtime-config（run.sh source 它） ---
# 密钥从当前 shell 环境变量取值（上面已 export），不硬编码进脚本。
cat > dist/runtime-config << RTEOF
DATABASE_URL='${DB_URL}'
PGSSLMODE=${PGSSLMODE}
PGSSL_REJECT_UNAUTHORIZED=${PGSSL_REJECT_UNAUTHORIZED}
JWT_SECRET='${JWT_SECRET}'
ENCRYPTION_KEY='${ENCRYPTION_KEY}'
API_SECRET_KEY='${API_SECRET_KEY}'
SESSION_SECRET_KEY='${SESSION_SECRET_KEY}'
PASSWORD_SALT='${PASSWORD_SALT}'
HOSTNAME=0.0.0.0
PORT=8000
RTEOF
chmod 644 dist/runtime-config

# --- 生成 run.sh ---
cat > dist/run.sh << 'RUNEOF'
#!/bin/sh
set -eu
cd "$(dirname "$0")"

# source runtime-config（dist/runtime-config 由 build.sh 生成）
if [ -f ./runtime-config ]; then
  set -a
  . ./runtime-config
  set +a
fi

# 兼容老版本 next standalone 入口
ENTRY="./server.js"
if [ ! -f "${ENTRY}" ] && [ -f "./.next/standalone/apps/web/server.js" ]; then
  ENTRY="./.next/standalone/apps/web/server.js"
fi

exec node "${ENTRY}"
RUNEOF
chmod 755 dist/run.sh

echo "[build] done. dist/ contents:"
ls -la dist/
