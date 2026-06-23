#!/bin/bash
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
    networks:
      - default
      - mailserver_mailnet

networks:
  default:
    driver: bridge
  mailserver_mailnet:
    external: true
YAML
echo "=== docker-compose.yml 已更新 ==="
cat /root/roundcube/docker-compose.yml
echo ""
echo "=== 验证：重启后网络是否保留 ==="
cd /root/roundcube
docker compose down 2>&1 | tail -2
docker compose up -d 2>&1 | tail -3
sleep 3
echo "=== 网络 ==="
docker inspect roundcube --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}: {{$v.IPAddress}}{{"\n"}}{{end}}'
echo "=== 状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
