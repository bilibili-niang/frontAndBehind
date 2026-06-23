#!/bin/bash
set -e

echo "=== 1. 创建 webroot 目录 ==="
mkdir -p /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge

echo "=== 2. 更新 nginx 配置（加 ACME 验证路径）==="
cat > /www/server/panel/vhost/nginx/mail_webmail.conf << 'NGINX'
server {
    listen 80;
    server_name mail.fight4beauty.com;

    client_max_body_size 25m;

    # ACME 验证（certbot 用）
    location /.well-known/acme-challenge/ {
        root /www/wwwroot/mail.fight4beauty.com;
    }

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

echo "=== 3. 测试 nginx 配置 ==="
/www/server/nginx/sbin/nginx -t -c /www/server/nginx/conf/nginx.conf 2>&1

echo "=== 4. 重载 nginx ==="
/www/server/nginx/sbin/nginx -s reload -c /www/server/nginx/conf/nginx.conf 2>&1

echo "=== 5. 申请证书 ==="
certbot certonly --webroot \
  -w /www/wwwroot/mail.fight4beauty.com \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --non-interactive \
  --force-renewal \
  2>&1

echo "=== 6. 证书路径 ==="
ls -la /etc/letsencrypt/live/mail.fight4beauty.com/ 2>&1
