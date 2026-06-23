#!/bin/bash
echo "=== 完整 curl 测试 ==="
curl -v --connect-timeout 15 -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36" https://mail.fight4beauty.com/ 2>&1 | head -40
echo "=== cloudflared 最新日志 ==="
docker logs --tail 5 cloudflared-tunnel 2>&1
