#!/bin/bash
set -e

echo "=== 1. 创建目录 ==="
mkdir -p ~/mailserver/{maildata,mailstate,config/ssl}
cd ~/mailserver

echo "=== 2. 写 docker-compose.yml ==="
cat > docker-compose.yml <<'YAML'
version: '3.8'

services:
  mailserver:
    image: docker.io/mailserver/docker-mailserver:latest
    hostname: mail
    domainname: fight4beauty.com
    container_name: mailserver
    ports:
      - "25:25"
      - "465:465"
      - "587:587"
      - "993:993"
      - "143:143"
    volumes:
      - ./maildata:/var/mail
      - ./mailstate:/var/mail-state
      - ./config:/tmp/docker-mailserver
      - /etc/localtime:/etc/localtime:ro
    environment:
      - PERMIT_DOCKER=network
      - SSL_TYPE=manual
      - SPOOF_PROTECTION=1
      - ENABLE_CLAMAV=0
      - ENABLE_FAIL2BAN=1
      - ENABLE_POSTGREY=0
      - ONE_DIR=1
      - DMS_DEBUG=0
    cap_add:
      - NET_ADMIN
      - SYS_PTRACE
    restart: always
    networks:
      - mailnet

networks:
  mailnet:
    driver: bridge
YAML

echo "=== 3. 生成自签名 SSL 证书（CN=mail.fight4beauty.com）==="
cd ~/mailserver
openssl req -x509 -newkey rsa:4096 -keyout config/ssl/key.pem \
  -out config/ssl/cert.pem -days 365 -nodes \
  -subj "/CN=mail.fight4beauty.com" 2>/dev/null
cat config/ssl/cert.pem config/ssl/key.pem > config/ssl/mail-cert.pem
chmod 600 config/ssl/*.pem
ls -la config/ssl/

echo "=== 4. 防火墙放行邮件端口（firewalld）==="
for p in 25/tcp 465/tcp 587/tcp 993/tcp 143/tcp; do
  firewall-cmd --permanent --add-port=$p 2>&1 | head -1
done
firewall-cmd --reload 2>&1
firewall-cmd --list-ports

echo "=== 5. 拉取镜像（首次较慢）==="
cd ~/mailserver
docker compose pull 2>&1 | tail -5

echo "=== 6. 启动容器（后台）==="
cd ~/mailserver
docker compose up -d 2>&1

echo "=== 7. 等待 30 秒让服务就绪 ==="
sleep 30
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

echo "=== 8. 创建邮箱账号 icestone@fight4beauty.com ==="
docker exec -it mailserver setup email add icestone@fight4beauty.com '18672148720' 2>&1 || true
docker exec -it mailserver setup email list 2>&1

echo "=== 9. 生成 DKIM 密钥 ==="
docker exec -it mailserver amavisd-new genrsa /var/lib/amavis/dkim/mail.fight4beauty.com.pem 2>&1 | tail -3
echo "---DKIM-RECORD---"
docker exec -it mailserver amavisd-new showkeys 2>&1 | grep -v '^$' | tail -10
echo "---END-DKIM---"

echo "=== 10. 验证端口监听 ==="
ss -tln | grep -E ':(25|465|587|993|143)\s' || netstat -tln | grep -E ':(25|465|587|993|143)\s'

echo "=== 部署完成 ==="
