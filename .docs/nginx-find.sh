#!/bin/bash
echo "=== 查找 nginx ==="
which nginx 2>/dev/null || find / -name nginx -type f 2>/dev/null | head -5
echo "=== 查找 nginx.conf ==="
find / -name "nginx.conf" 2>/dev/null | head -10
echo "=== 查找站点配置 ==="
find /www/server/nginx -name "*.conf" 2>/dev/null | head -20
echo "=== nginx 进程 ==="
ps aux | grep nginx | grep -v grep
echo "=== 80 端口 ==="
ss -tlnp | grep :80
