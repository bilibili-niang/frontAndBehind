# -*- coding: utf-8 -*-
"""SSH 检查 webhook 部署状态与容器启动日志（scheduler 恢复证据）。"""
import paramiko
import sys

HOST, USER, PWD = '122.51.117.18', 'ubuntu', 'Iamkaisa.3'

cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect(HOST, username=USER, password=PWD, timeout=20)

cmds = [
    ('部署日志尾部', 'tail -25 /opt/webhook-hooks/deploy-backend.log'),
    ('容器状态与启动时间', "docker ps --filter name=admin-prod --format '{{.Status}}'"),
    ('容器日志里 scheduler 恢复痕迹', "docker logs admin-prod --since 20m 2>&1 | grep -iE 'scheduler|initCron|僵死' | tail -15"),
]

for title, cmd in cmds:
    print(f'===== {title} =====')
    _, out, err = cli.exec_command(cmd, timeout=30)
    body = out.read().decode('utf-8', 'replace').strip()
    errs = err.read().decode('utf-8', 'replace').strip()
    print(body if body else '(空)')
    if errs:
        print('[stderr]', errs[:300])
    print()

cli.close()
