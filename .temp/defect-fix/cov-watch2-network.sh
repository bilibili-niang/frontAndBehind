#!/bin/bash
# v2：unit 分片已离线采毕（数据保留），只等网络稳定补采 int → http → 合并门禁。
cd "Z:/frontAndBehind/backend/apps/crossPlatformBackend" 2>/dev/null

probe() {
  node -e "const net=require('net');const s=net.connect({host:'122.51.117.18',port:23303,timeout:4000});s.on('connect',()=>{s.destroy();process.exit(0)});s.on('timeout',()=>process.exit(1));s.on('error',()=>process.exit(1))" 2>/dev/null
}

netStable=0
for i in $(seq 1 60); do
  if probe; then netStable=$((netStable+1)); else netStable=0; fi
  echo "[watch2 $i] 网络稳定=$netStable/3"
  if [ $netStable -ge 3 ]; then
    echo "=== 网络稳定，补采 int 分片 $(date '+%H:%M:%S') ==="
    node "../../.test/crossPlatformBackend/setup/run-coverage.cjs" --stage=int
    if [ $? -ne 0 ]; then echo "[watch2] int 阶段失败，继续尝试 http"; fi
    echo "=== 补采 http 分片 $(date '+%H:%M:%S') ==="
    node "../../.test/crossPlatformBackend/setup/run-coverage.cjs" --stage=http
    echo "=== 最终合并 + 门禁 ==="
    node "../../.test/crossPlatformBackend/setup/run-coverage.cjs" --stage=report
    code=$?
    echo "=== FINAL_EXIT=$code ==="
    exit $code
  fi
  sleep 120
done
echo "WATCH2_EXHAUSTED：2 小时内网络未恢复"
exit 2
