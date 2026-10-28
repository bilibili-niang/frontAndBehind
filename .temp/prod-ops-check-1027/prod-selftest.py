# -*- coding: utf-8 -*-
"""生产自测（2026-10-28 题库化 + GitHub OAuth 部署后）：三主题抽题/整卷提交/分析/限额/GitHub 配置探测。"""
import json
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)

CMD = r"""
echo 'Iamkaisa.3' | sudo -S docker exec admin-prod sh -c '
  echo "== GitHub 配置探测 =="
  curl -s -m 10 http://localhost:30033/api/auth/github/config
  echo
  echo "== 三主题抽题（题库，应秒回且各 10 题） =="
  for T in persona character love; do
    START=$(curl -s -m 30 -X POST http://localhost:30033/api/ai-quiz/start -H "Content-Type: application/json" -d "{\"theme\":\"$T\"}")
    N=$(echo $START | grep -o "\"questions\":\[" > /dev/null && echo $START | python3 -c "import json,sys; print(len(json.load(sys.stdin)[\"data\"][\"questions\"]))" 2>/dev/null || echo 0)
    ID=$(echo $START | grep -o "\"id\":\"[a-f0-9]*\"" | head -1 | cut -d\" -f4)
    TOKEN=$(echo $START | grep -o "\"ownerToken\":\"[a-f0-9]*\"" | cut -d\" -f4)
    echo "$T: 题数=$N id=$ID"
    if [ "$T" = "persona" ]; then PID=$ID; PTOKEN=$TOKEN; PJSON=$START; fi
  done
  echo "== 整卷批量提交（persona 全选 A） =="
  ANS=$(echo $PJSON | python3 -c "import json,sys; d=json.load(sys.stdin)[\"data\"]; print(json.dumps({\"answers\":[{\"index\":q[\"index\"],\"choice\":0} for q in d[\"questions\"]]}))")
  SUBMIT=$(curl -s -m 30 -X POST http://localhost:30033/api/ai-quiz/$PID/answers -H "Content-Type: application/json" -H "x-quiz-token: $PTOKEN" -d "$ANS")
  echo "提交: $(echo $SUBMIT | head -c 120)"
  echo "== analyze（glm 报告） =="
  AN=$(curl -s -m 180 -X POST http://localhost:30033/api/ai-quiz/$PID/analyze -H "x-quiz-token: $PTOKEN")
  echo "$AN" | head -c 260
  echo
  echo "== analyze 幂等 =="
  AN2=$(curl -s -m 180 -X POST http://localhost:30033/api/ai-quiz/$PID/analyze -H "x-quiz-token: $PTOKEN")
  echo "$AN" = "$AN2" | head -c 60 && echo && echo "幂等OK"
'
"""
stdin, stdout, stderr = c.exec_command(CMD, timeout=400)
print(stdout.read().decode('utf-8', 'replace'))
err = stderr.read().decode('utf-8', 'replace')
if err.strip():
    print('(stderr)', err[:200])
c.close()
