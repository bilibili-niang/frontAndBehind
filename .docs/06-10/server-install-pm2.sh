#!/usr/bin/env bash
# 在 CentOS 8 上装 Node.js 18 + pnpm 10 + PM2
set +e

echo "== 1. 装 curl =="
command -v curl >/dev/null 2>&1 || yum install -y curl 2>&1 | tail -3
command -v curl >/dev/null 2>&1 || dnf install -y curl 2>&1 | tail -3
command -v curl >/dev/null 2>&1 || { echo "FATAL: curl not installed"; exit 1; }
curl --version | head -1

echo "== 2. 切 CentOS 8 vault 源 EOL =="
if [ -d /etc/yum.repos.d ]; then
  for f in /etc/yum.repos.d/CentOS-Linux-*.repo; do
    [ -f "$f" ] || continue
    [ -f "${f}.bak" ] || cp -n "$f" "${f}.bak"
    sed -i 's|^mirrorlist=|#mirrorlist=|g' "$f"
    sed -i 's|^#baseurl=http://mirror.centos.org|baseurl=http://vault.centos.org|g' "$f"
    sed -i 's|^baseurl=http://mirror.centos.org|baseurl=http://vault.centos.org|g' "$f"
  done
  yum clean all 2>&1 | tail -2
  yum makecache 2>&1 | tail -3
fi

echo "== 3. 装 Node.js 18 LTS =="
curl -fsSL https://rpm.nodesource.com/setup_18.x | bash - 2>&1 | tail -8
yum install -y nodejs 2>&1 | tail -5
node -v
npm -v

echo "== 4. 装 pnpm =="
npm install -g pnpm 2>&1 | tail -5
pnpm -v

echo "== 5. 装 PM2 =="
npm install -g pm2 2>&1 | tail -5
pm2 -v

echo "== 6. PM2 开机自启 systemd =="
STARTUP_OUT=$(pm2 startup systemd -u root --hp /root 2>&1)
echo "$STARTUP_OUT" | tail -5
# pm2 startup 会输出要执行的 env 命令,直接执行
CMD=$(echo "$STARTUP_OUT" | grep -E "sudo env" | tail -1)
if [ -n "$CMD" ]; then
  echo "执行开机启动命令..."
  $CMD 2>&1 | tail -5
fi
pm2 save 2>&1 | tail -3
systemctl status pm2-root --no-pager 2>&1 | head -5 || true

echo "== ALL DONE =="
