#!/bin/bash
echo "========== 开始部署 =========="
date

# 项目配置
PROJECT_DIR="/www/wwwroot/frontAndBehind"
REPO_URL="https://github.com/bilibili-niang/frontAndBehind.git"
BRANCH="main"

# 创建日志目录
LOG_DIR="/www/wwwroot/deploy_logs"
mkdir -p $LOG_DIR
LOG_FILE="$LOG_DIR/deploy_$(date +%Y%m%d_%H%M%S).log"

# 记录日志
exec > $LOG_FILE 2>&1

echo "项目目录: $PROJECT_DIR"

# 1. 如果项目目录不存在，克隆仓库
if [ ! -d "$PROJECT_DIR" ]; then
  echo "克隆仓库..."
  cd /www/wwwroot
  git clone $REPO_URL frontAndBehind
  cd $PROJECT_DIR
else
  echo "拉取最新代码..."
  cd $PROJECT_DIR
  git fetch origin
  git reset --hard origin/$BRANCH
  git pull origin $BRANCH
fi

# 2. 安装依赖
echo "安装依赖..."
cd $PROJECT_DIR
npm install -g pnpm
pnpm install

# 3. 构建所有依赖包
echo "====================================="
echo "构建所有依赖包 (build:packages)..."
echo "====================================="
cd $PROJECT_DIR/backend
if pnpm build:packages 2>&1; then
  echo "依赖包构建成功!"
else
  echo "依赖包构建失败!"
fi

# 4. 构建和部署 crossPlatformBackend
echo "====================================="
echo "构建 crossPlatformBackend..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/crossPlatformBackend
if [ -f "package.json" ]; then
  echo "安装 crossPlatformBackend 依赖..."
  pnpm install
  
  echo "构建 crossPlatformBackend..."
  if pnpm build 2>&1; then
    echo "crossPlatformBackend 构建成功!"
  else
    echo "crossPlatformBackend 构建失败!"
  fi
else
  echo "未找到 crossPlatformBackend package.json，跳过构建。"
fi

# 5. 构建和部署 fileManagerServer
echo "====================================="
echo "构建 fileManagerServer..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/fileManagerServer
if [ -f "package.json" ]; then
  echo "安装 fileManagerServer 依赖..."
  pnpm install
  
  echo "构建 fileManagerServer..."
  if pnpm build 2>&1; then
    echo "fileManagerServer 构建成功!"
  else
    echo "fileManagerServer 构建失败!"
  fi
else
  echo "未找到 fileManagerServer package.json，跳过构建。"
fi

# 6. 构建和部署 unifiedBackend
echo "====================================="
echo "构建 unifiedBackend..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/unifiedBackend
if [ -f "package.json" ]; then
  echo "安装 unifiedBackend 依赖..."
  pnpm install
  
  echo "构建 unifiedBackend..."
  if pnpm build 2>&1; then
    echo "unifiedBackend 构建成功!"
  else
    echo "unifiedBackend 构建失败!"
  fi
else
  echo "未找到 unifiedBackend package.json，跳过构建。"
fi

# 7. 使用 PM2 重启服务
echo "====================================="
echo "重启 PM2 服务..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/unifiedBackend
if [ -f "ecosystem.config.cjs" ]; then
  echo "重启 unifiedBackend 服务..."
  pm2 restart ecosystem.config.cjs || pm2 start ecosystem.config.cjs
  pm2 save
else
  echo "未找到 PM2 配置文件。"
fi

echo "====================================="
echo "部署完成!"
echo "====================================="
date
