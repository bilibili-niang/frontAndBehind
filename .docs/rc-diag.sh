#!/bin/bash
echo "=== ps ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo "=== config 文件 ==="
ls -la /root/roundcube/www/config/
echo "=== config 内容（前 15 行）==="
head -15 /root/roundcube/www/config/config.inc.php
echo "=== 错误时间戳 ==="
tail -3 /root/roundcube/www/logs/errors.log
date
echo "=== Apache 进程 ==="
docker exec roundcube ps -ef | grep -E 'apache|php' | head -5
echo "=== 监听端口（容器内）==="
docker exec roundcube ss -tln 2>/dev/null | head -5
echo "=== curl localhost:20080 ==="
curl -v -m 10 http://127.0.0.1:20080/ 2>&1 | head -25
