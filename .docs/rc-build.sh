#!/bin/bash
set -e
echo "=== step 1: 干净初始化 ==="
cd /root/roundcube
# 删掉旧 final 镜像和 init 容器
docker rm -f roundcube-init 2>/dev/null || true
docker rmi -f roundcube-final:latest 2>/dev/null || true
docker compose down 2>/dev/null || true

echo "=== step 2: 写 init Dockerfile ==="
cat > /root/roundcube/Dockerfile <<'DOCKER'
FROM docker.m.daocloud.io/library/php:8.2-apache
RUN rm -f /etc/apt/sources.list.d/debian.sources && \
    echo 'deb https://mirrors.aliyun.com/debian trixie main contrib non-free non-free-firmware' > /etc/apt/sources.list.d/aliyun.list && \
    echo 'deb https://mirrors.aliyun.com/debian trixie-updates main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list && \
    echo 'deb https://mirrors.aliyun.com/debian-security trixie-security main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list && \
    apt-get update -o Acquire::AllowInsecureRepositories=true && \
    apt-get install -y --no-install-recommends --allow-unauthenticated libzip-dev libicu-dev libpng-dev libjpeg-dev libxml2-dev sqlite3 libsqlite3-dev unzip ca-certificates && \
    docker-php-ext-install -j$(nproc) pdo_sqlite pdo_mysql gd zip intl xml opcache && \
    docker-php-ext-enable opcache && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* && \
    echo 'ServerName localhost' > /etc/apache2/conf-available/servername.conf && \
    a2enconf servername
DOCKER

echo "=== step 3: build（耗时 5-10 分钟）==="
docker build -t roundcube-final:latest -f /root/roundcube/Dockerfile /root/roundcube 2>&1 | tail -10
echo "=== step 4: 改 compose 不用 build，直接 image ==="
cat > /root/roundcube/docker-compose.yml <<'YAML'
services:
  roundcube:
    image: roundcube-final:latest
    container_name: roundcube
    restart: unless-stopped
    ports:
      - "20080:80"
    volumes:
      - ./www:/var/www/html
      - ./config:/var/roundcube/config
YAML
docker compose up -d 2>&1 | tail -3
sleep 5
echo "=== test ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== curl host ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== page 30 ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -30
echo "=== err ==="
tail -5 /root/roundcube/www/logs/errors.log 2>&1
