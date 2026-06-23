#!/bin/bash
set -e
echo "=== 替换 compose ==="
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
      - ./apt:/etc/apt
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
    command: >
      bash -c "
        mkdir -p /etc/apt/sources.list.d &&
        echo 'deb https://mirrors.aliyun.com/debian trixie main contrib non-free non-free-firmware' > /etc/apt/sources.list.d/aliyun.list &&
        echo 'deb https://mirrors.aliyun.com/debian trixie-updates main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list &&
        echo 'deb https://mirrors.aliyun.com/debian-security trixie-security main contrib non-free non-free-firmware' >> /etc/apt/sources.list.d/aliyun.list &&
        rm -f /etc/apt/sources.list.d/debian.sources &&
        apt-get update &&
        apt-get install -y --no-install-recommends libzip-dev libicu-dev libpng-dev libjpeg-dev libxml2-dev sqlite3 libsqlite3-dev unzip ca-certificates &&
        docker-php-ext-install -j\$$(nproc) pdo_sqlite gd zip intl xml opcache &&
        chown -R www-data:www-data /var/www/html/temp /var/www/html/logs /var/roundcube/config &&
        echo 'ServerName localhost' > /etc/apache2/conf-available/servername.conf &&
        a2enconf servername &&
        apache2-foreground
      "
YAML

echo "=== 准备 apt 源缓存（宿主先下好 aliyun 源）==="
mkdir -p /root/roundcube/apt
cat > /root/roundcube/apt/sources.list.d.aliyun.list <<'APT'
deb https://mirrors.aliyun.com/debian trixie main contrib non-free non-free-firmware
deb https://mirrors.aliyun.com/debian trixie-updates main contrib non-free non-free-firmware
deb https://mirrors.aliyun.com/debian-security trixie-security main contrib non-free non-free-firmware
APT
mkdir -p /root/roundcube/apt/sources.list.d
cp /root/roundcube/apt/sources.list.d.aliyun.list /root/roundcube/apt/sources.list.d/aliyun.list
echo "=== 重建 ==="
cd /root/roundcube
docker compose down 2>&1 | tail -2
docker compose up -d 2>&1 | tail -3
echo "=== 等 2 分钟（apt 装 + 编译扩展）==="
sleep 120
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 日志最后 15 行 ==="
docker logs --tail 15 roundcube 2>&1
echo "=== HTTP 头 ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== 页面 40 行 ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -40
