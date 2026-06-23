#!/bin/bash
echo "=== images ==="
docker images | head -8
echo "=== ext list ==="
docker run --rm roundcube-final:latest php -m 2>&1 | grep -iE 'pdo|gd|intl|zip|opcache|xml'
echo "=== check mysql const ==="
docker run --rm roundcube-final:latest php -r "echo defined('PDO::MYSQL_ATTR_FOUND_ROWS') ? 'HAS' : 'NO'; echo PHP_EOL;"
echo "=== final test ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== html ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -30
echo "=== err ==="
tail -8 /root/roundcube/www/logs/errors.log 2>&1
