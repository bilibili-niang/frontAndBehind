# -*- coding: utf-8 -*-
"""按 AGENT_PROTOCOL 生成 batch-108..111 的 review 产物。
works/legal 中的路径以子串在 treeText 原样行中解析，保证与原文一字不差。"""
import json, io, os

BASE = r"R:\frontAndBehind\.temp\ai-identify-10000"

def load(batch):
    with io.open(os.path.join(BASE, "batches", batch + ".json"), encoding="utf-8") as f:
        return json.load(f)

def make_resolver(tree_text):
    lines = [l.strip() for l in (tree_text or "").split("\n") if l.strip()]
    def resolve(sub):
        for l in lines:
            if sub in l:
                return l
        raise SystemExit("PATH NOT FOUND: %r" % sub)
    return resolve

NA = dict(match="not_applicable", matchConfidence=0, matchEvidence=[])

def R(rid, kind, legal_conf, works, match=None, evidence=None, suspect=None, legal=None, legal_ev=None):
    """works: list of (title, kind, season, conf, [pathSubstr])"""
    return {
        "id": rid,
        "kind": kind,
        "match": (match or NA)["match"] if isinstance(match, dict) else (match or "not_applicable"),
        "matchConfidence": (match.get("matchConfidence", 0) if isinstance(match, dict) else 0),
        "matchEvidence": [evidence] if evidence else [],
        "suggestedTitle": None,
        "legal": legal or "legal",
        "legalConfidence": legal_conf,
        "legalCategory": None,
        "legalEvidence": legal_ev or [],
        "works": [{"title": t, "kind": k, "seasonNumber": s, "confidence": c, "paths": p} for (t, k, s, c, p) in works],
        "suspectTree": suspect,
    }

def M(conf):
    return {"match": "match", "matchConfidence": conf}

SPECS = {}

# ============================ batch-108 ============================
SPECS["batch-108"] = [
 R("f6738143310c43699496b8dda0bcb965", "tv", 0.9, [
   ("超感猎杀 第一季", "tv", 1, 0.9, ["超感猎杀.第一季.2015.EP01.HD1080P.X264.AAC.English.CHS-ENG.Mp4er.mp4"]),
   ("超感猎杀 第二季", "tv", 2, 0.9, ["超感猎杀.第二季.2017.EP01.HD1080P.X264.AAC.English.CHS-ENG.Mp4er.mp4"]),
   ("超感猎杀 圣诞特别篇2016.mkv", "tv", 0, 0.9, ["超感猎杀 圣诞特别篇2016.mkv"]),
   ("超感猎杀 完结篇2018.mkv", "tv", 0, 0.9, ["超感猎杀 完结篇2018.mkv"]),
 ]),
 R("f76a7e6896aa45f19877dcef1bcef57d", "tv", 0.9, [
   ("如果奔跑是我的人生", "tv", 1, 0.9, ["剧情\t/01.mp4"]),
 ]),
 R("f790afa86f064983b0da1570e72c56a9", "tv", 0.9, [
   ("我在他乡挺好的", "tv", 1, 0.9, ["[我在他乡挺好的]/01.mp4"]),
   ("番外特别篇.上.mp4", "tv", 0, 0.9, ["番外特别篇.上.mp4"]),
   ("番外特别篇.下.mp4", "tv", 0, 0.9, ["番外特别篇.下.mp4"]),
 ]),
 R("f97a636513a2496ea3b1cf27fbb5ab0b", "tv", 0.9, [
   ("东京女子图鉴", "tv", 1, 0.9, ["东京女子图鉴/01.mp4"]),
 ]),
 R("fcb5bfde75dd475f8aea4efcf3799511", "tv", 0.9, [
   ("要久久爱", "tv", 1, 0.9, ["Y-要久久爱/01.mp4"]),
 ]),
 R("fecbfe1f72d240b7b2a37a23dd6373a9", "tv", 0.9, [
   ("Move to Heaven：我是遗物整理师", "tv", 1, 0.9, ["Move to Heaven：我是遗物整理师 2021/01.mp4"]),
 ]),
 R("00ef9984d27a4e279ded4a04673256c3", "tv", 0.9, [
   ("东京大饭店", "tv", 1, 0.95, ["东京大饭店 - S01E01 - 第1集.mkv"]),
 ], match=M(0.95), evidence="【日剧】东京大饭店 (2019)/东京大饭店 - S01E01 - 第1集.mkv"),
 R("021fdb47351c40b288e3b71ca783b62f", "tv", 0.9, [
   ("执笔", "tv", 1, 0.9, ["执笔/01 4K.mp4"]),
 ]),
 R("027da53718534d96a61fdf0b71d3c791", "tv", 0.9, [
   ("疑犯追踪 第一季", "tv", 1, 0.9, ["疑犯追踪1-5季/1/疑犯追踪.S01E01"]),
   ("疑犯追踪 第二季", "tv", 2, 0.9, ["疑犯追踪1-5季/2/疑犯追踪.S02E01"]),
   ("疑犯追踪 第三季", "tv", 3, 0.9, ["疑犯追踪1-5季/3/疑犯追踪.S03E01"]),
   ("疑犯追踪 第四季", "tv", 4, 0.9, ["疑犯追踪1-5季/4/疑犯追踪.S04E01"]),
   ("疑犯追踪 第五季", "tv", 5, 0.9, ["疑犯追踪1-5季/5/疑犯追踪.S05E01"]),
 ], match=M(0.85), evidence="疑犯追踪1-5季/1/疑犯追踪.S01E01.HD1080P.中英双字.霸王龙压制组T-Rex.mp4"),
 R("03d8334ff6fd4f63a19ffa25a056e733", "tv", 0.9, [
   ("我的反派男友", "tv", 1, 0.9, ["《我的反派男友》(2022)陈哲远 沈月【全24集】/01.mp4"]),
 ]),
 R("04e598b3164c4421ae851c663d2c35d6", "tv", 0.9, [
   ("浮图缘", "tv", 1, 0.9, ["F-浮图缘/01.mp4"]),
 ]),
 R("060d57cafdeb49eba6f554e25281aa11", "tv", 0.9, [
   ("宸汐缘", "tv", 1, 0.9, ["宸汐缘 2019/01.mp4"]),
 ]),
 R("067ddf3a1adb4829a957f6f343d15b1c", "tv", 0.9, [
   ("花戎", "tv", 1, 0.9, ["H-花戎（2023）全36集/4K/花戎_01_4K.mp4"]),
 ]),
 R("06ce966f937841e5ad0261a567ee5b39", "tv", 0.9, [
   ("雪中悍刀行", "tv", 1, 0.9, ["雪中悍刀行/雪刀/01.mp4"]),
 ]),
 R("06d1a6c0094c43628213dc8446a3017f", "tv", 0.9, [
   ("东宫", "tv", 1, 0.9, ["[东宫][2019]/01.mp4"]),
 ]),
 R("08f654e5efc44190a8d8cff654fd9d6c", "tv", 0.9, [
   ("我才不要和你做朋友呢", "tv", 1, 0.9, ["[我才不要和你做朋友呢][2020][全集][国剧]/01.mp4"]),
   ("番外01.ts", "tv", 0, 0.85, ["番外01.ts"]),
   ("番外02.ts", "tv", 0, 0.85, ["番外02.ts"]),
 ], match=M(0.95), evidence="[我才不要和你做朋友呢][2020][全集][国剧]/01.mp4"),
 R("0b3cec57e20a4d16be8dbe8a8d4aac47", "tv", 0.9, [
   ("治愈者", "tv", 1, 0.9, ["韩剧 治愈者/01.mp4"]),
 ]),
 R("0c563368fed046a39a5b4ba9f8087aed", "tv", 0.9, [
   ("全职高手", "tv", 1, 0.9, ["[全职高手][2019][全集][国剧]【真人版】/01.mp4"]),
 ]),
 R("0d2c5fa0c7fd47009bb39b36d4d357ff", "tv", 0.9, [
   ("勿言推理 电视剧版", "tv", 1, 0.9, ["电视剧版（2022）/S01E01.mp4"]),
   ("勿言推理 电影版", "movie", 0, 0.9, ["电影版（2023）/勿言推理 电影版.mp4"]),
   ("勿言推理 特别篇", "tv", 0, 0.9, ["特别篇（2023）/勿言推理 特别篇..mp4"]),
 ]),
 R("0e3643ba8e4242858e0cf533943f2638", "tv", 0.9, [
   ("二十五，二十一", "tv", 1, 0.9, ["二十五二十一.E01.HD1080P.韩语中字.霸王龙压制组T-Rex.mp4"]),
 ]),
 R("0efe41f22c964b2a9a41a4e4d808a459", "tv", 0.9, [
   ("看不见影子的少年", "tv", 1, 0.9, ["K-看不见影子的少年  16集全 (2024)/01.mp4"]),
 ]),
 R("0f0c6bfe477548e6b6a79a329962f2c7", "tv", 0.9, [
   ("苦尽柑来遇见你", "tv", 1, 0.95, ["遇见你/01.mp4"]),
 ], match=M(0.95), evidence="25574-【韩剧】苦尽柑来遇见你/中韩字幕/01.mp4"),
 R("0faba252d7244445a20ba33f03bc304f", "tv", 0.9, [
   ("混沌少年时", "tv", 1, 0.95, ["混沌少年时 Adolescence/adolescence.s01e01.1080p.XZYS.mp4"]),
 ], match=M(0.95), evidence="混沌少年时 Adolescence/adolescence.s01e01.1080p.XZYS.mp4"),
 R("1032b89ec7ba451b86714c63b06e135e", "tv", 0.9, [
   ("你是我的城池营垒", "tv", 1, 0.9, ["你是我的城池营垒/01.mp4"]),
 ]),
 R("11bff0730bcb4700a6241c296b61cf7a", "tv", 0.9, [
   ("大力女子姜南顺", "tv", 1, 0.9, ["大力女子姜南顺_S01E01_怪力少女的诞生.mp4"]),
 ]),
]

