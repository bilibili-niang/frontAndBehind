#!/bin/bash
echo "=== Apache error log ==="
docker exec roundcube cat /var/log/apache2/error.log 2>&1 | tail -30
echo ""
echo "=== Roundcube errors ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -15
echo ""
echo "=== 内存使用 ==="
free -h
echo ""
echo "=== docker stats（快照）==="
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}' 2>&1
