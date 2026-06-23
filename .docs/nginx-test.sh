#!/bin/bash
set -e
echo "=== reload nginx ==="
/www/server/nginx/sbin/nginx -s reload 2>&1
sleep 2
echo "=== 测试本地 ACME 路径 ==="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/.well-known/acme-challenge/test123
echo ""
echo "=== 测试外网 ACME 路径 ==="
curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 10 http://103.236.97.253/.well-known/acme-challenge/test123 -H "Host: mail.fight4beauty.com"
echo ""
echo "=== 测试 Roundcube ==="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/
echo ""
