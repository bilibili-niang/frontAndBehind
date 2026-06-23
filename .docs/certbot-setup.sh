#!/bin/bash
set -e
echo "=== DNS 验证 ==="
dig +short A mail.fight4beauty.com
echo "=== 80 端口检测 ==="
curl -s -o /dev/null -w "%{http_code}" --connect-timeout 5 http://mail.fight4beauty.com
echo ""
echo "=== 安装 certbot ==="
# 先试 snap
if command -v snap &>/dev/null && snap list certbot &>/dev/null 2>&1; then
  echo "certbot 已通过 snap 安装"
elif command -v snap &>/dev/null; then
  snap install --classic certbot 2>&1 || echo "snap 安装失败，尝试 pip"
  ln -sf /snap/bin/certbot /usr/bin/certbot 2>/dev/null || true
fi
# 如果 snap 不行，试 pip
if ! command -v certbot &>/dev/null; then
  echo "尝试 pip 安装..."
  pip3 install certbot certbot-nginx 2>&1 | tail -3
fi
# 如果还是不行，试 yum
if ! command -v certbot &>/dev/null; then
  echo "尝试 yum 安装..."
  yum install -y epel-release 2>&1 | tail -3
  yum install -y certbot python3-certbot-nginx 2>&1 | tail -3
fi
echo "=== certbot 版本 ==="
certbot --version 2>&1 || echo "certbot 未安装成功"
