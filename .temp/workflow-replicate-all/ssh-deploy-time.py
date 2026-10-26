# -*- coding: utf-8 -*-
"""查 1546ed7c 调度器修复的实际部署完成时刻（SSH 部署日志）。"""
import paramiko

HOST, USER, PWD = '122.51.117.18', 'ubuntu', 'Iamkaisa.3'
cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect(HOST, username=USER, password=PWD, timeout=20)
_, out, _ = cli.exec_command("grep -n '1546ed7\\|toSchedulerJob\\|部署完成' /opt/webhook-hooks/deploy-backend.log | tail -12", timeout=30)
print(out.read().decode('utf-8', 'replace'))
cli.close()
