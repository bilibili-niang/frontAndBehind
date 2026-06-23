#!/bin/bash
set -e
echo "=== 1. 下载 Roundcube 源码（通过 gh-proxy.com 代理 GitHub）==="
mkdir -p /opt/roundcube-src
cd /opt/roundcube-src
# 1.6.x 是稳定版，用 gh-proxy 代理
curl -L -m 120 -o roundcube.tar.gz "https://gh-proxy.com/https://github.com/roundcube/roundcubemail/releases/download/1.6.10/roundcubemail-1.6.10-complete.tar.gz" 2>&1 | tail -3
ls -lh roundcube.tar.gz
tar -xzf roundcube.tar.gz --strip-components=1
ls -la
echo "=== 2. 下载 Apache+PHP 镜像（daocloud 白名单里的 php:apache 镜像）==="
cd /root/roundcube
# 用阿里云镜像（验证过 daocloud 通的话试一下）
# 实际上 daocloud 白名单有 php，直接拉
docker pull docker.m.daocloud.io/library/php:8.2-apache 2>&1 | tail -5 || \
docker pull docker.m.daocloud.io/library/php:8.3-apache 2>&1 | tail -5 || \
docker pull docker.m.daocloud.io/library/php:apache 2>&1 | tail -5
echo "=== 3. 拷贝源码到 /root/roundcube/www ==="
mkdir -p /root/roundcube/www
cp -r /opt/roundcube-src/. /root/roundcube/www/
chmod -R 777 /root/roundcube/www/temp /root/roundcube/www/logs 2>/dev/null
ls /root/roundcube/www | head -20
