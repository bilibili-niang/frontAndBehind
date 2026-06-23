#!/bin/bash
for url in https://docker.m.daocloud.io https://docker.m.daocloud.io/v2/ https://dockerproxy.com https://docker.mirrors.ustc.edu.cn https://hub-mirror.c.163.com https://mirror.baidubce.com https://docker.io https://registry-1.docker.io; do
  printf '%-50s ' "$url"
  curl -s -o /dev/null -m 5 -w '%{http_code} %{time_total}s\n' "$url"
done