# ============================ batch-109 ============================
SPECS["batch-109"] = [
 R("13378570604343ada9a069de713fa135", "tv", 0.9, [
   ("模仿犯", "tv", 1, 0.9, ["模仿犯/01.HD1080P国语中字.mp4"]),
 ]),
 R("1368807d1e484176984f53f1352652b0", "tv", 0.9, [
   ("星期三", "tv", 1, 0.95, ["星期三 第一季 全8集/Wednesday.S01E01"]),
 ]),
 R("16ef8b9afc0442b5875f21c6b50e15cf", "tv", 0.9, [
   ("幸福伽菜子的快乐杀手生活", "tv", 1, 0.9, ["幸福伽菜子的快乐杀手生活.EP01_婚姻与健美字幕组.mp4"]),
 ]),
 R("1724c1ad75d64ba98f3be9baafa405e8", "tv", 0.9, [
   ("求婚大作战", "tv", 1, 0.9, ["求婚大作战：第1季/Operation.Love.S01E01"]),
   ("求婚大作战 SP", "tv", 0, 0.85, ["Operation.Love.SP.1080p.WEBRip.CHS-HAN@CHAOSPACE.mp4"]),
 ]),
 R("18b02e22569448acb628e2ef96077e95", "tv", 0.9, [
   ("逆局", "tv", 1, 0.9, ["逆丨局 2021/01.mp4"]),
 ]),
 R("19af420cfbd4433ea121cafbac316056", "tv", 0.9, [
   ("请君", "tv", 1, 0.95, ["请君.4K.国语.内封简繁[全36集][32G]/Thousand.Years.For.You.S01E01"]),
 ]),
 R("1a60e1c40f6b4726b6ad907ff4a0d36c", "tv", 0.9, [
   ("曼达洛人 第一季", "tv", 1, 0.9, ["曼达洛人 1-3/曼达洛人1/01.mp4"]),
   ("曼达洛人 第二季", "tv", 2, 0.9, ["曼达洛人 1-3/曼达洛人2/01.mp4"]),
   ("曼达洛人 第三季", "tv", 3, 0.9, ["曼达洛人 1-3/曼达洛人3/01.mp4"]),
 ], match=M(0.85), evidence="曼达洛人 1-3/曼达洛人1/01.mp4"),
 R("1b9eb43fdf7447f8b306ccf77988c014", "tv", 0.9, [
   ("浪漫的体质", "tv", 1, 0.85, ["「Melo体质」双语重制版/[Melo体质][E01][双语重制1080P][小玩剧].mp4"]),
 ]),
 R("1badac742766490a9a62f51a61921f17", "tv", 0.9, [
   ("摩登情爱 第一季", "tv", 1, 0.9, ["摩登情爱  1-2季全集 中文字幕/S01/S01E01.mp4"]),
   ("摩登情爱 第二季", "tv", 2, 0.9, ["摩登情爱  1-2季全集 中文字幕/S02/S02E01.mp4"]),
 ]),
 R("1d34918229b5423c9e10a9184e759d31", "tv", 0.9, [
   ("消失的孩子", "tv", 1, 0.9, ["消失的孩子/01.mp4"]),
 ]),
 R("1f66dc5e03464353a86a4aab148f7a76", "tv", 0.9, [
   ("你给我的喜欢", "tv", 1, 0.9, ["N-你给我的喜欢/01.mp4"]),
 ]),
 R("214c641b07294a148f09af47adba755c", "tv", 0.9, [
   ("春色寄情人", "tv", 1, 0.85, ["CH S J Q R/01.mp4"]),
 ]),
 R("2217648651e44d0d8915383c93e6e3f1", "tv", 0.9, [
   ("人生删除事务所", "tv", 1, 0.9, ["人生删除事务所.2018/EP01.mp4"]),
 ]),
 R("227849c4240d4925a0aa0c9c57e5fd99", "tv", 0.9, [
   ("江照黎明", "tv", 1, 0.9, ["江照黎明/江照黎明.The.Crack.of.Dawn.2022.E01"]),
 ]),
 R("23b35ef801424594af8c3152d3ae408d", "tv", 0.9, [
   ("美丽的他 第一季", "tv", 1, 0.9, ["美丽的他1-2+电影/第一季/美丽的他.E01"]),
   ("美丽的他 第二季", "tv", 2, 0.9, ["美丽的他2/美丽的他2.E01"]),
   ("2023美丽的他电影版", "movie", 0, 0.85, ["剧场版/中字.mp4"]),
 ]),
 R("24422ac1b50845e3b059a1a6ecf7e710", "tv", 0.9, [
   ("隐秘而伟大", "tv", 1, 0.9, ["隐秘而伟大2020(51集全)/01.mp4"]),
 ]),
 R("24e7c05175a64fc1b8d9c4c5608997ff", "tv", 0.9, [
   ("棋士", "tv", 1, 0.9, ["棋-士/QS 01 4K.mp4"]),
 ]),
 R("257e140960364486bd54eaaf2461cd96", "tv", 0.9, [
   ("重启之极海听雷 第一季", "tv", 1, 0.9, ["Chong.Qi.2020.E01.2160P.WEB-DL.H265.AAC-MteaWEB.mp4"]),
   ("重启之极海听雷 第二季", "tv", 2, 0.9, ["重启2.2020.EP01.HD2160P.H265.AAC.Mandarin.CHS.BDE4.mp4"]),
 ]),
 R("2789a01f41844cbcb2ca7441c3e2657a", "tv", 0.9, [
   ("治愈者", "tv", 1, 0.9, ["Z-治愈者/01.mp4"]),
 ]),
 R("2b29ac76593e4f83bacc1b132f4afb9f", "tv", 0.9, [
   ("虽然是精神病但没关系", "tv", 1, 0.95, ["SR.虽然是精神病但没关系/虽然是精神病但没关系1.mp4"]),
 ]),
 R("2b9d84ff58dd4ecfb0a0c087b6536fc4", "tv", 0.9, [
   ("寄生兽：灰色部队", "tv", 1, 0.95, ["寄生兽：灰色部队 2024/Parasyte.The.Grey.S01E01"]),
 ]),
 R("2c3cc70127d54114a53b642efc45696c", "tv", 0.9, [
   ("大力女子姜南顺", "tv", 1, 0.9, ["【tvzongheba】E01.mkv"]),
 ]),
 R("2d51681f44264da7a5b9ac3f8cf39e33", "tv", 0.9, [
   ("安娜", "tv", 1, 0.9, ["安娜/8集版/Anna.Directors.Cut.S01E01", "[TSKS][网剧][安娜][E01(1080P)][KO_CN].mkv"]),
 ]),
 R("348c95e5bf7e4b1ab58777f3560dba60", "tv", 0.9, [
   ("苦尽柑来遇见你", "tv", 1, 0.95, ["【韩剧】苦尽柑来遇见你/01.mp4"]),
 ]),
 R("35a4b13fad14402abe65d0dbf9b29426", "tv", 0.9, [
   ("与君歌", "tv", 1, 0.9, ["Y 与君歌/01.mp4"]),
 ]),
]

