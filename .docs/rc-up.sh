#!/bin/bash
set -e
echo "=== 替换 compose 文件 ==="
cp /root/roundcube/docker-compose.yml /root/roundcube/docker-compose.yml.bak 2>/dev/null || true
cat > /root/roundcube/docker-compose.yml <<'YAML'
services:
  roundcube:
    image: docker.m.daocloud.io/library/php:8.2-apache
    container_name: roundcube
    restart: unless-stopped
    ports:
      - "20080:80"
    volumes:
      - ./www:/var/www/html
      - ./config:/var/roundcube/config
    environment:
      - ROUNDCUBE_DB_TYPE=sqlite
      - ROUNDCUBE_SKIN=elastic
      - ROUNDCUBE_DEFAULT_HOST=ssl://mail.fight4beauty.com
      - ROUNDCUBE_DEFAULT_PORT=143
      - ROUNDCUBE_SMTP_HOST=ssl://mail.fight4beauty.com
      - ROUNDCUBE_SMTP_PORT=25
      - ROUNDCUBE_SMTP_USER=%u
      - ROUNDCUBE_SMTP_PASS=%p
      - ROUNDCUBE_UPLOAD_MAX_FILESIZE=25M
YAML
echo "=== 启动 ==="
cd /root/roundcube
docker compose up -d 2>&1 | tail -5
echo "=== 等 30 秒（启动 + apt-get install）==="
sleep 30
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
echo "=== 测试 ==="
curl -sI http://127.0.0.1:20080/ | head -3
echo "=== 状态 ==="
docker logs --tail 30 roundcube 2>&1 | tail -20
