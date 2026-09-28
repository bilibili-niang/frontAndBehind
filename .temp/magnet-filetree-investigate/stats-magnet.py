# -*- coding: utf-8 -*-
"""
磁力链接资源现状只读统计（0928 用户问：磁力链接如何获取文件树 + 首页只展示一个磁力链接）

直连生产 MySQL（23303 端口映射，同 .temp/share-item-backfill/local-tree-identify.mts 先例）。
全程只读 SELECT，不写任何数据。

用法：python stats-magnet.py
"""
import pymysql

HOST, PORT, USER, PWD, DB = '122.51.117.18', 23303, 'admin_project', 'admin_project', 'admin_project'

def main():
    conn = pymysql.connect(host=HOST, port=PORT, user=USER, password=PWD,
                           database=DB, charset='utf8mb4', connect_timeout=20)
    cur = conn.cursor()

    def q(sql, args=None):
        cur.execute(sql, args or ())
        return cur.fetchall()

    print('=== 1. share.platform 大盘分布 ===')
    for r in q("SELECT platform, COUNT(*) FROM share GROUP BY platform ORDER BY 2 DESC"):
        print(f"  {r[0]}: {r[1]}")

    print('\n=== 2. MAGNET linkStatus 分布 ===')
    for r in q("SELECT linkStatus, COUNT(*) FROM share WHERE platform='MAGNET' GROUP BY linkStatus"):
        print(f"  linkStatus={r[0]}: {r[1]}")

    print('\n=== 3. MAGNET status（上架态）分布 ===')
    for r in q("SELECT status, COUNT(*) FROM share WHERE platform='MAGNET' GROUP BY status"):
        print(f"  status={r[0]}: {r[1]}")

    print('\n=== 4. MAGNET fileTree 现状 ===')
    print('  fileTree 非空:', q("SELECT COUNT(*) FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL")[0][0])
    print('  fileTree.$.tree 非空:', q("SELECT COUNT(*) FROM share WHERE platform='MAGNET' AND fileTree IS NOT NULL AND JSON_EXTRACT(fileTree,'$.tree') IS NOT NULL")[0][0])
    print('  对照-网盘(有树/总数):', q("SELECT SUM(fileTree IS NOT NULL), COUNT(*) FROM share WHERE platform<>'MAGNET'")[0])

    print('\n=== 5. MAGNET 协议与 url 参数覆盖率（评估不联网可得信息量）===')
    rows = q("SELECT id, url, status FROM share WHERE platform='MAGNET'")
    n = len(rows)
    magnet_proto = sum(1 for _, u, _ in rows if str(u or '').lower().startswith('magnet:?'))
    ed2k_proto = sum(1 for _, u, _ in rows if str(u or '').lower().startswith('ed2k://'))
    other = n - magnet_proto - ed2k_proto
    has_dn = sum(1 for _, u, _ in rows if 'dn=' in str(u or '').lower())
    has_xl = sum(1 for _, u, _ in rows if 'xl=' in str(u or '').lower())
    has_tr = sum(1 for _, u, _ in rows if 'tr=' in str(u or '').lower())
    has_btih = sum(1 for _, u, _ in rows if 'urn:btih:' in str(u or '').lower())
    ed2k_named = sum(1 for _, u, _ in rows if '|' in str(u or ''))
    online = sum(1 for _, _, s in rows if s == 1)
    print(f'  总数 {n} | magnet:? {magnet_proto} / ed2k:// {ed2k_proto} / 其他 {other} | status=1 上架 {online}')
    print(f'  dn= 发布名 {has_dn} | xl= 字节数 {has_xl} | tr= tracker {has_tr} | btih 哈希 {has_btih} | ed2k 管道名 {ed2k_named}')

    print('\n=== 6. MAGNET 条目边（share_item_map → 首页可见性关键）===')
    print('  有边的磁力资源:', q("SELECT COUNT(DISTINCT m.shareId) FROM share_item_map m JOIN share s ON m.shareId=s.id WHERE s.platform='MAGNET'")[0][0])
    print('  挂磁力边的条目数:', q("SELECT COUNT(DISTINCT m.itemId) FROM share_item_map m JOIN share s ON m.shareId=s.id WHERE s.platform='MAGNET'")[0][0])
    print('  share_item 总数:', q("SELECT COUNT(*) FROM share_item")[0][0])

    print('\n=== 7. 首页可见性近似口径（status=1 且有条目边）===')
    print('  上架且有条目边的磁力资源:', q("SELECT COUNT(DISTINCT m.shareId) FROM share_item_map m JOIN share s ON m.shareId=s.id WHERE s.platform='MAGNET' AND s.status=1")[0][0])

    print('\n=== 8. url 形态抽样（前 5 条，截断 90 字符）===')
    for r in q("SELECT id, status, LEFT(url, 90) FROM share WHERE platform='MAGNET' ORDER BY id LIMIT 5"):
        print(f"  #{r[0]} [status={r[1]}] {r[2]}...")

    cur.close()
    conn.close()
    print('\n（只读统计完成，未写入任何数据）')

if __name__ == '__main__':
    main()
