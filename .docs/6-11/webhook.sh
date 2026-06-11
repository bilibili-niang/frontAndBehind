#!/bin/bash
# set -e  # 任一命令失败即退出（按需启用）

echo "========== [1/14] 开始部署 =========="
date

# ===== 配置 =====
PROJECT_DIR="/www/wwwroot/frontAndBehind"
REPO_URL="git@gitee.com:icestone9/frontAndBehind.git"
BRANCH="main"
# 明文配置 token（如果需要）
GITEE_TOKEN="0f49a7d17719ce94cacd9303d21866dc"

echo "===== 配置 ====="
echo "项目目录: $PROJECT_DIR"
echo "仓库地址: $REPO_URL"
echo "分支: $BRANCH"
echo ""

# ===== [2/14] 检查SSH配置 =====
echo "========== [2/14] 检查SSH配置 =========="
ls -la ~/.ssh/ 2>/dev/null || echo "~/.ssh 目录不存在"
echo ""

# ===== [3/14] 测试SSH连接到Gitee =====
echo "========== [3/14] 测试Gitee SSH连接 =========="
ssh-keyscan -H gitee.com >> ~/.ssh/known_hosts 2>/dev/null || echo "ssh-keyscan可能失败"
echo "--- 测试SSH连接 ---"
GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" ssh -T git@gitee.com 2>&1
SSH_STATUS=$?
echo "SSH连接返回码: $SSH_STATUS"
if [ $SSH_STATUS -eq 1 ]; then
    echo "✓ SSH连接成功！Gitee已认证！"
elif [ $SSH_STATUS -eq 255 ]; then
    echo "✗ SSH连接失败！请检查："
    echo "  1. 公钥是否添加到Gitee"
    echo "  2. 私钥权限是否正确"
else
    echo "SSH连接返回码: $SSH_STATUS"
fi
echo ""

# ===== [4/14] 检查项目目录 =====
echo "========== [4/14] 检查项目目录 =========="
if [ -d "$PROJECT_DIR" ]; then
    echo "项目目录已存在"
else
    echo "项目目录不存在，准备创建"
fi
echo ""

# ===== [5/14] 创建/进入项目目录 =====
echo "========== [5/14] 创建/进入项目目录 =========="
mkdir -p "$PROJECT_DIR" || { echo "创建目录失败"; exit 1; }
cd "$PROJECT_DIR" || { echo "进入目录失败"; exit 1; }
echo "当前目录（已进入）: $(pwd)"
echo ""

# ===== [6/14] Git相关操作 =====
echo "========== [6/14] Git操作 =========="

if [ -d ".git" ]; then
    # 情况1：有.git目录，拉取最新代码
    echo "Git仓库已存在，拉取最新代码..."
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git fetch origin || { echo "git fetch失败"; exit 1; }
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git reset --hard origin/$BRANCH || { echo "git reset失败"; exit 1; }
else
    # 情况2：没有.git目录，在原地初始化 git 并拉取，不删除任何文件
    echo "Git仓库不存在，在原地初始化 git 并拉取代码..."
    git init
    git remote add origin "$REPO_URL"
    echo "拉取最新代码..."
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git fetch origin || { echo "git fetch失败"; exit 1; }
    GIT_SSH_COMMAND="ssh -o StrictHostKeyChecking=no" git reset --hard origin/$BRANCH || { echo "git reset失败"; exit 1; }
    echo "代码拉取完成！"
fi
echo ""

# ===== [7/14] 查看项目结构 =====
echo "========== [7/14] 查看项目结构 =========="
ls -la
echo ""

# ===== [8/14] 检查Node环境 =====
echo "========== [8/14] 检查Node环境 =========="
which node || echo "node未找到"
node --version || echo "node执行失败"
which npm || echo "npm未找到"
npm --version || echo "npm执行失败"
which pnpm || echo "pnpm未找到"
echo ""

# ===== [9/14] 配置国内镜像源 =====
echo "========== [9/14] 配置国内镜像源 =========="
# 优先使用华为云镜像（已验证可用）
MIRROR_URL="https://mirrors.huaweicloud.com/repository/npm/"

# 写入根目录 .npmrc（如果不存在）
if [ ! -f "$PROJECT_DIR/.npmrc" ]; then
    echo "registry=$MIRROR_URL" > "$PROJECT_DIR/.npmrc"
    echo "已创建根目录 .npmrc"
fi

# 写入 backend/.npmrc（覆盖原有 registry 配置）
echo "registry=$MIRROR_URL" > "$PROJECT_DIR/backend/.npmrc"
echo "已更新 backend/.npmrc"

# 同时设置全局配置（兼容 pnpm 内部调用）
npm config set registry "$MIRROR_URL"
pnpm config set registry "$MIRROR_URL"

echo "已设置 registry 为 $MIRROR_URL"
echo ""

# ===== [10/14] 安装依赖 =====
echo "========== [10/14] 安装依赖 =========="
command -v pnpm >/dev/null 2>&1 || npm install -g pnpm

# 安装 backend workspace 依赖（这是核心）
if [ -f "$PROJECT_DIR/backend/package.json" ]; then
    echo "安装 backend workspace 依赖..."
    cd "$PROJECT_DIR/backend"
    pnpm install || echo "backend pnpm install失败"
else
    echo "未找到 backend/package.json"
fi
echo ""

# ===== [11/14] 构建依赖包 =====
echo "========== [11/14] 构建依赖包 =========="
if [ -f "$PROJECT_DIR/backend/package.json" ]; then
    cd "$PROJECT_DIR/backend"
    echo "构建 @behind/common 和 @behind/utils"
    pnpm build:packages || echo "依赖包构建失败"
else
    echo "未找到 backend/package.json"
fi
echo ""

# ===== [12/14] 构建后端项目 =====
echo "========== [12/14] 构建后端项目 =========="

# 统一使用绝对路径，避免 cd 嵌套出错
for APP in crossPlatformBackend fileManagerServer unifiedBackend; do
    APP_DIR="$PROJECT_DIR/backend/apps/$APP"
    if [ -d "$APP_DIR" ] && [ -f "$APP_DIR/package.json" ]; then
        echo "--- 构建 $APP ---"
        cd "$APP_DIR"
        pnpm build 2>&1
    else
        echo "$APP 目录或 package.json 不存在，跳过"
    fi
done
echo ""

# ===== [13/14] 重启 PM2 服务 =====
echo "========== [13/14] 重启 PM2 服务 =========="
if [ -f "$PROJECT_DIR/backend/apps/unifiedBackend/ecosystem.config.cjs" ]; then
    cd "$PROJECT_DIR/backend/apps/unifiedBackend"
    echo "重启 unified-backend 服务"
    pm2 restart ecosystem.config.cjs 2>&1 || pm2 start ecosystem.config.cjs 2>&1
    pm2 save
else
    echo "未找到 PM2 配置文件"
fi
echo ""

# ===== [14/14] 完成 =====
echo "========== [14/14] 部署完成 =========="
date
