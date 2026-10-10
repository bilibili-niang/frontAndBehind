# -*- coding: utf-8 -*-
"""
查询昨晚（2026-10-09 18:00 ~ 2026-10-10 10:00）生产库 cron 定时任务执行情况。

用法: python query_night.py
只读查询，不改任何数据。
"""
import pymysql
from collections import defaultdict

CONN = dict(host='122.51.117.18', port=23303, user='root',
            password='mysql_azHdJz', database='admin_project',
            connect_timeout=15000, charset='utf8mb4')

NIGHT_START = '2026-10-09 18:00:00'
NIGHT_END = '2026-10-10 10:00:00'


def main():
    db = pymysql.connect(**CONN)
    cur = db.cursor(pymysql.cursors.DictCursor)

    print('=' * 70)
    print(f'一、昨晚逐次执行统计（cron_log，{NIGHT_START} ~ {NIGHT_END}）')
    print('=' * 70)
    cur.execute("""
        SELECT jobType, jobName, status, COUNT(*) AS cnt,
               ROUND(AVG(duration)/1000, 1) AS avg_sec, MAX(duration) AS max_ms
        FROM cron_log
        WHERE createdAt BETWEEN %s AND %s
        GROUP BY jobType, jobName, status
        ORDER BY jobType, status
    """, (NIGHT_START, NIGHT_END))
    rows = cur.fetchall()
    if not rows:
        print('（昨晚无任何执行记录）')
    for r in rows:
        print(f"  {r['jobType']:<18} {r['status']:<10} x{r['cnt']:<4} "
              f"均耗时 {r['avg_sec']}s  峰值 {r['max_ms']}ms   [{r['jobName']}]")

    print()
    print('=' * 70)
    print('二、失败/取消记录明细（最多 15 条）')
    print('=' * 70)
    cur.execute("""
        SELECT jobType, jobName, status, message, errorMessage, duration, createdAt
        FROM cron_log
        WHERE createdAt BETWEEN %s AND %s AND status IN ('failed', 'canceled')
        ORDER BY createdAt DESC LIMIT 15
    """, (NIGHT_START, NIGHT_END))
    for r in cur.fetchall():
        msg = (r['message'] or '')[:160]
        err = (r['errorMessage'] or '')[:200]
        print(f"  [{r['createdAt']}] {r['jobType']} / {r['status']} / {r['duration']}ms")
        if msg:
            print(f"    message: {msg}")
        if err:
            print(f"    error  : {err}")

    print()
    print('=' * 70)
    print('三、任务注册表现状（cron_job）')
    print('=' * 70)
    cur.execute("""
        SELECT type, name, enabled, status, lastRunAt, lastRunStatus,
               runCount, successCount, failCount, nextRunAt
        FROM cron_job WHERE deletedAt IS NULL
        ORDER BY type
    """)
    for r in cur.fetchall():
        print(f"  {r['type']:<18} en={int(r['enabled'])} st={r['status']:<9} "
              f"last={r['lastRunAt']}({r['lastRunStatus']}) "
              f"run/succ/fail={r['runCount']}/{r['successCount']}/{r['failCount']} "
              f"next={r['nextRunAt']}")

    print()
    print('=' * 70)
    print('四、metaEnrich（新刮削任务）专属检查')
    print('=' * 70)
    cur.execute("""
        SELECT status, COUNT(*) AS cnt, ROUND(AVG(duration)/1000, 1) AS avg_sec,
               MIN(createdAt) AS first_at, MAX(createdAt) AS last_at
        FROM cron_log WHERE jobType = 'metaEnrich'
        GROUP BY status
    """)
    rows = cur.fetchall()
    if not rows:
        print('（metaEnrich 从未执行过——注意：本地刚 pull，该代码可能尚未部署/未注册）')
    for r in rows:
        print(f"  status={r['status']} x{r['cnt']} 均耗时 {r['avg_sec']}s "
              f"首跑 {r['first_at']} 末跑 {r['last_at']}")
    # 最近一条的 result 摘要
    cur.execute("""
        SELECT status, message, result, createdAt FROM cron_log
        WHERE jobType = 'metaEnrich' ORDER BY createdAt DESC LIMIT 3
    """)
    for r in cur.fetchall():
        res = str(r['result'])[:300] if r['result'] else ''
        print(f"  --- [{r['createdAt']}] {r['status']}: {(r['message'] or '')[:150]}")
        if res:
            print(f"      result: {res}")

    db.close()


if __name__ == '__main__':
    main()
