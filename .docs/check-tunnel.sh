#!/bin/bash
echo "=== 等待 10 秒后检查 ==="
sleep 10
docker logs --tail 15 cloudflared-tunnel 2>&1
echo ""
echo "=== DNS 检查 ==="
curl -s https://dns.google/resolve?name=mail.fight4beauty.com&type=A 2>/dev/null | python3 -m json.tool 2>/dev/null
echo ""
echo "=== HTTPS 测试 ==="
curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 15 https://mail.fight4beauty.com/ 2>&1
echo ""
