# -*- coding: utf-8 -*-
"""生产恢复 v2：直接以 root 跑 deploy-backend.sh（同 webhook 全链路），随后轮询 health。"""
import time
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)


def run(name, cmd, timeout=150):
    stdin, stdout, stderr = c.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode('utf-8', 'replace').strip()
    err = stderr.read().decode('utf-8', 'replace').strip()
    print(f'===== {name} =====')
    print(out if out else ('(stderr) ' + err[:400] if err else '(空)'))
    print()
    return out


run('触发部署脚本', "echo 'Iamkaisa.3' | sudo -S bash /opt/webhook-hooks/deploy-backend.sh 2>&1 | tail -2")
print('等待部署链路（fetch/install/dist 重建/重启/编译，180s）...')
for i in range(1, 7):
    time.sleep(30)
    status = run(f'轮询{i}（{i * 30}s）', "echo 'Iamkaisa.3' | sudo -S docker ps --filter name=admin-prod --format '{{.Status}}'; curl -s -o /dev/null -w 'health:%{http_code}' -m 8 http://localhost:30033/api/health")
    if 'health:200' in status and 'Up' in status:
        break
run('服务器 HEAD', "git -C /opt/projects/frontAndBehind log --oneline -1")
c.close()
