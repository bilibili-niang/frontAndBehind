#!/bin/bash
# 生产磁力链接批量检测循环：每轮取 50 条 MAGNET+待检测 的 id 定向触发 link-check
# （磁力探测纯格式校验，50 条约 40s 处理完；轮间 sleep 55s 等任务完成防复用占用）
set -u
API="https://api.fight4beauty.com"
TOKEN=$(cat "$(dirname "$0")/magnet-token.txt")
LOG="$(dirname "$0")/magnet-check-progress.log"
: > "$LOG"

for i in $(seq 1 40); do
  IDS=$(curl -s -m 20 "$API/api/admin/share/list?platform=MAGNET&linkStatus=0&size=50&current=1" -H "Blade-Auth: $TOKEN" \
    | python -c "import json,sys;d=json.load(sys.stdin);print(json.dumps([r['id'] for r in (d.get('data') or {}).get('records') or []]))" 2>/dev/null)
  LEFT=$(curl -s -m 20 "$API/api/admin/share/list?platform=MAGNET&linkStatus=0&size=1&current=1" -H "Blade-Auth: $TOKEN" \
    | python -c "import json,sys;print((json.load(sys.stdin).get('data') or {}).get('total'))" 2>/dev/null)
  echo "[$(date +%H:%M:%S)] round=$i left=$LEFT" >> "$LOG"
  if [ "$LEFT" = "0" ]; then
    echo "[$(date +%H:%M:%S)] DONE: 全部磁力链接已检测" >> "$LOG"
    break
  fi
  if [ "$LEFT" = "" ]; then
    echo "[$(date +%H:%M:%S)]   LEFT 查询空响应，10s 后重试本轮" >> "$LOG"
    sleep 10
    continue
  fi
  echo "{\"ids\": $IDS, \"limit\": 50}" > "$(dirname "$0")/magnet-batch-ids.json"
  RES=$(curl -s -m 30 -X POST "$API/api/share/link-check" -H "Content-Type: application/json" -H "Blade-Auth: $TOKEN" \
    --data-binary @"$(dirname "$0")/magnet-batch-ids.json" \
    | python -c "import json,sys;d=json.load(sys.stdin);print(d.get('success'), (d.get('data') or {}).get('total'))" 2>/dev/null)
  echo "[$(date +%H:%M:%S)]   posted 50 ids → $RES" >> "$LOG"
  sleep 55
done
echo "[$(date +%H:%M:%S)] loop end" >> "$LOG"
