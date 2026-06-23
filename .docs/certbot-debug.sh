#!/bin/bash
set -e
echo "=== certbot debug 日志 ==="
tail -30 /var/log/letsencrypt/letsencrypt.log 2>&1
echo "=== 检查 acme-challenge 目录 ==="
ls -laR /www/wwwroot/mail.fight4beauty.com/.well-known/acme-challenge/ 2>&1
echo "=== nginx mail_webmail.conf 当前内容 ==="
cat /www/server/panel/vhost/nginx/mail_webmail.conf 2>&1
echo "=== 测试外网 curl ==="
curl -sv --connect-timeout 10 http://103.236.97.253/.well-known/acme-challenge/test123 -H "Host: mail.fight4beauty.com" 2>&1 | head -30
