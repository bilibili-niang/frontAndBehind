# -*- coding: utf-8 -*-
"""查线上 AiQuiz 出题失败的实际错误：app_log 表 + 最近 quiz 会话状态。"""
import pymysql

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz',
    database='admin_project', charset='utf8mb4', connect_timeout=15
)
cur = conn.cursor()

cur.execute("""
    SELECT createdAt, LEFT(message, 300)
    FROM app_log
    WHERE (message LIKE '%AiQuiz%' OR message LIKE '%aiQuiz%') AND level IN ('error','ERROR')
    ORDER BY id DESC LIMIT 8
""")
print('===== AiQuiz 错误日志 =====')
for r in cur.fetchall():
    print(r[0], '|', r[1].replace('\n', ' ')[:280])
    print('-')

cur.execute("""
    SELECT id, theme, status, JSON_LENGTH(questionsJson), createdAt
    FROM ai_quiz ORDER BY id DESC LIMIT 6
""")
print('===== 最近 quiz 会话 =====')
for r in cur.fetchall():
    print(r)

cur.execute("""
    SELECT createdAt, LEFT(message, 200) FROM app_log
    WHERE message LIKE '%Llm%' OR message LIKE '%llm%' OR message LIKE '%LLM%'
    ORDER BY id DESC LIMIT 6
""")
print('===== LLM 相关日志 =====')
for r in cur.fetchall():
    print(r[0], '|', r[1].replace('\n', ' ')[:180])

conn.close()
