#!/bin/bash
echo "=== 本机 IP ==="
ip addr show | grep 'inet ' | grep -v 127.0.0.1
echo "=== hostname ==="
hostname
echo "=== 252 本机测试 ==="
curl -s -m 5 -o /dev/null -w '%{http_code}\n' --interface 103.236.97.252 http://127.0.0.1/ -H 'Host: mail.fight4beauty.com' 2>&1 || echo 'fail'
echo "=== 253 本机测试 ==="
curl -s -m 5 -o /dev/null -w '%{http_code}\n' --interface 103.236.97.253 http://127.0.0.1/ -H 'Host: mail.fight4beauty.com' 2>&1 || echo 'fail'
echo "=== iptables 80 端口规则 ==="
iptables -t nat -L -n 2>/dev/null | head -20
