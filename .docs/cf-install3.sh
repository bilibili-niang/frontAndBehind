#!/bin/bash
set -e
cd /tmp
echo "=== 下载 cloudflared（ghfast.top）==="
curl -L -m 300 -o cloudflared "https://ghfast.top/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" 2>&1
ls -lh cloudflared
chmod +x cloudflared
mv cloudflared /usr/local/bin/cloudflared
echo "=== 验证 ==="
cloudflared --version
