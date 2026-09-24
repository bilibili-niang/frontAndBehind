# -*- coding: utf-8 -*-
"""
batch-010 识别产物生成：按「目录前缀」从批次树文本里程序化收集真实路径，
避免手打路径被 apply 回验剔除（台账教训①）。
输出：identified/batch-010.items.json
"""
import json

SRC = 'batches/batch-010.json'
OUT = 'identified/batch-010.items.json'

# shareId 前缀 → 识别条目（paths_from = 真实路径前缀集合；match 仅填确定的外部 ID，其余交给 apply 刮削）
SPEC = {
    '3fbd2b86': [  # 最后生还者 1+2 游戏包
        {'title': 'The Last of Us Part I', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后的生还者/最后生还者1/v1.1.5.0']},
        {'title': 'The Last of Us Part II', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后的生还者/最后生还者2/v1.5.10708.0624']},
    ],
    '42fa4edc': [  # 最后生还者2 重置版
        {'title': 'The Last of Us Part II', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后生还者2重置版/v1.6.10721.0105']},
    ],
    '53ab2269': [  # 最后生还者1
        {'title': 'The Last of Us Part I', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后生还者/The Last of Us v1.1.5.0']},
    ],
    '6d04de0b': [  # 最后生还者1 重制版豪华包
        {'title': 'The Last of Us Part I', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后的生还者：重制版 v1.1.5.0 豪华中文版 全DLC 打包XG器 存档/The Last of Us Part I v1.1.5.0']},
    ],
    'd5722d7a': [  # TLOU2 Remastered
        {'title': 'The Last of Us Part II Remastered', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['The Last of Us Part II/The Last of Us Part II Remastered']},
    ],
    'f187dc74': [  # 最后生还者系列 1+2
        {'title': 'The Last of Us Part I', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后生还者系列/最后生还者：第一部/v1.1.4']},
        {'title': 'The Last of Us Part II', 'kind': 'game', 'seasonNumber': 0, 'paths_from': ['最后生还者系列/最后生还者2：重制版/v1.6.10721.0105']},
    ],
    '52b45ef4': [  # TLOU 剧集 S1+S2（4K REMUX 全集）
        {'title': '最后生还者', 'kind': 'tv', 'seasonNumber': 1, 'match': {'source': 'tmdb', 'externalId': '100088'}, 'paths_from': ['最后的生还者（2025）/Season 1']},
        {'title': '最后生还者', 'kind': 'tv', 'seasonNumber': 2, 'match': {'source': 'tmdb', 'externalId': '100088'}, 'paths_from': ['最后的生还者（2025）/Season 2']},
    ],
    '6e8baa72': [  # TLOU 剧集 S1（1080P）——注意排除推广 png
        {'title': '最后生还者', 'kind': 'tv', 'seasonNumber': 1, 'match': {'source': 'tmdb', 'externalId': '100088'},
         'paths_from': ['最后生还者/The.Last.of.Us.S01', '最后生还者/S01E09.mp4']},
    ],
    '833c65e9': [  # TLOU 剧集 S1+S2（编号 1099 合集）
        {'title': '最后生还者', 'kind': 'tv', 'seasonNumber': 1, 'match': {'source': 'tmdb', 'externalId': '100088'}, 'paths_from': ['高清完整版-编号-1099/01 第一季（2023）全9集']},
        {'title': '最后生还者', 'kind': 'tv', 'seasonNumber': 2, 'match': {'source': 'tmdb', 'externalId': '100088'}, 'paths_from': ['高清完整版-编号-1099/02 第二季（2025）全7集']},
    ],
    '7f3e2a19': [  # 绝命毒师 S1-S5（REMUX）
        {'title': '绝命毒师', 'kind': 'tv', 'seasonNumber': n, 'match': {'source': 'tmdb', 'externalId': '1396'},
         'paths_from': [f'绝命毒师 (2008)/第 {n} 季']}
        for n in range(1, 6)
    ],
    'af93e63e': [  # 绝命毒师 S4（单季包）
        {'title': '绝命毒师', 'kind': 'tv', 'seasonNumber': 4, 'match': {'source': 'tmdb', 'externalId': '1396'}, 'paths_from': ['绝命毒师第四季/']},
    ],
    '8b119a16': [  # 纸钞屋：西班牙版 S1-S5 + 韩版 S1-S2（双版本混装）
        {'title': '纸钞屋', 'kind': 'tv', 'seasonNumber': n, 'match': {'source': 'tmdb', 'externalId': '71446'},
         'paths_from': [f'纸钞屋/纸丨钞W（西班牙版）/{n:02d}']}
        for n in range(1, 6)
    ] + [
        {'title': '纸钞屋（韩版）', 'kind': 'tv', 'seasonNumber': 1, 'paths_from': ['纸钞屋/纸钞屋韩版./S01E01']},
        {'title': '纸钞屋（韩版）', 'kind': 'tv', 'seasonNumber': 2, 'paths_from': ['纸钞屋/纸钞屋韩版./韩版.E07']},
    ],
    '5765ef7b': [  # 绝命毒师 1-5季 4K + 续命之徒 + 绝不折中纪录片
        {'title': '绝命毒师', 'kind': 'tv', 'seasonNumber': n, 'match': {'source': 'tmdb', 'externalId': '1396'},
         'paths_from': [f'J 绝命毒师1-5季 附续命之徒+特辑绝不折中 内封简英字幕 杜比音效 4K(1)/{n:02d} 第']}
        for n in range(1, 6)
    ] + [
        {'title': '续命之徒', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['J 绝命毒师1-5季 附续命之徒+特辑绝不折中 内封简英字幕 杜比音效 4K(1)/续命之徒（2019）']},
        {'title': '绝不折中：绝命毒师最终季幕后', 'kind': 'movie', 'seasonNumber': 0,
         'paths_from': ['J 绝命毒师1-5季 附续命之徒+特辑绝不折中 内封简英字幕 杜比音效 4K(1)/绝不折中（2013）']},
    ],
    '3ce466d0': [  # 纸钞屋西班牙 S1-S5
        {'title': '纸钞屋', 'kind': 'tv', 'seasonNumber': n, 'match': {'source': 'tmdb', 'externalId': '71446'},
         'paths_from': [f'纸钞屋 1~5季/S{n:02d}']}
        for n in range(1, 6)
    ],
    '44f6a1ff': [  # 纸钞屋西班牙 S1-S5（另一资源）
        {'title': '纸钞屋', 'kind': 'tv', 'seasonNumber': n, 'match': {'source': 'tmdb', 'externalId': '71446'},
         'paths_from': [f'[纸钞屋 1~5季][全集][西班牙剧]/纸丨钞W S{n:02d}']}
        for n in range(1, 6)
    ],
    'cdfae1ac': [  # 纸钞屋韩版 S1-S2（Z.纸C屋(韩)）
        {'title': '纸钞屋（韩版）', 'kind': 'tv', 'seasonNumber': 1, 'paths_from': ['Z.纸C屋(韩)/第一季']},
        {'title': '纸钞屋（韩版）', 'kind': 'tv', 'seasonNumber': 2, 'paths_from': ['Z.纸C屋(韩)/第二季']},
    ],
    '0d29d2cd': [  # 黑暗骑士（文件名带 tmdbid=155）
        {'title': '蝙蝠侠：黑暗骑士', 'kind': 'movie', 'seasonNumber': 0, 'match': {'source': 'tmdb', 'externalId': '155'},
         'paths_from': ['蝙蝠侠：黑暗骑士.The Dark Knight (2008).4K.120帧']},
    ],
    '8a5ff113': [  # 无间道三部曲（120帧）
        {'title': '无间道', 'kind': 'movie', 'seasonNumber': 0, 'match': {'source': 'tmdb', 'externalId': '10775'},
         'paths_from': ['W 无间道系列120帧/无间道.Infernal Affairs (2002)']},
        {'title': '无间道2', 'kind': 'movie', 'seasonNumber': 0, 'paths_from': ['W 无间道系列120帧/无间道2.2003']},
        {'title': '无间道3：终极无间', 'kind': 'movie', 'seasonNumber': 0, 'match': {'source': 'tmdb', 'externalId': '14310'},
         'paths_from': ['W 无间道系列120帧/无间道3：终极无间']},
    ],
    '4ea1296e': [  # 喜剧之王单口季 第2季（综艺）
        {'title': '喜剧之王单口季', 'kind': 'tv', 'seasonNumber': 2, 'paths_from': ['喜剧之王单口季 第二季/']},
    ],
    '05177cb0': [  # 凡人修仙传（电子书）
        {'title': '凡人修仙传', 'kind': 'book', 'seasonNumber': 0, 'paths_from': ['凡人修仙传（精制多看版）.mobi']},
    ],
    'dff2e884': [  # 那个不为人知的故事（影版 2024）
        {'title': '那个不为人知的故事', 'kind': 'movie', 'seasonNumber': 0, 'paths_from': ['0.那个不为人知的故事（影版）2024（4K+1080P）/1080P.mkv']},
    ],
    'bbc92484': [  # 无职转生 S1+S2（日漫）
        {'title': '无职转生', 'kind': 'tv', 'seasonNumber': 1, 'paths_from': ['【日漫】无职转生.全2季.日语简中.动漫国&北宇治字幕组.1080P/无职转生S01']},
        {'title': '无职转生', 'kind': 'tv', 'seasonNumber': 2, 'paths_from': ['【日漫】无职转生.全2季.日语简中.动漫国&北宇治字幕组.1080P/无职转生S02']},
    ],
}


def main():
    data = json.load(open(SRC, encoding='utf-8'))
    res_by_id = {r['id'][:8]: r for r in data['resources']}

    def lines_of(share_id):
        out = []
        for line in res_by_id[share_id]['treeText'].split('\n'):
            stripped = line.lstrip()
            if stripped and not stripped.startswith('...'):
                out.append(stripped.rstrip('/'))
        return out

    items = []
    skipped_shell = []
    for sid, specs in SPEC.items():
        if sid not in res_by_id:
            raise SystemExit(f'spec shareId 不在批次里: {sid}')
        all_lines = lines_of(sid)
        for spec in specs:
            paths = []
            for prefix in spec['paths_from']:
                hit = [l for l in all_lines if l == prefix or l.startswith(prefix)]
                if not hit:
                    print(f'警告: {sid[:8]} 前缀无命中: {prefix}')
                paths.extend(hit)
            if not paths:
                skipped_shell.append(sid)
                continue
            item = {
                'shareId': res_by_id[sid]['id'],
                'title': spec['title'],
                'kind': spec['kind'],
                'seasonNumber': spec['seasonNumber'],
                'confidence': 0.9 if spec.get('match') else 0.8,
                'paths': sorted(set(paths)),
            }
            if spec.get('match'):
                item['match'] = spec['match']
            items.append(item)

    payload = {'batchId': data['batchId'], 'identifiedBy': 'zcode-agent', 'identifiedAt': '2026-09-24', 'items': items}
    json.dump(payload, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'items={len(items)}（来自 {len(SPEC)} 资源）；空壳跳过: {[s[:8] for s in skipped_shell] or "无"}')


if __name__ == '__main__':
    main()
