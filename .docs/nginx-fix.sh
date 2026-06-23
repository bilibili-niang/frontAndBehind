#!/bin/bash
set -e
echo "=== 杀掉旧 nginx 进程 ==="
killall nginx 2>/dev/null || true
sleep 2
echo "=== 重新启动 nginx ==="
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
sleep 2
echo "=== nginx 进程 ==="
ps aux | grep nginx | grep -v grep | head -3
echo "=== PID 文件 ==="
cat /www/server/nginx/logs/nginx.pid 2>/dev/null || echo "无 PID 文件"
echo "=== 测试本地 ACME ==="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/.well-known/acme-challenge/test123
echo ""
echo "=== 测试 Roundcube ==="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/
echo ""
