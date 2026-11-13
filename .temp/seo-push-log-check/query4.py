# -*- coding: utf-8 -*-
"""
第四轮：定位 seo_push_log 落库断点（插入到底成功还是失败）。

- SHOW CREATE TABLE seo_push_log：urlList 列真实类型（TEXT=64KB vs MEDIUMTEXT）
- app_log level=warn 近况：warn 通道是否正常工作
- app_log 2026-11-12 16:02:40~16:05 窗口（工作流 #6786 执行时段落了什么）
- app_log 全量 'Failed to save' 检索

只读。运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query4.py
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

    show('1. seo_push_log 真实 DDL')
    cur.execute('SHOW CREATE TABLE seo_push_log')
    row = cur.fetchone()
    print(row[1] if row else '(无)')

    show('2. app_log level=warn 最近 15 条（warn 通道健康度）')
    dump(cur, """
        SELECT createdAt, category, LEFT(message, 160) AS msg
        FROM app_log WHERE level = 'warn' ORDER BY id DESC LIMIT 15
    """, limit_cells=180)

    show('3. app_log：2026-11-12 16:02:30 ~ 16:06:00 窗口全部行（工作流 #6786 执行时段）')
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 180) AS msg
        FROM app_log
        WHERE createdAt BETWEEN '2026-11-12 16:02:30' AND '2026-11-12 16:06:00'
        ORDER BY id LIMIT 40
    """, limit_cells=200)

    show("4. app_log 全量检索 'Failed to save'")
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 200) AS msg
        FROM app_log WHERE message LIKE '%%Failed to save%%'
        ORDER BY id DESC LIMIT 15
    """, limit_cells=220)

    show('5. app_log 按 category 近 7 天 Top15（看 seo 是否以别的类目出现）')
    dump(cur, """
        SELECT category, COUNT(*) AS cnt, MAX(createdAt) AS last_at
        FROM app_log WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY category ORDER BY cnt DESC LIMIT 15
    """)

    show('6. app_log 近 7 天 message 含 seo 的任意行')
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 200) AS msg
        FROM app_log WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 7 DAY)
          AND (message LIKE '%%seo%%' OR message LIKE '%%SEO%%')
        ORDER BY id DESC LIMIT 20
    """, limit_cells=220)

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
