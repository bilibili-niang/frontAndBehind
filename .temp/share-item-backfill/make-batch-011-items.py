# -*- coding: utf-8 -*-
"""
batch-011 识别产物生成：目录前缀从树文本程序化取真实路径。
- 3745429c「我要复仇」标题党：实为 7 部短剧合集，逐剧出 item（batch-002 先例：短剧刮削多 notFound 属预期）
- 1d66d328 / 222d822b「铁血战士」：apk 引流空壳，不出 item
- 995ce760「从零开始异世界生活」标题党：实为《异国日记》漫画 11 卷 mobi
- 98c3ce92「猩球崛起」：正片新世界（XSJ.4=第四部）+ 彩蛋老三部曲，逐部出 item
"""
import json

SRC = 'batches/batch-011.json'
OUT = 'identified/batch-011.items.json'

SPEC = {
    '3745429c': [
        {'title': '辞欢别旧年', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/01.辞欢别旧年（58集）贾羽馨&王坤翰']},
        {'title': '开局失忆我被死对头揣崽碰瓷', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/02.开局失忆我被死对头揣崽碰瓷（71集）李艺璇&傅邦奇']},
        {'title': '金牌十二道道道负真情', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/03.金牌十二道道道负真情（70集）宋楠&孙虎城']},
        {'title': '昆仑玉缘我麻袋装不下了', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/04.昆仑玉缘我麻袋装不下了（98集）邓希&赵书苑']},
        {'title': '炮灰逆袭七零辣媳不好惹', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/05.炮灰逆袭七零辣媳不好惹（78集）万林洲&张铭文']},
        {'title': '村妻扶我凌云志', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/06.村妻扶我凌云志（80集）王宇峰&袁宁']},
        {'title': '悠悠青草心', 'kind': 'tv', 'seasonNumber': 1,
         'paths_from': ['10月28日更新/07.悠悠青草心（68集）韩冬&刘欣怡']},
    ],
    '995ce760': [
        {'title': '异国日记', 'kind': 'comic', 'seasonNumber': 0,
         'paths_from': ['异国日记漫画/']},
    ],
    '98c3ce92': [
        {'title': '猩球崛起：新世界', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['猩@球崛Q：X世界.2024（中字）4K+1080P/XSJ.4.2024.1080P（中英）.mp4']},
        {'title': '猩球崛起', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['猩@球崛Q：X世界.2024（中字）4K+1080P/彩蛋：猩@球崛起.1080P（3部）国语中字/猩@球崛起1.猿人争霸战 .2011.1080p（国语）.mp4']},
        {'title': '猩球崛起2：黎明之战', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['猩@球崛Q：X世界.2024（中字）4K+1080P/彩蛋：猩@球崛起.1080P（3部）国语中字/猩@球崛起2：黎明之战.2014.1080p（国语）.mp4']},
        {'title': '猩球崛起3：终极之战', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['猩@球崛Q：X世界.2024（中字）4K+1080P/彩蛋：猩@球崛起.1080P（3部）国语中字/猩@球崛起3终极之战.2017.1080p（国语）.mp4']},
    ],
    # 1d66d328 / 222d822b apk 空壳：无 SPEC 条目 = 不出 item
}


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    res_by_id = {r['id'][:8]: r for r in data['resources']}

    def lines_of(sid):
        out = []
        for line in res_by_id[sid]['treeText'].split('\n'):
            stripped = line.lstrip()
            if stripped and not stripped.startswith('...'):
                out.append(stripped.rstrip('/'))
        return out

    items = []
    for sid, specs in SPEC.items():
        all_lines = lines_of(sid)
        for spec in specs:
            paths = []
            for prefix in spec['paths_from']:
                hit = [l for l in all_lines if l == prefix or l.startswith(prefix)]
                if not hit:
                    print(f'警告: {sid[:8]} 前缀无命中: {prefix}')
                paths.extend(hit)
            if not paths:
                print(f'警告: {sid[:8]} {spec["title"]} 零路径，跳过')
                continue
            item = {
                'shareId': res_by_id[sid]['id'],
                'title': spec['title'],
                'kind': spec['kind'],
                'seasonNumber': spec['seasonNumber'],
                'confidence': 0.85,
                'paths': sorted(set(paths)),
            }
            items.append(item)

    payload = {'batchId': data['batchId'], 'identifiedBy': 'zcode-agent', 'identifiedAt': '2026-09-25', 'items': items}
    json.dump(payload, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'items={len(items)}（覆盖 {len(SPEC)} 资源；apk 空壳 2 条不出 item）')


if __name__ == '__main__':
    main()
