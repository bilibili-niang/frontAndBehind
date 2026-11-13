# -*- coding: utf-8 -*-
"""核查 seo_push_log 最新行（截断落库 / errorMsg 透传验证）。
运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/check-log.py"""
import pymysql

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz',
    database='admin_project', connect_timeout=15, charset='utf8mb4', autocommit=True,
)
cur = conn.cursor()

print('--- seo_push_log 最新 3 行 ---')
cur.execute("""
    SELECT id, createdAt, triggerType, engine, urlCount, successCount, failCount,
           CHAR_LENGTH(urlList) AS url_list_len,
           CHAR_LENGTH(IFNULL(errorMsg, '')) AS err_len,
           LEFT(IFNULL(errorMsg, ''), 200) AS err
    FROM seo_push_log ORDER BY id DESC LIMIT 3
""")
for r in cur.fetchall():
    print(r)

print('--- urlList 实际行数（应 ≤100）---')
cur.execute("""
    SELECT id, (CHAR_LENGTH(urlList) - CHAR_LENGTH(REPLACE(urlList, '\\n', ''))) + 1 AS line_cnt
    FROM seo_push_log ORDER BY id DESC LIMIT 3
""")
for r in cur.fetchall():
    print(r)

print('--- 总量 ---')
cur.execute('SELECT COUNT(*), MAX(id) FROM seo_push_log')
print(cur.fetchone())

cur.close()
conn.close()
