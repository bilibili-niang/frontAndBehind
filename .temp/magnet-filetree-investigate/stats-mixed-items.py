# -*- coding: utf-8 -*-
"""
决定性查询：387 个挂磁力边的条目中，多少个"同时"挂网盘边（混合条目）？
若混合条目占绝大多数，则首页卡面 platform=网盘代表 → 磁力全站隐形 → 只剩纯磁力影片的 1 张卡。
只读。用法：python stats-mixed-items.py
"""
import pymysql

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'admin_project', 'admin_project', 'admin_project'

def main():
    conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD,
                           database=DB, charset='utf8mb4', connect_timeout=20)
    cur = conn.cursor()
    def q(sql):
        cur.execute(sql); return cur.fetchall()

    print('=== 1. 磁力条目混合度（挂磁力边的条目 vs 同时挂网盘边）===')
    mixed = q("""
        SELECT COUNT(DISTINCT m.itemId) FROM share_item_map m
        WHERE m.itemId IN (
            SELECT m2.itemId FROM share_item_map m2 JOIN share s2 ON s2.id=m2.shareId
            WHERE s2.platform='MAGNET')
          AND m.shareId IN (SELECT id FROM share WHERE platform<>'MAGNET')
    """)[0][0]
    total = q("SELECT COUNT(DISTINCT itemId) FROM share_item_map m JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET'")[0][0]
    print(f'  挂磁力边的条目: {total}，其中同时挂网盘边（混合）: {mixed}，纯磁力条目: {total - mixed}')

    print('\n=== 2. 纯磁力条目明细（唯一 MAGNET 卡的来源）===')
    rows = q("""
        SELECT i.id, i.title, i.groupKey,
               (SELECT COUNT(*) FROM share_item_map m2 WHERE m2.itemId=i.id) AS edge_cnt
        FROM share_item i WHERE i.id IN (
            SELECT m.itemId FROM share_item_map m JOIN share s ON s.id=m.shareId
            WHERE s.platform='MAGNET'
        ) AND i.id NOT IN (
            SELECT m3.itemId FROM share_item_map m3 JOIN share s3 ON s3.id=m3.shareId
            WHERE s3.platform<>'MAGNET')
    """)
    for r in rows:
        print(f'  item#{r[0][:8]} {r[1][:28]} gk={r[2]} 边数={r[3]}')

    print('\n=== 3. 混合条目示例（网盘边数/磁力边数 top5）===')
    for r in q("""
        SELECT i.title,
               SUM(s.platform='MAGNET') magnet_edges,
               SUM(s.platform<>'MAGNET') pan_edges
        FROM share_item i JOIN share_item_map m ON m.itemId=i.id JOIN share s ON s.id=m.shareId
        WHERE i.id IN (
            SELECT m2.itemId FROM share_item_map m2 JOIN share s2 ON s2.id=m2.shareId
            WHERE s2.platform='MAGNET')
        GROUP BY i.id, i.title
        HAVING magnet_edges>0 AND pan_edges>0
        ORDER BY magnet_edges DESC LIMIT 5
    """):
        print(f'  {r[0][:24]}: 磁力边 {r[1]} + 网盘边 {r[2]}')

    print('\n=== 4. 磁力条目去季分组后的影片数（workKey=groupKey 剥末段）===')
    rows = q("SELECT DISTINCT m.itemId, i.groupKey FROM share_item_map m JOIN share_item i ON i.id=m.itemId JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET'")
    works = set()
    for _, gk in rows:
        parts = str(gk).split(':')
        works.append if False else works.add(':'.join(parts[:-1]) if len(parts) >= 4 else gk)
    print(f'  387 个条目 → 去季分组后 {len(works)} 个影片键')

    cur.close(); conn.close()
    print('\n（只读核查完成）')

if __name__ == '__main__':
    main()
