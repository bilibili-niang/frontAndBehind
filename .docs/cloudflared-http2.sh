#!/bin/bash
set -e
echo "=== 停掉旧容器 ==="
docker stop cloudflared-tunnel 2>/dev/null || true
docker rm cloudflared-tunnel 2>/dev/null || true

echo "=== 用 HTTP/2 协议重启 ==="
docker run -d \
  --name cloudflared-tunnel \
  --restart unless-stopped \
  --network host \
  docker.m.daocloud.io/cloudflare/cloudflared:latest \
  tunnel --protocol http2 --no-autoupdate run \
  --token eyJhIjoiNDljZTI2NGFmYzM1ZGY5ZjU0OGM4OTFlNmQ3Y2RlMWUiLCJ0IjoiYjJhMWQ0NDUtNGJmNy00NWRkLWEwYzMtOGJkNDE4OGIyZmU3IiwicyI6IllUSmtOR1E0TTJZdE5qQTRPQzAwT0dJMExXSXpOV010WVRGbFpERTJOR0ZsTTJVeCJ9

sleep 8
echo "=== 容器状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}' | grep cloudflared
echo "=== 最新日志 ==="
docker logs --tail 10 cloudflared-tunnel 2>&1
