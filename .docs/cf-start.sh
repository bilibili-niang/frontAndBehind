#!/bin/bash
set -e
echo "=== 拉取 cloudflared 镜像 ==="
docker pull docker.m.daocloud.io/cloudflare/cloudflared:latest 2>&1 | tail -10
echo "=== 启动 cloudflared 容器 ==="
docker run -d \
  --name cloudflared-tunnel \
  --restart unless-stopped \
  docker.m.daocloud.io/cloudflare/cloudflared:latest \
  tunnel --no-autoupdate run \
  --token eyJhIjoiNDljZTI2NGFmYzM1ZGY5ZjU0OGM4OTFlNmQ3Y2RlMWUiLCJ0IjoiYjJhMWQ0NDUtNGJmNy00NWRkLWEwYzMtOGJkNDE4OGIyZmU3IiwicyI6IllUSmtOR1E0TTJZdE5qQTRPQzAwT0dJMExXSXpOV010WVRGbFpERTJOR0ZsTTJVeCJ9
echo "=== 等待 10 秒 ==="
sleep 10
echo "=== 容器状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 日志 ==="
docker logs --tail 15 cloudflared-tunnel 2>&1
