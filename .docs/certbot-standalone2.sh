#!/bin/bash
set -e
echo "=== 杀掉所有 nginx ==="
killall -9 nginx 2>/dev/null || true
sleep 2
echo "=== 确认 80 端口空闲 ==="
ss -tlnp | grep :80 || echo "80 端口空闲"
echo "=== 确认没有 nginx 残留 ==="
ps aux | grep nginx | grep -v grep || echo "无 nginx 进程"
echo "=== 独占 80 端口运行 certbot ==="
certbot certonly --standalone \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --non-interactive \
  --force-renewal \
  --http-01-port 80 \
  --preferred-challenges http \
  -v 2>&1 | tail -30
echo "=== 重启 nginx ==="
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
echo "=== 证书文件 ==="
ls /etc/letsencrypt/live/mail.fight4beauty.com/ 2>&1
