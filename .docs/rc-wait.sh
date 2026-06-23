#!/bin/bash
echo "=== 等待编译完成（再等 3 分钟）==="
sleep 180
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 日志最后 10 行 ==="
docker logs --tail 10 roundcube 2>&1
echo "=== HTTP 头 ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== 页面 30 行 ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -30
