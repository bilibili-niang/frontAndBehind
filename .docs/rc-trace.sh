#!/bin/bash
# 先触发
curl -s -m 5 -o /dev/null -w 'http=%{http_code}\n' http://127.0.0.1:20080/
echo "=== /var/log/apache2/error.log ==="
docker exec roundcube cat /var/log/apache2/error.log 2>&1 | tail -20
echo ""
echo "=== Apache access log ==="
docker exec roundcube tail -10 /var/log/apache2/access.log 2>&1
echo ""
echo "=== Roundcube log_driver 设置（看是否走 syslog）==="
docker exec roundcube php -r "echo ini_get('error_log'), PHP_EOL; echo ini_get('log_errors'), PHP_EOL; echo ini_get('display_errors'), PHP_EOL;"
echo ""
echo "=== 容器内 PHP error log ==="
docker exec roundcube bash -c "find / -name 'php*error*log' 2>/dev/null; find / -name 'php_errors*' 2>/dev/null"
