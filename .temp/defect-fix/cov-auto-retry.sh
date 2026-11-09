#!/bin/bash
# 网络抖动自愈脚本：探测测试库连通 → 稳定则独占跑 pnpm test:cov → 成功即停
cd /z/frontAndBehind/backend/apps/crossPlatformBackend 2>/dev/null || cd "Z:/frontAndBehind/backend/apps/crossPlatformBackend"

probe() {
  node -e "const net=require('net');const s=net.connect({host:'122.51.117.18',port:23303,timeout:4000});s.on('connect',()=>{s.destroy();process.exit(0)});s.on('timeout',()=>process.exit(1));s.on('error',()=>process.exit(1))" 2>/dev/null
}

# 连续 3 次探测通过才认为稳定（防抖动窗口中途断）
stable=0
for i in $(seq 1 40); do
  if probe; then
    stable=$((stable+1))
    echo "[probe $i] OK ($stable/3)"
    if [ $stable -ge 3 ]; then
      echo "=== 网络稳定，开始独占跑 pnpm test:cov $(date '+%H:%M:%S') ==="
      pnpm test:cov 2>&1 | tail -12
      code=$?
      echo "=== COV_EXIT=$code ==="
      if [ $code -eq 0 ]; then
        echo "COV_SUCCESS"
        exit 0
      fi
      echo "=== cov 未达标，重置稳定计数继续等 ==="
      stable=0
    fi
  else
    if [ $((i % 3)) -eq 0 ]; then echo "[probe $i] DOWN"; fi
    stable=0
  fi
  sleep 180
done
echo "ATTEMPTS_EXHAUSTED：40 轮（约 2 小时）内未获得稳定网络窗口"
exit 2
