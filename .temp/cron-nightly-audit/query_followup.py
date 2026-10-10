# -*- coding: utf-8 -*-
"""追查三个疑点：panCrawl 未闭合 running / itemAutoMatch 历史失败 / daily 任务跳票。只读。"""
import pymysql

CONN = dict(host='122.51.117.18', port=23303, user='root',
            password='mysql_azHdJz', database='admin_project',
            connect_timeout=15000, charset='utf8mb4')

db = pymysql.connect(**CONN)
cur = db.cursor(pymysql.cursors.DictCursor)

print('一、panCrawl：昨晚 running 无闭合 successor 的记录')
cur.execute("""
    SELECT l.id, l.createdAt, l.message FROM cron_log l
    WHERE l.jobType='panCrawl' AND l.status='running'
      AND l.createdAt BETWEEN '2026-10-09 18:00:00' AND '2026-10-10 10:00:00'
      AND NOT EXISTS (
        SELECT 1 FROM cron_log n
        WHERE n.jobType='panCrawl' AND n.status IN ('success','failed','canceled')
          AND n.createdAt >= l.createdAt AND n.createdAt <= DATE_ADD(l.createdAt, INTERVAL 6 HOUR))
    ORDER BY l.createdAt DESC LIMIT 25
""")
rows = cur.fetchall()
print(f'  未闭合数（本窗口）: {len(rows)}')
for r in rows[:8]:
    print(f"  [{r['createdAt']}] {(r['message'] or '')[:130]}")

print()
print('二、pan_crawl_task 当前状态分布')
cur.execute("SELECT status, COUNT(*) c FROM pan_crawl_task GROUP BY status")
for r in cur.fetchall():
    print(f"  {r['status']}: {r['c']}")

print()
print('三、itemAutoMatch 历史 failed 记录（最近 6 条）')
cur.execute("""
    SELECT status, message, errorMessage, createdAt FROM cron_log
    WHERE jobType='itemAutoMatch' AND status IN ('failed','canceled')
    ORDER BY createdAt DESC LIMIT 6
""")
for r in cur.fetchall():
    print(f"  [{r['createdAt']}] {r['status']}: {(r['message'] or '')[:120]}")
    if r['errorMessage']:
        print(f"      err: {r['errorMessage'][:180]}")

print()
print('四、四个 daily 任务 10 月以来的执行痕迹（cron_log 全量按天）')
cur.execute("""
    SELECT jobType, DATE(createdAt) d, COUNT(*) c FROM cron_log
    WHERE jobType IN ('dataClean','seoPush','shareHealth','quarkKeepAlive')
      AND createdAt >= '2026-09-20'
    GROUP BY jobType, DATE(createdAt) ORDER BY d DESC, jobType
""")
rows = cur.fetchall()
if not rows:
    print('  09-20 以来零执行记录')
for r in rows:
    print(f"  {r['jobType']:<16} {r['d']} x{r['c']}")

db.close()
