#!/bin/bash
set -e
cd /tmp
# 直接下载二进制文件（比 RPM 小）
echo "=== 下载 cloudflared 二进制 ==="
curl -L -m 180 -o cloudflared "https://gh-proxy.com/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" 2>&1
ls -lh cloudflared
echo "=== 安装 ==="
chmod +x cloudflared
mv cloudflared /usr/local/bin/cloudflared
echo "=== 验证 ==="
cloudflared --version
