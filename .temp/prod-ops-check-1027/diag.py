# -*- coding: utf-8 -*-
"""2026-10-27 生产后端 502 排查：容器状态/部署日志/容器日志/磁盘内存一次看全。"""
import paramiko

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)

CMDS = [
    ('容器状态', "echo 'Iamkaisa.3' | sudo -S docker ps -a --format '{{.Names}} {{.Status}}' | head -6"),
    ('部署日志尾', "tail -30 /opt/webhook-hooks/deploy-backend.log"),
    ('容器日志尾', "echo 'Iamkaisa.3' | sudo -S docker logs admin-prod --tail 40 2>&1"),
    ('磁盘', "df -h / | tail -1"),
    ('内存', "free -m | head -2"),
    ('端口', "ss -tlnp 2>/dev/null | grep 30033 || echo '30033 无监听'"),
]
for name, cmd in CMDS:
    stdin, stdout, stderr = c.exec_command(cmd, timeout=30)
    out = stdout.read().decode('utf-8', 'replace').strip()
    err = stderr.read().decode('utf-8', 'replace').strip()
    print(f'===== {name} =====')
    print(out if out else ('(stderr) ' + err[:400] if err else '(空)'))
    print()
c.close()
