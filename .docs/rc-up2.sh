#!/bin/bash
set -e
echo "=== 替换 compose 文件 + 装 PHP 扩展 ==="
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
    command: >
      bash -c "
        apt-get update &&
        apt-get install -y --no-install-recommends libzip-dev libicu-dev libpng-dev libjpeg-dev libxml2-dev sqlite3 libsqlite3-dev unzip ca-certificates &&
        docker-php-ext-install -j$$(nproc) pdo_sqlite gd zip intl xml opcache &&
        chown -R www-data:www-data /var/www/html/temp /var/www/html/logs /var/roundcube/config &&
        echo 'ServerName localhost' > /etc/apache2/conf-available/servername.conf &&
        a2enconf servername &&
        apache2-foreground
      "
YAML
echo "=== 重建 ==="
cd /root/roundcube
docker compose down 2>&1 | tail -2
docker compose up -d 2>&1 | tail -3
echo "=== 等 90 秒（apt + 编译扩展）==="
sleep 90
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 日志 ==="
docker logs --tail 25 roundcube 2>&1 | tail -15
echo "=== 测试 ==="
curl -sI http://127.0.0.1:20080/ | head -3
echo "=== 页面前 50 行 ==="
curl -s http://127.0.0.1:20080/ | head -50
