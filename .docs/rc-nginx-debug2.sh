#!/bin/bash
echo "=== nginx include 配置 ==="
grep -r 'include' /www/server/nginx/conf/nginx.conf | head -10
echo "=== 验证 mail_webmail.conf 是否被 include ==="
nginx -T 2>/dev/null | grep 'mail_webmail'
echo "=== 252 上 nginx 监听的所有 IP ==="
ss -tlnp | grep ':80 '
echo "=== 用 localhost 测试 ==="
curl -s -m 5 -o /dev/null -w 'localhost: %{http_code}\n' http://127.0.0.1/ -H 'Host: mail.fight4beauty.com'
echo "=== 253 带 Host ==="
curl -s -m 5 -o /dev/null -w '253+Host: %{http_code}\n' http://103.236.97.253/ -H 'Host: mail.fight4beauty.com'
echo "=== 252 带 Host ==="
curl -s -m 5 -o /dev/null -w '252+Host: %{http_code}\n' http://103.236.97.252/ -H 'Host: mail.fight4beauty.com'
echo "=== 默认 server 块内容 ==="
cat /www/server/panel/vhost/nginx/0.default.conf
