#!/bin/bash

# ============================================
# 智元企业AI中台（ZAEP）项目打包脚本
# ============================================
# 功能: 将项目打包为可部署的压缩包
# ============================================

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# 配置
PROJECT_NAME="zaep"
VERSION="1.0.0"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
PACKAGE_NAME="${PROJECT_NAME}-${VERSION}-${TIMESTAMP}"

# 日志函数
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 显示横幅
show_banner() {
    echo ""
    echo "╔════════════════════════════════════════════════════════════╗"
    echo "║                                                            ║"
    echo "║      智元企业AI中台（ZAEP）项目打包工具                      ║"
    echo "║      ZAEP Project Packaging Tool                          ║"
    echo "║                                                            ║"
    echo "║      版本: ${VERSION}                                          ║"
    echo "║                                                            ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo ""
}

# 创建打包目录
create_package_dir() {
    log_info "创建打包目录: ${PACKAGE_NAME}"
    mkdir -p ${PACKAGE_NAME}
    mkdir -p ${PACKAGE_NAME}/src
    mkdir -p ${PACKAGE_NAME}/scripts
    mkdir -p ${PACKAGE_NAME}/docs
    mkdir -p ${PACKAGE_NAME}/data
    mkdir -p ${PACKAGE_NAME}/public
}

