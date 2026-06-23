#!/bin/bash
set -e

echo "=== 1. 配置 Docker 镜像加速器 ==="
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{
  "registry-mirrors": [
    "https://docker.m.daocloud.io",
    "https://dockerproxy.com",
    "https://docker.mirrors.ustc.edu.cn",
    "https://hub-mirror.c.163.com",
    "https://mirror.baidubce.com"
  ],
  "max-concurrent-downloads": 10
}
JSON

echo "=== 2. 重启 Docker ==="
systemctl daemon-reload
systemctl restart docker
sleep 5
docker info 2>/dev/null | grep -A 6 "Registry Mirrors" || true

echo "=== 3. 拉取 mailserver 镜像 ==="
cd /root/mailserver
docker compose pull 2>&1 | tail -8

echo "=== 4. 启动容器 ==="
docker compose up -d 2>&1

echo "=== 5. 等待 30 秒 ==="
sleep 30
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

echo "=== 6. 创建邮箱 icestone@fight4beauty.com ==="
docker exec -it mailserver setup email add icestone@fight4beauty.com '18672148720' 2>&1
docker exec -it mailserver setup email list 2>&1

echo "=== 7. 生成 DKIM ==="
docker exec -it mailserver amavisd-new genrsa /var/lib/amavis/dkim/mail.fight4beauty.com.pem 2>&1 | tail -3
echo "---DKIM-RECORD-BEGIN---"
docker exec -it mailserver amavisd-new showkeys 2>&1
echo "---DKIM-RECORD-END---"

echo "=== 8. 端口监听 ==="
ss -tln | grep -E ':(25|465|587|993|143)\s' || netstat -tln | grep -E ':(25|465|587|993|143)\s'

echo "=== 部署完成 ==="
