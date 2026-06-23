#!/bin/bash
echo "========== 第1步：DNS 解析 =========="
echo "mail.fight4beauty.com →"
curl -s https://dns.google/resolve?name=mail.fight4beauty.com&type=A 2>/dev/null | python3 -m json.tool 2>/dev/null || echo "无法查询"

echo ""
echo "========== 第2步：Cloudflare 边缘是否响应 =========="
curl -s -o /dev/null -w "HTTP %{http_code}, IP: %{remote_ip}" --connect-timeout 10 -H "User-Agent: Mozilla/5.0" https://mail.fight4beauty.com/ 2>&1
echo ""

echo ""
echo "========== 第3步：cloudflared 隧道连接状态 =========="
docker logs --tail 5 cloudflared-tunnel 2>&1

echo ""
echo "========== 第4步：nginx 是否在 80 端口 =========="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1:80/ 2>&1
echo ""

echo ""
echo "========== 第5步：Roundcube 是否响应 =========="
curl -s -o /dev/null -w "HTTP %{http_code}" -H "Host: mail.fight4beauty.com" http://127.0.0.1:20080/ 2>&1
echo ""

echo ""
echo "========== 第6步：容器状态 =========="
docker ps --format 'table {{.Names}}\t{{.Status}}'
