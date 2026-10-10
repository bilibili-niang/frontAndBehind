# -*- coding: utf-8 -*-
"""生产冒烟：新批量接口链路验证（不存在 id + 空数组校验，零业务副作用）。"""
import paramiko
import json

cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=20)


def run(cmd, timeout=30):
    _, out, err = cli.exec_command(cmd, timeout=timeout)
    return out.read().decode('utf-8', 'replace').strip(), err.read().decode('utf-8', 'replace').strip()


# 登录
out, _ = run("curl -s -X POST http://localhost:30033/api/user/login "
             "-H 'Content-Type: application/json' "
             "-d '{\"userName\":\"icestone\",\"password\":\"icestone233\"}'")
token = json.loads(out)['data']['token']
print('登录 ok')

FAKE_ID = 'f' * 32  # 不存在的 32 位 id

cases = [
    ('batch-restore 不存在id', f"curl -s -X POST http://localhost:30033/api/admin/share/batch-restore "
                              f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                              f"-d '{{\"ids\":[\"{FAKE_ID}\"]}}'"),
    ('batch-restore 空数组(应400语义错误)', f"curl -s -X POST http://localhost:30033/api/admin/share/batch-restore "
                                          f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                                          f"-d '{{\"ids\":[]}}'"),
    ('batch-handle 不存在id', f"curl -s -X POST http://localhost:30033/api/share/report/batch-handle "
                             f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                             f"-d '{{\"ids\":[\"{FAKE_ID}\"],\"status\":2}}'"),
    ('batch-handle 非法status(应400)', f"curl -s -X POST http://localhost:30033/api/share/report/batch-handle "
                                      f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                                      f"-d '{{\"ids\":[\"{FAKE_ID}\"],\"status\":9}}'"),
    ('file-tree/refresh ids(既有接口回归,复用进行中任务会返回reused)', f"curl -s -X POST http://localhost:30033/api/share/file-tree/refresh "
                                                                  f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                                                                  f"-d '{{\"ids\":[\"{FAKE_ID}\"]}}'"),
]

for title, cmd in cases:
    out, err = run(cmd)
    print(f'[{title}]')
    print(f'  {out[:220]}' + (f'  ERR:{err[:120]}' if err else ''))

cli.close()
