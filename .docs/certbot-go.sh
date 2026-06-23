#!/bin/bash
set -e
echo "=== 申请 SSL 证书 ==="
certbot certonly --webroot \
  -w /www/wwwroot/mail.fight4beauty.com \
  -d mail.fight4beauty.com \
  --email icestone@fight4beauty.com \
  --agree-tos \
  --non-interactive \
  --force-renewal \
  2>&1
echo "=== 证书路径 ==="
ls -la /etc/letsencrypt/live/mail.fight4beauty.com/ 2>&1
