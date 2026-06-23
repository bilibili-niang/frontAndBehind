#!/bin/bash
echo "=== 镜像里 PHP 常量检查 ==="
docker run --rm roundcube-final:latest php -r "echo defined('PDO::MYSQL_ATTR_FOUND_ROWS') ? 'HAS' : 'NO'; echo PHP_EOL;"
echo "=== 容器内 PHP 常量检查 ==="
docker exec roundcube php -r "echo defined('PDO::MYSQL_ATTR_FOUND_ROWS') ? 'HAS' : 'NO'; echo PHP_EOL;"
echo "=== 容器内 PHP 模块 ==="
docker exec roundcube php -m | grep -iE 'pdo|gd|intl|zip|opcache|xml'
echo "=== config dir 状态 ==="
docker exec roundcube ls -la /var/www/html/config/
echo "=== 我的 config（10 行）==="
docker exec roundcube head -10 /var/www/html/config/config.inc.php
