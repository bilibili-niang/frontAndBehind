#!/bin/bash
set -e

echo "========== crossPlatformBackend Webhook 部署脚本 =========="
date

# ===== 配置 =====
PROJECT_DIR="/www/wwwroot/frontAndBehind"
REPO_URL="git@gitee.com:icestone9/frontAndBehind.git"
BRANCH="main"
APP_DIR="$PROJECT_DIR/backend/apps/crossPlatformBackend"

echo "===== 配置信息 ====="
echo "项目根目录: $PROJECT_DIR"
echo "仓库地址: $REPO_URL"
echo "分支: $BRANCH"
echo "应用目录: $APP_DIR"
echo ""

# ===== [1/8] 拉取最新代码 =====
echo "========== [1/8] 拉取最新代码 =========="
cd "$PROJECT_DIR"

if [ -d ".git" ]; then
    echo "Git仓库已存在，拉取最新代码..."
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git fetch origin
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git reset --hard origin/$BRANCH
else
    echo "Git仓库不存在，跳过拉取"
fi
echo ""

# ===== [2/8] 检查 Node 环境 =====
echo "========== [2/8] 检查 Node 环境 =========="
echo "Node 版本: $(node --version)"
echo "pnpm 版本: $(pnpm --version)"
echo ""

# ===== [3/8] 配置国内镜像源 =====
echo "========== [3/8] 配置国内镜像源 =========="
MIRROR_URL="https://mirrors.huaweicloud.com/repository/npm/"
npm config set registry "$MIRROR_URL"
pnpm config set registry "$MIRROR_URL"
echo "✓ 已设置 registry 为 $MIRROR_URL"
echo ""

# ===== [4/8] 安装依赖 =====
echo "========== [4/8] 安装依赖 =========="
cd "$PROJECT_DIR/backend"
echo "安装 backend workspace 依赖..."
pnpm install
echo "✓ 依赖安装完成"
echo ""

# ===== [5/8] 构建公共依赖包 =====
echo "========== [5/8] 构建公共依赖包 =========="
echo "构建 @behind/common 和 @behind/utils..."
pnpm build:packages
echo "✓ 公共依赖包构建完成"
echo ""

# ===== [6/8] 构建 crossPlatformBackend 项目 =====
echo "========== [6/8] 构建 crossPlatformBackend 项目 =========="
cd "$APP_DIR"
echo "执行 TypeScript 构建..."
pnpm build
echo "✓ 项目构建完成"
echo ""

# ===== [7/8] 检查 .env 配置 =====
echo "========== [7/8] 检查配置文件 =========="
if [ ! -f "$APP_DIR/.env" ]; then
    echo "⚠ 警告: .env 文件不存在"
else
    echo "✓ .env 文件存在"
fi
echo ""

# ===== [8/8] 重启服务（PM2 或直接启动） =====
echo "========== [8/8] 重启服务 =========="

# 检查 PM2 是否安装
if command -v pm2 &> /dev/null; then
    echo "使用 PM2 重启服务..."
    
    # 每次都重新生成 PM2 配置文件（覆盖旧文件，确保路径正确）
    cat > "$APP_DIR/ecosystem.config.cjs" << EOF
module.exports = {
  apps: [{
    name: 'crossPlatformBackend',
    script: './dist/src/main.js',
    cwd: '$APP_DIR',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production'
    },
    // 加载 .env 环境变量文件
    env_file: '$APP_DIR/.env'
  }]
}
EOF
    echo "已更新 PM2 配置文件"
    
    cd "$APP_DIR"
    pm2 restart ecosystem.config.cjs 2>&1 || pm2 start ecosystem.config.cjs 2>&1
    pm2 save
    echo "✓ PM2 服务已重启"
else
    echo "PM2 未安装，使用 nohup 后台启动..."
    cd "$APP_DIR"
    # 先杀掉已有的进程
    pkill -f "node.*dist/main.js" 2>/dev/null || true
    # 后台启动
    nohup pnpm start > /var/log/crossPlatformBackend.log 2>&1 &
    echo "✓ 服务已后台启动，日志: /var/log/crossPlatformBackend.log"
fi

echo ""
echo "========================================"
echo "  crossPlatformBackend 部署完成！"
echo "========================================"
date
