#!/bin/bash
echo "=== 容器内测试网络 ==="
docker run --rm docker.m.daocloud.io/library/php:8.2-apache bash -c "
  echo '--- 容器内 DNS ---';
  cat /etc/resolv.conf;
  echo '';
  for url in https://github.com https://deb.debian.org http://deb.debian.org https://mirrors.aliyun.com http://mirrors.aliyun.com https://mirrors.tuna.tsinghua.edu.cn https://mirrors.cloud.tencent.com http://mirrors.ustc.edu.cn https://gh-proxy.com https://docker.m.daocloud.io; do
    printf '%-50s ' \"\$url\";
    curl -sI -o /dev/null -m 5 -w 'code=%{http_code} time=%{time_total}s\n' \"\$url\" 2>&1 || echo 'fail';
  done;
" 2>&1 | tail -40
