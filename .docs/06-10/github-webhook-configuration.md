# GitHub WebHook 自动部署配置文档

## 📋 概述

本配置实现了 GitHub 代码 push 后自动构建并部署到宝塔面板网站的功能。

## 🔧 宝塔面板配置

### WebHook 信息

| 项目 | 值 |
|------|-----|
| **Hook 名称** | GitHub-Deploy |
| **添加时间** | 2026/06/10 19:34:29 |
| **访问密钥** | LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu |
| **WebHook URL** | http://103.236.97.248:8090/hook?access_key=LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu |

### 执行脚本

```bash
#!/bin/bash
echo "========== 开始部署 =========="
date

# 项目配置
PROJECT_DIR="/www/wwwroot/frontAndBehind"
DEPLOY_DIR="/www/wwwroot/panel_ssl_site"
REPO_URL="https://github.com/bilibili-niang/frontAndBehind.git"
BRANCH="main"

# 创建日志目录
LOG_DIR="/www/wwwroot/deploy_logs"
mkdir -p $LOG_DIR
LOG_FILE="$LOG_DIR/deploy_$(date +%Y%m%d_%H%M%S).log"

# 记录日志
exec > $LOG_FILE 2>&1

echo "部署目录: $PROJECT_DIR"
echo "目标目录: $DEPLOY_DIR"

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

# 2. 检查是否有 package.json
if [ ! -f "package.json" ]; then
    echo "错误：找不到 package.json"
    exit 1
fi

# 3. 安装依赖
echo "安装依赖..."
npm install -g pnpm
pnpm install

# 4. 构建管理后台
echo "构建管理后台..."
cd frontApps/apps/admin
pnpm build:prod
cd ../../..

# 5. 部署到网站目录
echo "部署网站..."
if [ ! -d "$DEPLOY_DIR" ]; then
    mkdir -p $DEPLOY_DIR
else
    # 备份旧版本
    BACKUP_DIR="$DEPLOY_DIR.backup_$(date +%Y%m%d_%H%M%S)"
    mv $DEPLOY_DIR $BACKUP_DIR
    mkdir -p $DEPLOY_DIR
fi

# 复制构建结果
cp -r frontApps/apps/admin/dist/* $DEPLOY_DIR/

# 6. 设置权限
echo "设置文件权限..."
chown -R www:www $DEPLOY_DIR
chmod -R 755 $DEPLOY_DIR

echo "========== 部署完成 =========="
date
```

### 脚本功能说明

1. **代码拉取**：自动从 GitHub 拉取最新代码
2. **依赖安装**：使用 pnpm 安装项目依赖
3. **项目构建**：执行 `pnpm build:prod` 构建管理后台
4. **网站部署**：将构建结果部署到目标目录
5. **版本备份**：部署前自动备份旧版本
6. **日志记录**：每次部署都有详细的日志记录

## 🌐 GitHub WebHook 配置

### 配置步骤

1. **打开 GitHub 仓库设置**
   - 访问：https://github.com/bilibili-niang/frontAndBehind/settings/hooks
   - 点击 "Add webhook"

2. **填写 Payload URL**
   - Payload URL: `http://103.236.97.248:8090/hook?access_key=LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu`

3. **配置 Content type**
   - Content type: `application/json`

4. **配置 Secret（可选）**
   - 可以留空，或者设置一个密钥用于验证

5. **选择触发事件**
   - 选择 "Just the push event"（仅 push 事件）
   - 或者 "Send me everything"（所有事件）

6. **启用 WebHook**
   - 勾选 "Active"
   - 点击 "Add webhook"

### WebHook 配置截图

```
Payload URL: http://103.236.97.248:8090/hook?access_key=LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu
Content type: application/json
Secret: (留空或设置)
Which events would you like to trigger this webhook? Just the push event
Active: ✅ 勾选
```

## 📁 目录结构

```
/www/wwwroot/
├── frontAndBehind/          # 项目源码目录
│   ├── frontApps/
│   │   └── apps/admin/dist/ # 构建输出
│   └── package.json
├── panel_ssl_site/          # 网站部署目录
└── deploy_logs/             # 部署日志目录
    └── deploy_YYYYMMDD_HHMMSS.log
```

## 🔍 部署测试

### 测试 WebHook

在宝塔面板中：
1. 点击 WebHook 列表中的 "测试" 按钮
2. 查看是否正常触发
3. 检查 "日志" 按钮查看执行结果

### 手动测试命令

```bash
# 在服务器上手动测试
cd /www/wwwroot
git clone https://github.com/bilibili-niang/frontAndBehind.git
cd frontAndBehind
npm install -g pnpm
pnpm install
cd frontApps/apps/admin
pnpm build:prod
```

## 📊 监控和调试

### 查看部署日志

在宝塔面板中：
1. 点击 WebHook 列表中的 "日志" 按钮
2. 查看每次部署的执行记录

### 日志文件位置

所有部署日志保存在：
```
/www/wwwroot/deploy_logs/deploy_YYYYMMDD_HHMMSS.log
```

### 查看网站访问日志

在宝塔面板 → 网站 → 设置 → 日志

## ⚙️ 环境要求

- **Node.js**: >= 18
- **pnpm**: >= 8
- **Git**: 已安装
- **宝塔面板**: 已安装 WebHook 插件
- **端口**: 8090 需开放（宝塔安全组）

## 🔐 安全建议

1. **保护密钥**：不要将 access_key 提交到代码仓库
2. **IP 白名单**：在宝塔安全组中限制只有 GitHub IP 可以访问 8090 端口
3. **定期备份**：确保部署前的备份机制正常工作
4. **权限控制**：脚本执行权限最小化

## 🚀 工作流程

```
1. 开发者 push 代码到 GitHub main 分支
   ↓
2. GitHub 触发 WebHook 请求
   ↓
3. 宝塔 WebHook 插件接收请求
   ↓
4. 执行部署脚本
   - 拉取最新代码
   - 安装依赖
   - 构建项目
   - 部署到网站目录
   - 设置权限
   ↓
5. 部署完成，记录日志
   ↓
6. 用户访问网站看到更新
```

## 📝 常见问题

### Q: 部署失败怎么办？
A: 查看部署日志（`/www/wwwroot/deploy_logs/`）分析错误原因

### Q: 如何回滚到旧版本？
A: 部署脚本会自动备份旧版本到 `panel_ssl_site.backup_YYYYMMDD_HHMMSS`，手动恢复即可

### Q: 能否只部署特定分支？
A: 可以，修改脚本中的 `BRANCH` 变量为目标分支名称

### Q: 如何修改部署目录？
A: 修改脚本中的 `DEPLOY_DIR` 变量为目标目录

## 🔄 后续优化建议

1. **添加部署通知**：部署完成后发送邮件或企业微信通知
2. **支持多环境**：根据分支部署到不同环境（测试/生产）
3. **添加健康检查**：部署后验证网站是否正常运行
4. **性能优化**：使用缓存加速依赖安装和构建过程
5. **CDN 刷新**：部署后自动刷新 CDN 缓存

---

**最后更新**: 2026-06-10
