#!/bin/sh
# ============================================
# ZAEP 仓库根启动脚本（部署契约：start=run.sh，源根）
#
# 平台以 "源根/run.sh" 作为启动命令，构建产物在 dist/。
# 本脚本只做一件事：把启动委托给 build.sh 生成的 dist/run.sh。
# 注意：LF 换行、无 BOM。
# ============================================
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)

if [ -f "${SCRIPT_DIR}/dist/run.sh" ]; then
  echo "[run] delegating to dist/run.sh"
  exec sh "${SCRIPT_DIR}/dist/run.sh"
fi

if [ -f "${SCRIPT_DIR}/dist/server.js" ]; then
  echo "[run] dist/run.sh missing, starting dist/server.js directly"
  cd "${SCRIPT_DIR}/dist"
  if [ -f ./runtime-config ]; then
    set -a
    . ./runtime-config
    set +a
  fi
  exec node ./server.js
fi

echo "[run] ERROR: neither dist/run.sh nor dist/server.js exists" >&2
ls -la "${SCRIPT_DIR}" >&2 || true
exit 1
