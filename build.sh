#!/bin/sh
# ============================================
# ZAEP 构建脚本（权威版本，仓库根 = 部署源根）
#
# 位置固定在仓库根，与 run.sh 成对，部署时直接把仓库根作为源目录，
# 不再需要把脚本复制进临时部署目录。
# WEB_DIR 显式指向 ./apps/web，不能用 dirname/.. 上跳。
#
# 要点：
# 1) 换行必须是 LF、无 BOM，否则平台解析失败。
# 2) 失败时必须把日志打到 stdout，否则平台只报 BUILD_OUTPUT_INVALID 看不到原因。
# ============================================
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT="${SCRIPT_DIR}"
WEB_DIR="${REPO_ROOT}/apps/web"
LOG_FILE="/tmp/zaep-build.log"

export NEXT_TELEMETRY_DISABLED=1
export HOSTNAME="${HOSTNAME:-0.0.0.0}"
export PORT="${PORT:-8000}"

echo "[build] repo=${REPO_ROOT}"
echo "[build] web=${WEB_DIR}"
echo "[build] port=${PORT}"
echo "[build] node=$(node -v 2>&1 || echo missing)"
echo "[build] pnpm=$(pnpm -v 2>&1 || echo missing)"
echo "[build] lockfile=$(test -f "${REPO_ROOT}/pnpm-lock.yaml" && echo yes || echo NO)"
echo "[build] next-config=$(ls "${WEB_DIR}"/next.config.* 2>/dev/null | tr '\n' ' ')"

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

# 只读演示访客（可选）：仅当三项齐全且密码 >=8 位时，应用内登录通道才启用。
# 不使用 :? 强制校验，避免未配置演示账号时阻断正常构建；脚本本身不提供默认密码。
export DEMO_GUEST_EMAIL="${DEMO_GUEST_EMAIL:-}"
export DEMO_GUEST_PASSWORD="${DEMO_GUEST_PASSWORD:-}"
export DEMO_GUEST_NAME="${DEMO_GUEST_NAME:-}"

export S3_ENDPOINT=''
export S3_ACCESS_KEY=''
export S3_SECRET_KEY=''
export S3_BUCKET=''
export EMBEDDING_API_URL=''
export OLLAMA_BASE_URL=''

# --- 安装依赖 ---
export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
echo "[build] step=install start"
if ! pnpm install --frozen-lockfile --registry='https://registry.npmjs.org/' > "${LOG_FILE}" 2>&1; then
  echo "[build] frozen install failed, retrying without frozen lockfile"
  if ! pnpm install --registry='https://registry.npmjs.org/' >> "${LOG_FILE}" 2>&1; then
    echo "[build] STEP_FAILED=install. last 120 lines:"
    tail -n 120 "${LOG_FILE}" || true
    exit 1
  fi
fi
tail -n 5 "${LOG_FILE}" || true
echo "[build] step=install done"

# --- 构建 ---
echo "[build] step=next-build start"
if ! pnpm build > "${LOG_FILE}" 2>&1; then
  echo "[build] STEP_FAILED=next-build. last 150 lines:"
  tail -n 150 "${LOG_FILE}" || true
  exit 1
fi
tail -n 20 "${LOG_FILE}" || true
echo "[build] step=next-build done"

# --- 打包 standalone 到 dist/ ---
# 关键：dist 必须放在「部署源根」，即 /workspace/dist。
# 平台把 execution_config.output_dir（"dist"）按源根解析；脚本中途 cd 到 apps/web 后
# 若在此处 mkdir dist，产物会落到 apps/web/dist，平台判定 output directory does not exist。
DIST_DIR="${REPO_ROOT}/dist"
rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}"

STANDALONE_ROOT="${WEB_DIR}/.next/standalone"

# 兼容 tracing root 推断差异：找出真正含 server.js 的目录
SERVER_JS=$(find "${STANDALONE_ROOT}" -maxdepth 5 -type f -name server.js 2>/dev/null | head -n 1)
if [ -z "${SERVER_JS}" ]; then
  echo "[build] ERROR: server.js not found under ${STANDALONE_ROOT}"
  echo "[build] actual standalone tree:"
  find "${STANDALONE_ROOT}" -maxdepth 4 2>/dev/null | head -n 60 || echo "(no standalone dir)"
  exit 1
fi

APP_STANDALONE=$(dirname "${SERVER_JS}")
echo "[build] standalone entry=${SERVER_JS}"

# 复制时必须解引用（-L）：pnpm 的 node_modules 里 next 等包是符号链接，
# 只有「在原位置」跟随链接才能读到真实内容；先 cp 再解引用时相对路径已失效，
# 会被误判为 dangling 并删掉，导致运行期 Cannot find module 'next'。
if ! cp -RL "${APP_STANDALONE}/." "${DIST_DIR}/" 2>/tmp/zaep-cp.log; then
  echo "[build] cp -RL failed, fallback to cp -R:"
  tail -n 20 /tmp/zaep-cp.log || true
  cp -R "${APP_STANDALONE}/." "${DIST_DIR}/"
