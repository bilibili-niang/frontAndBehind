#!/bin/bash
echo "=== 完整登录测试 ==="
# 先获取页面和 cookie
curl -s -c /tmp/rc2.cookie http://127.0.0.1:20080/ > /tmp/rc2_page.html
TOKEN=$(grep -oP 'name="_token" value="\K[^"]+' /tmp/rc2_page.html | head -1)
echo "Token: $TOKEN"

# 登录
RESP=$(curl -s -m 15 -b /tmp/rc2.cookie -c /tmp/rc2.cookie \
  -H "X-Requested-With: XMLHttpRequest" \
  -d "_user=icestone@fight4beauty.com&_pass=18672148720&_task=login&_action=login&_token=$TOKEN" \
  http://127.0.0.1:20080/)
echo "Response: $RESP"
echo ""

# 尝试访问收件箱
echo "=== 尝试收件箱 ==="
curl -s -m 10 -b /tmp/rc2.cookie \
  -H "X-Requested-With: XMLHttpRequest" \
  -d "_task=mail&_action=get&_list=1&_folder=INBOX" \
  http://127.0.0.1:20080/ | head -200
echo ""

echo "=== 错误日志 ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -10
echo ""

echo "=== 容器内 openssl 测试 ==="
docker exec roundcube bash -c 'echo "a01 logout" | timeout 5 openssl s_client -connect mailserver:993 -quiet 2>&1' | head -5
