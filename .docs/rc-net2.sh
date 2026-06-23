#!/bin/bash
echo "=== roundcube 网络 ==="
docker inspect roundcube --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}: {{$v.IPAddress}}{{"\n"}}{{end}}'
echo "=== mailserver 网络 ==="
docker inspect mailserver --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}: {{$v.IPAddress}}{{"\n"}}{{end}}'
echo "=== 所有 docker 网络 ==="
docker network ls
echo "=== roundcube 容器内 openssl 测试 993 ==="
docker exec roundcube bash -c 'timeout 5 bash -c "echo quit | openssl s_client -connect 103.236.97.252:993 2>&1" | head -5'
echo "=== roundcube 容器内测试 465 ==="
docker exec roundcube bash -c 'timeout 5 bash -c "echo quit | openssl s_client -connect 103.236.97.252:465 2>&1" | head -5'
echo "=== roundcube config ==="
cat /root/roundcube/www/config/config.inc.php | grep -E 'imap_host|smtp_host'
