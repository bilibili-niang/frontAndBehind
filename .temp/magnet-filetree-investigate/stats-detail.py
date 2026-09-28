# -*- coding: utf-8 -*-
"""
磁力(ed2k)资源补充核查：fileTree 内容来源 / 63 条无树原因 / 一影片多版本聚合现状。
全程只读。用法：python stats-detail.py
"""
import pymysql, json, re

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'admin_project', 'admin_project', 'admin_project'

def main():
    conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD,
                           database=DB, charset='utf8mb4', connect_timeout=20)
    cur = conn.cursor()
    def q(sql, args=None):
        cur.execute(sql, args or ())
        return cur.fetchall()

    print('=== 1. 有树磁力的 fileTree 样例（1 条完整 JSON）===')
    row = q("SELECT id, fileTree, updatedAt FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL ORDER BY updatedAt DESC LIMIT 1")[0]
    ft = json.loads(row[1]) if isinstance(row[1], str) else row[1]
    print(f"  #{row[0]} updatedAt={row[2]}")
    print(' ', json.dumps(ft, ensure_ascii=False)[:600])

    print('\n=== 2. fileTree.probedAt / 来源分布 ===')
    for r in q("SELECT JSON_UNQUOTE(JSON_EXTRACT(fileTree,'$.probedAt')) pa, COUNT(*) FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL GROUP BY pa ORDER BY 2 DESC LIMIT 8"):
        print(f"  probedAt={r[0]}: {r[1]}")

    print('\n=== 3. 63 条无树磁力的形态核查 ===')
    rows = q("SELECT id, linkStatus, url FROM share WHERE platform='MAGNET' AND fileTree IS NULL")
    bad_seg = 0
    seg_counts = {}
    for _, ls, u in rows:
        s = str(u or '')
        nseg = s.count('|')
        seg_counts[nseg] = seg_counts.get(nseg, 0) + 1
        parts = s.split('|')
        if len(parts) < 6 or not parts[4].isdigit():
            bad_seg += 1
    ls_dist = dict(q("SELECT linkStatus, COUNT(*) FROM share WHERE platform='MAGNET' AND fileTree IS NULL GROUP BY linkStatus"))
    print(f'  无树总数 {len(rows)}, linkStatus 分布: {ls_dist}')
    print(f'  管道段数分布: {seg_counts}, 段结构异常(第5段非字节数): {bad_seg}')
    for r in rows[:3]:
        print(f"  #{r[0]} [ls={r[1]}] {str(r[2])[:80]}...")

    print('\n=== 4. 一影片多版本聚合现状（挂边数 top 条目）===')
    print('  item 边数分布:')
    for r in q("SELECT cnt, COUNT(*) FROM (SELECT itemId, COUNT(DISTINCT shareId) cnt FROM share_item_map m JOIN share s ON m.shareId=s.id WHERE s.platform='MAGNET' GROUP BY itemId) t GROUP BY cnt ORDER BY cnt DESC LIMIT 10"):
        print(f"    {r[0]} 个磁力版本的条目: {r[1]} 个")
    print('  挂磁力边最多的 5 个条目:')
    for r in q("SELECT m.itemId, i.title, i.kind, COUNT(DISTINCT m.shareId) c FROM share_item_map m JOIN share s ON m.shareId=s.id JOIN share_item i ON i.id=m.itemId WHERE s.platform='MAGNET' GROUP BY m.itemId, i.title, i.kind ORDER BY c DESC LIMIT 5"):
        print(f"    item#{r[0]} [{r[2]}] {str(r[1])[:40]} → {r[3]} 个磁力版本")

    print('\n=== 5. item kind 分布（磁力边）===')
    for r in q("SELECT i.kind, COUNT(DISTINCT m.shareId) FROM share_item_map m JOIN share s ON m.shareId=s.id JOIN share_item i ON i.id=m.itemId WHERE s.platform='MAGNET' GROUP BY i.kind ORDER BY 2 DESC"):
        print(f"  {r[0]}: {r[1]}")

    print('\n=== 6. ed2k 文件名中的季集覆盖（SxxExx 正则，评估剧集占比）===')
    rows = q("SELECT url FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL")
    with_se = 0
    for (u,) in rows:
        if re.search(r'S\d{1,2}E\d{1,3}', str(u), re.I):
            with_se += 1
    print(f'  文件名含 SxxExx: {with_se} / {len(rows)}')

    cur.close(); conn.close()
    print('\n（只读核查完成）')

if __name__ == '__main__':
    main()
