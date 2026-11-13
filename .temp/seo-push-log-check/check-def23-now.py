# -*- coding: utf-8 -*-
"""def23 当前状态复核（只读）：近 12 小时 workflow_run + seo_push_log。"""
import pymysql, re
from datetime import datetime, timedelta

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'root', 'mysql_azHdJz', 'admin_project'
conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD, database=DB, charset='utf8mb4')
cur = conn.cursor()

print('=== workflow_definition #23 seoPushEngines 配置 ===')
cur.execute("SELECT nodes FROM workflow_definition WHERE id=23")
row = cur.fetchone()
if row:
    m = re.search(r'"seoPushEngines".*?"config":\s*\{[^}]*\}', row[0])
    print(m.group(0)[:400] if m else row[0][:400])
    m2 = re.search(r'"engines"\s*:\s*\[[^\]]*\]', row[0])
    print('ENGINES:', m2.group(0) if m2 else '(未找到)')

print('\n=== 近 12 小时 def23 运行 ===')
cur.execute("""SELECT id, status, createdAt, endedAt, LEFT(error,140)
  FROM workflow_run WHERE definitionId=23 AND createdAt > %s ORDER BY id DESC LIMIT 8""",
  (datetime.now() - timedelta(hours=12),))
for r in cur.fetchall(): print(r)

print('\n=== 近 12 小时 seo_push_log ===')
cur.execute("""SELECT id, engine, urlCount, successCount, failCount, createdAt, LEFT(errorMsg,100)
  FROM seo_push_log WHERE createdAt > %s ORDER BY id DESC LIMIT 10""",
  (datetime.now() - timedelta(hours=12),))
for r in cur.fetchall(): print(r)

conn.close()