# ============================ batch-110 ============================
SPECS["batch-110"] = [
 R("1379225f701a4aa2b7701093f736c6d4", "tv", 0.9, [
   ("地。-关于地球的运动", "tv", 1, 0.85, ["Chi.Chikyuu.no.Undo.ni.Tsuite.S01E01.2024.1080p.NF.WEB-DL.H264.DDP2.0.mkv", "地。-关于地球的运动-日语中字.日漫/01.mp4"]),
 ]),
 R("e9dedde6fff24350ac9312b9e168d8c7", "movie", 0.9, [
   ("るろうに剣心.2012.1080p.BluRay.Remux.AVC.Dolby TrueHD.5.1 -WuKe.mkv", "movie", 0, 0.9, ["るろうに剣心.2012.1080p.BluRay.Remux"]),
   ("るろうに剣心 京都大火編.2014.1080p.BluRay.Remux.AVC.Dolby Digital.5.1 -WuKe.mkv", "movie", 0, 0.9, ["るろうに剣心 京都大火編.2014"]),
   ("るろうに剣心-伝説の最期編.2014.1080p.BluRay.Remux.AVC.Dolby Digital.5.1 -WuKe.mkv", "movie", 0, 0.9, ["るろうに剣心-伝説の最期編.2014"]),
   ("るろうに剣心 最終章 The Beginning.2021.1080p.BluRay.Remux.AVC.Dolby TrueHD.7.1 -WuKe.mkv", "movie", 0, 0.9, ["るろうに剣心 最終章 The Beginning.2021"]),
   ("るろうに剣心 最終章 The Final.2021.1080p.BluRay.Remux.AVC.Dolby TrueHD.7.1 -WuKe.mkv", "movie", 0, 0.9, ["るろうに剣心 最終章 The Final.2021"]),
 ]),
 R("6f57a63a4619435a89a69256d6924eab", "movie", 0.9, [
   ("クローズZERO.2007.1080p.BluRay.Remux.AVC.Dolby TrueHD.5.1 -WuKe.mkv", "movie", 0, 0.9, ["クローズZERO.2007.1080p.BluRay.Remux"]),
   ("クローズZERO II.2009.1080p.BluRay.Remux.AVC.Dolby TrueHD.5.1 -WuKe.mkv", "movie", 0, 0.9, ["クローズZERO II.2009"]),
   ("クローズ EXPLODE.2014.1080p.BluRay.Remux.AVC.Dolby TrueHD.5.1 -WuKe.mkv", "movie", 0, 0.9, ["クローズ EXPLODE.2014"]),
 ]),
 R("943853707d764612b83c19d2c67ec174", "tv", 0.9, [
   ("瞬间治疗却被视为无用而被流放的天才治疗师", "tv", 1, 0.9, ["日语繁中.Ani/01.日语繁中.mp4"]),
 ]),
 R("6e8ec0cf59474d5299b6dc46446e523b", "tv", 0.9, [
   ("中国奇谭", "tv", 1, 0.95, ["[中国奇谭].Yao-Chinese.Folktales.EP01.2023"]),
 ]),
 R("6eb76870eaec4cd594606011fd3a476a", "tv", 0.9, [
   ("镀金时代 第一季", "tv", 1, 0.9, ["The.Gilded.Age.S01E01.2160p.MAX.WEB-DL"]),
   ("镀金时代 第二季", "tv", 2, 0.9, ["The.Gilded.Age.S02E01.2160p.MAX.WEB-DL"]),
   ("镀金时代 第三季", "tv", 3, 0.85, ["The.Gilded.Age.2022.S03E01.2160p.MAX.WEB-DL"]),
 ]),
 R("6fa03b9623f042af9672952926d237b8", "tv", 0.9, [
   ("进击的巨人 第一季", "tv", 1, 0.9, ["[Spade4K] Shingeki no Kyojin 01 (BD HEVC 3840x2160 yuv444p10le FLAC).mkv"]),
   ("进击的巨人 第二季", "tv", 2, 0.9, ["[Spade4K] Shingeki no Kyojin S2 01"]),
   ("进击的巨人 第三季", "tv", 3, 0.9, ["[Spade4K] Shingeki no Kyojin S3 01", "[Spade4K] Shingeki no Kyojin S3 Pt.2 01"]),
   ("进击的巨人 第四季", "tv", 4, 0.85, ["Attack on Titan The Final Season - 01 [BD HEVC 2160P FLAC].mkv", "Attack on Titan - S04E29 - The Final Chapters (Part 1)", "The Final Chapters (Part 2) [WebRip 2160P HEVC E-AC-3].mkv"]),
   ("进击的巨人 OAD合集", "tv", 0, 0.85, ["Shingeki no Kyojin OAD 01 - A Choice With No Regrets"]),
 ]),
 R("703bdb8dd0f94baebfcc8f0a06a0bb80", "tv", 0.9, [
   ("混沌少年时", "tv", 1, 0.95, ["Adolescence.S01E01.2025.2160p.NF.WEB-DL"]),
 ]),
 R("70a1922d9a0a4d89b6a771bfa3b9cbe2", "tv", 0.9, [
   ("剑来", "tv", 1, 0.9, ["Sword.of.Coming.S01E01.2024.2160p.WEB-DL"]),
 ]),
 R("70c5a55e3aa248a58e935c4ade031a89", "tv", 0.9, [
   ("怪奇物语 第一季", "tv", 1, 0.9, ["怪奇物语S01@星球放映室4K小组/Stranger.Things.S01E01"]),
   ("怪奇物语 第二季", "tv", 2, 0.9, ["怪奇物语S02@星球放映室4K小组/Stranger.Things.S02E01"]),
   ("怪奇物语 第三季", "tv", 3, 0.9, ["怪奇物语S03@星球放映室4K小组/Stranger.Things.S03E01"]),
   ("怪奇物语 第四季", "tv", 4, 0.9, ["怪奇物语S04@星球放映室4K小组/stranger.things.S04E01"]),
 ]),
 R("71eccd5a7cc34c33914339928a30ebc1", "tv", 0.9, [
   ("青之驱魔师 第一季", "tv", 1, 0.9, ["[Moozzi2] Ao No Exorcist - 01 (BD 1920x1080 x.264 Flac).mkv"]),
   ("青之驱魔师 第二季", "tv", 2, 0.9, ["Ao no Exorcist Kyoto Fujouou Hen - 01 (BD 1920x1080 x.264 Flac).mkv"]),
   ("青之驱魔师 第三季", "tv", 3, 0.9, ["[BeanSub][Ao no Exorcist _Shimane Illuminati Hen][01]"]),
   ("青之驱魔师 第四季", "tv", 4, 0.9, ["青之驱魔师.S04.雪之尽头篇.2024【更新中】/日语简中.豌豆字幕组/01.日语简中.mp4"]),
   ("青之驱魔师 剧场版", "movie", 0, 0.9, ["[Moozzi2] Ao No Exorcist The Movie (BD 1920x1080 x.264 4Audio).mkv"]),
 ]),
 R("724f2c54e6bd4874bfdf56ce9f73d0a4", "movie", 0.9, [
   ("方世玉", "movie", 0, 0.9, ["方世玉 蓝光原盘 REMUX [内嵌 简、繁、粤 三字]/方世玉.mkv"]),
   ("方世玉续集", "movie", 0, 0.9, ["方世玉 续集 蓝光原盘 REMUX [内嵌 简、繁、双字]/方世玉 续集.mkv"]),
   ("新少林五祖", "movie", 0, 0.9, ["The.New.Legend.of.ShaoLin.1994.mkv"]),
   ("中南海保镖", "movie", 0, 0.9, ["The.Bodyguard.from.Beijing.1994.mkv"]),
   ("不二神探", "movie", 0, 0.9, ["不二神探.Badges.of.Fury.2013"]),
   ("白蛇传说", "movie", 0, 0.9, ["白蛇传说.The.Sorcerer.and.the.White.Snake.2011"]),
   ("封神榜", "movie", 0, 0.9, ["封神榜.League.of.Gods.2016"]),
   ("功夫之王", "movie", 0, 0.9, ["功夫之王.The.Forbidden.Kingdom.2008"]),
   ("黄飞鸿", "movie", 0, 0.9, ["黄飞鸿.Once.Upon.A.Time.In.China.1991"]),
   ("精武英雄", "movie", 0, 0.9, ["精武英雄.Fist.of.Legend.1994"]),
   ("英雄", "movie", 0, 0.9, ["英雄.Hero.2002"]),
   ("霍元甲", "movie", 0, 0.9, ["霍元甲.Fearless.2006"]),
   ("少林寺", "movie", 0, 0.9, ["少林寺.Shaolin.Temple.1982"]),
   ("太极张三丰", "movie", 0, 0.9, ["太极张三丰.Tai.Chi.Master.1993"]),
 ]),
 R("73dc58e465844b708bc5c2943afbb991", "tv", 0.9, [
   ("请回答1988", "tv", 1, 0.95, ["Reply.1988.S01E01.2160p.TVING.WEB-DL"]),
 ]),
 R("73e59ee690cd453190d506b4e95c92e2", "tv", 0.9, [
   ("大都市爱情法", "tv", 1, 0.9, ["Love.in.the.Big.City.S01E01.2024"]),
 ]),
 R("740f799ca3c042d0ac35f41e2eca245a", "tv", 0.9, [
   ("卧底高中", "tv", 1, 0.9, ["卧底高中 언더커버하이스쿨 韩剧 喜剧动作 (2025)/E01.mkv"]),
 ]),
 R("75612fffa8aa4106af1e2c3d18aa0302", "tv", 0.9, [
   ("安多 第一季", "tv", 1, 0.9, ["Star.Wars.Andor.S01E01.2160p.DV.HDR.DSNP.WEB-DL"]),
   ("安多 第二季", "tv", 2, 0.9, ["Star.Wars.Andor.S02E01.2160p.DV.HDR.DSNP.WEB-DL"]),
 ]),
 R("7629530d2a3c47a1b2447c3791af8b57", "movie", 0.9, [
   ("末路狂花", "movie", 0, 0.95, ["Thelma.and.Louise.1991.2160p.BluRay.REMUX"]),
 ]),
 R("773138c2099d4c6fa49d2267f8e50177", "tv", 0.9, [
   ("福尔摩斯：基本演绎法 第一季", "tv", 1, 0.9, ["S01/S01E01.FRTVS.rmvb"]),
   ("福尔摩斯：基本演绎法 第二季", "tv", 2, 0.9, ["S02/Elementary.S02E01.mkv"]),
   ("福尔摩斯：基本演绎法 第三季", "tv", 3, 0.9, ["S03/S03E01.480P.X264_S-Files.mp4"]),
   ("福尔摩斯：基本演绎法 第四季", "tv", 4, 0.9, ["S04/Elementary.S04E01.mp4"]),
   ("福尔摩斯：基本演绎法 第五季", "tv", 5, 0.9, ["S05/Elementary.S05E01.720p.HDTV.NCARBBS.X264-DIMENSION.chs.eng.mp4"]),
   ("福尔摩斯：基本演绎法 第六季", "tv", 6, 0.9, ["S06/S06E01.mp4"]),
   ("福尔摩斯：基本演绎法 第七季", "tv", 7, 0.9, ["S07/01.mp4"]),
 ]),
 R("77a2b3325ee242d3b5bf9898aeb2f764", "tv", 0.9, [
   ("妖精的尾巴 第一季", "tv", 1, 0.9, ["妖精的尾巴 S01/001 Fairy Tail.rmvb"]),
   ("妖精的尾巴 第二季", "tv", 2, 0.9, ["妖精的尾巴 S02/176 妖精的尾巴Fairy Tail [S2].mp4"]),
   ("妖精的尾巴 第三季", "tv", 3, 0.9, ["妖精的尾巴 S03/278 妖精的尾巴Fairy Tail.mp4"]),
   ("妖精的尾巴剧场版 凤凰的巫女", "movie", 0, 0.9, ["Gekijouban Fairy Tail ~Houou no Miko~ (BDRip 1920x1080 x264 FLAC).mkv"]),
   ("妖精的尾巴剧场版 龙泣", "movie", 0, 0.9, ["妖精的尾巴剧场版《龙泣》.mkv"]),
 ]),
 R("78b7d3f7bb11485ba3612e4764784bbe", "tv", 0.9, [
   ("火花", "tv", 1, 0.9, ["Hibana.Spark.S01E01.Episode.1"]),
 ]),
 R("79ec69fb6f0242a99942b77f8df6b9a4", "tv", 0.9, [
   ("辉夜大小姐想让我告白 第一季", "tv", 1, 0.9, ["告白 S1/[YE] Kaguya-sama wa Kokurasetai"]),
   ("辉夜大小姐想让我告白 第二季", "tv", 2, 0.9, ["告白 S2/[YE] Kaguya-sama wa Kokurasetai"]),
   ("辉夜大小姐想让我告白 第三季", "tv", 3, 0.9, ["告白 S3/[YE] Kaguya-sama wa Kokurasetai"]),
   ("辉夜大小姐想让我告白 -初吻不会结束", "movie", 0, 0.85, ["First Kiss wa Owaranai -  [02][Ma10p_2160p][x265_flac_ass].mkv"]),
 ]),
 R("7b9098c3d08b48dbb036fccadc294c78", "tv", 0.9, [
   ("摩登家庭 第一季", "tv", 1, 0.9, ["摩登家庭S01/摩登家庭S01E01.mkv"]),
   ("摩登家庭 第二季", "tv", 2, 0.9, ["摩登家庭S02/摩登家庭S02E01.mkv"]),
   ("摩登家庭 第三季", "tv", 3, 0.9, ["摩登家庭S03/摩登家庭S03E01.mkv"]),
   ("摩登家庭 第四季", "tv", 4, 0.9, ["摩登家庭S04/摩登家庭S04E01.mkv"]),
   ("摩登家庭 第五季", "tv", 5, 0.9, ["摩登家庭S05/摩登家庭S05E01.mkv"]),
   ("摩登家庭 第六季", "tv", 6, 0.9, ["摩登家庭S06/摩登家庭S06E01.mkv"]),
   ("摩登家庭 第七季", "tv", 7, 0.9, ["摩登家庭S07/摩登家庭S07E01.mkv"]),
   ("摩登家庭 第八季", "tv", 8, 0.9, ["摩登家庭S08/摩登家庭S08E01.mkv"]),
   ("摩登家庭 第九季", "tv", 9, 0.9, ["摩登家庭S09/摩登家庭S09E01.mp4"]),
   ("摩登家庭 第十季", "tv", 10, 0.9, ["摩登家庭S10/摩登家庭S10E01.mkv"]),
   ("摩登家庭 第十一季", "tv", 11, 0.9, ["摩登家庭S11/摩登家庭S11E01.mkv"]),
 ]),
 R("7bf18f3762d24a688660f7aad89c539f", "tv", 0.9, [
   ("时光代理人 第一季", "tv", 1, 0.9, ["时光代理人  1-3季合集 国产动漫/S01/01 4K.mp4"]),
   ("时光代理人 第二季", "tv", 2, 0.9, ["时光代理人  1-3季合集 国产动漫/S02/01 4K.mp4"]),
   ("时光代理人 英都篇", "tv", 3, 0.6, ["时光代理人  1-3季合集 国产动漫/英都篇/01 4K.mp4"]),
 ]),
 R("7bf9f07272824ea28e099aa5aa843802", "tv", 0.9, [
   ("黑暗物质三部曲 第一季", "tv", 1, 0.9, ["S01/S01E01 1080p AMZN WEBRip"]),
   ("黑暗物质三部曲 第二季", "tv", 2, 0.9, ["S02/黑暗物质.S02E01"]),
   ("黑暗物质三部曲 第三季", "tv", 3, 0.9, ["S03/黑暗物质.S03E01"]),
 ]),
 R("7c403c6ea90a477f89add41a2c17846d", "tv", 0.9, [
   ("大剑", "tv", 1, 0.9, ["D 大剑 日漫  [2007][720P日语中字]/01.mp4"]),
 ]),
]

