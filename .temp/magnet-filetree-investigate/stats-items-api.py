# -*- coding: utf-8 -*-
"""
统计生产 /api/share/items 聚合首页的真实返回：platform 分布、MAGNET 卡数量与排序位置。
只读 GET，不写任何数据。用法：python stats-items-api.py
"""
import json, urllib.request

BASE = 'https://api.fight4beauty.com/api/share/items'

def fetch(current, size=100, sort='hot'):
    url = f'{BASE}?current={current}&size={size}&sort={sort}'
    req = urllib.request.Request(url, headers={
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36'
    })
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))

def scan(sort):
    print(f'\n===== sort={sort} =====')
    page, plat_dist, magnet_cards, total = 1, {}, [], None
    while True:
        d = fetch(page, 100, sort)['data']
        total = d['total']
        for rec in d['records']:
            p = rec.get('platform')
            plat_dist[p] = plat_dist.get(p, 0) + 1
            if p == 'MAGNET':
                magnet_cards.append((len(magnet_cards) + (page-1)*100 + 1, rec['title'], rec['versionCount'], rec.get('rating')))
        if page * 100 >= total:
            break
        page += 1
    print(f'  影片卡总数: {total}')
    print(f'  卡面 platform 分布: {plat_dist}')
    print(f'  platform=MAGNET 卡数: {plat_dist.get("MAGNET", 0)}')
    if magnet_cards:
        print('  MAGNET 卡样例（排位/标题/版本数/评分）:')
        for rank, title, vc, rating in magnet_cards[:8]:
            print(f'    第{rank}位 {title[:24]} versions={vc} rating={rating}')
    return total

scan('hot')
scan('rating')
scan('createdAt')
print('\n（只读扫描完成）')
