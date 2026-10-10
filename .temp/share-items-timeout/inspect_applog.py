# 只读审计：查 app_log 今日 02:00-02:20 上下文 + 最近 2 小时 listItems/聚合相关日志
import pymysql

conn = pymysql.connect(
    host='122.51.117.18', port=23303, user='root',
    password='mysql_azHdJz', database='admin_project', connect_timeout=10
)
try:
    cur = conn.cursor()
    print('=== 今日 02:08-02:20 全量日志（识别进程重启） ===')
    cur.execute(
        "SELECT createdAt, level, SUBSTRING(message, 1, 160) FROM app_log "
        "WHERE createdAt >= '2026-10-11 02:08:00' AND createdAt <= '2026-10-11 02:20:00' "
        "ORDER BY createdAt ASC LIMIT 60"
    )
    for row in cur.fetchall():
        print(row)
    print('=== 最近 3 小时 聚合/预热/慢 相关 ===')
    cur.execute(
        "SELECT createdAt, level, SUBSTRING(message, 1, 160) FROM app_log "
        "WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 3 HOUR) "
        "AND (message LIKE '%%聚合%%' OR message LIKE '%%预热%%' OR message LIKE '%%listItems%%') "
        "ORDER BY id ASC LIMIT 40"
    )
    for row in cur.fetchall():
        print(row)
finally:
    conn.close()
