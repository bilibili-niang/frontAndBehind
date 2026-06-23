#!/bin/bash
echo "=== 服务器自身 DNS 解析 ==="
dig +short mail.fight4beauty.com 2>/dev/null || host mail.fight4beauty.com 2>/dev/null
echo "=== nginx 所有 server_name ==="
grep -r 'server_name' /www/server/panel/vhost/nginx/ 2>/dev/null
grep -r 'server_name' /www/server/nginx/conf/nginx.conf 2>/dev/null | head -5
echo "=== 默认 nginx 配置 ==="
cat /www/server/nginx/conf/nginx.conf | grep -A5 'default_server' | head -10
echo "=== 用 IP + Host 测试 ==="
curl -s -m 5 -o /dev/null -w '252: %{http_code}\n' http://103.236.97.252/ -H 'Host: mail.fight4beauty.com'
curl -s -m 5 -o /dev/null -w '253: %{http_code}\n' http://103.236.97.253/ -H 'Host: mail.fight4beauty.com'
