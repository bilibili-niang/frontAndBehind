#!/bin/bash
echo "=== 谁在用 30033 ==="
ss -tlnp | grep 30033
echo "=== 杀掉占用进程 ==="
fuser -k 30033/tcp 2>/dev/null || true
sleep 2
echo "=== 再检查 ==="
ss -tlnp | grep 30033 || echo "端口已释放"
echo "=== 启动 nginx ==="
/www/server/nginx/sbin/nginx -c /www/server/nginx/conf/nginx.conf 2>&1
sleep 2
echo "=== 测试 ==="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/.well-known/acme-challenge/test123
echo ""
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1/
echo ""
