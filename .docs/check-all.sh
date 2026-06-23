#!/bin/bash
echo "=== cloudflared 容器状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}' | grep -E "cloudflared|NAMES"
echo "=== cloudflared 最新日志 ==="
docker logs --tail 15 cloudflared-tunnel 2>&1
echo "=== 所有容器 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== nginx 状态 ==="
ps aux | grep nginx | grep -v grep | head -2
echo "=== 80 端口 ==="
ss -tlnp | grep :80
