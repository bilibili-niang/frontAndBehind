#!/bin/bash
# 清空日志
> /root/roundcube/www/logs/errors.log
echo "=== errors 清空完成 ==="
date
# 直接 GET
echo "=== curl GET ==="
curl -s -m 10 -o /tmp/rc.html -w 'http_code=%{http_code} time=%{time_total}\n' http://127.0.0.1:20080/
echo "=== html 前 30 行 ==="
head -30 /tmp/rc.html
echo "=== errors ==="
cat /root/roundcube/www/logs/errors.log
echo "=== end ==="
date
