#!/bin/bash
# 双条件守望：①工作区静默（10 分钟无 .ts 改动，避开并行会话写入）②测试库网络稳定（3 连探测）
# 满足后独占跑分片覆盖率，成功即停。轮询上限 40 轮（约 4 小时）。
cd "Z:/frontAndBehind/backend/apps/crossPlatformBackend" 2>/dev/null

probe() {
  node -e "const net=require('net');const s=net.connect({host:'122.51.117.18',port:23303,timeout:4000});s.on('connect',()=>{s.destroy();process.exit(0)});s.on('timeout',()=>process.exit(1));s.on('error',()=>process.exit(1))" 2>/dev/null
}

netStable=0
for i in $(seq 1 40); do
  quiet=$(find "Z:/frontAndBehind/backend/apps/crossPlatformBackend/src" "Z:/frontAndBehind/backend/.test/crossPlatformBackend" -name "*.ts" -mmin -10 2>/dev/null | grep -v "run-coverage.cjs" | wc -l)
  if probe; then netStable=$((netStable+1)); else netStable=0; fi
  echo "[watch $i] 静默文件数=$quiet 网络稳定=$netStable/3"
  if [ "$quiet" -eq 0 ] && [ $netStable -ge 3 ]; then
    echo "=== 双条件满足，开始分片覆盖率 $(date '+%H:%M:%S') ==="
    node "../../.test/crossPlatformBackend/setup/run-coverage.cjs" > "Z:/frontAndBehind/.temp/defect-fix/cov-final.log" 2>&1
    code=$?
    tail -12 "Z:/frontAndBehind/.temp/defect-fix/cov-final.log"
    echo "=== COV_EXIT=$code ==="
    exit $code
  fi
  sleep 60
done
echo "WATCH_EXHAUSTED"
exit 2
