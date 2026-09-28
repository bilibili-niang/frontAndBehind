# -*- coding: utf-8 -*-
"""
P4 收尾观测：洗刷上架后的全量大屏（库端 + C 端接口双视角）。
只读。用法：python observe-final.py
"""
import pymysql, json, urllib.request

def q(cur, sql):
    cur.execute(sql); return cur.fetchall()

def api(path):
    req = urllib.request.Request(f'https://api.fight4beauty.com{path}', headers={
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read().decode('utf-8'))

conn = pymysql.connect(host='122.51.117.18', port=23303, user='admin_project', password='admin_project',
                       database='admin_project', charset='utf8mb4', connect_timeout=20)
cur = conn.cursor()

print('=== 库端：share 状态大盘 ===')
print('  status 分布:', q(cur, "SELECT status, COUNT(*) FROM share WHERE deletedAt IS NULL GROUP BY status ORDER BY 1"))
print('  上架 by platform:', q(cur, "SELECT platform, COUNT(*) FROM share WHERE status=0 AND deletedAt IS NULL GROUP BY platform ORDER BY 2 DESC"))
print('  aiReviewStatus 分布:', q(cur, "SELECT aiReviewStatus, COUNT(*) FROM share WHERE aiReviewStatus IS NOT NULL GROUP BY aiReviewStatus"))
print('  share_item 总数:', q(cur, "SELECT COUNT(*) FROM share_item")[0][0])
print('  share_item_map 边数:', q(cur, "SELECT COUNT(*) FROM share_item_map")[0][0])
cur.close(); conn.close()

print('\n=== C 端接口：聚合首页 ===')
d = api('/api/share/items?current=1&size=1')['data']
print('  影片卡总数:', d['total'])
d2 = api('/api/share/items?platform=MAGNET&current=1&size=1')['data']
print('  MAGNET 卡数:', d2['total'])
print('\n（观测完成，只读）')
