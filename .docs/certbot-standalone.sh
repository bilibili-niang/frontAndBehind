#!/bin/bash
set -e
echo "=== 1. 临时停止 nginx ==="
/www/server/nginx/sbin/nginx -s stop 2>/dev/null || killall nginx 2>/dev/null || true
sleep 2
echo "=== 2. 确保 80 端口空闲 ==="
ss -tlnp | grep :80 || echo "80 端口已空闲"
echo "=== 3. 用 standalone 模式申请证书 ==="
certbot certonly --standalone \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --non-interactive \
  --force-renewal \
  --http-01-port 80 \
  2>&1
echo "=== 4. 重启 nginx ==="
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
sleep 2
echo "=== 5. 证书状态 ==="
certbot certificates 2>&1 | head -15
echo "=== 6. 证书文件 ==="
ls -la /etc/letsencrypt/live/mail.fight4beauty.com/ 2>&1
