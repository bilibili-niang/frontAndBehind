#!/bin/bash
set -e
echo "=== webroot 目录 ==="
ls -laR /www/wwwroot/mail.fight4beauty.com/.well-known/ 2>&1
echo "=== 手动测试 nginx 本地访问 ==="
mkdir -p /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge/
echo "test-file-content" > /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge/test123
curl -s -o /dev/null -w "%{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/.well-known/acme-challenge/test123
echo ""
echo "=== 检查是否有默认站点拦截 ==="
grep -n "listen 80" /www/server/panel/vhost/nginx/*.conf 2>/dev/null
echo "=== nginx 所有 server_name ==="
grep -n "server_name" /www/server/panel/vhost/nginx/*.conf 2>/dev/null
echo "=== 检查 0.default.conf ==="
cat /www/server/panel/vhost/nginx/0.default.conf 2>/dev/null | head -30