# ============================ batch-111 ============================
SPECS["batch-111"] = [
 R("7d55183b5bb54a0690579c9e0e9ded26", "tv", 0.9, [
   ("灵能百分百 第一季", "tv", 1, 0.9, ["[MAI] Mob Psycho 100 [01][Ma10p_2160p][x265_flac_aac_ass].mkv"]),
   ("灵能百分百 第二季", "tv", 2, 0.9, ["[MAI] Mob Psycho 100 II [01][Ma10p_2160p][x265_flac_aac_ass].mkv"]),
   ("灵能百分百 第三季", "tv", 3, 0.9, ["[MAI] Mob Psycho 100 III [12][Ma10p_2160p][x265_flac_aac_ass].mkv"]),
   ("灵能百分百 REIGEN", "movie", 0, 0.8, ["灵能百分百 I REIGEN [MAI] [Ma10p_2160p]/"]),
 ]),
 R("7edc4dbf4fb041fda136cfb7f965c56c", "tv", 0.9, [
   ("林肯律师", "tv", 1, 0.95, ["林肯律师 - S01E01 - 第1集.mp4"]),
 ]),
 R("807a715fd5ff4627944a3d1a67d56f56", "tv", 0.9, [
   ("棒球大联盟", "tv", 1, 0.9, ["Hot.Stove.League.S01E01.2019"]),
 ]),
 R("810efdd0a3124cefaadce1379c402ce2", "tv", 0.9, [
   ("狐妖小红娘 沙狐篇", "tv", 1, 0.85, ["01.沙狐篇/沙狐篇01.mp4"]),
   ("狐妖小红娘 王权篇", "tv", 2, 0.85, ["02.王权篇/S02E01.mp4"]),
   ("狐妖小红娘 红月篇", "tv", 3, 0.85, ["03.红月篇/红月篇01.mp4"]),
   ("狐妖小红娘 千颜篇", "tv", 4, 0.85, ["04.千颜篇/千颜篇01.mp4"]),
   ("狐妖小红娘 南国篇", "tv", 5, 0.85, ["05.南国篇/南国篇01.mp4"]),
   ("狐妖小红娘 竹业篇", "tv", 6, 0.85, ["06.竹业篇/竹业篇01.mp4"]),
   ("狐妖小红娘 尾生篇", "tv", 7, 0.85, ["07.尾生篇/尾生篇01.mp4"]),
   ("狐妖小红娘 金晨曦篇", "tv", 8, 0.85, ["08.金晨曦篇/金晨曦篇01.mp4"]),
   ("狐妖小红娘 沐天城篇", "tv", 9, 0.85, ["09.沐天城篇/沐天城篇01.mp4"]),
   ("狐妖小红娘 两生花篇", "tv", 10, 0.85, ["10.两生花篇/两生花篇01.mp4"]),
   ("狐妖小红娘 无暮篇", "tv", 11, 0.85, ["11.无暮篇/无暮篇01.4K.mp4"]),
   ("狐妖小红娘 镜花缘篇", "tv", 12, 0.85, ["12.镜花缘篇/01.mp4"]),
 ]),
 R("817c0158e6b24645ae1fb8bdccc6c37b", "movie", 0.9, [
   ("7号房的礼物", "movie", 0, 0.9, ["7号房的礼物.Miracle.in.Cell.No.7.2013"]),
   ("让子弹飞", "movie", 0, 0.9, ["[让子弹飞].Let.the.Bullets.Fly.2010"]),
   ("唐伯虎点秋香", "movie", 0, 0.9, ["唐伯虎点秋香.Flirting.Scholar.1993"]),
   ("阳光姐妹淘", "movie", 0, 0.9, ["阳光姐妹淘(导演剪辑版).Sunny.Directors.Cut.2011"]),
 ]),
 R("821a145d0b2942ae8162ba1e3acbf4d4", "tv", 0.9, [
   ("间谍游戏", "tv", 1, 0.85, ["间谍游戏 - S01E01 - 第1集.mp4"]),
 ]),
 R("82815da98ac0425e93aed29b35432cd3", "tv", 0.9, [
   ("夜游者", "tv", 1, 0.9, ["夜游者Nightsleeper 英剧 BBC惊悚悬疑 2024 1080P  英语中字/01.mp4"]),
 ]),
 R("829254b1c6e143d59d7cb0ed1511f04d", "tv", 0.9, [
   ("弥留之国的爱丽丝 第一季", "tv", 1, 0.95, ["弥留之国的爱丽丝  S01-S02季全集   日剧  1080P 日语中字/S01/S01E01.mp4"]),
   ("弥留之国的爱丽丝 第二季", "tv", 2, 0.95, ["Alice.in.Borderland.S02E01"]),
 ]),
 R("82cb9598ccb847fd8534f25582aa6333", "tv", 0.9, [
   ("机智的监狱生活", "tv", 1, 0.9, ["机智的监狱生活 - S01E01 - 第1集.mkv"]),
 ]),
 R("82df9596ff6b4f1cbcbb53fac511472b", "tv", 0.9, [
   ("老友记 第一季", "tv", 1, 0.9, ["SE01/老友记.H265.1080P.SE01.01.mkv"]),
   ("老友记 第二季", "tv", 2, 0.9, ["SE02/老友记.H265.1080P.SE02.01.mkv"]),
   ("老友记 第三季", "tv", 3, 0.9, ["SE03/老友记.H265.1080P.SE03.01.mkv"]),
   ("老友记 第四季", "tv", 4, 0.9, ["SE04/老友记.H265.1080P.SE04.01.mkv"]),
   ("老友记 第五季", "tv", 5, 0.9, ["SE05/老友记.H265.1080P.SE05.01.mkv"]),
   ("老友记 第六季", "tv", 6, 0.9, ["SE06/老友记.H265.1080P.SE06.01.mkv"]),
   ("老友记 第七季", "tv", 7, 0.9, ["SE07/老友记.H265.1080P.SE07.01.mkv"]),
   ("老友记 第八季", "tv", 8, 0.9, ["SE08/老友记.H265.1080P.SE08.01.mkv"]),
   ("老友记 第九季", "tv", 9, 0.9, ["SE09/老友记.H265.1080P.SE09.01.mkv"]),
   ("老友记 第十季", "tv", 10, 0.9, ["SE10/老友记.H265.1080P.SE10.01.mkv"]),
   ("老友记重聚特辑", "tv", 0, 0.85, ["老友记重聚特辑.2021.HD1080p..mp4"]),
 ]),
 R("8601189f5a7b4de9913ba4792067037a", "tv", 0.9, [
   ("兄弟连", "tv", 1, 0.95, ["兄弟连.Band.Of.Brothers.01.中英字幕.BD.1080P.mp4"]),
 ]),
 R("8729b8899db7480dbbb7d5fcd71c5726", "tv", 0.9, [
   ("四叠半时光机", "tv", 1, 0.9, ["Tatami.Time.Machine.Blues.S01E02.2022"]),
 ]),
 R("87458648ad7741dc894ef35eb053a23f", "tv", 0.9, [
   ("模范家族", "tv", 1, 0.9, ["模范家族 - S01E01 - 第1集.mp4"]),
 ]),
 R("87c0414b96bf422a85ac5bf55cf71557", "tv", 0.9, [
   ("了不起的麦瑟尔夫人 第一季", "tv", 1, 0.95, ["第一季/The.Marvelous.Mrs.Maisel.S01E01"]),
   ("了不起的麦瑟尔夫人 第二季", "tv", 2, 0.95, ["第二季/The.Marvelous.Mrs.Maisel.S02E01"]),
   ("了不起的麦瑟尔夫人 第三季", "tv", 3, 0.95, ["第三季/The.Marvelous.Mrs.Maisel.S03E01"]),
   ("了不起的麦瑟尔夫人 第四季", "tv", 4, 0.95, ["第四季/The.Marvelous.Mrs.Maisel.S04E01"]),
   ("了不起的麦瑟尔夫人 第五季", "tv", 5, 0.95, ["第五季/the.marvelous.mrs.maisel.s05e01"]),
 ]),
 R("87e9d648f638422a90295f648fdd87c4", "tv", 0.9, [
   ("如果历史是一群喵 第1-3季", "tv", 1, 0.7, ["如果历史是一群喵 第1-3季/1_华夏诞生.mp4"]),
   ("如果历史是一群喵 第4-5季", "tv", 4, 0.7, ["如果历史是一群喵 第4-5季/1_黄昏时刻.mp4"]),
   ("如果历史是一群喵 第6季", "tv", 6, 0.85, ["如果历史是一群喵 第6季/1_烈烈南风.mp4"]),
   ("如果历史是一群喵 第7季", "tv", 7, 0.85, ["如果历史是一群喵 第7季/01 第1话 开皇之治.flv"]),
   ("如果历史是一群喵 第8季", "tv", 8, 0.85, ["如果历史是一群喵 第8季/1 第1话 先天政变.flv"]),
   ("如果历史是一群喵 第9季", "tv", 9, 0.85, ["如果历史是一群喵 第9季/第01话 后唐灭梁-1080P 高码率.mp4"]),
   ("如果历史是一群喵 宋辽金夏篇", "tv", 0, 0.6, ["如果历史是一群喵 宋辽金夏篇/1.mp4"]),
 ]),
 R("88d9ca483a01489f87a23a274860c1be", "tv", 0.9, [
   ("动物狂想曲 第一季", "tv", 1, 0.9, ["动物狂想曲 S1(2019) 1080P/BEASTARS.S01E01"]),
   ("动物狂想曲 第二季", "tv", 2, 0.9, ["动物狂想曲 S2(2021) 1080P/[Sakurato] BEASTARS 2nd Season [01v2]"]),
   ("动物狂想曲 第三季", "tv", 3, 0.9, ["动物狂想曲 S3最终季(2024) /BEASTARS.S03E01"]),
 ]),
 R("89e2ad0121ce4dd486dba6d70b5adba5", "music", 0.9, [
   ("《小鸡敦敦国学谜案》主播：宝宝巴士 351集完", "music", 0, 0.85, ["001.01 火车站的大混乱1-1.mp3"]),
 ], suspect={"reason": "标题声称351集完结，但树中仅50个mp3文件，规模与标题明显不符"}),
 R("8aec0c513be645deb38fceeb21adb509", "tv", 0.9, [
   ("汉尼拔 第一季", "tv", 1, 0.9, ["第一季/[ragbear][Hannibal.S01E01].mp4"]),
   ("汉尼拔 第二季", "tv", 2, 0.9, ["第二季/[ragbear][Hannibal.S02E01].mp4"]),
   ("汉尼拔 第三季", "tv", 3, 0.9, ["第三季/[ragbear][Hannibal.S03E13].mp4"]),
 ]),
 R("8b100e79066242b5b6122a3c567064ba", "movie", 0.9, [
   ("一一", "movie", 0, 0.9, ["A.One.and.a.Two.2000.CC.BluRay.1080p.x265.10bit.3Audio-FRDS.mkv"]),
   ("2001太空漫游", "movie", 0, 0.9, ["2001.A.Space.Odyssey.1968.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("玩具总动员2", "movie", 0, 0.9, ["Toy.Story.2.1999.BluRay.2160p.x265.10bit.HDR.5Audios.mUHD-Le.mkv"]),
   ("玩具总动员3", "movie", 0, 0.9, ["Toy.Story.3.2010.BluRay.2160p.x265.10bit.HDR.5Audios.mUHD-FRDS.mkv"]),
   ("爱在黎明破晓前", "movie", 0, 0.9, ["Before.Sunrise.1995.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("爱在日落黄昏时", "movie", 0, 0.9, ["Before.Sunset.2004.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("爱在午夜降临前", "movie", 0, 0.9, ["Before.Midnight.2013.CC.Bluray.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("辩护人", "movie", 0, 0.9, ["The.Attorney.2013.BluRay.1080p.x265.10bit.DDP.5.1.MNHD-FRDS.mkv"]),
   ("沉默的羔羊", "movie", 0, 0.9, ["The.Silence.of.the.Lambs.1991.CC.Remastered.Bluray.1080p.x265.10bit.2Audios.MNHD-FRDS.mkv"]),
   ("超能陆战队", "movie", 0, 0.9, ["Big.Hero.6.2014.BluRay.1080p.x265.10bit.4Audio.MNHD-FRDS.mkv"]),
   ("低俗小说", "movie", 0, 0.9, ["Pulp.Fiction.1994.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("断背山", "movie", 0, 0.9, ["Brokeback.Mountain.2005.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
   ("大话西游之月光宝盒", "movie", 0, 0.9, ["A.Chinese.Odyssey.Part.1.1995.BluRay.1080p.x265.10bit.2Audio.MNHD-FRDS.mkv"]),
   ("大话西游之仙履奇缘", "movie", 0, 0.9, ["A.Chinese.Odyssey.Part.2.1995.BluRay.1080p.x265.10bit.2Audio.MNHD-FRDS.mkv"]),
   ("东邪西毒终极版", "movie", 0, 0.9, ["Ashes.of.Time.Redux.2008.BluRay.1080p.x265.10bit.2Audio.MNHD-FRDS.mkv"]),
   ("波西米亚狂想曲", "movie", 0, 0.9, ["Bohemian.Rhapsody.2018.BluRay.1080p.x265.10bit.MNHD-FRDS.mkv"]),
 ]),
 R("8b1a6c2b7a2843168571e2c0074f9e2a", "tv", 0.9, [
   ("权力的游戏 第一季", "tv", 1, 0.95, ["Game.of.Thrones.S01E01.Winter.Is.Coming"]),
   ("权力的游戏 第二季", "tv", 2, 0.95, ["Game.of.Thrones.S02E01.The.North.Remembers"]),
   ("权力的游戏 第三季", "tv", 3, 0.95, ["Game.of.Thrones.S03E01.Valar.Dohaeris"]),
   ("权力的游戏 第四季", "tv", 4, 0.95, ["Game.of.Thrones.S04E01.Two.Swords"]),
   ("权力的游戏 第五季", "tv", 5, 0.95, ["Game.of.Thrones.S05E01.The.Wars.to.Come"]),
   ("权力的游戏 第六季", "tv", 6, 0.95, ["Game.of.Thrones.S06E01.The.Red.Woman"]),
   ("权力的游戏 第七季", "tv", 7, 0.95, ["Game.of.Thrones.S07E01.Dragonstone"]),
   ("权力的游戏 第八季", "tv", 8, 0.95, ["Game.of.Thrones.S08E01.Winterfell"]),
 ]),
 R("8c373176f1f747b88e6d2aa31a902958", "tv", 0.9, [
   ("9号秘事 第一季", "tv", 1, 0.9, ["第1季/S01E01.mp4"]),
   ("9号秘事 第二季", "tv", 2, 0.9, ["第2季/S02E01.mp4"]),
   ("9号秘事 第三季", "tv", 3, 0.9, ["第3季/S03E01.mp4"]),
   ("9号秘事 第四季", "tv", 4, 0.9, ["第4季/S04E01.mp4"]),
   ("9号秘事 第五季", "tv", 5, 0.9, ["第5季/S05E01.mp4"]),
   ("9号秘事 第六季", "tv", 6, 0.9, ["第6季/S06E01.mp4"]),
   ("9号秘事 第七季", "tv", 7, 0.9, ["第7季/01.mp4"]),
   ("9号秘事 第八季", "tv", 8, 0.9, ["第8季/[P4]4 爱情是个陌生人.mp4"]),
   ("9号秘事 第九季", "tv", 9, 0.9, ["第9季/4K/Inside.No.9.2024.S09E01"]),
   ("9号秘事 万圣节特别篇", "tv", 0, 0.85, ["万圣节特别篇.mp4"]),
 ]),
 R("8dc51b29e1f4415289a6e277d99824ac", "tv", 0.9, [
   ("魔幻之音", "tv", 1, 0.9, ["魔幻之音 - S01E01 - 第1集.mp4"]),
 ]),
 R("8f33a67c8e90489aab5ce0bbe0199e76", "tv", 0.9, [
   ("黑暗荣耀 第一季", "tv", 1, 0.95, ["S01 2160p HDR/黑暗荣耀_S01E01_第 1 集.mkv"]),
   ("黑暗荣耀 第二季", "tv", 2, 0.7, ["S02 2160p HDR/"]),
 ]),
 R("8f44301f3e534fdaab0be9471f5a9e34", "tv", 0.9, [
   ("无耻之徒 第一季", "tv", 1, 0.9, ["Shameless.US.S01E01.2011"]),
   ("无耻之徒 第二季", "tv", 2, 0.9, ["Shameless.US.S02E01.2012"]),
   ("无耻之徒 第三季", "tv", 3, 0.9, ["Shameless.US.S03E01.2013"]),
   ("无耻之徒 第四季", "tv", 4, 0.9, ["Shameless.US.S04E01.2014"]),
   ("无耻之徒 第五季", "tv", 5, 0.9, ["Shameless.US.S05E01.2015"]),
   ("无耻之徒 第六季", "tv", 6, 0.9, ["Shameless.US.S06E01.2016.1080p.Blu-ray"]),
   ("无耻之徒 第七季", "tv", 7, 0.9, ["Shameless.US.S07E01.2016.1080p.Blu-ray"]),
   ("无耻之徒 第八季", "tv", 8, 0.9, ["Shameless.US.S08E01.2017"]),
   ("无耻之徒 第九季", "tv", 9, 0.9, ["Shameless.US.S09E01.2018"]),
   ("无耻之徒 第十季", "tv", 10, 0.9, ["Shameless.US.S10E01.2019"]),
   ("无耻之徒 第十一季", "tv", 11, 0.8, ["无耻之徒S11.Shameless.US.2020.1080p.WEB-DL"]),
   ("无耻之徒之无耻堂", "tv", 0, 0.85, ["Shameless.Hall.of.Shame.E01.2021"]),
 ]),
 R("8f67eaef18844b49bbdf79cb00a03f8b", "tv", 0.9, [
   ("冥王星之恋", "tv", 1, 0.9, ["M 冥王星之恋  泰剧（2024） 豆瓣9.1 /01.mp4"]),
 ]),
]

# ---------------- 生成 ----------------
os.makedirs(os.path.join(BASE, "identified"), exist_ok=True)
for batch, specs in SPECS.items():
    data = load(batch)
    by_id = {r["id"]: r for r in data["resources"]}
    assert len(specs) == len(data["resources"]), (batch, len(specs), len(data["resources"]))
    results = []
    m_cnt = {"match": 0, "mismatch": 0, "uncertain": 0, "not_applicable": 0}
    l_cnt = {"legal": 0, "illegal": 0, "suspicious": 0}
    works_total = 0
    suspect_cnt = 0
    for spec in specs:
        res = by_id.get(spec["id"])
        assert res is not None, spec["id"]
        resolve = make_resolver(res.get("treeText"))
        works = []
        for w in spec["works"]:
            works.append({
                "title": w["title"], "kind": w["kind"], "seasonNumber": w["seasonNumber"],
                "confidence": w["confidence"], "paths": [resolve(p) for p in w["paths"]],
            })
        legal_ev = spec["legalEvidence"] or ([works[0]["paths"][0]] if works and works[0]["paths"] else [])
        review = {
            "kind": spec["kind"],
            "match": spec["match"],
            "matchConfidence": spec["matchConfidence"],
            "matchEvidence": [resolve(spec["matchEvidence"][0])] if spec["matchEvidence"] else [],
            "suggestedTitle": None,
            "legal": spec["legal"],
            "legalConfidence": spec["legalConfidence"],
            "legalCategory": spec["legalCategory"],
            "legalEvidence": [resolve(e) for e in legal_ev],
        }
        m_cnt[review["match"]] += 1
        l_cnt[review["legal"]] += 1
        works_total += len(works)
        if spec["suspectTree"]:
            suspect_cnt += 1
        results.append({
            "shareId": res["id"],
            "review": review,
            "works": works,
            "suspectTree": spec["suspectTree"],
        })
    out = {"batchId": data["batchId"], "results": results}
    path = os.path.join(BASE, "identified", batch + ".review.json")
    with io.open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    ids_in = [r["id"] for r in data["resources"]]
    ids_out = [r["shareId"] for r in results]
    assert ids_in == ids_out, "shareId order mismatch in " + batch
    print("%s: %d条 | match分布 %d/%d/%d/%d | legal分布 %d/%d/%d | works共%d项 | 疑树%d条" % (
        batch, len(results), m_cnt["match"], m_cnt["mismatch"], m_cnt["uncertain"],
        m_cnt["not_applicable"], l_cnt["legal"], l_cnt["illegal"], l_cnt["suspicious"],
        works_total, suspect_cnt))
