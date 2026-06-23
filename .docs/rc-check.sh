#!/bin/bash
echo "=== 状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo "=== 日志最后 20 行 ==="
docker logs --tail 20 roundcube 2>&1
echo "=== HTTP 头 ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== 页面前 60 行 ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -60
