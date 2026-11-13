# -*- coding: utf-8 -*-
"""
第三轮：确认「工作流每日推送 success 但 seo_push_log 无新行」的断点。

- app_log 新鲜度与 seo 类目告警（createPushLog 失败会 warn '[seo] Failed to save push log'）
- workflow_run_step 的 output 快照（seoCollectUrls 收到多少 URL / seoPushEngines 各引擎 ok/fail）
- sql_mode 是否严格（决定超长 urlList 是报错丢日志还是截断入库）

只读。运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query3.py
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

    show('1. app_log 新鲜度与规模')
    dump(cur, 'SELECT COUNT(*) AS total, MAX(createdAt) AS last_at, MIN(createdAt) AS first_at FROM app_log')

    show('2. app_log 近 3 天按天量（判断是否被 dataClean 清掉）')
    dump(cur, """
        SELECT DATE(createdAt) AS d, COUNT(*) AS cnt
        FROM app_log WHERE createdAt >= DATE_SUB(NOW(), INTERVAL 3 DAY)
        GROUP BY DATE(createdAt) ORDER BY d
    """)

    show("3. app_log category='seo' 全部（最近 20）")
    dump(cur, """
        SELECT createdAt, level, LEFT(message, 200) AS msg
        FROM app_log WHERE category = 'seo' ORDER BY id DESC LIMIT 20
    """, limit_cells=220)

    show('4. app_log 中 push log / Data too long 相关（最近 20）')
    dump(cur, """
        SELECT createdAt, level, category, LEFT(message, 220) AS msg
        FROM app_log
        WHERE message LIKE '%%Failed to save push%%' OR message LIKE '%%Data too long%%'
           OR message LIKE '%%seo_push_log%%' OR message LIKE '%%[seo]%%'
        ORDER BY id DESC LIMIT 20
    """, limit_cells=240)

    show('5. app_log 最近 8 条（任意类目，看整体新鲜度）')
    dump(cur, 'SELECT createdAt, level, category, LEFT(message, 120) AS msg FROM app_log ORDER BY id DESC LIMIT 8',
         limit_cells=140)

    show('6. workflow_run_step output：run 6786（11-12）两步骤')
    dump(cur, """
        SELECT id, nodeType, status, LEFT(IFNULL(error,''),160) AS err, LEFT(IFNULL(output,''),900) AS output
        FROM workflow_run_step WHERE runId = 6786 ORDER BY id
    """, limit_cells=950)

    show('7. workflow_run_step output：run 6208（11-11）两步骤')
    dump(cur, """
        SELECT id, nodeType, status, LEFT(IFNULL(output,''),900) AS output
        FROM workflow_run_step WHERE runId = 6208 ORDER BY id
    """, limit_cells=950)

    show('8. workflow_run #6786 全行（output/error）')
    dump(cur, "SELECT id, status, LEFT(IFNULL(error,''),200) AS err, triggeredBy, totalDurationMs, LEFT(IFNULL(input,''),300) AS input FROM workflow_run WHERE id = 6786",
         limit_cells=350)

    show('9. sql_mode（严格模式决定超长 urlList 报错还是截断）')
    dump(cur, 'SELECT @@sql_mode')

    show('10. seo_push_log 表引擎与行数复核（防视图/时区误判）')
    dump(cur, "SELECT COUNT(*) AS cnt, MAX(createdAt) AS last_at FROM seo_push_log")

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