fi
echo "[build] copied standalone (dereferenced)"

# 依赖位置取决于 tracing root：
# 设了 outputFileTracingRoot（monorepo 根）后，Next 把 node_modules 放在 standalone 根级，
# 而不是 apps/web 下面。只复制 apps/web 会得到「能构建、启动即 Cannot find module」的产物。
echo "[build] standalone root tree:"
ls -la "${STANDALONE_ROOT}" 2>/dev/null | head -n 15

# --- 用 pnpm deploy 生成无符号链接的 node_modules ---
# standalone 的 pnpm 符号链接布局导致 pg-types 等嵌套依赖无法解析。
# pnpm deploy 会把依赖解析成真实目录（不含符号链接、不含 .pnpm 嵌套），
# 运行时 require('pg-types') 能从顶层 node_modules 直接找到。
# 但 pnpm deploy 输出含完整 .pnpm 目录，文件数超限。
# 策略：用 pnpm deploy 生成产物，然后只把 pg 生态包平铺到顶层 node_modules。
DEPLOY_OUT="/tmp/zaep-deploy-output"
rm -rf "${DEPLOY_OUT}"
mkdir -p "${DEPLOY_OUT}"
echo "[build] running pnpm deploy --prod"
if pnpm deploy --prod --filter @zaep/web "${DEPLOY_OUT}" > /tmp/zaep-deploy.log 2>&1; then
  echo "[build] pnpm deploy done"
  # 从 deploy 输出中提取 pg 生态包到顶层 node_modules
  if [ -d "${DEPLOY_OUT}/node_modules" ]; then
    echo "[build] flattening pg ecosystem from deploy output"
    for pkg in pg pg-connection-string pg-pool pg-protocol pg-types pgpass pg-cloudflare pg-int8 postgres-array postgres-bytea postgres-date postgres-interval styled-jsx client-only react react-dom scheduler; do
      # deploy 输出的 node_modules 是平铺的，直接复制
      if [ -d "${DEPLOY_OUT}/node_modules/${pkg}" ]; then
        rm -rf "${DIST_DIR}/node_modules/${pkg}"
        cp -RL "${DEPLOY_OUT}/node_modules/${pkg}" "${DIST_DIR}/node_modules/${pkg}" 2>/dev/null \
          || cp -R "${DEPLOY_OUT}/node_modules/${pkg}" "${DIST_DIR}/node_modules/${pkg}"
        echo "[build] flattened ${pkg}"
      fi
    done
    # scoped 包单独处理
    for scoped in @next/env @swc/helpers; do
      if [ -d "${DEPLOY_OUT}/node_modules/${scoped}" ]; then
        mkdir -p "$(dirname "${DIST_DIR}/node_modules/${scoped}")"
        rm -rf "${DIST_DIR}/node_modules/${scoped}"
        cp -RL "${DEPLOY_OUT}/node_modules/${scoped}" "${DIST_DIR}/node_modules/${scoped}" 2>/dev/null \
          || cp -R "${DEPLOY_OUT}/node_modules/${scoped}" "${DIST_DIR}/node_modules/${scoped}"
        echo "[build] flattened ${scoped}"
      fi
    done
    # caniuse-lite 在 deploy 输出的 node_modules/caniuse-lite
    if [ -d "${DEPLOY_OUT}/node_modules/caniuse-lite" ]; then
      rm -rf "${DIST_DIR}/node_modules/caniuse-lite"
      cp -RL "${DEPLOY_OUT}/node_modules/caniuse-lite" "${DIST_DIR}/node_modules/caniuse-lite" 2>/dev/null \
        || cp -R "${DEPLOY_OUT}/node_modules/caniuse-lite" "${DIST_DIR}/node_modules/caniuse-lite"
      echo "[build] flattened caniuse-lite"
    fi
    # 验证 pg-types 可解析
    if ( cd "${DIST_DIR}" && node -e "require.resolve('pg-types', { paths: ['./node_modules/pg'] });" ) > /tmp/zaep-pg-check.log 2>&1; then
      echo "[build] verified pg-types resolvable from pg inside dist"
    else
      echo "[build] ERROR: pg-types not resolvable from pg inside dist:"
      cat /tmp/zaep-pg-check.log || true
      ls "${DIST_DIR}/node_modules" | grep -E "^pg" || true
      exit 1
    fi
  else
    echo "[build] WARN: pnpm deploy output has no node_modules"
  fi
