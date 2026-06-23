#!/bin/bash
# 1. 创建 nginx 反代配置
cat > /www/server/panel/vhost/nginx/mail_webmail.conf <<'NGINX'
server {
    listen 80;
    server_name mail.fight4beauty.com;

    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:20080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
NGINX

echo "=== 测试 nginx 配置 ==="
nginx -t 2>&1
echo "=== 重载 nginx ==="
nginx -s reload 2>&1
echo "=== 测试访问 ==="
curl -s -m 10 -o /dev/null -w 'http_code=%{http_code}\n' http://127.0.0.1:80/ -H 'Host: mail.fight4beauty.com'
echo "=== 外网测试 ==="
curl -s -m 10 -o /dev/null -w 'http_code=%{http_code}\n' http://mail.fight4beauty.com/ 2>&1
