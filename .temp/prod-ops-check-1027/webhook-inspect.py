# -*- coding: utf-8 -*-
"""看 webhook 部署脚本与配置（git 拉取方式 / 手动触发路径）。"""
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)


def run(name, cmd, timeout=30):
    stdin, stdout, stderr = c.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode('utf-8', 'replace').strip()
    err = stderr.read().decode('utf-8', 'replace').strip()
    print(f'===== {name} =====')
    print(out if out else ('(stderr) ' + err[:300] if err else '(空)'))
    print()


run('hooks 目录', "ls /opt/webhook-hooks/")
run('部署脚本', "cat /opt/webhook-hooks/deploy-backend.sh 2>/dev/null | head -60")
run('webhook 配置', "cat /opt/webhook-hooks/hooks.json 2>/dev/null | head -30")
run('git remote 与 key', "git -C /opt/projects/frontAndBehind remote -v; echo 'Iamkaisa.3' | sudo -S cat /root/.ssh/id_ed25519.pub 2>/dev/null | head -c 60; echo; ls /home/ubuntu/.ssh/ 2>/dev/null")
c.close()
