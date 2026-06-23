#!/bin/bash
echo "=== test 1: 启动 PHP 内置 server，看 stderr ==="
# 用 PHP 内置 server 把错误打到 stderr，更直接
docker exec -d roundcube bash -c 'apache2ctl stop 2>&1; sleep 2; cd /var/www/html && php -d display_errors=1 -d log_errors=1 -d error_log=/tmp/php_err.log -S 0.0.0.0:8080 > /tmp/srv.log 2>&1 &'
sleep 3
echo "=== test 2: 用内建 server 访问 ==="
docker exec roundcube curl -s -m 5 http://127.0.0.1:8080/ | head -30
echo ""
echo "=== php err log ==="
docker exec roundcube cat /tmp/php_err.log 2>&1 | head -20
echo ""
echo "=== srv log ==="
docker exec roundcube cat /tmp/srv.log 2>&1 | head -20
