#!/bin/bash
echo "=== 直接 PHP CLI 跑 index.php（看错误）==="
docker exec roundcube bash -c "cd /var/www/html && php -d display_errors=1 -d log_errors=1 -d error_log=/tmp/php_err.log -r 'define(\"INSTALL_PATH\", \"/var/www/html/\"); require_once \"program/include/iniset.php\"; require_once \"index.php\";' 2>&1" | head -30
echo ""
echo "=== /tmp/php_err.log ==="
docker exec roundcube cat /tmp/php_err.log 2>&1 | head -30
