#!/bin/bash
set -e
echo "=== 下载 cloudflared ==="
cd /tmp
curl -L -m 120 -o cloudflared.rpm "https://gh-proxy.com/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-x86_64.rpm" 2>&1 | tail -3
ls -lh cloudflared.rpm
echo "=== 安装 ==="
rpm -ivh cloudflared.rpm 2>&1 || yum localinstall -y cloudflared.rpm 2>&1
echo "=== 验证 ==="
cloudflared --version
