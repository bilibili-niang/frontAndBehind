# -*- coding: utf-8 -*-
"""容器内测 gh-proxy 透传 GitHub API（GET/POST）可达性。"""
import paramiko

c = paramiko.SSHClient(); c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)
CMD = r"""
echo 'Iamkaisa.3' | sudo -S docker exec admin-prod sh -c '
  echo "-- 直连 github.com --"
  curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" -m 15 https://github.com/login/oauth/access_token -X POST -H "Content-Type: application/json" -d "{}" || echo "直连失败"
  echo "-- gh-proxy GET api --"
  curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" -m 20 "https://gh-proxy.com/https://api.github.com/repos/bilibili-niang/frontAndBehind"
  echo "-- gh-proxy POST token 端点（伪造空 body 看 HTTP 状态） --"
  curl -s -m 20 -X POST "https://gh-proxy.com/https://github.com/login/oauth/access_token" -H "Content-Type: application/json" -H "Accept: application/json" -d "{\"client_id\":\"x\",\"client_secret\":\"y\",\"code\":\"z\"}" -w "\nhttp:%{http_code} %{time_total}s\n" | head -c 300
'
"""
_, stdout, _ = c.exec_command(CMD, timeout=120)
print(stdout.read().decode('utf-8', 'replace'))
c.close()
