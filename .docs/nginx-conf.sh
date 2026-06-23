#!/bin/bash
set -e
echo "=== nginx.conf 结构 ==="
head -50 /www/server/nginx/conf/nginx.conf
echo "=== vhost 目录 ==="
ls /www/server/nginx/conf/vhost/ 2>/dev/null || echo "无 vhost 目录"
echo "=== conf.d 目录 ==="
ls /www/server/nginx/conf/conf.d/ 2>/dev/null || echo "无 conf.d 目录"
echo "=== sites 目录 ==="
find /www/server/nginx/conf -name "*.conf" -path "*/vhost/*" -o -name "*.conf" -path "*/conf.d/*" 2>/dev/null | head -20
