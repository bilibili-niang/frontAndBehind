#!/usr/bin/env node
const { execSync } = require('child_process');
const path = require('path');

function log(msg) {
  console.log(`[unified-backend:prod] ${msg}`);
}

function exec(cmd, options = {}) {
  log(`执行: ${cmd}`);
  try {
    execSync(cmd, { 
      stdio: 'inherit',
      cwd: options.cwd || process.cwd(),
      ...options 
    });
    log(`✓ 完成: ${cmd}`);
  } catch (error) {
    log(`✗ 失败: ${cmd}`);
    throw error;
  }
}

const projectRoot = path.resolve(__dirname, '../../../');
const backendRoot = path.resolve(projectRoot, 'backend');
const unifiedBackendRoot = path.resolve(backendRoot, 'apps/unifiedBackend');

log('========================================');
log('开始 unified-backend 生产环境启动流程');
log('========================================');

log('项目根目录: ' + projectRoot);
log('后端根目录: ' + backendRoot);
log('UnifiedBackend 目录: ' + unifiedBackendRoot);

// 1. 安装依赖
log('----------------------------------------');
log('步骤 1/5: 安装项目依赖');
log('----------------------------------------');
exec('pnpm install', { cwd: projectRoot });

// 2. 构建依赖包
log('----------------------------------------');
log('步骤 2/5: 构建依赖包 (@behind/common, @behind/utils)');
log('----------------------------------------');
exec('pnpm build:packages', { cwd: backendRoot });

// 3. 构建 unified-backend
log('----------------------------------------');
log('步骤 3/5: 构建 unified-backend');
log('----------------------------------------');
exec('pnpm build', { cwd: unifiedBackendRoot });

// 4. 验证构建结果
log('----------------------------------------');
log('步骤 4/5: 验证构建结果');
log('----------------------------------------');
const distPath = path.resolve(unifiedBackendRoot, 'dist');
const fs = require('fs');
if (fs.existsSync(distPath)) {
  log(`✓ dist 目录存在: ${distPath}`);
  const files = fs.readdirSync(distPath);
  log(`  包含文件: ${files.join(', ')}`);
  
  const mainJsPath = path.resolve(distPath, 'main.js');
  if (fs.existsSync(mainJsPath)) {
    log(`✓ main.js 存在: ${mainJsPath}`);
  } else {
    throw new Error('dist/main.js 不存在，构建可能失败！');
  }
} else {
  throw new Error('dist 目录不存在，构建失败！');
}

// 5. 启动服务
log('----------------------------------------');
log('步骤 5/5: 启动 unified-backend 生产服务');
log('----------------------------------------');
log('即将执行: pnpm unifiedBehind:Prod');
log('========================================');

// 直接执行启动命令
process.chdir(unifiedBackendRoot);
require('child_process').execSync('pnpm unifiedBehind:Prod', { 
  stdio: 'inherit' 
});
