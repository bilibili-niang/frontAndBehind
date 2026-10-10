# -*- coding: utf-8 -*-
"""查 treeRefresh / metaEnrich 两任务昨晚至今的消化进度（result 走势 + 库内实况）。只读。"""
import pymysql

CONN = dict(host='122.51.117.18', port=23303, user='root',
            password='mysql_azHdJz', database='admin_project',
            connect_timeout=15000, charset='utf8mb4')

db = pymysql.connect(**CONN)
cur = db.cursor(pymysql.cursors.DictCursor)

print('一、treeRefresh 昨晚以来全部触发记录（result 走势）')
cur.execute("""
    SELECT status, message, result, createdAt FROM cron_log
    WHERE jobType='treeRefresh' AND createdAt >= '2026-10-09 18:00:00'
    ORDER BY createdAt
""")
for r in cur.fetchall():
    res = r['result'] or {}
    print(f"  [{r['createdAt']}] {r['status']}: {(r['message'] or '')[:110]}")
    if res:
        print(f"      result: {str(res)[:220]}")

print()
print('二、metaEnrich 昨晚以来全部触发记录（remaining 走势）')
cur.execute("""
    SELECT status, message, result, createdAt FROM cron_log
    WHERE jobType='metaEnrich' AND createdAt >= '2026-10-09 18:00:00'
    ORDER BY createdAt
""")
for r in cur.fetchall():
    res = r['result'] or {}
    print(f"  [{r['createdAt']}] {r['status']}: {(r['message'] or '')[:110]}")
    if res:
        print(f"      result: {str(res)[:220]}")

print()
print('三、库内实况：导入资源（ALIYUN）建树/刮削进度')
cur.execute("""
    SELECT
      COUNT(*) AS total,
      SUM(hasTree = 1) AS has_tree,
      SUM(hasTree = 0) AS no_tree,
      SUM(linkStatus = 1) AS link_valid,
      SUM(linkStatus = 2) AS link_invalid
    FROM share
    WHERE platform = 'ALIYUN' AND deletedAt IS NULL
""")
row = cur.fetchone()
print(f"  ALIYUN 资源总数: {row['total']}  已建树: {row['has_tree']}  无树: {row['no_tree']}  "
      f"链有效: {row['link_valid']}  链失效: {row['link_invalid']}")

print()
print('四、metaMatchStatus 分布（全库 / ALIYUN）')
for scope, where in [('全库', 'deletedAt IS NULL'), ('ALIYUN', "platform='ALIYUN' AND deletedAt IS NULL")]:
    cur.execute(f"""
        SELECT metaMatchStatus, COUNT(*) c FROM share WHERE {where}
        GROUP BY metaMatchStatus ORDER BY c DESC
    """)
    parts = ', '.join(f"{r['metaMatchStatus'] or 'NULL'}: {r['c']}" for r in cur.fetchall())
    print(f"  {scope}: {parts}")

print()
print('五、昨晚导入批次时间线（share 表 createdAt 分布）')
cur.execute("""
    SELECT DATE_FORMAT(createdAt, '%m-%d %H') AS hr, COUNT(*) c
    FROM share WHERE platform='ALIYUN' AND createdAt >= '2026-10-09'
    GROUP BY hr ORDER BY hr
""")
for r in cur.fetchall():
    print(f"  {r['hr']}时 +{r['c']}")

db.close()
