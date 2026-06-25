#!/bin/bash

# ============================================
# 智元企业AI中台（ZAEP）一键安装脚本
# ============================================
# 支持系统: Ubuntu 20.04+, Debian 11+, CentOS 8+
# ============================================

set -e

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[SUCCESS]${NC} $1"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_error() { echo -e "${RED}[ERROR]${NC} $1"; }

# 横幅
show_banner() {
    echo ""
    echo "╔════════════════════════════════════════════════════════════╗"
    echo "║                                                            ║"
    echo "║      智元企业AI中台（ZAEP）一键安装程序                      ║"
    echo "║      ZAEP - Enterprise AI Platform                        ║"
    echo "║                                                            ║"
    echo "║      版本: 1.0.0                                          ║"
    echo "║                                                            ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo ""
}

# 检查是否为root用户
check_root() {
    if [ "$EUID" -ne 0 ]; then
        log_error "请使用 root 用户或 sudo 运行此脚本"
        exit 1
    fi
}

# 检测操作系统
detect_os() {
    if [ -f /etc/os-release ]; then
        . /etc/os-release
        OS=$ID
        VER=$VERSION_ID
    else
        log_error "无法检测操作系统"
        exit 1
    fi
    log_info "检测到操作系统: $OS $VER"
}

# 安装依赖
install_dependencies() {
    log_info "安装系统依赖..."
    
    case $OS in
        ubuntu|debian)
            apt-get update -y
            apt-get install -y curl wget git unzip \
                apt-transport-https ca-certificates \
                gnupg lsb-release software-properties-common
            ;;
        centos|rhel|rocky|almalinux)
            yum install -y curl wget git unzip \
                yum-utils device-mapper-persistent-data lvm2
            ;;
        *)
            log_error "不支持的操作系统: $OS"
            exit 1
            ;;
    esac
    
    log_success "系统依赖安装完成"
}

# 安装 Docker
install_docker() {
    if command -v docker &> /dev/null; then
        log_success "Docker 已安装: $(docker --version)"
        return
    fi
    
    log_info "安装 Docker..."
    
    case $OS in
        ubuntu|debian)
            curl -fsSL https://get.docker.com -o get-docker.sh
            sh get-docker.sh
            ;;
        centos|rhel|rocky|almalinux)
            yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
            yum install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
            systemctl start docker
            systemctl enable docker
            ;;
    esac
    
    # 添加当前用户到 docker 组
    usermod -aG docker $SUDO_USER 2>/dev/null || true
    
    log_success "Docker 安装完成"
}

# 安装 Docker Compose
install_docker_compose() {
    if command -v docker-compose &> /dev/null; then
        log_success "Docker Compose 已安装: $(docker-compose --version)"
        return
    fi
    
    log_info "安装 Docker Compose..."
    
    COMPOSE_VERSION="v2.23.0"
    curl -L "https://github.com/docker/compose/releases/download/${COMPOSE_VERSION}/docker-compose-$(uname -s)-$(uname -m)" \
        -o /usr/local/bin/docker-compose
    chmod +x /usr/local/bin/docker-compose
    
    log_success "Docker Compose 安装完成"
}

# 创建应用目录
create_app_directory() {
    APP_DIR="${APP_DIR:-/opt/zaep}"
    
    log_info "创建应用目录: $APP_DIR"
    
    mkdir -p $APP_DIR
    mkdir -p $APP_DIR/data
    mkdir -p $APP_DIR/logs
    mkdir -p $APP_DIR/nginx/ssl
    
    log_success "应用目录创建完成"
}

# 下载项目
download_project() {
    log_info "下载 ZAEP 项目..."
    
    if [ -d "$APP_DIR/.git" ]; then
        log_info "项目已存在，正在更新..."
        cd $APP_DIR
        git pull
    else
        git clone https://github.com/your-org/zaep.git $APP_DIR
    fi
    
    log_success "项目下载完成"
}

# 配置环境变量
configure_environment() {
    log_info "配置环境变量..."
    
    cd $APP_DIR
    
    if [ ! -f ".env" ]; then
        cp .env.example .env
        
        # 生成随机密钥
        ENCRYPTION_KEY=$(openssl rand -base64 32)
        sed -i "s|zaep-default-enc-key-32bytes!!!!|$ENCRYPTION_KEY|g" .env
        
        log_warn "请编辑 $APP_DIR/.env 文件，配置以下内容："
        echo ""
        echo "  1. COZE_API_KEY - AI服务的API密钥"
        echo "  2. POSTGRES_PASSWORD - 数据库密码（建议修改）"
        echo ""
    else
        log_info ".env 文件已存在，跳过配置"
    fi
}

# 构建并启动服务
build_and_start() {
    log_info "构建并启动服务..."
    
    cd $APP_DIR
    
    # 拉取镜像
    docker-compose pull || true
    
    # 构建镜像
    docker-compose build
    
    # 启动服务
    docker-compose up -d
    
    log_success "服务启动完成"
}

# 检查服务状态
check_status() {
    log_info "检查服务状态..."
    
    cd $APP_DIR
    docker-compose ps
    
    echo ""
    log_info "等待服务启动..."
    sleep 10
    
    # 检查健康状态
    if curl -sf http://localhost:5000/api/health > /dev/null; then
        log_success "服务运行正常！"
    else
        log_warn "服务可能还在启动中，请稍后访问"
    fi
}

# 显示完成信息
show_completion() {
    echo ""
    echo "╔════════════════════════════════════════════════════════════╗"
    echo "║                    安装完成！                              ║"
    echo "╠════════════════════════════════════════════════════════════╣"
    echo "║                                                            ║"
    echo "║  🌐 访问地址: http://localhost:5000                        ║"
    echo "║                                                            ║"
    echo "║  📁 安装目录: $APP_DIR"
    echo "║                                                            ║"
    echo "║  ⚙️  配置文件: $APP_DIR/.env"
    echo "║                                                            ║"
    echo "║  📋 常用命令:                                              ║"
    echo "║     查看日志:   docker-compose logs -f                     ║"
    echo "║     重启服务:   docker-compose restart                     ║"
    echo "║     停止服务:   docker-compose down                        ║"
    echo "║     更新服务:   git pull && docker-compose up -d --build   ║"
    echo "║                                                            ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo ""
}

# 主函数
main() {
    show_banner
    check_root
    detect_os
    install_dependencies
    install_docker
    install_docker_compose
    create_app_directory
    download_project
    configure_environment
    build_and_start
    check_status
    show_completion
}

# 运行
main "$@"
