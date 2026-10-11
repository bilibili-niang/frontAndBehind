# 只读审计：确认 push 后生产是否重启、预热是否生效
import pymysql

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root',
    password='mysql_azHdJz', database='admin_project', connect_timeout=10
)
try:
    cur = conn.cursor()
    cur.execute(
        "SELECT createdAt, SUBSTRING(message, 1, 120) FROM app_log "
        "WHERE (message LIKE '%%冷构建%%' OR message LIKE '%%垫热%%' OR message LIKE '%%预热%%失败%%') "
        "AND createdAt >= '2026-10-11 02:40:00' "
        "ORDER BY id ASC LIMIT 10"
    )
    rows = cur.fetchall()
    if not rows:
        print('02:40 之后无生产重启/预热记录（部署可能尚未完成或未触发）')
    for r in rows:
        print(r)
finally:
    conn.close()
