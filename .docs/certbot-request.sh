#!/bin/bash
set -e
echo "=== 申请 SSL 证书 ==="
certbot --nginx -d mail.fight4beauty.com \
  --non-interactive \
  --agree-tos \
  --email icestone@fight4beauty.com \
  --redirect \
  2>&1
echo "=== 证书状态 ==="
certbot certificates 2>&1
echo "=== nginx 配置测试 ==="
nginx -t 2>&1
echo "=== 重启 nginx ==="
nginx -s reload 2>&1
echo "=== HTTPS 测试 ==="
curl -sk -o /dev/null -w "HTTP %{http_code}" https://mail.fight4beauty.com 2>&1
echo ""
