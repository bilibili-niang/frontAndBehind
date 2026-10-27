# -*- coding: utf-8 -*-
"""生产容器内测 LLM 通道：env 通道配置 + stepfun 直连计时实测。"""
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)

CMD = r"""
echo 'Iamkaisa.3' | sudo -S docker exec admin-prod sh -c '
  echo "PROVIDER=$AI_REVIEW_PROVIDER MODEL=$AI_REVIEW_MODEL GLMKEY_SET=$([ -n \"$AI_REVIEW_GLM_KEY\" ] && echo yes || echo no) SFKEY_SET=$([ -n \"$AI_REVIEW_STEPFUN_KEY\" ] && echo yes || echo no)"
  START=$(date +%s)
  CODE=$(curl -s -o /tmp/step-test.json -w "%{http_code}" -m 90 https://api.stepfun.com/step_plan/v1/chat/completions -H "Authorization: Bearer $AI_REVIEW_STEPFUN_KEY" -H "Content-Type: application/json" -d "{\"model\":\"step-3.7-flash\",\"messages\":[{\"role\":\"user\",\"content\":\"Reply with just OK\"}],\"max_tokens\":512}")
  END=$(date +%s)
  echo "stepfun http:$CODE time:$((END-START))s"
  head -c 260 /tmp/step-test.json; echo
  rm -f /tmp/step-test.json
'
"""
stdin, stdout, stderr = c.exec_command(CMD, timeout=200)
print(stdout.read().decode('utf-8', 'replace'))
err = stderr.read().decode('utf-8', 'replace')
if err.strip():
    print('(stderr)', err[:200])
c.close()
