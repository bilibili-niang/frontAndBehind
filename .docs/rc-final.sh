#!/bin/bash
set -e

# 先做一次 init 容器：装扩展、把 apache 启动一次，commit 成新镜像
echo "=== step 1: 用 init 模式拉起容器一次（装扩展）==="
cat > /root/roundcube/docker-compose.yml <<'YAML'
services:
  roundcube:
    image: docker.m.daocloud.io/library/php:8.2-apache
    container_name: roundcube-init
    ports: []
    command: >
      bash -c "
        rm -f /etc/apt/sources.list.d/debian.sources &&
        echo 'deb https://mirrors.aliyun.com/debian trixie main contrib non-free non-free-firmware' > /etc/apt/sources.list.d/aliyun.list &&
        echo 'deb https://mirrors.aliyun.com/debian trixie-updates main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list &&
        echo 'deb https://mirrors.aliyun.com/debian-security trixie-security main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list &&
        apt-get update -o Acquire::AllowInsecureRepositories=true &&
        apt-get install -y --no-install-recommends --allow-unauthenticated libzip-dev libicu-dev libpng-dev libjpeg-dev libxml2-dev sqlite3 libsqlite3-dev unzip ca-certificates &&
        docker-php-ext-install -j\$$(nproc) pdo_sqlite pdo_mysql gd zip intl xml opcache &&
        docker-php-ext-enable pdo_sqlite opcache &&
        chown -R www-data:www-data /var/www/html/temp /var/www/html/logs /var/roundcube/config &&
        echo 'ServerName localhost' > /etc/apache2/conf-available/servername.conf &&
        a2enconf servername &&
        apt-get clean &&
        rm -rf /var/lib/apt/lists/* &&
        echo 'INIT_OK'
      "
YAML
cd /root/roundcube
docker compose up roundcube 2>&1 | tail -3
echo "=== step 2: commit 成 roundcube-final 镜像 ==="
docker commit roundcube-init roundcube-final:latest 2>&1
docker rm -f roundcube-init 2>&1
echo "=== step 3: 用新镜像起最终容器（不再装扩展）==="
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
docker compose up -d 2>&1 | tail -5
sleep 3
echo "=== test ==="
curl -sI -m 10 http://127.0.0.1:20080/
echo "=== page 30 ==="
curl -s -m 10 http://127.0.0.1:20080/ | head -30
echo "=== err ==="
tail -10 /root/roundcube/www/logs/errors.log 2>&1
