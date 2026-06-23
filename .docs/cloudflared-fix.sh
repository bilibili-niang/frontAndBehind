#!/bin/bash
set -e
echo "=== 1. 查看宿主机 IP ==="
ip route | grep default | awk '{print $3}'
HOST_GW=$(ip route | grep default | awk '{print $3}')
echo "网关: $HOST_GW"

echo "=== 2. 停掉旧容器 ==="
docker stop cloudflared-tunnel 2>/dev/null || true
docker rm cloudflared-tunnel 2>/dev/null || true

echo "=== 3. 用 host 网络模式重新启动 cloudflared ==="
docker run -d \
  --name cloudflared-tunnel \
  --restart unless-stopped \
  --network host \
  docker.m.daocloud.io/cloudflare/cloudflared:latest \
  tunnel --no-autoupdate run \
  --token eyJhIjoiNDljZTI2NGFmYzM1ZGY5ZjU0OGM4OTFlNmQ3Y2RlMWUiLCJ0IjoiYjJhMWQ0NDUtNGJmNy00NWRkLWEwYzMtOGJkNDE4OGIyZmU3IiwicyI6IllUSmtOR1E0TTJZdE5qQTRPQzAwT0dJMExXSXpOV010WVRGbFpERTJOR0ZsTTJVeCJ9

sleep 5
echo "=== 4. 容器状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}' | grep cloudflared
echo "=== 5. 最新日志 ==="
docker logs --tail 10 cloudflared-tunnel 2>&1
