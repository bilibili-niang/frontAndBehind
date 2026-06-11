#!/bin/bash
set -e

echo "========== crossPlatformBackend 生产部署脚本 =========="
date

# ===== 配置 =====
PROJECT_DIR="/www/wwwroot/frontAndBehind"
BACKEND_DIR="$PROJECT_DIR/backend"
APP_DIR="$BACKEND_DIR/apps/crossPlatformBackend"
APP_NAME="@pkg/koa-api"

echo "===== 配置信息 ====="
echo "项目根目录: $PROJECT_DIR"
echo "后端目录: $BACKEND_DIR"
echo "项目目录: $APP_DIR"
echo "项目名称: $APP_NAME"
echo ""

# ===== [1/7] 检查 Node 环境 =====
echo "========== [1/7] 检查 Node 环境 =========="
if ! command -v node &> /dev/null; then
    echo "✗ node 未找到，请先安装 Node.js"
    exit 1
fi
echo "✓ Node 版本: $(node --version)"

if ! command -v pnpm &> /dev/null; then
    echo "pnpm 未找到，正在全局安装..."
    npm install -g pnpm
fi
echo "✓ pnpm 版本: $(pnpm --version)"
echo ""

# ===== [2/7] 检查并进入项目目录 =====
echo "========== [2/7] 检查项目目录 =========="
if [ ! -d "$APP_DIR" ]; then
    echo "✗ 项目目录不存在: $APP_DIR"
    exit 1
fi
echo "✓ 项目目录存在"
cd "$BACKEND_DIR"
echo "当前工作目录: $(pwd)"
echo ""

# ===== [3/7] 配置国内镜像源 =====
echo "========== [3/7] 配置国内镜像源 =========="
MIRROR_URL="https://mirrors.huaweicloud.com/repository/npm/"
npm config set registry "$MIRROR_URL"
pnpm config set registry "$MIRROR_URL"
echo "✓ 已设置 registry 为 $MIRROR_URL"
echo ""

# ===== [4/7] 安装依赖 =====
echo "========== [4/7] 安装依赖 =========="
echo "安装 backend workspace 依赖..."
pnpm install
echo "✓ 依赖安装完成"
echo ""

# ===== [5/7] 构建公共依赖包 =====
echo "========== [5/7] 构建公共依赖包 =========="
echo "构建 @behind/common 和 @behind/utils..."
pnpm build:packages
echo "✓ 公共依赖包构建完成"
echo ""

# ===== [6/7] 构建 crossPlatformBackend 项目 =====
echo "========== [6/7] 构建 crossPlatformBackend 项目 =========="
cd "$APP_DIR"
echo "执行 TypeScript 构建..."
pnpm build
echo "✓ 项目构建完成"
echo ""

# ===== [7/7] 启动生产服务 =====
echo "========== [7/7] 启动生产服务 =========="
echo "检查 .env 配置文件..."
if [ ! -f "$APP_DIR/.env" ]; then
    echo "⚠  警告: .env 文件不存在，项目可能无法正常启动"
else
    echo "✓ .env 文件存在"
fi

echo ""
echo "========================================"
echo "  crossPlatformBackend 构建完成！"
echo "========================================"
echo ""
echo "启动生产服务（两种方式可选）："
echo ""
echo "方式1：使用 nodemon 监听模式（prod）"
echo "  cd $APP_DIR && pnpm prod"
echo ""
echo "方式2：使用 node 直接运行编译后的文件（start）"
echo "  cd $APP_DIR && pnpm start"
echo ""
echo "或者在 backend 目录运行："
echo "  pnpm koa-api:prod"
echo "  pnpm koa-api:start"
echo ""
echo "========================================"
date
