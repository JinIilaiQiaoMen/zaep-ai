#!/bin/sh
# ============================================
# ZAEP 容器入口脚本（POSIX sh）
# 仅做环境自检并 exec 传入的 CMD：
#   - 不执行数据库建表/迁移（由一次性迁移任务负责）
#   - 不写本地持久文件
#   - 不输出连接串/密钥明文
# ============================================
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[entrypoint] 错误：DATABASE_URL 未设置，无法连接 PostgreSQL" >&2
  exit 1
fi

if [ -z "${ENCRYPTION_KEY:-}" ]; then
  echo "[entrypoint] 警告：ENCRYPTION_KEY 未设置，生产环境加密功能会拒绝工作" >&2
fi

echo "[entrypoint] 启动 ZAEP：HOSTNAME=${HOSTNAME:-0.0.0.0} PORT=${PORT:-8000} NODE_ENV=${NODE_ENV:-production}"

# exec 传入的 CMD（Dockerfile: sh -c "exec node apps/web/server.js"），保持 PID 1 与退出码
exec "$@"
