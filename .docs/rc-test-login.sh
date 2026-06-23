#!/bin/bash
echo "=== 清空日志 ==="
docker exec roundcube bash -c '> /var/www/html/logs/errors.log'
echo "=== 触发登录 ==="
curl -s -m 10 -o /tmp/rc.html -w 'http_code=%{http_code}\n' \
  -d '_user=icestone@fight4beauty.com&_pass=18672148720&_task=login&_action=login' \
  http://127.0.0.1:20080/ 2>&1
echo "=== 错误日志 ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -15
echo "=== 页面内容（含登录结果）==="
grep -oE '(error|失败|成功|收件箱|INBOX|Welcome)' /tmp/rc.html | head -5
