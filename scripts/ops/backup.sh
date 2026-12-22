#!/bin/bash
# ============================================
# ZAEP 数据自动备份脚本
# M5-4.1: 每天自动备份，保留30天
# ============================================
# 使用方法:
#   ./scripts/backup.sh              # 执行备份
#   ./scripts/backup.sh --restore    # 恢复最近备份
#   ./scripts/backup.sh --list       # 查看备份历史
# ============================================

set -e

# 配置
BACKUP_DIR="${ZAEP_BACKUP_DIR:-./backups}"
RETENTION_DAYS="${ZAEP_RETENTION_DAYS:-30}"
DB_PATH="${ZAEP_DB_PATH:-./resume-website-backend/resume_builder.db}"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="zaep_backup_${DATE}"

# 颜色输出
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log_info() { echo "${GREEN}[INFO]${NC} $1"; }
log_warn() { echo "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo "${RED}[ERROR]${NC} $1"; }

# 创建备份目录
mkdir -p "${BACKUP_DIR}"

# ===== 备份操作 =====
do_backup() {
  log_info "开始备份: ${BACKUP_NAME}"

  BACKUP_PATH="${BACKUP_DIR}/${BACKUP_NAME}"
  mkdir -p "${BACKUP_PATH}"

  # 1. 备份数据库
  if [ -f "${DB_PATH}" ]; then
    log_info "备份数据库..."
    cp "${DB_PATH}" "${BACKUP_PATH}/database.db"
    DB_SIZE=$(du -sh "${BACKUP_PATH}/database.db" | cut -f1)
    log_info "数据库备份完成 (${DB_SIZE})"
  else
    log_warn "数据库文件不存在: ${DB_PATH}"
  fi

  # 2. 备份知识库数据
  if [ -d "./data/knowledge" ]; then
    log_info "备份知识库数据..."
    cp -r "./data/knowledge" "${BACKUP_PATH}/knowledge/"
    log_info "知识库备份完成"
  fi

  # 3. 备份工作流定义
  if [ -d "./data/workflows" ]; then
    log_info "备份工作流定义..."
    cp -r "./data/workflows" "${BACKUP_PATH}/workflows/"
    log_info "工作流备份完成"
  fi

  # 4. 备份用户设置
  if [ -d "./data/settings" ]; then
    log_info "备份用户设置..."
    cp -r "./data/settings" "${BACKUP_PATH}/settings/"
    log_info "用户设置备份完成"
  fi

  # 5. 备份配置文件
  log_info "备份配置文件..."
  cp ".env" "${BACKUP_PATH}/.env.backup" 2>/dev/null || true
  cp "package.json" "${BACKUP_PATH}/package.json"
  cp "pnpm-lock.yaml" "${BACKUP_PATH}/pnpm-lock.yaml" 2>/dev/null || true

  # 6. 记录备份元信息
  cat > "${BACKUP_PATH}/backup_metadata.json" << EOF
{
  "id": "${BACKUP_NAME}",
  "timestamp": "${DATE}",
  "date": "$(date -Iseconds)",
  "contents": ["database", "knowledge", "workflows", "settings", "config"],
  "database_size": "${DB_SIZE:-N/A}",
  "status": "completed"
}
EOF

  # 7. 压缩备份
  log_info "压缩备份..."
  tar -czf "${BACKUP_PATH}.tar.gz" -C "${BACKUP_DIR}" "${BACKUP_NAME}"
  BACKUP_SIZE=$(du -sh "${BACKUP_PATH}.tar.gz" | cut -f1)

  # 清理未压缩目录
  rm -rf "${BACKUP_PATH}"

  log_info "备份完成: ${BACKUP_NAME}.tar.gz (${BACKUP_SIZE})"

  # 8. 清理过期备份
  do_cleanup
}

# ===== 恢复操作 =====
do_restore() {
  # 找到最近的备份
  LATEST=$(ls -t "${BACKUP_DIR}"/*.tar.gz 2>/dev/null | head -1)

  if [ -z "${LATEST}" ]; then
    log_error "没有找到任何备份文件"
    exit 1
  fi

  log_warn "即将从备份恢复: ${LATEST}"
  log_warn "此操作将覆盖当前数据，请确认！"
  read -p "确认恢复? (yes/no): " CONFIRM

  if [ "${CONFIRM}" != "yes" ]; then
    log_info "取消恢复"
    exit 0
  fi

  # 解压备份
  log_info "解压备份..."
  tar -xzf "${LATEST}" -C "${BACKUP_DIR}"

  BACKUP_NAME=$(basename "${LATEST}" .tar.gz)
  RESTORE_PATH="${BACKUP_DIR}/${BACKUP_NAME}"

  # 恢复数据库
  if [ -f "${RESTORE_PATH}/database.db" ]; then
    log_info "恢复数据库..."
    cp "${RESTORE_PATH}/database.db" "${DB_PATH}"
    log_info "数据库恢复完成"
  fi

  # 恢复知识库
  if [ -d "${RESTORE_PATH}/knowledge" ]; then
    log_info "恢复知识库..."
    cp -r "${RESTORE_PATH}/knowledge" "./data/knowledge/"
    log_info "知识库恢复完成"
  fi

  # 恢复工作流
  if [ -d "${RESTORE_PATH}/workflows" ]; then
    log_info "恢复工作流..."
    cp -r "${RESTORE_PATH}/workflows" "./data/workflows/"
    log_info "工作流恢复完成"
  fi

  # 清理解压目录
  rm -rf "${RESTORE_PATH}"

  log_info "恢复完成！"
}

# ===== 列出备份 =====
do_list() {
  log_info "备份历史:"
  echo ""

  for f in $(ls -t "${BACKUP_DIR}"/*.tar.gz 2>/dev/null); do
    NAME=$(basename "${f}" .tar.gz)
    SIZE=$(du -sh "${f}" | cut -f1)
    DATE_PART=$(echo "${NAME}" | sed 's/zaep_backup_//')
    echo "  📦 ${NAME}  |  大小: ${SIZE}  |  日期: ${DATE_PART}"
  done

  if [ -z "$(ls "${BACKUP_DIR}"/*.tar.gz 2>/dev/null)" ]; then
    log_warn "没有找到任何备份"
  fi

  echo ""
  log_info "保留策略: ${RETENTION_DAYS} 天"
}

# ===== 清理过期备份 =====
do_cleanup() {
  log_info "清理超过 ${RETENTION_DAYS} 天的旧备份..."

  find "${BACKUP_DIR}" -name "*.tar.gz" -mtime +${RETENTION_DAYS} -delete 2>/dev/null || true

  CLEANED=$(find "${BACKUP_DIR}" -name "*.tar.gz" | wc -l)
  log_info "当前保留 ${CLEANED} 个备份"
}

# ===== 主入口 =====
case "${1:-}" in
  --restore)
    do_restore
    ;;
  --list)
    do_list
    ;;
  --cleanup)
    do_cleanup
    ;;
  "")
    do_backup
    ;;
  *)
    echo "用法: $0 [--restore|--list|--cleanup]"
    exit 1
    ;;
esac
