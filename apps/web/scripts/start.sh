#!/bin/sh
# ============================================
# ZAEP 生产启动脚本（POSIX sh，Node.js 20/22）
# 只负责启动 Next standalone 产物，不执行数据库建表/迁移（由一次性迁移任务负责），
# 也不依赖 next CLI、包管理器或 Bash 专有语法。
#
# 启动前会定位 server.js，兼容以下布局：
#   1) <apps/web>/.next/standalone/server.js        （扁平 standalone）
#   2) <apps/web>/.next/standalone/apps/web/server.js（monorepo tracing root）
#   3) <当前目录>/server.js                          （FunctionWeb dist 根目录）
#   4) <当前目录>/apps/web/server.js
# 找到后 cd 到 standalone 根目录并 exec node，退出码原样传递。
# ============================================
set -eu

# 部署契约：默认监听所有网卡 8000 端口。
# 注意：Docker 会注入 HOSTNAME=<容器ID>，直接采用会导致绑定失败，
# 因此监听地址由 ZAEP_BIND_HOST 控制，未设置时固定回退 0.0.0.0。
HOSTNAME="${ZAEP_BIND_HOST:-0.0.0.0}"
PORT="${PORT:-8000}"
export HOSTNAME PORT

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
WEB_DIR=$(CDPATH= cd -- "${SCRIPT_DIR}/.." && pwd)

STANDALONE_DIR=""
SERVER_PATH=""

if [ -f "${WEB_DIR}/.next/standalone/server.js" ]; then
  STANDALONE_DIR="${WEB_DIR}/.next/standalone"
  SERVER_PATH="server.js"
elif [ -f "${WEB_DIR}/.next/standalone/apps/web/server.js" ]; then
  STANDALONE_DIR="${WEB_DIR}/.next/standalone"
  SERVER_PATH="apps/web/server.js"
elif [ -f "./server.js" ]; then
  STANDALONE_DIR=$(pwd)
  SERVER_PATH="server.js"
elif [ -f "./apps/web/server.js" ]; then
  STANDALONE_DIR=$(pwd)
  SERVER_PATH="apps/web/server.js"
else
  echo "[start] 错误：未找到 Next standalone 的 server.js" >&2
  echo "[start] 已检查以下位置：" >&2
  echo "  - ${WEB_DIR}/.next/standalone/server.js" >&2
  echo "  - ${WEB_DIR}/.next/standalone/apps/web/server.js" >&2
  echo "  - ./server.js（当前目录：$(pwd)）" >&2
  echo "  - ./apps/web/server.js（当前目录：$(pwd)）" >&2
  exit 1
fi

echo "[start] standalone 根目录: ${STANDALONE_DIR}"
echo "[start] 监听 ${HOSTNAME}:${PORT}，入口: ${SERVER_PATH}"

cd "${STANDALONE_DIR}"
exec node "${SERVER_PATH}"