# 复制源代码
copy_source_code() {
    log_info "复制源代码..."
    
    # 复制 src 目录
    if [ -d "src" ]; then
        cp -r src/* ${PACKAGE_NAME}/src/
        log_success "已复制 src/ 目录"
    else
        log_error "src/ 目录不存在"
        exit 1
    fi
    
    # 复制 data 目录
    if [ -d "data" ]; then
        cp -r data/* ${PACKAGE_NAME}/data/
        log_success "已复制 data/ 目录"
    fi
    
    # 复制 public 目录
    if [ -d "public" ]; then
        cp -r public/* ${PACKAGE_NAME}/public/
        log_success "已复制 public/ 目录"
    fi
}

# 复制配置文件
copy_config_files() {
    log_info "复制配置文件..."
    
    # 核心配置文件
    CONFIG_FILES=(
        ".env.example"
        "Dockerfile"
        "docker-compose.yml"
        ".dockerignore"
        "package.json"
        "pnpm-lock.yaml"
        "tsconfig.json"
        "next.config.ts"
        "tailwind.config.ts"
        "components.json"
        "postcss.config.mjs"
        "eslint.config.mjs"
        ".coze"
        ".gitignore"
    )
    
    for file in "${CONFIG_FILES[@]}"; do
        if [ -f "$file" ]; then
            cp "$file" ${PACKAGE_NAME}/
            log_success "已复制: $file"
        else
            log_warn "文件不存在: $file"
        fi
    done
}

# 复制脚本文件
copy_scripts() {
    log_info "复制部署脚本..."
    
    if [ -d "scripts" ]; then
        cp -r scripts/* ${PACKAGE_NAME}/scripts/
        chmod +x ${PACKAGE_NAME}/scripts/*.sh
        log_success "已复制 scripts/ 目录"
    fi
    
    # 复制 CI/CD 配置
    if [ -d ".github" ]; then
        mkdir -p ${PACKAGE_NAME}/.github
        cp -r .github/* ${PACKAGE_NAME}/.github/
        log_success "已复制 .github/ 目录"
    fi
}

# 复制文档
copy_docs() {
    log_info "复制文档文件..."
    
    # 根目录文档
    ROOT_DOCS=(
        "README.md"
        "DEPLOYMENT.md"
        "QUICK_START.md"
        "PROJECT_INTRODUCTION.md"
        "FEATURE_MODULES.md"
        "INTEGRATION_GUIDE.md"
        "OPENCLAW_INTEGRATION.md"
        "MULTI_AGENT_COLLABORATION.md"
        "CONVERSATION_BOX_GUIDE.md"
        "AGENTS.md"
    )
    
    for doc in "${ROOT_DOCS[@]}"; do
        if [ -f "$doc" ]; then
            cp "$doc" ${PACKAGE_NAME}/
            log_success "已复制: $doc"
        fi
    done
    
    # docs 目录
    if [ -d "docs" ]; then
        cp -r docs/* ${PACKAGE_NAME}/docs/
        log_success "已复制 docs/ 目录"
    fi
}

# 创建打包信息文件
create_package_info() {
    log_info "创建打包信息文件..."
    
    cat > ${PACKAGE_NAME}/PACKAGE_INFO.txt << EOF
========================================
智元企业AI中台（ZAEP）部署包
========================================

项目名称: ${PROJECT_NAME}
版本: ${VERSION}
打包时间: $(date '+%Y-%m-%d %H:%M:%S')
打包主机: $(hostname)
操作系统: $(uname -s) $(uname -r)

包含内容:
- 完整源代码 (src/)
- 配置文件 (环境变量、Docker、构建配置)
- 部署脚本 (安装、启动、数据库初始化)
- 项目文档 (部署指南、开发文档)
- 数据文件 (data/)
- 静态资源 (public/)

快速开始:
1. 解压压缩包
2. 复制 .env.example 为 .env 并配置
3. 运行 scripts/install.sh 或 docker-compose up -d

详细说明请查看:
- README.md (项目说明)
- DEPLOYMENT.md (部署指南)
- docs/PACKAGE_README.md (打包说明)
========================================
EOF
    
    log_success "已创建 PACKAGE_INFO.txt"
}

# 创建压缩包
create_archive() {
    log_info "创建压缩包..."
    
    tar -czf ${PACKAGE_NAME}.tar.gz ${PACKAGE_NAME}
    
    local size=$(du -h ${PACKAGE_NAME}.tar.gz | cut -f1)
    log_success "压缩包创建成功: ${PACKAGE_NAME}.tar.gz (${size})"
}

# 清理临时文件
cleanup() {
    log_info "清理临时文件..."
    rm -rf ${PACKAGE_NAME}
    log_success "清理完成"
}

# 显示打包结果
show_result() {
    echo ""
    echo "╔════════════════════════════════════════════════════════════╗"
    echo "║                    打包完成                                 ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo ""
    echo "📦 压缩包: ${PACKAGE_NAME}.tar.gz"
    echo "📊 大小: $(du -h ${PACKAGE_NAME}.tar.gz | cut -f1)"
    echo ""
    echo "📋 包含内容:"
    echo "   ✅ 源代码 (src/, data/, public/)"
    echo "   ✅ 配置文件 (.env.example, Dockerfile, docker-compose.yml, etc.)"
    echo "   ✅ 部署脚本 (scripts/)"
    echo "   ✅ 项目文档 (docs/, *.md)"
    echo ""
    echo "🚀 下一步:"
    echo "   1. 传输压缩包到目标服务器"
    echo "   2. 解压: tar -xzf ${PACKAGE_NAME}.tar.gz"
    echo "   3. 配置: cp ${PACKAGE_NAME}/.env.example ${PACKAGE_NAME}/.env"
    echo "   4. 部署: cd ${PACKAGE_NAME} && docker-compose up -d"
    echo ""
}

# 主流程
main() {
    show_banner
    
    # 检查是否在项目根目录
    if [ ! -f "package.json" ]; then
        log_error "请在项目根目录运行此脚本"
        exit 1
    fi
    
    log_info "开始打包..."
    
    create_package_dir
    copy_source_code
    copy_config_files
    copy_scripts
    copy_docs
    create_package_info
    create_archive
    
    # 询问是否清理
    read -p "是否删除临时目录 ${PACKAGE_NAME}/? [Y/n] " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]] || [[ -z $REPLY ]]; then
        cleanup
    fi
    
    show_result
}

# 运行主流程
main
