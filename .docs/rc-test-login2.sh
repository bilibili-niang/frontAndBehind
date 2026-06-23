#!/bin/bash
echo "=== 清空日志 ==="
docker exec roundcube bash -c '> /var/www/html/logs/errors.log'

# 获取登录页面的 token
echo "=== 获取 token ==="
TOKEN=$(curl -s -c /tmp/rc.cookie http://127.0.0.1:20080/ | grep -oP 'name="_token" value="\K[^"]+' | head -1)
echo "Token: $TOKEN"

echo "=== 登录测试 ==="
curl -s -m 10 -b /tmp/rc.cookie -c /tmp/rc.cookie -o /tmp/rc_login.html \
  -d "_user=icestone@fight4beauty.com&_pass=18672148720&_task=login&_action=login&_token=$TOKEN" \
  http://127.0.0.1:20080/
echo ""

echo "=== 登录结果（关键部分）==="
grep -oP '"msg":"[^"]*"' /tmp/rc_login.html | head -3
echo ""
echo "=== 错误日志 ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -10
echo ""
echo "=== SMTP 测试（从容器内发邮件）==="
docker exec roundcube php -r "
\$m = new \PHPMailer\PHPMailer\PHPMailer();
echo 'PHPMailer loaded: ' . (class_exists('PHPMailer\PHPMailer\PHPMailer') ? 'YES' : 'NO') . PHP_EOL;
" 2>&1
echo ""
echo "=== 用 mailserver 内部测试 IMAP 登录 ==="
docker exec mailserver setup email list 2>&1