else
  echo "[build] pnpm deploy failed:"
  tail -n 20 /tmp/zaep-deploy.log || true
  exit 1
fi

if [ -d "${WEB_DIR}/.next/static" ]; then
  mkdir -p "${DIST_DIR}/.next"
  cp -R "${WEB_DIR}/.next/static" "${DIST_DIR}/.next/static"
fi

if [ -d "${WEB_DIR}/public" ]; then
  cp -R "${WEB_DIR}/public" "${DIST_DIR}/public"
fi

for cfg in next.config.mjs next.config.js next.config.ts postcss.config.mjs; do
  if [ -f "${WEB_DIR}/${cfg}" ]; then
    cp "${WEB_DIR}/${cfg}" "${DIST_DIR}/${cfg}"
  fi
done

# --- 符号链接实体化 ---
# pnpm 的 node_modules 大量使用 symlink，Next standalone 会把这些链接原样留在产物里，
# 指向 .pnpm 存储（在 dist 之外）。平台打包时会拒绝「symlink escapes the output directory」。
# 这里把 dist 内所有链接替换成真实文件/目录。
LINK_COUNT=$(find "${DIST_DIR}" -type l 2>/dev/null | wc -l | tr -d ' ')
echo "[build] materializing symlinks: ${LINK_COUNT}"
UNRESOLVED="/tmp/zaep-unresolved-symlinks"
: > "${UNRESOLVED}"
if [ "${LINK_COUNT}" != "0" ]; then
  find "${DIST_DIR}" -type l 2>/dev/null | while IFS= read -r link; do
    target=$(readlink -f "${link}" 2>/dev/null || true)
    if [ -n "${target}" ] && [ -e "${target}" ]; then
      rm -f "${link}"
      if [ -d "${target}" ]; then
        mkdir -p "${link}"
        cp -RL "${target}/." "${link}/" 2>/dev/null || cp -R "${target}/." "${link}/"
      else
        cp "${target}" "${link}"
      fi
      continue
    fi

    # 悬空链接：按包名回源到已 hoist 的 node_modules
    base=$(basename "${link}")
    stripped=$(printf '%s' "${base}" | sed -E 's/-[0-9a-f]{8,}$//')
    parent=$(basename "$(dirname "${link}")")
    case "${parent}" in
      @*) cand="${parent}/${stripped}" ;;
      *)  cand="${stripped}" ;;
    esac
    rm -f "${link}"
    src=""
    for root in "${REPO_ROOT}/node_modules" "${WEB_DIR}/node_modules"; do
      if [ -d "${root}/${cand}" ]; then src="${root}/${cand}"; break; fi
    done
    if [ -n "${src}" ]; then
      mkdir -p "${link}"
      cp -RL "${src}/." "${link}/" 2>/dev/null || cp -R "${src}/." "${link}/"
      echo "[build] restored ${cand} from ${src}"
    else
      echo "[build] ERROR: unresolved symlink ${link} (pkg=${cand})"
      echo "${link}" >> "${UNRESOLVED}"
    fi
  done
fi
if [ -s "${UNRESOLVED}" ]; then
  echo "[build] ERROR: some packages could not be restored, see above"
  exit 1
fi
REMAIN=$(find "${DIST_DIR}" -type l 2>/dev/null | wc -l | tr -d ' ')
echo "[build] remaining symlinks: ${REMAIN}"
if [ "${REMAIN}" != "0" ]; then
  echo "[build] ERROR: symlinks still present in dist"
  find "${DIST_DIR}" -type l 2>/dev/null | head -n 20
  exit 1
fi

# --- 生成 runtime-config（run.sh source 它） ---
# 密钥从当前 shell 环境变量取值（上面已 export），不硬编码进脚本。
cat > "${DIST_DIR}/runtime-config" << RTEOF
DATABASE_URL='${DB_URL}'
PGSSLMODE=${PGSSLMODE}
PGSSL_REJECT_UNAUTHORIZED=${PGSSL_REJECT_UNAUTHORIZED}
JWT_SECRET='${JWT_SECRET}'
ENCRYPTION_KEY='${ENCRYPTION_KEY}'
API_SECRET_KEY='${API_SECRET_KEY}'
SESSION_SECRET_KEY='${SESSION_SECRET_KEY}'
PASSWORD_SALT='${PASSWORD_SALT}'
DEMO_GUEST_EMAIL='${DEMO_GUEST_EMAIL}'
DEMO_GUEST_PASSWORD='${DEMO_GUEST_PASSWORD}'
DEMO_GUEST_NAME='${DEMO_GUEST_NAME}'
HOSTNAME=0.0.0.0
PORT=8000
RTEOF
chmod 644 "${DIST_DIR}/runtime-config"

