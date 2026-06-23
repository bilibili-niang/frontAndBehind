#!/bin/bash
# 清空日志
> /root/roundcube/www/logs/errors.log
# 重新访问
curl -sI -m 8 http://127.0.0.1:20080/ > /dev/null
sleep 1
echo "=== errors after fresh request ==="
cat /root/roundcube/www/logs/errors.log
echo "=== apache error log ==="
docker exec roundcube cat /var/log/apache2/error.log 2>&1 | tail -20
echo "=== current time ==="
date
