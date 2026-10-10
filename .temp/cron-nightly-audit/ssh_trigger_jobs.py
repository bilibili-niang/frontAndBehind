# -*- coding: utf-8 -*-
"""登录生产 API 手动触发四个停摆任务补跑一轮 + 查看容器 scheduler 恢复日志。

链路：SSH 宿主机 → curl localhost:30033（容器端口映射）
鉴权：POST /api/user/login（icestone，生产真实管理员）→ data.token → Authorization: Bearer
触发：POST /api/cron/jobs/:id/execute（jwtMust + roleMust('admin')）
"""
import paramiko
import json

HOST, USER, PWD = '122.51.117.18', 'ubuntu', 'Iamkaisa.3'
JOBS = [
    ('dataClean', '4fd2df2bc67c44e7922687b9ae18f307'),
    ('seoPush', 'b97fe5da522e407a8e56585a75377d98'),
    ('shareHealth', 'fdeb39d18d294af1977ba880b10e9ddc'),
    ('quarkKeepAlive', '30905f2360234e458266a491f23b7e81'),
]

cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect(HOST, username=USER, password=PWD, timeout=20)


def run(cmd, timeout=30):
    _, out, err = cli.exec_command(cmd, timeout=timeout)
    return out.read().decode('utf-8', 'replace').strip(), err.read().decode('utf-8', 'replace').strip()


# 1. 登录拿 token
login_body = json.dumps({'userName': 'icestone', 'password': 'icestone233'})
out, err = run(f"curl -s -X POST http://localhost:30033/api/user/login "
               f"-H 'Content-Type: application/json' -d '{login_body}'")
resp = json.loads(out)
if not resp.get('success'):
    print('登录失败:', out[:300], err[:200])
    cli.close()
    sys_exit = 1
    raise SystemExit(1)
token = resp['data']['token']
print('登录成功，token 长度', len(token))

# 2. 逐个触发
for name, jid in JOBS:
    out, err = run(f"curl -s -X POST http://localhost:30033/api/cron/jobs/{jid}/execute "
                   f"-H 'Authorization: Bearer {token}'")
    print(f'[{name}] {out[:200]}' + (f'  ERR:{err[:150]}' if err else ''))

# 3. 容器日志：本次重启的 scheduler 恢复痕迹（sudo 读 docker logs）
print()
print('===== 容器日志 scheduler 恢复痕迹（近 30 分钟）=====')
out, err = run("echo 'Iamkaisa.3' | sudo -S docker logs admin-prod --since 30m 2>&1 | grep -iE 'scheduler|僵死|补跑' | tail -15", timeout=60)
print(out if out else '(无匹配)')
if err:
    print('[stderr]', err[:200])

cli.close()
