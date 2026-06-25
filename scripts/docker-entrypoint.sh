#!/bin/bash
set -e

echo "=========================================="
echo "  智元企业AI中台（ZAEP）启动中..."
echo "=========================================="

# 检查环境变量
if [ -z "$DATABASE_URL" ]; then
    echo "⚠️  警告: DATABASE_URL 未设置"
    echo "   请在 docker-compose.yml 或 .env 文件中配置数据库连接"
fi

if [ -z "$COZE_API_KEY" ]; then
    echo "⚠️  警告: COZE_API_KEY 未设置"
    echo "   AI功能将无法正常工作"
fi

# 启动应用
echo "🚀 启动服务..."
echo "   端口: 5000"
echo "   环境: production"
echo ""

exec node server.js
