#!/bin/bash
echo "=== 容器状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 最新日志 ==="
docker logs --tail 20 cloudflared-tunnel 2>&1
