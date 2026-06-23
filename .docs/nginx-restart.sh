#!/bin/bash
set -e
echo "=== 强制重启 nginx ==="
/www/server/nginx/sbin/nginx -s stop -c /www/server/nginx/conf/nginx.conf 2>&1 || true
sleep 2
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
sleep 1
echo "=== 测试本地 ACME 路径 ==="
mkdir -p /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge/
echo "test-content" > /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge/test123
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/.well-known/acme-challenge/test123
echo ""
echo "=== 测试外网 ==="
curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 10 http://103.236.97.253/.well-known/acme-challenge/test123 -H "Host: mail.fight4beauty.com"
echo ""
echo "=== 检查 nginx 进程 ==="
ps aux | grep nginx | grep -v grep | head -3
