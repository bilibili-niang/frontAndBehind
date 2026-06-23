#!/bin/bash
echo "=== logs/ ==="
ls -la /root/roundcube/www/logs/ 2>&1
echo "=== errors log ==="
cat /root/roundcube/www/logs/errors.log 2>&1 | tail -40
echo "=== userlogins ==="
cat /root/roundcube/www/logs/userlogins 2>&1 | tail -20
echo "=== sendmail ==="
cat /root/roundcube/www/logs/sendmail 2>&1 | tail -10
echo "=== config dir ==="
ls -la /root/roundcube/config/ 2>&1
echo "=== temp dir ==="
ls -la /root/roundcube/www/temp/ 2>&1
