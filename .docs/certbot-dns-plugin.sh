#!/bin/bash
set -e
echo "=== 杀掉 nginx 释放 80 端口 ==="
killall -9 nginx 2>/dev/null || true
sleep 2
echo "=== 安装 certbot DNS 插件（用于 DNSPod）==="
pip3 install certbot-dns-tencentcloud 2>&1 | tail -5
echo "=== 检查可用的 DNS 插件 ==="
certbot plugins 2>&1 | grep -i dns || echo "无 DNS 插件"
