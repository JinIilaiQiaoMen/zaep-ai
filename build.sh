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

if [ -d "${STANDALONE_ROOT}/node_modules" ]; then
  echo "[build] copying root-level node_modules"
  cp -RL "${STANDALONE_ROOT}/node_modules" "${DIST_DIR}/node_modules" 2>/tmp/zaep-cp2.log \
    || { echo "[build] cp -RL node_modules failed:"; tail -n 20 /tmp/zaep-cp2.log; cp -R "${STANDALONE_ROOT}/node_modules" "${DIST_DIR}/node_modules"; }
elif [ -d "${APP_STANDALONE}/node_modules" ]; then
  echo "[build] copying app-level node_modules"
  cp -RL "${APP_STANDALONE}/node_modules" "${DIST_DIR}/node_modules" 2>/tmp/zaep-cp3.log \
    || { echo "[build] cp -RL app node_modules failed:"; tail -n 20 /tmp/zaep-cp3.log; cp -R "${APP_STANDALONE}/node_modules" "${DIST_DIR}/node_modules"; }
else
  echo "[build] WARN: no node_modules found in standalone tree"
fi

# --- 补齐 Next 运行期同级依赖 ---
# pnpm 下 standalone 里 node_modules/next 是真实目录，next 自己的依赖留在 .pnpm 的
# 同级位置，tracing 不会把它们带进 dist。运行期 next 的 require-hook 会从自身同级
# node_modules 解析 styled-jsx 等包，缺失时启动即报
# Cannot find module 'styled-jsx/package.json'。这里从已 hoist 的 node_modules 补齐。
TOPUP_PKGS="styled-jsx client-only react react-dom scheduler @next/env @swc/helpers caniuse-lite"
for pkg in ${TOPUP_PKGS}; do
  if [ -e "${DIST_DIR}/node_modules/${pkg}" ]; then
    continue
  fi
  PKG_SRC=""
  for root in "${REPO_ROOT}/node_modules" "${WEB_DIR}/node_modules"; do
    if [ -e "${root}/${pkg}" ]; then PKG_SRC="${root}/${pkg}"; break; fi
  done
  if [ -n "${PKG_SRC}" ]; then
    mkdir -p "$(dirname "${DIST_DIR}/node_modules/${pkg}")"
    cp -RL "${PKG_SRC}" "${DIST_DIR}/node_modules/${pkg}" 2>/dev/null \
      || cp -R "${PKG_SRC}" "${DIST_DIR}/node_modules/${pkg}"
    echo "[build] topped up ${pkg} from ${PKG_SRC}"
  else
    echo "[build] WARN: ${pkg} not found in hoisted node_modules"
  fi
done

# --- pnpm .pnpm 嵌套依赖补齐 ---
# standalone 里 pg 是 .pnpm/pg@8.20.0/node_modules/pg 的符号链接，解引用后
# pg 的 require('pg-types') 解析到 .pnpm/pg@8.20.0/node_modules/pg-types，
# 但这个嵌套路径不在 dist 里。直接从 .pnpm 把 pg 生态包整体平铺到顶层。
PNPM_SRC="${WEB_DIR}/.next/standalone/node_modules/.pnpm"
if [ -d "${PNPM_SRC}" ]; then
  echo "[build] flattening pg ecosystem from .pnpm"
  for pkg_dir in "${PNPM_SRC}"/pg@* "${PNPM_SRC}"/pg-*@* "${PNPM_SRC}"/postgres-*@*; do
    [ -d "${pkg_dir}" ] || continue
    pkg_name=$(basename "${pkg_dir}" | sed 's/@[0-9].*$//')
    inner="${pkg_dir}/node_modules/${pkg_name}"
    if [ -d "${inner}" ] && [ ! -e "${DIST_DIR}/node_modules/${pkg_name}" ]; then
      cp -RL "${inner}" "${DIST_DIR}/node_modules/${pkg_name}" 2>/dev/null \
        || cp -R "${inner}" "${DIST_DIR}/node_modules/${pkg_name}"
      echo "[build] flattened ${pkg_name}"
    fi
  done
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

exec node "${ENTRY}"
RUNEOF
chmod 755 "${DIST_DIR}/run.sh"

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
