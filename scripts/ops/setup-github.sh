#!/bin/bash

echo "=== 智元企业AI中台 - GitHub 上传脚本 ==="
echo ""

# 切换到项目目录
cd "$(dirname "$0")"

# 检查Git是否安装
if ! command -v git &> /dev/null; then
    echo "❌ Git 未安装，请先安装 Git"
    exit 1
fi

# 检查GitHub CLI是否安装
if ! command -v gh &> /dev/null; then
    echo "⚠️  GitHub CLI 未安装，尝试使用 HTTPS 方式..."
    USE_GH=false
else
    USE_GH=true
fi

# 检查 .git 目录是否存在
if [ ! -d ".git" ]; then
    echo "📦 初始化 Git 仓库..."
    git init
fi

# 删除锁文件（如果存在）
if [ -f ".git/index.lock" ]; then
    echo "🔓 删除 Git 锁文件..."
    rm -f .git/index.lock
fi

# 添加所有文件
echo "📝 添加文件到暂存区..."
git add .

# 检查是否有文件添加
if git diff --cached --quiet; then
    echo "⚠️  没有新文件需要提交"
else
    # 创建初始提交
    echo "💾 创建初始提交..."
    git commit -m "feat: 初始提交 - 智元企业AI中台

功能亮点：
- 企业级AI中台管理系统
- 外贸业务模块（客户、产品、订单、供应商）
- 全球3D数据可视化看板
- AI智能体控制台
- 工作流监控系统
- 数据采集与分析
- 多语言支持
"

    # 检查是否有远程仓库
    if ! git remote -v | grep -q origin; then
        echo ""
        echo "🔗 配置远程仓库..."
        echo "请提供您的 GitHub 仓库 URL（或者直接按 Enter 跳过）:"
        read -r repo_url
        
        if [ -n "$repo_url" ]; then
            git remote add origin "$repo_url"
        else
            echo "⚠️  未配置远程仓库，请在 GitHub 上创建仓库后手动添加"
            echo "   git remote add origin https://github.com/您的用户名/智元企业AI中台.git"
        fi
    fi
    
    # 推送到 GitHub
    echo "🚀 推送到 GitHub..."
    if git push -u origin master; then
        echo ""
        echo "✅ 成功！项目已推送到 GitHub"
    else
        echo ""
        echo "❌ 推送失败，请检查网络连接和仓库权限"
        echo ""
        echo "💡 提示："
        echo "   1. 确保已在 GitHub 上创建仓库"
        echo "   2. 检查 Personal Access Token 权限"
        echo "   3. 或使用 SSH 方式推送"
    fi
fi

echo ""
echo "=== 完成 ==="
