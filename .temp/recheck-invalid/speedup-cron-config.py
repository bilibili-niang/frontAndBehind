# -*- coding: utf-8 -*-
"""加速 metaEnrich / itemAutoMatch：走生产 API 改 cron 配置（update 即热重排）。

metaEnrich:  2h/批500   → 30min/批1000   （12,985 条：52h → ~6.5h）
itemAutoMatch: 每6h/批200 → 每30min/批500+并发6（13,622 条：17 天 → ~14h）
两者均纯元数据 API（TMDB/优酷/Bangumi，生产腾讯云出口正常），不碰网盘，零风控风险。
"""
import paramiko
import json

cli = paramiko.SSHClient()
cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
cli.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=20)


def run(cmd, timeout=30):
    _, out, err = cli.exec_command(cmd, timeout=timeout)
    return out.read().decode('utf-8', 'replace').strip(), err.read().decode('utf-8', 'replace').strip()


out, _ = run("curl -s -X POST http://localhost:30033/api/user/login "
             "-H 'Content-Type: application/json' "
             "-d '{\"userName\":\"icestone\",\"password\":\"icestone233\"}'")
token = json.loads(out)['data']['token']
print('登录 ok')

META_ID = 'b8786b62ea074234aee136f7e8e2cfb8'
MATCH_ID = '96949baef1fe4e35abb87051571a13bb'

cases = [
    ('metaEnrich 改 30min/批1000',
     META_ID,
     json.dumps({'intervalValue': 30, 'intervalUnit': 'minute', 'config': {'batchLimit': 1000}})),
    ('itemAutoMatch 改每30min/批500/并发6',
     MATCH_ID,
     json.dumps({'schedule': '*/30 * * * *', 'config': {'batchSize': 500, 'concurrency': 6}})),
]

for title, jid, body in cases:
    out, err = run(f"curl -s -X PUT http://localhost:30033/api/cron/jobs/{jid} "
                   f"-H 'Authorization: Bearer {token}' -H 'Content-Type: application/json' "
                   f"-d '{body}'")
    print(f'[{title}]')
    print(' ', out[:260] + ('  ERR:' + err[:120] if err else ''))

# 验证重排生效
out, _ = run(f"curl -s http://localhost:30033/api/cron/jobs/{META_ID} -H 'Authorization: Bearer {token}'")
d = json.loads(out).get('data') or {}
print('\nmetaEnrich 现配置:', d.get('intervalValue'), d.get('intervalUnit'), d.get('config'), 'next=', d.get('nextRunAt'))
out, _ = run(f"curl -s http://localhost:30033/api/cron/jobs/{MATCH_ID} -H 'Authorization: Bearer {token}'")
d = json.loads(out).get('data') or {}
print('itemAutoMatch 现配置:', d.get('schedule'), d.get('config'), 'next=', d.get('nextRunAt'))

cli.close()
