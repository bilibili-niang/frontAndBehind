#!/bin/bash
echo "=== Apache error log ==="
docker exec roundcube cat /var/log/apache2/error.log 2>&1 | tail -20
echo "=== Roundcube errors ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -10
echo "=== 内存 ==="
free -h
