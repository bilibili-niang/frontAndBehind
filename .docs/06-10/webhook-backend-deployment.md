# GitHub WebHook 自动部署后端项目配置文档

## 配置日期
2026-06-10

## 概述
本文档记录了如何配置 GitHub WebHook 与宝塔面板联动，实现代码 push 后自动部署两个后端项目：
- crossPlatformBackend
- fileManagerServer

## 1. 宝塔 WebHook 配置

### 1.1 WebHook 信息
| 项目 | 值 |
|------|-----|
| Hook 名称 | GitHub-Deploy |
| 添加时间 | 2026/06/10 19:34:29 |
| 访问密钥 | LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu |
| WebHook URL | http://103.236.97.248:8090/hook?access_key=LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu |

### 1.2 部署脚本
```bash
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
exec &gt; $LOG_FILE 2&gt;&1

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

# 3. 构建和部署 crossPlatformBackend
echo "====================================="
echo "构建 crossPlatformBackend..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/crossPlatformBackend
if [ -f "package.json" ]; then
  echo "安装 crossPlatformBackend 依赖..."
  pnpm install
  
  echo "构建 crossPlatformBackend..."
  if npm run build 2&gt;&1; then
    echo "crossPlatformBackend 构建成功!"
  else
    echo "crossPlatformBackend 构建失败!"
  fi
else
  echo "未找到 crossPlatformBackend package.json，跳过构建。"
fi

# 4. 构建和部署 fileManagerServer
echo "====================================="
echo "构建 fileManagerServer..."
echo "====================================="
cd $PROJECT_DIR/backend/apps/fileManagerServer
if [ -f "package.json" ]; then
  echo "安装 fileManagerServer 依赖..."
  pnpm install
  
  echo "构建 fileManagerServer..."
  if npm run build 2&gt;&1; then
    echo "fileManagerServer 构建成功!"
  else
    echo "fileManagerServer 构建失败!"
  fi
else
  echo "未找到 fileManagerServer package.json，跳过构建。"
fi

echo "====================================="
echo "部署完成!"
echo "====================================="
date
```

### 1.3 脚本功能说明
1. **代码拉取**：自动从 GitHub 拉取最新代码
2. **依赖安装**：使用 pnpm 安装项目依赖
3. **项目构建**：分别构建 crossPlatformBackend 和 fileManagerServer
4. **日志记录**：每次部署都有详细的日志记录

## 2. GitHub WebHook 配置

### 2.1 Payload URL
```
http://103.236.97.248:8090/hook?access_key=LY7QyisPIrgnU1gRP14bulLVIqDtpYEJduMi3ZtbM3cCRxfu
```

### 2.2 Content Type
```
application/json
```

### 2.3 Secret
（留空）

### 2.4 SSL Verification
启用 SSL 验证

### 2.5 Which events would you like to trigger this webhook
选择 "Just the push event"

### 2.6 Active
勾选 "Active"

## 3. 部署测试

### 3.1 测试记录
- **测试时间**：2026-06-10 19:46:07
- **测试结果**：触发成功
- **调用次数**：1 次

### 3.2 初始日志
```
========== 开始部署 ==========
Wed Jun 10 11:46:07 UTC 2026
```

## 4. 目录结构
```
/www/wwwroot/
├── frontAndBehind/          # 项目源码目录
│   ├── backend/
│   │   ├── apps/
│   │   │   ├── crossPlatformBackend/
│   │   │   └── fileManagerServer/
│   │   └── packages/
│   └── package.json
└── deploy_logs/             # 部署日志目录
    └── deploy_YYYYMMDD_HHMMSS.log
```

## 5. 后端项目信息

### 5.1 crossPlatformBackend
- **项目路径**：backend/apps/crossPlatformBackend
- **构建命令**：npm run build
- **功能**：提供跨平台后端 API 服务

### 5.2 fileManagerServer
- **项目路径**：backend/apps/fileManagerServer
- **构建命令**：npm run build
- **功能**：文件管理服务器

## 6. 工作流程
```
1. 开发者 push 代码到 GitHub main 分支
   ↓
2. GitHub 触发 WebHook 请求到宝塔面板
   ↓
3. 宝塔 WebHook 插件接收请求
   ↓
4. 执行部署脚本
   - 拉取最新代码
   - 安装依赖
   - 构建两个后端项目
   - 记录部署日志
   ↓
5. 部署完成
```

## 7. 监控和调试

### 7.1 查看部署日志
在宝塔 WebHook 插件页面，点击"日志"按钮查看部署日志。

### 7.2 手动测试
可以直接在宝塔 WebHook 插件页面，点击"测试"按钮手动触发部署。

### 7.3 安全建议
1. **保护密钥**：不要将 access_key 提交到代码仓库
2. **IP 白名单**：在宝塔安全组中限制只有 GitHub IP 可以访问 8090 端口
3. **定期备份**：确保部署前的备份机制正常工作
4. **权限控制**：脚本执行权限最小化

## 8. 后续优化建议

### 8.1 优化方向
1. **部署通知**：部署完成后发送邮件或企业微信通知
2. **健康检查**：部署后验证服务是否正常运行
3. **性能优化**：使用缓存加速依赖安装和构建过程
4. **CDN 刷新**：部署后自动刷新 CDN 缓存
5. **回滚机制**：支持快速回滚到上一个版本

### 8.2 可选功能
- 支持多分支部署
- 支持按标签部署
- 支持部署前预检查
- 支持部署后自动重启服务

## 9. 注意事项

### 9.1 环境要求
- Node.js: >= 18
- pnpm: 已安装
- Git: 已安装
- 宝塔面板: 已安装 WebHook 插件
- 端口: 8090 需要开放（宝塔安全组）

### 9.2 权限设置
确保部署脚本有执行权限，并且目标目录有读写权限。

## 10. 相关文档

- 前端部署文档：.docs/06-10/github-webhook-configuration.md
- 项目 README：README.md

---
**文档版本**：1.0
**最后更新**：2026-06-10
