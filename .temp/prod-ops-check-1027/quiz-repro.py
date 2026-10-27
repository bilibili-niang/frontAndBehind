# -*- coding: utf-8 -*-
"""生产复现 quiz 出题失败：容器内 curl start → next，看真实错误 msg。"""
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)

CMD = r"""
echo 'Iamkaisa.3' | sudo -S docker exec admin-prod sh -c '
  START=$(curl -s -X POST http://localhost:30033/api/ai-quiz/start -H "Content-Type: application/json" -d "{\"theme\":\"persona\"}")
  echo "START: $START"
  ID=$(echo $START | grep -o "\"id\":\"[a-f0-9]*\"" | head -1 | cut -d\" -f4)
  TOKEN=$(echo $START | grep -o "\"ownerToken\":\"[a-f0-9]*\"" | cut -d\" -f4)
  echo "ID: $ID"
  echo "NEXT-1:"
  curl -s -m 120 -X POST http://localhost:30033/api/ai-quiz/$ID/next -H "x-quiz-token: $TOKEN"
  echo
'
"""
stdin, stdout, stderr = c.exec_command(CMD, timeout=180)
print(stdout.read().decode('utf-8', 'replace'))
err = stderr.read().decode('utf-8', 'replace')
if err.strip():
    print('(stderr)', err[:300])
c.close()
