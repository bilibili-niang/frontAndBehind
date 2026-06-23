#!/bin/bash
cd /tmp
echo "=== 尝试各种源 ==="
for url in \
  "https://ghfast.top/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" \
  "https://ghgo.xyz/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" \
  "https://mirror.ghproxy.com/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" \
  "https://gh-proxy.com/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" \
  "https://ghproxy.net/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" \
  "https://github.moeyy.xyz/https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64"; do
  printf "%-90s " "$url"
  curl -sI -o /dev/null -m 8 -w "code=%{http_code} time=%{time_total}s\n" "$url" 2>&1
done
