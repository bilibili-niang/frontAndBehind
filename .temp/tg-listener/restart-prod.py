"""SSH 重启生产容器 admin-prod(让调度器加载新启用的 TG 抓取任务)"""
import paramiko, sys
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=20)
def run(cmd):
    _, out, err = c.exec_command(cmd, timeout=60)
    o, e = out.read().decode(), err.read().decode()
    print(o.strip() or e.strip())
run('docker restart admin-prod')
print('restart issued, waiting...')
import time; time.sleep(25)
run('docker ps --filter name=admin-prod --format "{{.Names}} {{.Status}}"')
c.close()
