#!/bin/bash
echo "=== 完整 nginx.conf ==="
cat /www/server/nginx/conf/nginx.conf
echo "=== panel vhost 目录 ==="
find /www/server/panel/vhost/nginx -name "*.conf" 2>/dev/null | head -20
echo "=== mail 相关配置 ==="
grep -r "mail.fight4beauty" /www/server/panel/vhost/nginx/ 2>/dev/null || echo "未找到"
grep -r "20080" /www/server/panel/vhost/nginx/ 2>/dev/null || echo "未找到"
