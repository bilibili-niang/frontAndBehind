#!/bin/bash
set -e
echo "=== DNS 验证 ==="
nslookup mail.fight4beauty.com 2>/dev/null || host mail.fight4beauty.com 2>/dev/null || echo "无 DNS 工具，跳过"
echo "=== 安装 epel-release ==="
yum install -y epel-release 2>&1 | tail -5
echo "=== 安装 certbot + nginx 插件 ==="
yum install -y certbot python3-certbot-nginx 2>&1 | tail -10
echo "=== certbot 版本 ==="
certbot --version 2>&1
