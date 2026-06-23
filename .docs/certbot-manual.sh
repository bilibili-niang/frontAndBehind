#!/bin/bash
set -e
echo "=== 杀掉 nginx ==="
killall -9 nginx 2>/dev/null || true
sleep 2
echo "=== 用 certbot manual DNS 验证 ==="
certbot certonly --manual \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --preferred-challenges dns \
  --force-renewal \
  2>&1 | head -30
