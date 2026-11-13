# -*- coding: utf-8 -*-
"""
生产库 SEO 推送日志只读审计（seo_push_log + cron_job/cron_log 佐证）。

只读查询，不写不改。连接参数来自 memory: prod-access-credentials
（host 122.51.117.18 / port 23303 / root / admin_project）。

运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query.py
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
    cols = [d[0] for d in cur.description]
    if not rows:
        print('(无数据)')
        return rows
    print(' | '.join(str(c) for c in cols))
    for r in rows:
        cells = []
        for v in r:
            s = '' if v is None else str(v)
            if limit_cells and len(s) > limit_cells:
                s = s[:limit_cells] + '...'
            cells.append(s.replace('\n', '\\n'))
        print(' | '.join(cells))
    return rows


def main():
    conn = pymysql.connect(
        host=HOST, port=PORT, user=USER, password=PWD,
        database=DB, connect_timeout=15, charset='utf8mb4',
    )
    cur = conn.cursor()

    # 1. 表规模与时间范围
    show('1. seo_push_log 总量与时间范围')
    dump(cur, 'SELECT COUNT(*) AS total, MIN(createdAt) AS first_at, MAX(createdAt) AS last_at FROM seo_push_log')

    # 2. engine 列定义（验证 baidu 是否在 ENUM 内——模型 schema/SeoPushLog 未含 baidu）
    show('2. engine 列类型（ENUM 取值）')
    dump(cur, "SHOW COLUMNS FROM seo_push_log LIKE 'engine'", limit_cells=300)

    # 3. 最近 25 条明细
    show('3. 最近 25 条推送日志')
    dump(cur, """
        SELECT id, createdAt, triggerType, engine, urlCount, successCount, failCount,
               durationMs, LEFT(IFNULL(errorMsg,''), 140) AS err
        FROM seo_push_log ORDER BY id DESC LIMIT 25
    """, limit_cells=160)

    # 4. 按引擎聚合（全量）
    show('4. 按引擎聚合（全量历史）')
    dump(cur, """
        SELECT engine,
               COUNT(*) AS runs,
               SUM(urlCount) AS urls,
               SUM(successCount) AS ok,
               SUM(failCount) AS fail,
               SUM(failCount > 0) AS fail_runs,
               ROUND(AVG(durationMs)) AS avg_ms,
               MAX(createdAt) AS last_at
        FROM seo_push_log GROUP BY engine ORDER BY runs DESC
    """)

    # 5. 近 14 天按天运行情况
    show('5. 近 14 天按天运行情况')
    dump(cur, """
        SELECT DATE(createdAt) AS d,
               COUNT(*) AS runs,
               GROUP_CONCAT(DISTINCT engine) AS engines,
               GROUP_CONCAT(DISTINCT triggerType) AS triggers,
               SUM(urlCount) AS urls,
               SUM(failCount) AS fail,
               ROUND(AVG(durationMs)) AS avg_ms
        FROM seo_push_log
        WHERE createdAt >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
        GROUP BY DATE(createdAt) ORDER BY d
    """)

    # 6. triggerType 分布
    show('6. triggerType 分布')
    dump(cur, """
        SELECT triggerType, COUNT(*) AS runs, MAX(createdAt) AS last_at
        FROM seo_push_log GROUP BY triggerType ORDER BY runs DESC
    """)

    # 7. 错误信息归类 top
    show('7. 错误信息归类 Top10')
    dump(cur, """
        SELECT LEFT(IFNULL(NULLIF(errorMsg,''),'-'), 110) AS err, COUNT(*) AS cnt,
               MAX(createdAt) AS last_at
        FROM seo_push_log GROUP BY err ORDER BY cnt DESC LIMIT 10
    """, limit_cells=130)

    # 8. 失败分布（fail>0 的行按引擎/天）
    show('8. 存在失败的推送（近 20 条）')
    dump(cur, """
        SELECT id, createdAt, engine, urlCount, successCount, failCount,
               LEFT(IFNULL(errorMsg,''), 140) AS err
        FROM seo_push_log WHERE failCount > 0 ORDER BY id DESC LIMIT 20
    """, limit_cells=160)

    # 9. cron_job 中 seoPush 与 workflowTrigger 任务行
    show('9. cron_job：seoPush / workflowTrigger 任务行')
    try:
        dump(cur, "SELECT * FROM cron_job WHERE type IN ('seoPush','workflowTrigger')", limit_cells=120)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 10. seoPush 任务最近 cron_log
    show('10. seoPush 任务最近 15 条 cron_log')
    try:
        cur.execute("SELECT id FROM cron_job WHERE type='seoPush'")
        job_ids = [r[0] for r in cur.fetchall()]
        if not job_ids:
            print('(cron_job 无 seoPush 行)')
        else:
            ids = ','.join("'%s'" % j for j in job_ids)
            dump(cur, """
                SELECT * FROM cron_log WHERE jobId IN (%s) ORDER BY id DESC LIMIT 15
            """ % ids, limit_cells=140)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 11. 工作流定义中引用 seo 推送节点的（看是否有工作流驱动）
    show('11. workflow_definition 中含 seo 节点的定义')
    try:
        dump(cur, """
            SELECT id, name, enabled, updatedAt
            FROM workflow_definition
            WHERE `definition` LIKE '%%seoPushEngines%%' OR `definition` LIKE '%%seoCollectUrls%%'
            ORDER BY updatedAt DESC LIMIT 10
        """, limit_cells=80)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 12. seo_url_list 规模
    show('12. seo_url_list 规模')
    try:
        dump(cur, 'SELECT COUNT(*) AS total FROM seo_url_list')
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
