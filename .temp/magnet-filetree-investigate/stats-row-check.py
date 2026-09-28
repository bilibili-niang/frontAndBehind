# -*- coding: utf-8 -*-
"""
对"进分组不成卡"的纯磁力影片（星际穿越/百花杀）与其成员资源行做全字段体检，
对照唯一成卡的 Crossroad。模拟 buildPublicScopeWhere 三条件逐项核对。
只读。用法：python stats-row-check.py
"""
import pymysql

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'admin_project', 'admin_project', 'admin_project'

CASES = ['星际穿越', '百花杀', 'Crossroad']

def main():
    conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD,
                           database=DB, charset='utf8mb4', connect_timeout=20)
    cur = conn.cursor()
    def q(sql, args=None):
        cur.execute(sql, args or ()); return cur.fetchall()

    for name in CASES:
        print(f'\n===== {name} =====')
        items = q("SELECT id, groupKey, status FROM share_item WHERE title=%s", (name,))
        for iid, gk, ist in items:
            print(f'  条目#{iid[:8]} gk={gk} status={ist}')
            rows = q("""
                SELECT s.id, s.sourceType, s.status, s.linkStatus, s.platform,
                       (JSON_EXTRACT(s.fileTree,'$.tree') IS NOT NULL) AS has_tree,
                       s.deletedAt, m.status AS edge_status
                FROM share_item_map m JOIN share s ON s.id=m.shareId
                WHERE m.itemId=%s
            """, (iid,))
            print(f'    成员资源 {len(rows)} 行:')
            for r in rows[:6]:
                print(f'      share#{r[0][:8]} sourceType={r[1]} status={r[2]} linkStatus={r[3]} platform={r[4]} hasTree={r[5]} deletedAt={r[6]} | 边status={r[7]}')
            if len(rows) > 6:
                print(f'      ...（共 {len(rows)} 行）')
            # 模拟 buildPublicScopeWhere 三条件命中数
            hit = q("""
                SELECT COUNT(*) FROM share s WHERE s.id IN (
                    SELECT shareId FROM share_item_map WHERE itemId=%s
                ) AND s.sourceType IN ('crawl','import')
                  AND s.status=1
                  AND (JSON_EXTRACT(s.fileTree,'$.tree') IS NOT NULL OR s.platform='MAGNET')
                  AND s.deletedAt IS NULL
            """, (iid,))
            print(f'    模拟公开口径命中资源行: {hit[0][0]}')

    # 全库对照：MAGNET 行四条件的存活数
    print('\n===== 全库 MAGNET 公开口径存活数 =====')
    print('  sourceType 分布:', q("SELECT sourceType, COUNT(*) FROM share WHERE platform='MAGNET' GROUP BY sourceType"))
    print('  status=1+import+deletedAt IS NULL:', q("SELECT COUNT(*) FROM share WHERE platform='MAGNET' AND sourceType='import' AND status=1 AND deletedAt IS NULL")[0][0])
    print('  全口径（含 Op.or）:', q("SELECT COUNT(*) FROM share WHERE platform='MAGNET' AND sourceType IN ('crawl','import') AND status=1 AND (JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL OR platform='MAGNET') AND deletedAt IS NULL")[0][0])

    cur.close(); conn.close()
    print('\n（只读体检完成）')

if __name__ == '__main__':
    main()