# --- 生成 run.sh ---
cat > "${DIST_DIR}/run.sh" << 'RUNEOF'
#!/bin/sh
set -eu
cd "$(dirname "$0")"

if [ -f ./runtime-config ]; then
  set -a
  . ./runtime-config
  set +a
fi

ENTRY="./server.js"
if [ ! -f "${ENTRY}" ] && [ -f "./.next/standalone/apps/web/server.js" ]; then
  ENTRY="./.next/standalone/apps/web/server.js"
fi

# 平台 /opt/bytefaas/node_modules 预装了残缺的 next（缺 styled-jsx 等），
# server.js 里的 require('next') 会优先从平台 node_modules 解析。
# server.js 已在构建阶段 patch 为绝对路径（见下方生成 run.sh 之前的 sed）。

export NODE_PATH="$(pwd)/node_modules"

# 测试 /opt/bytefaas 是否可写，以及 dist 内容解压到了哪里
node -e "
const fs = require('fs');
const path = require('path');
console.error('[debug] cwd=' + process.cwd());
console.error('[debug] __dirname=' + __dirname);
console.error('[debug] server.js exists=' + fs.existsSync('./server.js'));
console.error('[debug] /opt/bytefaas/server.js exists=' + fs.existsSync('/opt/bytefaas/server.js'));
console.error('[debug] ./node_modules/next exists=' + fs.existsSync('./node_modules/next'));
console.error('[debug] /opt/bytefaas/node_modules/next exists=' + fs.existsSync('/opt/bytefaas/node_modules/next'));
console.error('[debug] ./node_modules/styled-jsx exists=' + fs.existsSync('./node_modules/styled-jsx'));
console.error('[debug] /opt/bytefaas/node_modules/styled-jsx exists=' + fs.existsSync('/opt/bytefaas/node_modules/styled-jsx'));
// 测试 /opt/bytefaas 是否可写
try {
  fs.writeFileSync('/opt/bytefaas/.writetest', 'test');
  console.error('[debug] /opt/bytefaas is WRITABLE');
  fs.unlinkSync('/opt/bytefaas/.writetest');
} catch(e) {
  console.error('[debug] /opt/bytefaas NOT writable: ' + e.code);
}
// 列出 ./node_modules 内容
try {
  console.error('[debug] ./node_modules entries: ' + fs.readdirSync('./node_modules').join(','));
} catch(e) {
  console.error('[debug] readdir ./node_modules failed: ' + e.message);
}
" >&2 || true

exec node "${ENTRY}"
RUNEOF
chmod 755 "${DIST_DIR}/run.sh"

# 在构建阶段把 dist/server.js 的 require('next') 改为绝对路径，
# 避免运行时平台 /opt/bytefaas/node_modules 的残缺 next 被加载。
# 运行时文件系统只读，不能在 run.sh 里 sed。
# 运行时 dist 解压到 /opt/bytefaas/，node_modules 在 /opt/bytefaas/node_modules
# 但平台预装的 node_modules 优先，所以这里用相对路径 __dirname 让 next 从 dist 自己的 node_modules 解析。
if [ -f "${DIST_DIR}/server.js" ]; then
  sed -i "s|require('next')|require(require('path').join(__dirname, 'node_modules', 'next'))|g" "${DIST_DIR}/server.js"
  echo "[build] patched dist/server.js to use __dirname-relative next path"
fi

echo "[build] done. ${DIST_DIR} contents:"
ls -la "${DIST_DIR}/"
test -f "${DIST_DIR}/server.js" || { echo "[build] ERROR: dist/server.js missing"; exit 1; }
# 运行期自检：standalone 至少要能解析到 next，否则启动即 Cannot find module 'next'
if [ ! -d "${DIST_DIR}/node_modules/next" ]; then
  echo "[build] ERROR: dist/node_modules/next missing"
  echo "[build] dist/node_modules entries:"
  ls -la "${DIST_DIR}/node_modules" 2>/dev/null | head -n 30
  exit 1
fi
echo "[build] verified ${DIST_DIR}/server.js and node_modules/next"

# 运行期自检 2：模拟 next 从自身位置解析 styled-jsx（启动时 require-hook 会做同样解析），
# 缺失同级依赖时能在构建阶段就暴露，而不是等到远端启动才发现。
if ( cd "${DIST_DIR}" && node -e "require.resolve('styled-jsx/package.json', { paths: ['./node_modules/next'] });" ) > /tmp/zaep-boot-check.log 2>&1; then
  echo "[build] verified styled-jsx resolvable from next inside dist"
else
  echo "[build] ERROR: styled-jsx not resolvable from next inside dist:"
  tail -n 30 /tmp/zaep-boot-check.log || true
  echo "[build] dist/node_modules entries:"
  ls "${DIST_DIR}/node_modules" 2>/dev/null | head -n 40
  exit 1
fi
