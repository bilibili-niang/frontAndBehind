# -*- coding: utf-8 -*-
"""
定位 386 个磁力条目在 /api/share/items 链路消失的环节：
条目链 = share_item.status=0 → share_item_map.status=0 → findWorkShareRows 公开口径。
只读。用法：python stats-item-status.py
"""
import pymysql, json

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'admin_project', 'admin_project', 'admin_project'

def main():
    conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD,
                           database=DB, charset='utf8mb4', connect_timeout=20)
    cur = conn.cursor()
    def q(sql):
        cur.execute(sql); return cur.fetchall()

    print('=== 1. 挂磁力边的 share_item.status 分布（listItems 第一环 where status=0）===')
    for r in q("SELECT i.status, COUNT(DISTINCT i.id) FROM share_item i JOIN share_item_map m ON m.itemId=i.id JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET' GROUP BY i.status"):
        print(f'  条目status={r[0]}: {r[1]} 个条目')

    print('\n=== 2. 挂磁力边的 share_item_map.status 分布（第二环）===')
    for r in q("SELECT m.status, COUNT(*) FROM share_item_map m JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET' GROUP BY m.status"):
        print(f'  边status={r[0]}: {r[1]} 条边')

    print('\n=== 3. 对照：挂网盘边的条目/边 status 分布 ===')
    for r in q("SELECT i.status, COUNT(DISTINCT i.id) FROM share_item i JOIN share_item_map m ON m.itemId=i.id JOIN share s ON s.id=m.shareId WHERE s.platform<>'MAGNET' GROUP BY i.status"):
        print(f'  条目status={r[0]}: {r[1]} 个条目')
    for r in q("SELECT m.status, COUNT(*) FROM share_item_map m JOIN share s ON s.id=m.shareId WHERE s.platform<>'MAGNET' GROUP BY m.status"):
        print(f'  边status={r[0]}: {r[1]} 条边')

    print('\n=== 4. 磁力条目的 groupKey 形态（e: 键 vs t: 键）===')
    for r in q("SELECT SUBSTRING_INDEX(i.groupKey,':',2) gk, COUNT(DISTINCT i.id) FROM share_item i JOIN share_item_map m ON m.itemId=i.id JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET' GROUP BY gk ORDER BY 2 DESC LIMIT 6"):
        print(f'  groupKey前缀 {r[0]}: {r[1]} 个条目')

    print('\n=== 5. 磁力条目 externalId/externalSource 覆盖（e: 键应为 tmdb id）===')
    for r in q("SELECT i.externalSource, i.externalId IS NULL OR i.externalId='' AS noId, COUNT(DISTINCT i.id) FROM share_item i JOIN share_item_map m ON m.itemId=i.id JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET' GROUP BY i.externalSource, noId ORDER BY 3 DESC LIMIT 8"):
        print(f'  source={r[0]} 无外部ID={r[1]}: {r[2]} 个条目')

    print('\n=== 6. 那张唯一 MAGNET 卡 Crossroad 的条目形态 ===')
    rows = q("SELECT i.id, i.title, i.groupKey, i.status, i.externalSource, i.externalId FROM share_item i WHERE i.title LIKE '%Crossroad%' AND i.kind='tv' LIMIT 10")
    for r in rows:
        edges = q(f"SELECT m.shareId, m.status, s.platform FROM share_item_map m JOIN share s ON s.id=m.shareId WHERE m.itemId='{r[0]}'")
        print(f'  item#{r[0][:8]} status={r[3]} gk={r[2][:30]} src={r[4]}/{r[5]} 边={[(e[2], e[1]) for e in edges]}')

    print('\n=== 7. workKey 去季分组后纯磁力影片估算 ===')
    print('  挂磁力边的不同条目数:', q("SELECT COUNT(DISTINCT m.itemId) FROM share_item_map m JOIN share s ON s.id=m.shareId WHERE s.platform='MAGNET'")[0][0])
    print('  其中 status=0 的条目数:', q("SELECT COUNT(DISTINCT m.itemId) FROM share_item_map m JOIN share s ON s.id=m.shareId JOIN share_item i ON i.id=m.itemId WHERE s.platform='MAGNET' AND i.status=0")[0][0])
    print('  其中边status=0 且条目status=0:', q("SELECT COUNT(DISTINCT m.itemId) FROM share_item_map m JOIN share s ON s.id=m.shareId JOIN share_item i ON i.id=m.itemId WHERE s.platform='MAGNET' AND i.status=0 AND m.status=0")[0][0])

    cur.close(); conn.close()
    print('\n（只读核查完成）')

if __name__ == '__main__':
    main()
