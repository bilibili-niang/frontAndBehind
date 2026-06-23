#!/bin/bash
echo "=== curl host ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo ""
echo "=== curl inside ==="
docker exec roundcube curl -sI -m 5 http://127.0.0.1:80/
echo ""
echo "=== err latest ==="
tail -10 /root/roundcube/www/logs/errors.log
echo "=== date ==="
date
