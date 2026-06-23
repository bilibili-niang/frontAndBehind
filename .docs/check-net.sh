#!/bin/bash
echo "=== DNS ==="
cat /etc/resolv.conf
echo ""
echo "=== 测试 ==="
for url in https://github.com https://api.github.com https://codeload.github.com https://github.com/roundcube/roundcubemail/archive/refs/heads/master.tar.gz https://github.com/roundcube/roundcubemail/releases/download/1.6.10/roundcubemail-1.6.10-complete.tar.gz https://files.phpcomposer.com https://registry.npmmirror.com https://gitee.com https://github.com.cnpmjs.org https://download.docker.com https://mirrors.aliyun.com https://mirrors.tuna.tsinghua.edu.cn https://mirrors.cloud.tencent.com https://github.moeyy.cn https://gh-proxy.com; do
  printf "%-90s " "$url"
  curl -sI -o /dev/null -m 5 -w "code=%{http_code} time=%{time_total}s\n" "$url"
done
