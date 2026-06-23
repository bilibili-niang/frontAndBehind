#!/bin/bash
echo "=== include ==="
grep 'include' /www/server/nginx/conf/nginx.conf | head -8
echo "=== 0.default.conf ==="
cat /www/server/panel/vhost/nginx/0.default.conf
echo "=== mail_webmail.conf ==="
cat /www/server/panel/vhost/nginx/mail_webmail.conf
echo "=== 252+Host ==="
curl -s -m 5 -o /dev/null -w '%{http_code}\n' http://103.236.97.252/ -H 'Host: mail.fight4beauty.com'
echo "=== 253+Host ==="
curl -s -m 5 -o /dev/null -w '%{http_code}\n' http://103.236.97.253/ -H 'Host: mail.fight4beauty.com'
echo "=== localhost+Host ==="
curl -s -m 5 -o /dev/null -w '%{http_code}\n' http://127.0.0.1/ -H 'Host: mail.fight4beauty.com'
