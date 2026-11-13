# -*- coding: utf-8 -*-
"""
给 workflow_definition #23 补配失败通知人（需求目标2「失败可见」）：
settings.onFailureNotifyUserId = icestone（admin，UUID 8f2bcbad984c4c01943e742e6606a046）。
RunEngine.watchFailure 仅在该配置存在时才对 failed run 投站内信（userMessage 表，
jobId=wf-run:<runId>）——#23 此前 settings=NULL，失败是静默的。

只 UPDATE id=23 单行 settings 列；已配置则幂等跳过。
运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/set-notify-user.py
"""
import json
import pymysql

NOTIFY_USER_ID = '8f2bcbad984c4c01943e742e6606a046'  # icestone

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz',
    database='admin_project', connect_timeout=15, charset='utf8mb4', autocommit=True,
)
cur = conn.cursor()
cur.execute('SELECT settings FROM workflow_definition WHERE id = 23')
row = cur.fetchone()
if not row:
    raise SystemExit('id=23 不存在')
settings = json.loads(row[0]) if row[0] else {}
print('原 settings:', settings)
if settings.get('onFailureNotifyUserId') == NOTIFY_USER_ID:
    print('已配置，无需变更')
else:
    settings['onFailureNotifyUserId'] = NOTIFY_USER_ID
    cur.execute(
        'UPDATE workflow_definition SET settings = %s, updatedAt = NOW() WHERE id = 23',
        (json.dumps(settings, ensure_ascii=False),),
    )
    print('UPDATE 影响行数:', cur.rowcount)

cur.execute('SELECT settings FROM workflow_definition WHERE id = 23')
print('读回 settings:', cur.fetchone()[0])
cur.close()
conn.close()
