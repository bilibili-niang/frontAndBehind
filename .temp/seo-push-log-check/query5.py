# -*- coding: utf-8 -*-
"""
第五轮：[seo] warn 为何没进 app_log——双时区窗口复核 + dataClean 删除核对。

docker stdout 显示 warn 发生于 2026-11-12 08:03:15 UTC（=北京 16:03:15）。
app_log.createdAt 由谁写入（Node new Date / MySQL NOW）决定行落在哪个时点。

只读。运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query5.py
"""
import pymysql

HOST = '122.51.117.18'
PORT = 23303
USER = 'root'
PWD = 'mysql_azHdJz'
DB = 'admin_project'


def show(title):
    print('\n' + '=' * 78)
    print(title)
    print('=' * 78)


def dump(cur, sql, limit_cells=None):
    cur.execute(sql)
    rows = cur.fetchall()
    if not rows:
        print('(无数据)')
        return rows
    header = [d[0] for d in cur.description]
    print(' | '.join(str(c) for c in header))
    for r in rows:
        cells = []
        for v in r:
            s = '' if v is None else str(v)
            if limit_cells and len(s) > limit_cells:
                s = s[:limit_cells] + '...'
            cells.append(s.replace('\n', '\\n').replace('\r', ''))
        print(' | '.join(cells))
    return rows


def main():
    conn = pymysql.connect(
        host=HOST, port=PORT, user=USER, password=PWD,
        database=DB, connect_timeout=15, charset='utf8mb4',
    )
    cur = conn.cursor()

    show("1. 11-12 北京 16:03:10~16:04:30 全部 app_log（[seo] warn 若按北京墙钟入库应在此）")
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 150) AS msg
        FROM app_log
        WHERE createdAt BETWEEN '2026-11-12 16:03:10' AND '2026-11-12 16:04:30'
        ORDER BY id
    """, limit_cells=170)

    show("2. 11-12 UTC 08:03:10~08:04:30（若 Node 按 UTC 写入应在此）")
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 150) AS msg
        FROM app_log
        WHERE createdAt BETWEEN '2026-11-12 08:03:10' AND '2026-11-12 08:04:30'
        ORDER BY id
    """, limit_cells=170)

    show('3. 11-05~11-13 每天 UTC 06:15/08:03 窗口各 5 条（对照 docker stdout 的 warn 时刻）')
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 120) AS msg
        FROM app_log
        WHERE (TIME(createdAt) BETWEEN '06:15:30' AND '06:16:30'
            OR TIME(createdAt) BETWEEN '08:03:00' AND '08:04:00')
          AND createdAt >= '2026-11-05'
        ORDER BY id LIMIT 30
    """, limit_cells=140)

    show("4. app_log 中 level='warn' AND category='seo' 或 message 含 'urlList'")
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 180) AS msg
        FROM app_log WHERE message LIKE '%%urlList%%' OR (level='warn' AND category='seo')
        ORDER BY id DESC LIMIT 10
    """, limit_cells=200)

    show('5. app_log 11-12 当天按小时分布（看 dataClean 是否删过、删到哪）')
    dump(cur, """
        SELECT HOUR(createdAt) AS h, COUNT(*) AS cnt, MIN(createdAt) AS first_at, MAX(createdAt) AS last_at
        FROM app_log WHERE DATE(createdAt) = '2026-11-12'
        GROUP BY HOUR(createdAt) ORDER BY h
    """)

    show('6. dataClean 相关记录（11-12/11-13 是否执行了 app_log 删除）')
    dump(cur, """
        SELECT createdAt, LEFT(message, 220) AS msg
        FROM app_log WHERE message LIKE '%%app_log%%' ORDER BY id DESC LIMIT 8
    """, limit_cells=240)

    show('7. MySQL 服务器时区（决定 NOW() 写入值）')
    dump(cur, "SELECT @@global.time_zone, @@session.time_zone, NOW(), UTC_TIMESTAMP()")

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
