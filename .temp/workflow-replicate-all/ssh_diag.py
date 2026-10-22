# -*- coding: utf-8 -*-
"""应急：查 admin-prod 容器启动失败原因（10c1350 部署后 health 000）。"""
import paramiko

HOST, USER, PWD = '122.51.117.18', 'ubuntu', 'Iamkaisa.3'

cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect(HOST, username=USER, password=PWD, timeout=20)

cmds = [
    ('容器状态', "echo 'Iamkaisa.3' | sudo -S docker ps -a --filter name=admin-prod --format '{{.Status}}' 2>/dev/null"),
    ('容器日志尾部（报错定位）', "echo 'Iamkaisa.3' | sudo -S docker logs admin-prod --tail 40 2>&1 | tail -40"),
    ('健康自检', 'curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:30033/api/health'),
]

for title, cmd in cmds:
    print(f'===== {title} =====')
    _, out, err = cli.exec_command(cmd, timeout=60)
    body = out.read().decode('utf-8', 'replace').strip()
    errs = err.read().decode('utf-8', 'replace').strip()
    print(body if body else '(空)')
    if errs:
        print('[stderr]', errs[:300])
    print()

cli.close()
