# 只读审计：查生产 koa 日志中 /share/items 的服务端真实响应时间
import pymysql

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root',
    password='mysql_azHdJz', database='admin_project', connect_timeout=10
)
try:
    cur = conn.cursor()
    cur.execute(
        "SELECT createdAt, SUBSTRING(message, 1, 150) FROM app_log "
        "WHERE message LIKE '%%请求结束 - GET /api/share/items%%' "
        "AND createdAt >= '2026-10-11 02:45:00' "
        "ORDER BY id DESC LIMIT 15"
    )
    for r in cur.fetchall():
        print(r)
finally:
    conn.close()
