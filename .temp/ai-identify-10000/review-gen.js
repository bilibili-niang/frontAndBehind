/* 审查产物生成脚本（.temp 一次性用，按 AGENT_PROTOCOL.md 契约输出）
 * works 条目格式: [title, kind, seasonNumber, confidence, [paths]]
 */
const fs = require('fs');

const specs = {
  'batch-060': {
    '8dcda7619ec94da58afc0113f0d46bd1': { kind: 'tv', works: [
      ['剧集版超能陆战队', 'tv', 1, 0.9, ['[动漫]剧集版超能陆战队 1-3季/S01/']],
      ['剧集版超能陆战队', 'tv', 2, 0.9, ['[动漫]剧集版超能陆战队 1-3季/S02/']],
      ['剧集版超能陆战队', 'tv', 3, 0.9, ['[动漫]剧集版超能陆战队 1-3季/S03/']]
    ] },
    '8e291e5d742a40f3bc269c70336bbf18': { kind: 'tv', works: [
      ['奇巧计程车 (2021)', 'tv', 1, 0.95, ['奇巧计程车 (2021) 全13集 日语中字/[Nekomoe kissaten][ODDTAXI][01][1080p][JPSC].mp4']],
      ['ODDTAXI In the Woods', 'movie', 0, 0.9, ['奇巧计程车 (2021) 全13集 日语中字/剧场版/[Nekomoe kissaten][ODDTAXI In the Woods][BDRip][1080p][JPSC].mp4']]
    ] },
    '8e9ac821334449758c1d73886a4011c5': { kind: 'tv', works: [
      ['奇巧计程车 ODD TAXI', 'tv', 1, 0.9, ['[奇巧计程车 ODD TAXI][2021][全集][动画]/01.mp4']]
    ] },
    '8eafabe631e34bedb96d9d8a391bb438': { kind: 'tv', works: [
      ['我的青春恋爱物语果然有问题', 'tv', 1, 0.9, ['我的青春恋爱物语果然有问题1-3季/我的青春恋爱物语果然有问题 やはり俺の青春ラブコメはまちがっている。 2013/']],
      ['我的青春恋爱物语果然有问题', 'tv', 2, 0.9, ['我的青春恋爱物语果然有问题1-3季/我的青春恋爱物语果然有问题第二季/[LKSUB][Yahari Ore no Seishun Love Come wa Machigatteiru. Zoku][01][GB][720P][MP4].mp4']],
      ['我的青春恋爱物语果然有问题', 'tv', 3, 0.9, ['我的青春恋爱物语果然有问题1-3季/我的青春恋爱物语果然有问题第三季完/']]
    ] },
    '8fb05fd2b07f4ce3a20300cc82db41cb': { kind: 'tv', works: [
      ['青春期猪头少年不做兔女郎学姐的梦', 'tv', 1, 0.9, ['青春期猪头少年不做兔女郎学姐的梦 2018/[Seishun Buta Yarou wa Bunny Girl Senpai no Yume wo Minai][01][.mp4']]
    ] },
    '8fef9f17d730448a9dc9d487424f2059': { kind: 'tv', works: [
      ['青之驱魔师', 'tv', 1, 0.9, ['Q 青之驱魔师/2011.04 青之驱魔师/']],
      ['青之驱魔师 剧场版', 'movie', 0, 0.9, ['Q 青之驱魔师/2012.12 青之驱魔师 剧场版/[Moozzi2][青之驱魔师 剧场版][Movie+SP][BDRip][1920x1080][x264 4Audio MKV]/[Moozzi2] Ao No Exorcist The Movie (BD 1920x1080 x.264 4Audio).mkv']],
      ['青之驱魔师', 'tv', 2, 0.9, ['Q 青之驱魔师/2017.01 青之驱魔师 第二季 京都不净王篇/']],
      ['青之驱魔师', 'tv', 3, 0.9, ['Q 青之驱魔师/2024.01 青之驱魔师 第三季 岛根启明结社篇/']],
      ['青之驱魔师', 'tv', 4, 0.9, ['Q 青之驱魔师/2024.10 青之驱魔师 第四季 雪之尽头篇/']]
    ] },
    '909fc63e480a4da8b921282af9cfd465': { kind: 'tv', works: [
      ['一人之下', 'tv', 1, 0.75, ['一人之/一人Z下1/']],
      ['一人之下', 'tv', 2, 0.85, ['一人之/一人Z下2/']],
      ['一人之下', 'tv', 3, 0.7, ['一人之/一人Z下3/']],
      ['一人之下', 'tv', 4, 0.7, ['一人之/一人Z下4/']],
      ['一人之下', 'tv', 5, 0.7, ['一人之/5/']]
    ] },
    '90ceb873f2f04086a91efa47f9d85af9': { kind: 'movie', works: [
      ['美少女战士Cosmos 剧场版', 'movie', 0, 0.9, ['美少女战士Cosmos 剧场版/美少女战士Cosmos 剧场版 前篇.2023.1080p官方中字.mp4', '美少女战士Cosmos 剧场版/美少女战士Cosmos 剧场版 后篇.2023.1080p官方中字.mp4']]
    ] },
    '9136c0847c9c43d4a7ef9e12e3928724': { kind: 'tv', works: [
      ['如果历史是一群喵', 'tv', 1, 0.8, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 1-3季/']],
      ['如果历史是一群喵', 'tv', 2, 0.8, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 1-3季/']],
      ['如果历史是一群喵', 'tv', 3, 0.8, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 1-3季/']],
      ['如果历史是一群喵', 'tv', 4, 0.8, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 4-5季/']],
      ['如果历史是一群喵', 'tv', 5, 0.8, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 4-5季/']],
      ['如果历史是一群喵', 'tv', 6, 0.9, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 第6季/']],
      ['如果历史是一群喵', 'tv', 7, 0.9, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 第7季/']],
      ['如果历史是一群喵', 'tv', 8, 0.9, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 第8季/']],
      ['如果历史是一群喵', 'tv', 9, 0.9, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 第9季/']],
      ['如果历史是一群喵 宋辽金夏篇', 'tv', 0, 0.6, ['R如果历史是一群喵1-10季全集/如果历史是一群喵 宋辽金夏篇/']]
    ] },
    '918788a8515b49e8bbf8c9c127cbf9ca': { kind: 'tv', suspect: '标题声称全23集，树中仅8集且集号不连续', works: [
      ['86 -不存在的战区 (2021)', 'tv', 1, 0.9, ['86 -不存在的战区 (2021) 全23集 日语中字 日漫/[Sakurato] 86—Eitishikkusu— [01v2][AVC-8bit 1080p@60FPS AAC][CHS].mp4']]
    ] },
    '91d68601f41f4b10afc43d8b47480bb1': { kind: 'tv', works: [
      ['喂！蜻蜓', 'tv', 1, 0.8, ['W-喂！蜻蜓（2024）1080p/']]
    ] },
    '91de234e261746d28c94bcd6443ef5e7': { kind: 'movie', works: [
      ['打，打个大西瓜', 'movie', 0, 0.9, ['打个大西瓜/打，打个大西瓜.mp4']]
    ] },
    '929f65ec65064562a2417b79140fa6a3': { kind: 'movie', works: [
      ['冰川时代 1', 'movie', 0, 0.85, ['[冰川时代 1~5][喜剧/1.rmvb']],
      ['冰川时代 2', 'movie', 0, 0.85, ['[冰川时代 1~5][喜剧/2.rmvb']],
      ['冰川时代 3', 'movie', 0, 0.85, ['[冰川时代 1~5][喜剧/3.rmvb']],
      ['冰川时代 4', 'movie', 0, 0.85, ['[冰川时代 1~5][喜剧/4.rmvb']],
      ['冰川时代 5', 'movie', 0, 0.85, ['[冰川时代 1~5][喜剧/5.mp4']]
    ] },
    '929f78ada44c4c68bb6ad85652cebb16': { kind: 'tv', works: [
      ['刀剑神域', 'tv', 1, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 S1 (SAO+ALO)/']],
      ['刀剑神域', 'tv', 2, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 S2 (GGO+新ALO)/']],
      ['刀剑神域', 'tv', 3, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 S3 (爱丽丝篇)/']],
      ['刀剑神域 Extra Edition', 'tv', 0, 0.85, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 OVA/Extra Edition (2013).mp4']],
      ['刀剑神域 无星之夜的咏叹调', 'movie', 0, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 剧场版/刀剑神域 无星之夜的咏叹调/进击篇 无星之夜的咏叹调 [BDRip][AVC_AAC][1080P][CHS].mp4']],
      ['刀剑神域 序列之争', 'movie', 0, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 剧场版/刀剑神域 序列之争/序列之争 (2017).mp4']],
      ['刀剑神域外传 Gun Gale Online', 'tv', 1, 0.9, ['2012.刀剑神域.1-3季+OVA+剧场版+外传.1080p/刀剑神域 外传Gun Gale Online/刀剑神域外传 Gun Gale Online（01）.mp4']]
    ] },
    '934a4510a1ed49408451663bc0afca50': { kind: 'movie', works: [
      ['妙先生', 'movie', 0, 0.9, ['【动漫】妙先生 (2020)/妙先生.Mr.Miao.2020.2160p.HQ.WEB-DL.H265.AAC-OurTV.mp4']]
    ] },
    '93c85a173e434070abaef16c6768c5a3': { kind: 'tv', works: [
      ['监狱学园', 'tv', 1, 0.9, ['监狱学园系列/动漫版.2015/S01E02.mp4']],
      ['监狱学园 真人版', 'tv', 1, 0.9, ['监狱学园系列/真人版.2015/S01E01.1080p.AMZN.WEBRip.CHS-HAN@CHAOSPACE.mp4']],
      ['OAD：疯狂的蜡.2016.720p.中字.mp4', 'movie', 0, 0.85, ['监狱学园系列/OAD：疯狂的蜡.2016.720p.中字.mp4']]
    ] },
    '93df6b6221fc471d806cccc77b86bc43': { kind: 'movie', works: [
      ['普罗米亚', 'movie', 0, 0.9, ['普罗米亚.2019/普罗米亚.mp4']]
    ] },
    '9422d4f0fa2e4b91b83d2b5410ae554f': { kind: 'tv', works: [
      ['夏目友人帐', 'tv', 1, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐第1季/']],
      ['夏目友人帐', 'tv', 2, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐第2季/']],
      ['夏目友人帐', 'tv', 3, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 第3季/']],
      ['夏目友人帐', 'tv', 4, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 第4季/']],
      ['夏目友人帐', 'tv', 5, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 第5季/']],
      ['夏目友人帐', 'tv', 6, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 第6季/']],
      ['夏目友人帐', 'tv', 7, 0.9, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 第七季/']],
      ['夏目友人帐 OVA', 'tv', 0, 0.85, ['夏目友人帐S01-S07季全集+OVA+特别篇 日语中字/夏目友人帐 OVA/']]
    ] },
    '948f521de10b4077ab6d9af84153ec60': { kind: 'tv', works: [
      ['游戏王 朝日版', 'tv', 1, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S01 游戏王 朝日版/']],
      ['游戏王 DM', 'tv', 2, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S02 游戏王 DM/']],
      ['游戏王 GX', 'tv', 3, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S03 游戏王 GX/']],
      ['游戏王 5DS', 'tv', 4, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S04 游戏王 5DS/']],
      ['游戏王 ZEXAL', 'tv', 5, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S05 游戏王 ZEXAL/']],
      ['游戏王 ARC-V', 'tv', 6, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S06 游戏王 ARC-V/']],
      ['游戏王 VRAINS', 'tv', 7, 0.9, ['1998.游戏王.1-7季+剧场版+漫画.1080p/S07 游戏王 VRAINS/']]
    ] },
    '94f82cac71a44689a7ec72e821261524': { kind: 'tv', works: [
      ['派对浪客诸葛孔明', 'tv', 1, 0.8, ['[完结][P对浪客诸葛孔明][]/07.[].mp4']]
    ] },
    '94fb33c01c7d4024b544417c5371230b': { kind: 'tv', works: [
      ['四月一日灵异事件簿', 'tv', 1, 0.9, ['四月一日灵异事件簿 2季全 1080P+剧场+OVA/四月一日灵异事件簿 Season 01/']],
      ['四月一日灵异事件簿', 'tv', 2, 0.9, ['四月一日灵异事件簿 2季全 1080P+剧场+OVA/四月一日灵异事件簿 Season 02/']],
      ['四月一日灵异事件簿 OVA', 'tv', 0, 0.85, ['四月一日灵异事件簿 2季全 1080P+剧场+OVA/四月一日灵异事件簿 OVA/']],
      ['剧场版：仲夏夜之梦 (2005) 1080P', 'movie', 0, 0.9, ['四月一日灵异事件簿 2季全 1080P+剧场+OVA/剧场版：仲夏夜之梦 (2005) 1080P/[UQW] xxxHOLiC Movie꞉ Manatsu no Yoru no Yume [BDRip 1080p AVC-YUV420P10 FLAC].mkv']]
    ] },
    '95d607a7379d43d5918acf395b3c75e2': { kind: 'movie', works: [
      ['皮卡丘', 'movie', 0, 0.7, ['皮卡丘/1.mp4']]
    ] },
    '96a93fae14c3450196dea03e22e631b3': { kind: 'tv', works: [
      ['别当欧尼酱了！', 'tv', 1, 0.9, ['B-别当欧尼酱了！/01.mp4']]
    ] },
    '97447e62fe254a4e9a641cf2aae19008': { kind: 'tv', works: [
      ['猫眼三姐妹', 'tv', 1, 0.9, ['54.MY丨猫眼三姐妹1-2季/猫眼三姐妹第一季（1983）/']],
      ['猫眼三姐妹', 'tv', 2, 0.9, ['54.MY丨猫眼三姐妹1-2季/猫眼三姐妹第二季（1984）/']]
    ] },
    '97e5beba53d94e7eb13e67d07c3e24d9': { kind: 'tv', works: [
      ['物语系列 怪物季', 'tv', 1, 0.8, ['W 物语系列.怪物季1080日语中字2024/01.mp4']]
    ] },
    _legalEvPick: 0
  },
  'batch-061': {
    '983fc98de737465b8a0f3333664b40e0': { kind: 'tv', works: [
      ['大白！', 'tv', 1, 0.9, ['大白/Baymax!+S01E01.VINEnc.mp4']]
    ] },
    '986b283e7da0495f82411d98d6bcc8c2': { kind: 'movie', works: [
      ['猫的报恩', 'movie', 0, 0.9, ['猫的报恩.2002.国粤日三语.中日特效字幕/猫的报恩.2002.BluRay.1080P.H265.10bit.国粤日三语.中日特效字幕.mp4']]
    ] },
    '989f589998a94606bdb33c01c2d95731': { kind: 'tv', works: [
      ['白兔糖', 'tv', 1, 0.9, ['白兔糖.2011.动画版.11集全.1080P.高清收藏版.外挂中日字幕【豆瓣9.1】/[Kamigami] Usagi Drop - 01 (BDRip 1920x1080 x264 FLAC).mkv']]
    ] },
    '98a328b9bdbc487bbcf7a1978b0dfb75': { kind: 'tv', works: [
      ['虚构推理', 'tv', 1, 0.9, ['虚构推理/第一季/']],
      ['虚构推理', 'tv', 2, 0.9, ['虚构推理/第二季/']]
    ] },
    '98ab2acbcec94c78b86ff8663a5bed3d': { kind: 'movie', works: [
      ['未麻的部屋', 'movie', 0, 0.9, ['未麻的部屋 (1998) 1080p BDRip 特效字幕/Perfect.Blue.1998.REPACK.1080p.BluRay.x264.DTS-WiKi.mkv']]
    ] },
    '98c7c64103ee44fe8360c727e8b412b1': { kind: 'tv', works: [
      ['秘密关卡 Secret Level', 'tv', 1, 0.9, ['秘密关卡 Secret Level/Secret Level S01E01 Dungeons  Dragons The Queens Cradle 1080p XZYS.mp4']]
    ] },
    '98fad806dda44b67871eb330c4da7a78': { kind: 'tv', works: [
      ['堀与宫村', 'tv', 1, 0.9, ['堀与宫村/01.mp4']]
    ] },
    '991a69222f7147c5bfc7805a4d3110bd': { kind: 'tv', works: [
      ['生物突击队 Creature Commandos', 'tv', 1, 0.9, ['生物突击队 Creature Commandos/creature.commandos.s01e01.1080p中英字幕.mp4']]
    ] },
    '991c2848c24f4479926bf2cbf1cfcea6': { kind: 'tv', works: [
      ['来自深渊', 'tv', 1, 0.9, ['[来自深渊_Made in Abyss][第01-13话][BDRip_1080p_AVC]/[Airota][Made in Abyss][01][BDRip 1080p AVC AAC][CHS].mp4']]
    ] },
    '998b3b985c354484bd38f03b6b22ef1d': { kind: 'tv', works: [
      ['冥王', 'tv', 1, 0.9, ['冥王（2023）1080p/01.mp4']]
    ] },
    '998d441cf19e4f7f874e174499f5769e': { kind: 'tv', works: [
      ['搞笑漫画日和', 'tv', 1, 0.9, ['搞笑漫画日和 1-4（2005）/搞笑漫画日和第一季/']],
      ['搞笑漫画日和', 'tv', 2, 0.9, ['搞笑漫画日和 1-4（2005）/搞笑漫画日和第二季/']],
      ['搞笑漫画日和', 'tv', 3, 0.9, ['搞笑漫画日和 1-4（2005）/搞笑漫画日和第三季/']],
      ['搞笑漫画日和', 'tv', 4, 0.9, ['搞笑漫画日和 1-4（2005）/搞笑漫画日和第四季/']]
    ] },
    '99e56a1d8c604461a7f8e57a5efbd361': { kind: 'tv', works: [
      ['黑之契约者', 'tv', 1, 0.9, ['黑之契约者（1-2季全）/S01/']],
      ['黑之契约者', 'tv', 2, 0.9, ['黑之契约者（1-2季全）/S02/']],
      ['黑之契约者 OVA', 'tv', 0, 0.85, ['黑之契约者（1-2季全）/OVA/']]
    ] },
    '9a043b40c8d2496e845458b1224b7a7c': { kind: 'tv', works: [
      ['间谍过家家', 'tv', 1, 0.9, ['间谍过家家S01-S02全集 1080P 内嵌简日特效字幕/第一季 1-25集 1080P 简日特效字幕（完）/']],
      ['间谍过家家', 'tv', 2, 0.9, ['间谍过家家S01-S02全集 1080P 内嵌简日特效字幕/第二季 26-37集 1080P 繁体字幕 全12集/']],
      ['劇場版 SPY×FAMILY CODE_ White', 'movie', 0, 0.9, ['间谍过家家S01-S02全集 1080P 内嵌简日特效字幕/劇場版 SPY×FAMILY CODE_ White/']]
    ] },
    '9a6c1ca32e394fd1befde2d6cc5d924b': { kind: 'tv', works: [
      ['地狱乐', 'tv', 1, 0.9, ['2023 地狱乐 地獄楽/08.mp4']]
    ] },
    '9b18f63fd9d6471091d50f3411f359e1': { kind: 'tv', works: [
      ['最强阴阳师的异世界转生记', 'tv', 1, 0.9, ['Z-最强阴阳师的异世界转生记/01.mp4']]
    ] },
    '9c26932663374fd99a562c80a1baf925': { kind: 'tv', works: [
      ['卡片战斗先导者 Divinez', 'tv', 1, 0.85, ['K 卡片战斗先导者 Divinez 第二季 [2024]/s1.中字[13集已完结]/']],
      ['卡片战斗先导者 Divinez 第二季', 'tv', 2, 0.9, ['K 卡片战斗先导者 Divinez 第二季 [2024]/[ANi] 卡片戰鬥!! 先導者 Divinez 第二季 - 01 [1080P][Baha][WEB-DL][AAC AVC][CHT].mp4']]
    ] },
    '9cda28a6da7848fdb31d37568cc03a81': { kind: 'tv', works: [
      ['幻灭 Disenchantment', 'tv', 1, 0.9, ['H 幻灭 Disenchantment 1~5 完结/S01/']],
      ['幻灭 Disenchantment', 'tv', 2, 0.9, ['H 幻灭 Disenchantment 1~5 完结/S02/']],
      ['幻灭 Disenchantment', 'tv', 3, 0.9, ['H 幻灭 Disenchantment 1~5 完结/S03/']],
      ['幻灭 Disenchantment', 'tv', 4, 0.9, ['H 幻灭 Disenchantment 1~5 完结/S04/']],
      ['幻灭 Disenchantment', 'tv', 5, 0.9, ['H 幻灭 Disenchantment 1~5 完结/S05/']]
    ] },
    '9ce0c4f1230d440ba5f75fd9a5af6a7d': { kind: 'movie', works: [
      ['僵尸新娘', 'movie', 0, 0.9, ['僵尸新娘.2005/Corpse Bride.2005.BD1080p.国英粤三语.中英双字.mp4']]
    ] },
    '9d51e93675614d5aac8c3f5bb5a5986a': { kind: 'tv', works: [
      ['爆炸猫 Exploding Kittens', 'tv', 1, 0.9, ['爆炸猫 Exploding Kittens/01.mp4']]
    ] },
    '9d94092492b64693bff768e3082a7ba9': { kind: 'tv', works: [
      ['多罗罗', 'tv', 1, 0.9, ['多罗罗2019版/01.mp4']]
    ] },
    '9e36029c4da44060b4f9e2e9483ce8c3': { kind: 'movie', works: [
      ['灌篮高手 The First Slam Dunk', 'movie', 0, 0.9, ['2022.灌篮高手 The First Slam Dunk/国语中字.1080P.mp4', '2022.灌篮高手 The First Slam Dunk/日语中字.1080P.mp4']]
    ] },
    '9e8677f033534bc8ba80876300eedc24': { kind: 'tv', works: [
      ['超超超超超喜欢你的100个女朋友', 'tv', 1, 0.9, ['超超超超超喜欢你的100个女朋友1080日语中字/01.mp4']]
    ] },
    '9ee397bb0a2b470992ecc40be400493d': { kind: 'tv', works: [
      ['异度侵入', 'tv', 1, 0.85, ['异度侵入（2020）/01.mp4']]
    ] },
    'a10c72dc9fce45509fc5c49c4e26a1ab': { kind: 'tv', works: [
      ['尼尔：机械纪元', 'tv', 1, 0.85, ['尼尔：机械纪元/S1/S01E01 - 1080p.Blu-ray Rip.FLAC.H.265.mkv']],
      ['尼尔：机械纪元', 'tv', 2, 0.6, ['尼尔：机械纪元/尼尔：机械纪元13.mp4']]
    ] },
    'a1b7bbe34286442c94838d3559ea6e85': { kind: 'tv', works: [
      ['全职猎人', 'tv', 1, 0.9, ['[全职猎人 TV+OVA+剧场版][1999][完结][动画]/57_DVDRip_.rmvb']],
      ['全职猎人 OVA1', 'tv', 0, 0.7, ['[全职猎人 TV+OVA+剧场版][1999][完结][动画]/OVA1/']],
      ['全职猎人 OVA2', 'tv', 0, 0.7, ['[全职猎人 TV+OVA+剧场版][1999][完结][动画]/OVA2/']],
      ['全职猎人 OVA3', 'tv', 0, 0.7, ['[全职猎人 TV+OVA+剧场版][1999][完结][动画]/OVA3/']]
    ] }
  },
  'batch-062': {
    'a1f1d797e04549cba189bc20c7cbaa2b': { kind: 'tv', works: [
      ['村井之恋', 'tv', 1, 0.9, ['村井之恋/01.mp4']]
    ] },
    'a2060e2aae404ec1924aa81abaacd6cd': { kind: 'tv', works: [
      ['百妖谱', 'tv', 1, 0.9, ['百妖谱 1-4季全集 国漫 奇幻 古装 治愈/百妖谱 第一季/']],
      ['百妖谱', 'tv', 2, 0.9, ['百妖谱 1-4季全集 国漫 奇幻 古装 治愈/百妖谱 第二季/']],
      ['百妖谱', 'tv', 3, 0.9, ['百妖谱 1-4季全集 国漫 奇幻 古装 治愈/百妖谱 第三季（京师篇）/']],
      ['百妖谱', 'tv', 4, 0.9, ['百妖谱 1-4季全集 国漫 奇幻 古装 治愈/百妖谱 第四季（司府篇）/']]
    ] },
    'a20c5c7346464e95962f3daad2ad0f25': { kind: 'movie', works: [
      ['崖上的波妞', 'movie', 0, 0.9, ['崖上的波妞/豆瓣高分电影 [崖上的波妞 2008] [TV版独享4K画质].mkv']]
    ] },
    'a21dba4fba3747eebbe3f8804be45a20': { kind: 'tv', works: [
      ['放学后少年花子君', 'tv', 1, 0.9, ['放课后少年花子君/01.mp4']]
    ] },
    'a2460309c2fc4fc3aa429891353d1ddb': { kind: 'tv', works: [
      ['马男波杰克', 'tv', 1, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/S01/']],
      ['马男波杰克', 'tv', 2, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/S02/']],
      ['马男波杰克', 'tv', 3, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/S03/']],
      ['马男波杰克', 'tv', 4, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/马男波杰克 第四季 BoJack Horseman Season 4 2017/']],
      ['马男波杰克', 'tv', 5, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/S05/']],
      ['马男波杰克', 'tv', 6, 0.9, ['马男波杰克流媒体1080全6季内嵌双语字幕/S06/']]
    ] },
    'a2679db5e53e4bf58af3ce651457ce4d': { kind: 'tv', works: [
      ['西游记 (1999) 动画版', 'tv', 1, 0.9, ['西游记 (1999) 动画版 4K/Journey to the West Legends of the Monkey King 1999 E01 WEB-DL 4K H264 AAC-Dave.mp4']]
    ] },
    'a280f573142c40fa972b6b3294b1eeb0': { kind: 'tv', works: [
      ['命运石之门', 'tv', 1, 0.9, ['命运石之门 2季全 1080P + 剧场 + 短片/命运石之门 S1(2011) 1080P/']],
      ['命运石之门 0', 'tv', 2, 0.9, ['命运石之门 2季全 1080P + 剧场 + 短片/命运石之门 0 S2(2018) 1080P/']],
      ['命运石之门剧场版：负荷领域的既视感 (2013) 1080P', 'movie', 0, 0.9, ['命运石之门 2季全 1080P + 剧场 + 短片/命运石之门剧场版：负荷领域的既视感 (2013) 1080P/']],
      ['命运石之门23β：境界面上的缺失之环 (2015) 1080P', 'tv', 0, 0.6, ['命运石之门 2季全 1080P + 剧场 + 短片/命运石之门23β：境界面上的缺失之环 (2015) 1080P/']],
      ['命运石之门 聪明睿智的认知计算 (2014) 1080P', 'movie', 0, 0.6, ['命运石之门 2季全 1080P + 剧场 + 短片/命运石之门 聪明睿智的认知计算 (2014) 1080P/']]
    ] },
    'a2cb60e8537949ceb24ce55f922a0d27': { kind: 'tv', works: [
      ['超星神格兰赛沙', 'tv', 1, 0.9, ['C.超星神格兰赛沙 51集全【完结】/01.mp4']]
    ] },
    'a3ae3ed9e9c44d03be1b7497368b1623': { kind: 'movie', works: [
      ['无敌破坏王 1', 'movie', 0, 0.8, ['无敌破坏王 1-2/1.mp4']],
      ['无敌破坏王 2', 'movie', 0, 0.8, ['无敌破坏王 1-2/2.mkv']]
    ] },
    'a3f746ecc4674d5b8a1e7e2fff1e2b25': { kind: 'tv', works: [
      ['非人哉', 'tv', 1, 0.85, ['[非人哉][2018][全集][动画]/01.mp4']]
    ] },
    'a401289f33af4fb7919c1baa8bd76a2a': { kind: 'tv', works: [
      ['魔法少女小圆', 'tv', 1, 0.9, ['魔法少女小圆4K画质【TV+剧场版+外传】/TV/']],
      ['魔法少女小圆 剧场版', 'movie', 0, 0.9, ['魔法少女小圆4K画质【TV+剧场版+外传】/剧场版/[MAI] Puella Magi Madoka Magica Movie 1 Beginnings [Ma10p_2160p][x265_DTS-HD_ass].mkv', '魔法少女小圆4K画质【TV+剧场版+外传】/剧场版/[MAI] Puella Magi Madoka Magica Movie 2 Eternal [Ma10p_2160p][x265_DTS-HD_ass].mkv', '魔法少女小圆4K画质【TV+剧场版+外传】/剧场版/[MAI] Puella Magi Madoka Magica Movie 3 Rebellion [Ma10p_2160p][x265_DTS-HD_ass].mkv']],
      ['魔法少女小圆 外传 2019', 'tv', 0, 0.6, ['魔法少女小圆4K画质【TV+剧场版+外传】/外传/2019/']],
      ['魔法少女小圆 外传 2021', 'tv', 0, 0.6, ['魔法少女小圆4K画质【TV+剧场版+外传】/外传/2021/']]
    ] },
    'a42a048df0004d1993617fd13520caa1': { kind: 'tv', works: (function () {
      const arr = [];
      for (let s = 1; s <= 17; s++) arr.push([['恶搞之家', 'tv', s, 0.9, ['恶G之家/恶搞之家：第' + s + '季/']]]);
      arr.push([['恶搞之家', 'tv', 18, 0.9, ['恶G之家/第18季/']]]);
      arr.push([['恶搞之家', 'tv', 19, 0.9, ['恶G之家/第19季/']]]);
      arr.push([['恶搞之家', 'tv', 20, 0.9, ['恶G之家/20季/']]]);
      arr.push([['恶搞之家', 'tv', 21, 0.9, ['恶G之家/21季/']]]);
      arr.push([['恶搞之家', 'tv', 22, 0.9, ['恶G之家/22/']]]);
      return arr.flat();
    })() },
    'a4fa4fc2430e44a290b9dd6ba2570fc7': { kind: 'tv', works: [
      ['剑风传奇', 'tv', 1, 0.9, ['剑风传奇系列/剑风传奇.1997/S01E21.1080p.NF.WEBRip.CHS-HAN@CHAOSPACE.mp4']],
      ['剑风传奇2016版', 'tv', 1, 0.9, ['剑风传奇系列/[动漫]剑风传奇2016版 1-2部/S01/']],
      ['剑风传奇2016版', 'tv', 2, 0.9, ['剑风传奇系列/[动漫]剑风传奇2016版 1-2部/S02/']],
      ['[动漫]剑风传奇 黄金时代篇 1-3部', 'movie', 0, 0.9, ['剑风传奇系列/[动漫]剑风传奇 黄金时代篇 1-3部/第1部：霸王之卵.2012.1080p.BluRay.CHS-HAN.CHAOSPACE.mp4', '剑风传奇系列/[动漫]剑风传奇 黄金时代篇 1-3部/第2部：多尔多雷攻略.2012.1080p.BluRay.CHS-HAN.CHAOSPACE.mp4', '剑风传奇系列/[动漫]剑风传奇 黄金时代篇 1-3部/第3部：降临.2013.1080p.BluRay.CHS-HAN.CHAOSPACE.mp4']],
      ['剑风传奇 黄金时代篇.2022', 'tv', 0, 0.6, ['剑风传奇系列/剑风传奇 黄金时代篇.2022/']]
    ] },
    'a59fd7d67ca84533a5d9092e5d1a9b22': { kind: 'tv', works: [
      ['东京复仇者', 'tv', 1, 0.9, ['东京复仇者1-3/[东京卍复仇者][2021][全集][动画]/']],
      ['东京复仇者', 'tv', 2, 0.75, ['东京复仇者1-3/D-东京复仇者2/']],
      ['东京复仇者', 'tv', 3, 0.9, ['东京复仇者1-3/东京复仇者 第三季 天竺篇（2023）/']]
    ] },
    'a62078ab472242ff99517eb23b674f56': { kind: 'tv', works: [
      ['金牌得主', 'tv', 1, 0.9, ['金牌/Medalist.S01E01.2025.1080p.DSNP.WEB-DL.H264.AAC_XZYS.mp4']]
    ] },
    'a63d39c61bbb4d8f8a88b002baf9828b': { kind: 'tv', works: [
      ['完美世界', 'tv', 1, 0.9, ['完丨美世界/第01话.mp4']]
    ] },
    'a726f0795ca7426eb7ddc75b0aa362f1': { kind: 'tv', works: [
      ['吹牛大王历险记', 'tv', 1, 0.6, ['C.吹牛大王历险记【完结】/1.mkv', 'C.吹牛大王历险记【完结】/2.mkv']]
    ] },
    'a741fe965b1e492ab126b7d4e5122c26': { kind: 'tv', works: [
      ['鬼灯的冷彻', 'tv', 1, 0.9, ['鬼灯的冷彻 1-2季/1/']],
      ['鬼灯的冷彻', 'tv', 2, 0.9, ['鬼灯的冷彻 1-2季/2/']]
    ] },
    'a7aec7872415471d84aa39d7ea069c44': { kind: 'tv', works: [
      ['忧国的莫里亚蒂', 'tv', 1, 0.7, ['忧国的莫里亚蒂 1-2季/01.mp4']],
      ['忧国的莫里亚蒂', 'tv', 2, 0.6, ['忧国的莫里亚蒂 1-2季/13.mp4']]
    ] },
    'a8095c1e22d244bc874124262b9213de': { kind: 'tv', works: [
      ['狐妖小红娘', 'tv', 1, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S01.沙狐篇/']],
      ['狐妖小红娘', 'tv', 2, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S02.王权篇/']],
      ['狐妖小红娘', 'tv', 3, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S03.红月篇/']],
      ['狐妖小红娘', 'tv', 4, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S04.千颜篇/']],
      ['狐妖小红娘', 'tv', 5, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S05.南国篇/']],
      ['狐妖小红娘', 'tv', 6, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S06.竹业篇/']],
      ['狐妖小红娘', 'tv', 7, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S07.尾生篇/']],
      ['狐妖小红娘', 'tv', 8, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S08.金晨曦篇/']],
      ['狐妖小红娘', 'tv', 9, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S09.沐天城篇/']],
      ['狐妖小红娘', 'tv', 10, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S10.两生花篇/']],
      ['狐妖小红娘', 'tv', 11, 0.9, ['狐妖小红娘 1-11季全集 国漫 喜剧 奇幻/S11.无暮篇（2023）/']]
    ] },
    'a82eda34643242b7b658ea80ceb10c7a': { kind: 'tv', works: [
      ['葬送的芙莉莲', 'tv', 1, 0.9, ['葬送的芙莉莲/[ANi] 葬送的芙莉蓮 - 01 [1080P][Baha][WEB-DL][AAC AVC][CHT].mp4']]
    ] },
    'a861412e07764197aaad90b68ca8b00d': { kind: 'movie', works: [
      ['天气之子', 'movie', 0, 0.9, ['天气之子/1.mp4']]
    ] },
    'a897ac28eaba4507acfd5d308175da4f': { kind: 'tv', works: [
      ['布鲁伊', 'tv', 1, 0.9, ['布鲁伊1-3季 动画 1080P/S01/']],
      ['布鲁伊', 'tv', 2, 0.9, ['布鲁伊1-3季 动画 1080P/S02/']],
      ['布鲁伊', 'tv', 3, 0.9, ['布鲁伊1-3季 动画 1080P/S03/']]
    ] },
    'a8a6ce75b6f34f1f9ac62fd478a01693': { kind: 'tv', works: [
      ['全职法师', 'tv', 1, 0.9, ['Q-全职法师1-6/全职法师 第1季/']],
      ['全职法师', 'tv', 2, 0.9, ['Q-全职法师1-6/全职法师 第2季/']],
      ['全职法师', 'tv', 3, 0.9, ['Q-全职法师1-6/全职法师 第3季/']],
      ['全职法师', 'tv', 4, 0.9, ['Q-全职法师1-6/全职法师 第4季/']],
      ['全职法师', 'tv', 5, 0.9, ['Q-全职法师1-6/全职法师 第5季/']],
      ['全职法师', 'tv', 6, 0.9, ['Q-全职法师1-6/全职法师 第6季/']]
    ] },
    'a9002754c6654d4faeea4dcb0aca5a96': { kind: 'tv', works: [
      ['彻夜之歌', 'tv', 1, 0.9, ['彻夜之歌 2022/[XKsub][Yofukashi no Uta][01][CHS_JAP][1080P][WEBrip][MP4].mp4']]
    ] }
  },
  'batch-063': {
    'a946fa496d1649c48ba239158cc0026d': { kind: 'tv', works: [
      ['画江湖之不良人', 'tv', 1, 0.9, ['画江湖之不良人1-6季+真人版/S01.1080P/']],
      ['画江湖之不良人', 'tv', 2, 0.9, ['画江湖之不良人1-6季+真人版/S02.1080P/']],
      ['画江湖之不良人', 'tv', 3, 0.9, ['画江湖之不良人1-6季+真人版/S03.1080P/']],
      ['画江湖之不良人', 'tv', 4, 0.9, ['画江湖之不良人1-6季+真人版/S04.1080P/']],
      ['画江湖之不良人', 'tv', 5, 0.9, ['画江湖之不良人1-6季+真人版/S05.4K/']],
      ['画江湖之不良人', 'tv', 6, 0.9, ['画江湖之不良人1-6季+真人版/s06/']],
      ['画江湖之不良人 真人版', 'tv', 1, 0.7, ['画江湖之不良人1-6季+真人版/真人版/B-不L人/S1/']],
      ['画江湖之不良人 真人版', 'tv', 2, 0.7, ['画江湖之不良人1-6季+真人版/真人版/B-不L人/S2/']]
    ] },
    'aac9a75d583c408498b1a9aebf17cceb': { kind: 'tv', works: [
      ['日常', 'tv', 1, 0.9, ['日常 (2011) 1080P/《日常》第1话_高清 1080P+.mp4']]
    ] },
    'aadff162ebfa4986aa125c2cf7728ba2': { kind: 'tv', works: [
      ['眷思量', 'tv', 1, 0.7, ['J-眷思量 1-2  1080p/01.mp4']]
    ] },
    'ab30583efb094e099e036e442ee4e539': { kind: 'tv', works: [
      ['日常', 'tv', 1, 0.9, ['日常][2011][全集][动画]/01.mp4']]
    ] },
    'ab9b62b7ff5144789f49a1349454410a': { kind: 'movie', works: [
      ['侧耳倾听', 'movie', 0, 0.9, ['侧耳倾听/侧耳倾听.mkv']]
    ] },
    'abe8b65d739243a2bdb53db9653b1626': { kind: 'tv', works: [
      ['恶魔人 哭泣之子', 'tv', 1, 0.9, ['恶魔人 哭泣之子 Devilman Crybaby (2018) 【豆瓣：8.9分】/[Netflix] DEVILMAN crybaby - 01 (1440x810 x264-Hi444P10 AAC).mkv']]
    ] },
    'acc952a81b25489494a3447e32fb1c61': { kind: 'tv', works: [
      ['米老鼠和唐老鸭', 'tv', 1, 0.8, ['M.米老鼠和唐老鸭高清版【完结】/米老鼠和唐老鸭/米老鼠和唐老鸭EP055.mp4']]
    ] },
    'acd9e20757a94e87afcbdc350474b1cc': { kind: 'movie', works: [
      ['2019剧场版 大雄的月球探险记.中日双语.1920X1080.HDTVrip-幻月字幕组.mp4', 'movie', 0, 0.85, ['多拉A梦剧场版/2019剧场版 大雄的月球探险记.中日双语.1920X1080.HDTVrip-幻月字幕组.mp4']],
      ['伴我同行2.日语中字.mp4', 'movie', 0, 0.85, ['多拉A梦剧场版/伴我同行2.日语中字.mp4']],
      ['大雄的地球交响乐[1080P][AVC][GB_JP][MP4].mp4', 'movie', 0, 0.85, ['多拉A梦剧场版/大雄的地球交响乐[1080P][AVC][GB_JP][MP4].mp4']],
      ['大雄的新恐龙2020.mp4', 'movie', 0, 0.85, ['多拉A梦剧场版/大雄的新恐龙2020.mp4']],
      ['大雄的宇宙小战争.mp4', 'movie', 0, 0.85, ['多拉A梦剧场版/大雄的宇宙小战争.mp4']]
    ] },
    'ada8ea3fd2bc46cbac25d9ee7b182361': { kind: 'movie', works: [
      ['夏日幽灵', 'movie', 0, 0.9, ['夏日幽灵 (2021) 1080p BDRip 内封简繁日/[Nekomoe kissaten] Summer Ghost [Movie][BDRip 1080p HEVC-10bit AACx2 ASSx3].mkv']]
    ] },
    'ade91ba6965c48eebbedeba3bb78d155': { kind: 'movie', works: [
      ['画江湖之天罡', 'movie', 0, 0.9, ['H-画江湖之天罡/画4K.mkv']]
    ] },
    'ae732b7128b74df88b59c5de23b5773f': { kind: 'tv', works: [
      ['更衣人偶坠入爱河', 'tv', 1, 0.9, ['更衣人偶坠入爱河/01.mp4']]
    ] },
    'ae81329f85b24a389a41bac9ac886100': { kind: 'movie', works: [
      ['第一章 俯瞰风景.2007.1080p.日语双字幕.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第一章 俯瞰风景.2007.1080p.日语双字幕.mp4']],
      ['第二章 杀人考察（前）.2007.1080p.日语双字幕.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第二章 杀人考察（前）.2007.1080p.日语双字幕.mp4']],
      ['第三章 痛觉残留.2008.1080p.特效日语中字.华盟字幕社&品如压制组.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第三章 痛觉残留.2008.1080p.特效日语中字.华盟字幕社&品如压制组.mp4']],
      ['第四章 伽蓝之洞.2008.1080p.日语双字幕.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第四章 伽蓝之洞.2008.1080p.日语双字幕.mp4']],
      ['第五章 矛盾螺旋.2008.1080p.日语双字幕.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第五章 矛盾螺旋.2008.1080p.日语双字幕.mp4']],
      ['第六章 忘却录音.2008.1080p.特效日语中字.华盟字幕社&品如压制组.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第六章 忘却录音.2008.1080p.特效日语中字.华盟字幕社&品如压制组.mp4']],
      ['第七章 杀人考察（后）.2009.1080p.特效日语中字.华盟字幕社&品如压制组.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/第七章 杀人考察（后）.2009.1080p.特效日语中字.华盟字幕社&品如压制组.mp4']],
      ['终章 空之境界.2010.1080p.特效日语中字.华盟字幕社&品如压制组.mp4', 'movie', 0, 0.9, ['[动漫]空之境界系列/电影版 1-8章/终章 空之境界.2010.1080p.特效日语中字.华盟字幕社&品如压制组.mp4']],
      ['剧场版：未来福音 正片', 'movie', 0, 0.85, ['[动漫]空之境界系列/剧场版：未来福音+番外.2013/正片.mp4']],
      ['Extra chorus（番外）.mp4', 'movie', 0, 0.85, ['[动漫]空之境界系列/剧场版：未来福音+番外.2013/Extra chorus（番外）.mp4']]
    ] },
    'aef5403450a642d49bd9fa35ca0d9080': { kind: 'tv', works: [
      ['福星小子', 'tv', 1, 0.85, ['福星小子【TV (1981) + OVA + 新版（2022年）】/TV (1981) /']],
      ['福星小子 OVA', 'tv', 0, 0.7, ['福星小子【TV (1981) + OVA + 新版（2022年）】/OVA (12S12E)_/']],
      ['新 福星小子 【2022】共23集', 'tv', 1, 0.85, ['福星小子【TV (1981) + OVA + 新版（2022年）】/新 福星小子 【2022】共23集/[Urusei Yatsura 2022][19][BIG5][1080P].mp4']],
      ['新 福星小子 第二季 【2024】', 'tv', 2, 0.85, ['福星小子【TV (1981) + OVA + 新版（2022年）】/新 福星小子 第二季 【2024】/']]
    ] },
    'af252c00118c4df5a4f49565b75e6ede': { kind: 'tv', works: [
      ['少年正义联盟', 'tv', 1, 0.9, ['[动漫]少年正义联盟 1-4季/S01/']],
      ['少年正义联盟', 'tv', 2, 0.9, ['[动漫]少年正义联盟 1-4季/S02/']],
      ['少年正义联盟', 'tv', 3, 0.9, ['[动漫]少年正义联盟 1-4季/S03/']],
      ['少年正义联盟', 'tv', 4, 0.9, ['[动漫]少年正义联盟 1-4季/S04/']]
    ] },
    'af4349634e2045f78ece1da1c43a02a2': { kind: 'tv', works: [
      ['电锯人', 'tv', 1, 0.9, ['电丨锯R/01.mp4']]
    ] },
    'afd4929b107c4e069b16310b339b2c14': { kind: 'movie', works: [
      ['大雨', 'movie', 0, 0.9, ['大雨（2024）1080p/1080p.mp4']]
    ] },
    'afe12429362d4ed6aca6b5a77a00f48a': { kind: 'tv', works: [
      ['最强阴阳师的异世界转生记', 'tv', 1, 0.9, ['2023最强阴阳师的异世界转生记/01.mp4']]
    ] },
    'b030fcdeeebf4b69afab51c761ce1fc3': { kind: 'movie', works: [
      ['言叶之庭', 'movie', 0, 0.9, ['言叶之庭/言Y之庭.The.Garden.of.Words.2013.中日双语.BluRay.1080P.甜饼字幕组.mp4']]
    ] },
    '753e2a4c7a8744868bb025347fbe3e08': { kind: 'tv', works: [
      ['亢奋', 'tv', 1, 0.9, ['KF.亢一奋.MR/S01/']],
      ['亢奋', 'tv', 2, 0.9, ['KF.亢一奋.MR/S02/']]
    ] },
    '778e43b5b1f14976afece16c7b6e6018': { kind: 'tv', works: [
      ['老爸老妈浪漫史', 'tv', 1, 0.9, ['老爸老妈#浪漫史/S01/']],
      ['老爸老妈浪漫史', 'tv', 2, 0.9, ['老爸老妈#浪漫史/S02/']],
      ['老爸老妈浪漫史', 'tv', 3, 0.9, ['老爸老妈#浪漫史/S03/']],
      ['老爸老妈浪漫史', 'tv', 4, 0.9, ['老爸老妈#浪漫史/S04/']],
      ['老爸老妈浪漫史', 'tv', 5, 0.9, ['老爸老妈#浪漫史/S05/']],
      ['老爸老妈浪漫史', 'tv', 6, 0.9, ['老爸老妈#浪漫史/S06/']],
      ['老爸老妈浪漫史', 'tv', 7, 0.9, ['老爸老妈#浪漫史/S07/']],
      ['老爸老妈浪漫史', 'tv', 8, 0.9, ['老爸老妈#浪漫史/S08/']],
      ['老爸老妈浪漫史', 'tv', 9, 0.9, ['老爸老妈#浪漫史/S09/']]
    ] },
    '77c78361f5904abfad50c3f70bba901b': { kind: 'tv', works: [
      ['雪国列车(剧版)', 'tv', 1, 0.9, ['【美剧】雪国列车.全3季+第4季更新中.中英双字.1080P/雪国列车S01/']],
      ['雪国列车(剧版)', 'tv', 2, 0.9, ['【美剧】雪国列车.全3季+第4季更新中.中英双字.1080P/雪国列车S02/']],
      ['雪国列车(剧版)', 'tv', 3, 0.9, ['【美剧】雪国列车.全3季+第4季更新中.中英双字.1080P/雪国列车S03/']],
      ['雪国列车(剧版)', 'tv', 4, 0.9, ['【美剧】雪国列车.全3季+第4季更新中.中英双字.1080P/雪国列车(剧版) 第四季 /']]
    ] },
    '784511642fae4ce5a1451adbae05ad30': { kind: 'tv', works: [
      ['30枚银币', 'tv', 1, 0.9, ['30枚硬币/S01/30枚银币.30Monedas.S01E01.1080p.WEBRip.AC3.x264.中英字幕-深影字幕组.mkv']],
      ['30枚银币', 'tv', 2, 0.9, ['30枚硬币/30枚S2/30枚银币.30Monedas.S02E01.1080p.WEBRip.AC3.x264.西英音轨.中英字幕-深影字幕组.mkv']]
    ] },
    '78fa134e6e1c445b891602f3fa1ef6ae': { kind: 'tv', works: [
      ['锦衣之下', 'tv', 1, 0.9, ['锦衣之下/锦衣之下第1集.mp4']]
    ] },
    '797917d5f6514126a7a6233bb3efc250': { kind: 'tv', works: [
      ['伪装者', 'tv', 1, 0.9, ['伪装者/EP01.2015.未删减.HD720P.X264.AAC.Mandarin.CHS.mp4']]
    ] },
    '7c67251dbb0349a48dc6ab484ab54aeb': { kind: 'tv', works: [
      ['弥留之国的爱丽丝', 'tv', 1, 0.9, ['弥留之国的爱丽丝1-3/弥留之国的爱丽丝S01/']],
      ['弥留之国的爱丽丝', 'tv', 2, 0.9, ['弥留之国的爱丽丝1-3/【日剧】弥留之国的爱丽丝.第2季.2022（完结）/']],
      ['弥留之国的爱丽丝', 'tv', 3, 0.9, ['弥留之国的爱丽丝1-3/S03/']]
    ] }
  }
};

function normLine(l) { return l.replace(/^ +/, '').replace(/ +$/, ''); }

function resolvePath(treeLines, p) {
  const pn = p.replace(/\/$/, '');
  const exact = treeLines.find(l => {
    const n = normLine(l); const nn = n.replace(/\/$/, '');
    return nn === pn;
  });
  if (exact) return normLine(exact);
  // 容错：唯一前缀匹配
  const cands = treeLines.filter(l => {
    const n = normLine(l); const nn = n.replace(/\/$/, '');
    return nn.startsWith(pn) || pn.startsWith(nn);
  });
  if (cands.length === 1 && pn.length >= 10) {
    const fixed = normLine(cands[0]);
    console.log('  [path-fixed] "' + p + '" -> "' + fixed + '"');
    return fixed;
  }
  return null;
}

const stats = [];
for (const [batchId, spec] of Object.entries(specs)) {
  const input = JSON.parse(fs.readFileSync('batches/' + batchId + '.json', 'utf8'));
  const results = [];
  let worksCount = 0, suspectCount = 0;
  const legalDist = { legal: 0, illegal: 0, suspicious: 0 };
  const matchDist = { match: 0, mismatch: 0, uncertain: 0, not_applicable: 0 };
  const missing = [];
  for (const r of input.resources) {
    const s = spec[r.id];
    if (!s) { missing.push(r.id); continue; }
    const treeLines = (r.treeText || '').split('\n');
    const works = [];
    let badPaths = [];
    for (const [t, k, sn, c, paths] of s.works) {
      const resolved = [];
      for (const p of paths) {
        const rp = resolvePath(treeLines, p);
        if (rp === null) { badPaths.push(p); }
        resolved.push(rp === null ? p : rp);
      }
      if (badPaths.length === 0) {
        works.push({ title: t, kind: k, seasonNumber: sn, confidence: c, paths: resolved });
      }
    }
    if (badPaths.length > 0) {
      console.log('PATH FAIL ' + batchId + ' ' + r.id + ' (' + r.title + '): ' + JSON.stringify(badPaths));
      process.exitCode = 2;
    }
    worksCount += works.length;
    const legal = 'legal';
    legalDist[legal]++;
    const match = 'not_applicable';
    matchDist[match]++;
    const suspectTree = s.suspect ? { reason: s.suspect } : null;
    if (suspectTree) suspectCount++;
    const legalEvidence = [];
    for (const w of works) { for (const p of w.paths) { if (legalEvidence.length < 2) legalEvidence.push(p); } }
    if (legalEvidence.length === 0) legalEvidence.push('标题: ' + r.title);
    results.push({
      shareId: r.id,
      review: {
        kind: s.kind,
        match: match,
        matchConfidence: 0,
        matchEvidence: [],
        suggestedTitle: null,
        legal: legal,
        legalConfidence: 0.9,
        legalCategory: null,
        legalEvidence: legalEvidence
      },
      works: works,
      suspectTree: suspectTree
    });
  }
  if (missing.length > 0) {
    console.log('MISSING SPECS in ' + batchId + ': ' + missing.join(','));
    process.exitCode = 2;
  }
  const out = { batchId: batchId, results: results };
  fs.writeFileSync('identified/' + batchId + '.review.json', JSON.stringify(out, null, 1), 'utf8');
  stats.push(batchId + ': ' + results.length + '条 | match分布 ' + matchDist.match + '/' + matchDist.mismatch + '/' + matchDist.uncertain + '/' + matchDist.not_applicable + ' | legal分布 ' + legalDist.legal + '/' + legalDist.illegal + '/' + legalDist.suspicious + ' | works共' + worksCount + '项 | 疑树' + suspectCount + '条');
}
console.log('DONE');
for (const l of stats) console.log(l);
