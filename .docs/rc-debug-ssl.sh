#!/bin/bash
echo "=== 1. PHP openssl 扩展 ==="
docker exec roundcube php -m | grep -i openssl
echo "=== 2. PHP ssl 扩展 ==="
docker exec roundcube php -m | grep -i ssl
echo "=== 3. Roundcube 最新错误 ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -20
echo "=== 4. Apache error log ==="
docker exec roundcube cat /var/log/apache2/error.log 2>&1 | tail -20
echo "=== 5. PHP ini ssl 设置 ==="
docker exec roundcube php -r "echo ini_get('openssl.cafile'), PHP_EOL; echo ini_get('curl.cainfo'), PHP_EOL;"
echo "=== 6. 用 PHP 代码测试 SSL 连接 mailserver ==="
docker exec roundcube php -r "
\$c = @fsockopen('mailserver', 993, \$errno, \$errstr, 5);
if (\$c) {
    echo 'TCP connect OK' . PHP_EOL;
    \$banner = fgets(\$c, 256);
    echo 'Banner: ' . trim(\$banner) . PHP_EOL;
    fclose(\$c);
} else {
    echo 'TCP FAILED: ' . \$errstr . PHP_EOL;
}
"
