#!/bin/bash
set -e
echo "=== 临时关闭防火墙 ==="
systemctl stop firewalld 2>/dev/null || true
sleep 1
echo "=== 确认防火墙状态 ==="
systemctl status firewalld 2>&1 | head -5
echo "=== 确认 80 端口 ==="
ss -tlnp | grep :80 || echo "80 端口空闲"
echo "=== 申请证书 ==="
certbot certonly --standalone \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --non-interactive \
  --force-renewal \
  --http-01-port 80 \
  2>&1 | tail -20
echo "=== 重启防火墙 ==="
systemctl start firewalld 2>/dev/null || true
echo "=== 重启 nginx ==="
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
echo "=== 证书 ==="
ls /etc/letsencrypt/live/mail.fight4beauty.com/ 2>&1
