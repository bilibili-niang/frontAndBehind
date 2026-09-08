/**
 * corrections.ts: 把 judgement.json + 我的判 → corrections.json（待应用清单）
 * 数据以"逐条 verdict"形式表达，避免脚本再做选判。
 *
 * 运行（backend/apps/crossPlatformBackend 下）：
 *   npx tsx ../../../.temp/tmdb-rematch/corrections.ts
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appRequire = createRequire(path.resolve(__dirname, '../../backend/apps/crossPlatformBackend/package.json'))

const POOL = path.join(__dirname, 'pool.json')
const JUDGEMENT = path.join(__dirname, 'judgement.json')

// ---------- 我的判（逐条 id + verdict） ----------
// verdict 取值：
//   keep            — meta 已对，不动
//   clear           — 错绑，清空 tmdbMeta + 置 manualMatch=true
//   rebind          — 重绑到指定 tmdbId + 置 manualMatch=true
//   skip_collection — 合集，清空 tmdbMeta（单条装不下）
//   manual          — 证据不足，人工判
type V = 'keep' | 'clear' | 'rebind' | 'skip_collection' | 'manual'
const verdicts: Record<string, { v: V; tmdbId?: number; note: string }> = {
  // === B2_media 206 条 ===
  '2b5cb0e37da74d858b786ef22dd7d7ef': { v: 'keep', note: '无 fileTree 信息，meta 风与潮 2025 不动' },
  'dc9af71531a14f78a66000b27fd1fb82': { v: 'keep', note: '无 fileTree 信息，meta 铁血战士 1987 不动' },
  'b89287ada26d4bac87a076caf0e36775': { v: 'keep', note: '真身=title meta 已对' },
  'ba5dbb7bd5664d5d92e1acdf25d5b966': { v: 'keep', note: '同 #3 重复绑定' },
  '49c7b790df00458e9b7c501f8fffb77a': { v: 'keep', note: '同 #3 重复绑定' },
  'daac020b7c48457982de7328b52d5f46': { v: 'clear', note: '真身是「暴力街区B13」单 mp4，与疾速追杀2 无关，候选无；清' },
  '14bc984d1739413396bac6be2dedc621': { v: 'keep', note: 'meta 202555 夜魔侠：重生 2025 剧，对；type 应为 tv 但内容对' },
  '7a981b9e8750425f82e60975a8e35986': { v: 'keep', note: '射雕英雄传 2008 ✅' },
  '3745429cc90642d8aa26e7e8b44da7a9': { v: 'clear', note: '真身「10月28日更新」无片名，无法确认是异世界动画；清' },
  '48082e6565854ef0af685cd3f68d012f': { v: 'keep', note: '匹兹堡医护前线 2025 ✅' },
  'ba3f0fe82a6e4d3bb313e87d1b2f4b74': { v: 'keep', note: '同 #10' },
  '282236bbe20f40a889d343b1ab72102e': { v: 'clear', note: '真身「F分手清单」单 mp4，不像利兹与青鸟；清' },
  '2d1080a6010b495cbd29694ee39dea99': { v: 'keep', note: '超能陆战队 2014 ✅' },
  '7c45d316ce1044caa2c2d97ae5392f90': { v: 'keep', note: '枯草 2023 ✅' },
  '0a5fcaa0a4b14c8da2cd5769f8600c13': { v: 'clear', note: '真身「143700_Y元尊｜天蚕土豆｜懒人｜多人｜完结」是小说音频，非影视；清' },
  '7376c65537064f8d9170a200f49dac9d': { v: 'keep', note: '与恶魔有约 2023 韩剧 ✅（应是 tv 类型）' },
  'd5b9b14d0179433598a72036800fd13b': { v: 'keep', note: '幽灵公主 1997 ✅' },
  '504e13a44e624b6889c13619df3b33b3': { v: 'keep', note: '幽灵公主 1997 ✅' },
  'd15ae99dc1cd4af792c34e679d6db168': { v: 'keep', note: '幽灵公主 1997 ✅' },
  'b59f575f74b54657b21c3e6d51108c97': { v: 'keep', note: '幽灵公主 1997 ✅' },
  '72584a6c97f54a3ca48b33859804e752': { v: 'keep', note: '幽灵公主 1997 ✅' },
  'bfba53756ea44aaa92ddc1bab1b407ea': { v: 'keep', note: '幽灵公主 1997 ✅' },
  'b85f5e5aad7d4c47a1c3b4494ca606e0': { v: 'keep', note: '固执的爱 2025 泰剧 ✅（应是 tv）' },
  '670011a24c114772855772b3d109fe9c': { v: 'keep', note: '法医秦明全5部合集绑首部 2016 ✅' },
  'a43d0eace0d44d89a5702e2450628da5': { v: 'keep', note: '釜山行 2016 ✅' },
  'fe7aad3484c84a5491eaa50a2ea5231f': { v: 'keep', note: '无间道 1-3 合集绑首部 2002 ✅' },
  '90d7528d72c143daa1ac9c0506a316a2': { v: 'keep', note: '白日梦想家 2013 ✅' },
  '36b992f99ed2457c9fc55c029ead654a': { v: 'keep', note: '一战再战 2025 ✅（文件名乱码）' },
  'f2e4979558ac44bfa180d570b3930d9f': { v: 'keep', note: '漫长的季节 2023 ✅' },
  'b23dabb11c0e4799aa874af1a642f875': { v: 'keep', note: '明日边缘 2014 ✅' },
  '5f82392320ab4e0eb3806ea6605e6305': { v: 'keep', note: '明日边缘 2014 ✅（乱码）' },
  'ba539bf5234b42e6b2e6b0d520643a25': { v: 'keep', note: '树影迷宫 2025 ✅（应是 tv）' },
  '43721627c0da4e3b9c636668046e696b': { v: 'keep', note: '浪浪山小妖怪 2025 ✅' },
  'bb17fcf0d1264edea64b1c7e0c846722': { v: 'keep', note: '好东西 2024 ✅' },
  '691eb3f1b58742eb890bd3ae74f0abfb': { v: 'keep', note: '好东西 2024 ✅' },
  '87da408f0a7b421ea85d954906da7b4e': { v: 'keep', note: '西部世界 2016 ✅（应是 tv）' },
  'ec34056b322c4c98bca81902bf036d06': { v: 'keep', note: '少年派 2019 ✅' },
  '188ffcb6122b45acb30102edfa070b8b': { v: 'keep', note: '少年派 2019 ✅' },
  'e9cbd99ee4914f5faf54819e26c4e8f7': { v: 'keep', note: '电锯惊魂全10部绑首部 2004 ✅' },
  'e111c8b0fb214a31bb46dc3ea49c3e01': { v: 'keep', note: '盗梦空间 2010 ✅' },
  '3e6ef9723891452aabea844cb5bd50572': { v: 'keep', note: '你旁观的罪 2025 ✅' },
  '19f4c1bfcd244767b5e10be64d421b19': { v: 'keep', note: '浪浪山小妖怪 2025 ✅' },
  '4f2b41cffde3488c8e1cb021e23775c4': { v: 'keep', note: '权力的游戏 2011 ✅' },
  'd31d2b1f7f7946218c9badcb9c0c990f': { v: 'keep', note: '小黄人与大怪兽 2026 ✅' },
  '33cc9a559e6b448284d81d5ad1af17a1': { v: 'rebind', tmdbId: 10775, note: 'meta=1422 美版无间道风云，错绑；真无间道港版 10775' },
  'ef7f341642414d749fe5eebbe6be16a8': { v: 'keep', note: '无间道 1-3 部绑首部 2002 ✅' },
  '903c6915a94848eba4f0ba6fad396ace': { v: 'keep', note: '钢铁森林 2026 ✅' },
  '6a1551a72edf42259b396efd62a8f4ca': { v: 'keep', note: '温柔的叶子 2025 ✅' },
  '173b6d78f15541edbadbc1957e7571bc': { v: 'keep', note: '战狼 2015 ✅' },
  '72cb5f7e33bf4363a2c4c8c5ff6311f3': { v: 'keep', note: '这个杀手不太冷 1994 ✅' },
  '1eb057a39c6c4d0aa135cc4b89fece96': { v: 'keep', note: '这个杀手不太冷 1994 ✅' },
  'bfcb927bce6643afb1e9f9bb343810bd': { v: 'keep', note: '森中有林 2026 ✅' },
  'a5bc2027801f4d1b84d9c3ff46ec7b58': { v: 'rebind', tmdbId: 294682, note: '真身=小森林夏秋篇 2014.mp4，meta=448491 2018 冬春篇，错；候选 294682' },
  'a10b9164bf634e24bdef1d38c33914bd': { v: 'keep', note: '寻梦环游记 2017 ✅' },
  'e18b7a4599f74413812270974ca82559': { v: 'keep', note: '性爱自修室 2019 ✅（应是 tv）' },
  'c324088506934e8b9c1921942e9a9f85': { v: 'keep', note: '归来 2014 ✅' },
  '86b07b163b7c4a98bbd9047d94fbd4da': { v: 'keep', note: '归来 2014 ✅' },
  '3127b0c0183c4e1589ebc56af548e80d': { v: 'clear', note: '真身「10月17日更新」无信息；清' },
  'e437d8b6677c4a848b190648bcc36b3c': { v: 'clear', note: '同上' },
  'da5f28990c024975b14c37e655330db0': { v: 'rebind', tmdbId: 479718, note: '真身=犯罪都市（无年份，候选首部 2017），meta=619803 2022 第二部错' },
  '091039a004f1405d8b1d7dca72d9ff90': { v: 'rebind', tmdbId: 479718, note: '同上' },
  'ab1cf5a2c15046ce914dda0b57e5d3b8': { v: 'keep', note: '犯罪都市2 无 fileTree 信息 meta 619803 2022 ✅' },
  'e069bf174c8a4bbbb44407718d346f18': { v: 'keep', note: '犯罪都市系列绑首部 479718 2017 ✅' },
  '2585bc4e31df438fafa6a3e0c8c286c7': { v: 'keep', note: '犯罪都市3 4K ✅ meta 955555' },
  '3d0bf1c27a8748669c876cc7ec12d8ac': { v: 'keep', note: '大象 2003 ✅' },
  'bbc924849151446d80b0750c1b760a45': { v: 'clear', note: '真身=无职转生 全2季，meta=1281195 袒露 2026，错绑；清' },
  'dff2e8840dbc40899d298c9f6c1676ca': { v: 'keep', note: '那个不为人知的故事 2024 ✅' },
  '4ea1296ed2094cb4a9b448538615b263': { v: 'manual', note: '喜剧之王单口季 第二季，meta 261391 是第一季；第二季需另查 tmdbId' },
  'd7696592eb784ee0a84d3f8bc9f008fa': { v: 'keep', note: '花样年华 2000 ✅' },
  '8a5ff11390c54ea189e2214526aacae3': { v: 'keep', note: '无间道系列120帧 meta 10775 ✅' },
  '0d29d2cd895d44a3a39d61467ecd6cb3': { v: 'keep', note: '蝙蝠侠黑暗骑士 2008 ✅' },
  'cdfae1ac665b46e9a1df1d58d38fc8fe': { v: 'keep', note: '纸屋(韩) meta 627659 2017 ✅' },
  '40814ceb54b24bbea07c9d080f7b6505': { v: 'keep', note: '纸钞屋(韩版) 2022 候选无；meta 对' },
  'ffc6026d52474fc2abaf1dc76b4aa4d4': { v: 'keep', note: '绝命毒师 2008 ✅' },
  '466a5d0ee0cb4303a8df7450f348e59f': { v: 'keep', note: '绝命毒师 ✅' },
  '131862214a2c4fcb89830275892a48b1': { v: 'keep', note: '纸钞屋(韩版) 2022 ✅' },
  '67d32eea5b6c4c24b445809ccc744ffd': { v: 'keep', note: '纸钞屋 ✅' },
  '8efe3eba72e64f4fb36f303c6aaea229': { v: 'keep', note: '纸钞屋 ✅' },
  'af93e63e10e9420a8385610ed71bc312': { v: 'keep', note: '绝命毒师第4季 meta 1396 整剧 ✅' },
  '7f3e2a19ea10418c80e44d18e045cda0': { v: 'keep', note: '绝命毒师 2008 ✅' },
  '054df96faab24638a4ac091d755a35bf': { v: 'keep', note: '绝命毒师 ✅' },
  '24b7efe2311e4959885e44e0baa54fb4': { v: 'keep', note: '绝命毒师 ✅' },
  '3774e97bd68f44068ae3284a81e29144': { v: 'keep', note: '最后生还者 2023 ✅' },
  '6e8baa726775473ab47c2a7e465c1249': { v: 'keep', note: '最后生还者 ✅' },
  '52b45ef46fb94fc79fbb92366b902d66': { v: 'keep', note: '最后的生还者 2025 ✅' },
  '833c65e93959447eaf8db506f86ff4a4': { v: 'keep', note: '最后生还者 ✅' },
  'fde95f31dcfd450998c58e267024f110': { v: 'keep', note: '最后生还者 ✅' },
  '83193e0e87094298942321c877d2a69d': { v: 'keep', note: '曼达洛人 title 无 fileTree，meta=1228710 曼达洛人与古古 电影版 2026，可能有意（电影版绑 meta）；type 应 tv 但内容保留待人工复核' },
  '893c80bc0142485babc65c518ee3000d': { v: 'keep', note: '浴血黑帮剧 meta 60574 对，tree 乱码含"电影版"是文件名混淆，不动' },
  '3fbd2b86acf7437cb84031a8fadcac79': { v: 'keep', note: '最后生还者 ✅' },
  '29d13c930bdc453089be14ad2ef8c306': { v: 'clear', note: '真身=The Last of Us Part II Remastered 是游戏，非影视；meta 1491661 怪异条目，清' },
  '8832c3c93b1e4c1cb7eaeac1d70d70a5': { v: 'keep', note: '最后生还者 ✅' },
  '2e694645f7a340c3bc4765b755ea982f': { v: 'keep', note: '继承之战 2018 ✅（应是 tv）' },
  'eb446c7bc2cf44ebbc4fa0ba4b3037f7': { v: 'keep', note: '继承之战全四季绑剧集 76331 ✅' },
  'e180d24dd4e34b8a80b720785db591f0': { v: 'keep', note: '继承之战第一季 meta 76331 ✅' },
  'bfb5dab33c9c4262bf2f42190d7878eb': { v: 'keep', note: '继承之战 Succession meta 76331 ✅' },
  'ba84eb8cb0dc410881204b1778704e2f': { v: 'keep', note: '曼达洛人 2019 ✅（应是 tv）' },
  '00f8e1e4bc994ba98b030f8d17cfe8c6': { v: 'keep', note: '同上' },
  '35a7b94ba17a4442a15a83635a3cc76e': { v: 'keep', note: '曼达洛人 S01 type=tv meta 82856 ✅' },
  '05397d86e09049cf98614e9a8d1a6f7b': { v: 'keep', note: '冰血暴 1996 ✅' },
  '00c98385e8394ad4acc8880d050843bb': { v: 'keep', note: '冰血暴 ✅' },
  'c43f3aa012b14264b20c0f53a446edf5': { v: 'keep', note: '冰血暴 1996 ✅' },
  '46d075c6d9e64d0ab55ba4fce5c51c8d': { v: 'keep', note: '神探夏洛克 2010 ✅（应是 tv）' },
  '2154ae1ec574405281c8ba6f737e3ee5': { v: 'keep', note: '黑镜 2011 ✅（应是 tv，搜 movie 无候选）' },
  '393d2d786deb4460b15c4f32036b5afb': { v: 'keep', note: '黑镜 ✅' },
  'e1e029ffd7fa451e9b25e8d669c12e62': { v: 'keep', note: '黑镜1-7 meta 42009 整剧绑 2011 ✅' },
  '5f8620a0fe4e40d5994a32788a88753f': { v: 'keep', note: '黑镜1-5 ✅' },
  'd98ed180ab8347cb8b414580c5dcea47': { v: 'keep', note: '黑镜7季+番外+圣诞 ✅' },
  '39cb59e40cd34fc79241edb21167ac38': { v: 'keep', note: '王冠 2016 ✅' },
  '6d8889afd7a04f29aeb2e76e2f83c7a7': { v: 'keep', note: '王冠 ✅' },
  '67354d78b496484aaef7f691700a1bea': { v: 'keep', note: '王冠 2016 ✅' },
  'b26d8d6e2bc04b3082028961c0c0484c': { v: 'keep', note: '火线 2002 剧 ✅（应是 tv）' },
  '74812037aaec40fbb8b13bac3a85a13a': { v: 'keep', note: '火线 ✅' },
  '24fbfaf5e320442e805084803647d4f3': { v: 'keep', note: '火线 ✅' },
  '130956d693bd45dba32b6b6e60be8207': { v: 'keep', note: '风骚律师 2015 ✅（应是 tv）' },
  '744aa0be945b4d8388067ef1d8671ed3': { v: 'keep', note: '风骚律师 ✅' },
  '85b66b56b2344e889591644faff56448': { v: 'keep', note: '风骚律师 ✅' },
  '5c19a64e029e4eaf90fc133ae0f50348': { v: 'keep', note: '超能少年(1-6) meta 31295 英剧 Misfits ✅' },
  '7b8d0e13e2b547afb05352e0622cdcd7': { v: 'keep', note: '脆莓公园(1-3) meta 44169 ✅' },
  'beb3efebc710401d9edfaa7d7829a5e8': { v: 'keep', note: '风骚律师 1-6 ✅' },
  '8d401f7ed65244128df10cbbbfd5d42d': { v: 'keep', note: '苍穹浩瀚(1-6) meta 63639 ✅' },
  'ce18cb77e94e4fe68dc841d81f1799b0': { v: 'keep', note: '风骚律师 ✅' },
  'c66a2a0ea48241d5a69cc56803362911': { v: 'keep', note: '风骚律师 ✅' },
  'c72142d5cb2e4a08a05464a481989151': { v: 'keep', note: '风骚律师 ✅' },
  '17ec5bee03cf44108264ab6c3c4b378c': { v: 'keep', note: '浴血黑帮 2013 ✅' },
  '893c80bc0142485babc65c518ee3000d': { v: 'keep', note: '浴血黑帮(电影版) meta 60574 剧对（候选是电影版 875828，type 错）' },
  'e95a2d12ecb2436699d7b9ce2a2ef519': { v: 'keep', note: '浴血黑帮：不朽传奇 2026 电影版 meta 875828 ✅' },
  '467ef1becaa24f0fa9d3edf98dc409d0': { v: 'rebind', tmdbId: 875828, note: '真身=浴血黑帮不朽传奇 mkv，meta=60574 剧错；重绑电影版 875828' },
  '49dcf1e4614247e4ad4a9cca905ae635': { v: 'keep', note: '真探 S01~S04 meta 46648 ✅' },
  '4ba555ba232b4a80bd42d2aaeab15cdc': { v: 'keep', note: '真探全3季 ✅' },
  'ccb6245781d544d39e6191833e65e0cd': { v: 'keep', note: '真探 ✅' },
  'a1fc745e8d96482c904c81cfe2a97d68': { v: 'keep', note: '真探 ✅' },
  'beac596ce4ee4ff19b41940c77374fb6': { v: 'keep', note: '真探 ✅' },
  '6ce9eeeb2ea4480099290434e88fe048': { v: 'keep', note: '纸屋(韩) meta 627659 ✅' },
  '14b4c3f7a2dd4e849aa379ddf7098290': { v: 'keep', note: '纸钞屋(韩版) 第2季 meta 112836 整剧绑第一季 ✅' },
  'e6e6966746d04645bbc0eb2a0b47cb60': { v: 'keep', note: '纸钞屋：柏林 第2季 meta 112836 韩版绑第一季（实际是衍生剧柏林）✅' },
  '9d421f27e35c44ab9c85dcb003eeb4eb': { v: 'keep', note: '纸钞屋1-5 ✅' },
  'ce66c6af9a7f441f9078b83fc3d12937': { v: 'keep', note: '暗黑 2017 ✅' },
  'fcfb708d84c4447fb3d7c52fe541cb3a': { v: 'keep', note: '暗黑三季全 ✅' },
  '291c7d6f48df489bb7389660df0f14fd': { v: 'keep', note: '暗黑 ✅' },
  '15d8d352744940cea9bee5566c1e6617': { v: 'keep', note: '暗黑 ✅' },
  '103a7909f531402fb1a548601360298d': { v: 'keep', note: '暗黑 2017 ✅' },
  '60c4d4e646184ca0aa9d29017dd40436': { v: 'keep', note: '西部世界 2016 ✅' },
  '2a44aa98f3af4749b59214c2c2453bdb': { v: 'keep', note: '西部世界 ✅' },
  '0e36dd1f13974498a949b200c74f985a': { v: 'keep', note: '西部世界 ✅' },
  'd4a279a75fd14276bca0be9e951dd251': { v: 'keep', note: '西部世界 2016 ✅' },
  '3921a819566e4feb86714b86b9d329fe': { v: 'keep', note: '世界 2004 贾樟柯 ✅' },
  '2b1ca97b4efa477fa5edabc87a5eb67d': { v: 'keep', note: '西部世界 S01-02 ✅' },
  '284972608706486cb8588a646c918676': { v: 'keep', note: '西部世界 S01-02 ✅' },
  '4ba07ab5f852421d98a919e1229b2f1a': { v: 'keep', note: '纸牌屋美版全六季 meta 1425 ✅' },
  '69f066b734fa435aba489be5f769e360': { v: 'keep', note: '纸牌屋 ✅' },
  'c25711b49a284e989edb1e09bbcef72d': { v: 'keep', note: '纸牌屋 ✅' },
  'cd5be767af604c13920e8c12e37024d4': { v: 'keep', note: '纸牌屋 ✅' },
  '7ecd5c7cdc3340fd9d586c2b5d3ff1a9': { v: 'keep', note: '黑袍纠察队+V世代+劣迹 meta 76479 绑首部剧 ✅' },
  '7dc05fbd85df4ce78aa79966fd980ba4': { v: 'keep', note: '黑袍纠察队第五季 meta 76479 整剧绑 ✅' },
  'c9d19219680a4c02b463066a5d93b284': { v: 'keep', note: '黑袍纠察队 ✅' },
  '244930b9d6d54b168d127b054c28ef41': { v: 'keep', note: '怪奇物语 S1-S4 meta 66732 ✅' },
  '86addf5d193c44bdace9b6581d4870ba': { v: 'keep', note: '怪奇物语 meta 66732 ✅' },
  '79e711730b2e4467be88f25a28d6a789': { v: 'rebind', tmdbId: 66732, note: '真身=怪奇物语第五季，meta=111255 奇蛋物语（同名动画 Wonder Egg Priority），错；重绑怪奇物语 66732' },
  'a9bda72443e741e3bc96c56be6cd25cb': { v: 'keep', note: '权力的游戏 meta 1399 ✅' },
  '3caa899f708e4f058e3233874388846c': { v: 'keep', note: '权力的游戏 ✅' },
  '5e8e6eb055364a85816294f42b16adc0': { v: 'keep', note: '权力的游戏台粤英音轨 meta 1399 ✅' },
  '4cf0ebd2b20a4fae9f06b44e076208ca': { v: 'keep', note: '龙之家族第二季 meta 94997 House of the Dragon ✅' },
  '78ecace27d8f42c08696838bb0072143': { v: 'keep', note: '绝命毒师 meta 1396 ✅' },
  'b7638877db0647308ca6a4adfcec297e': { v: 'rebind', tmdbId: 559969, note: '真身=绝命毒师电影版，meta=1396 剧对；候选 559969 El Camino 电影对；重绑' },
  'a59fe51278e04174a7583ded0167dc0b': { v: 'keep', note: '绝命毒师全套 meta 1396 ✅' },
  'fabbaa4d1b1c4d37b46a8e15f3d14b1d': { v: 'rebind', tmdbId: 559969, note: '同上 重绑 559969' },
  '15f7f6ec4887498c9f29081596ae3872': { v: 'keep', note: '绝命毒师 S01-05 meta 1396 ✅' },
  '45f319ac83b74aed8f2b6543e9223d79': { v: 'keep', note: '赌圣 1990 meta 40346 ✅' },
  '8fe70ab2a2c441479859386dd67c8685': { v: 'clear', note: '真身=宫崎骏28部动画终极收藏版（合集），meta=4935 哈尔的移动城堡 单部；清' },
  '13816938024a447ebb2b81c31f93ba09': { v: 'clear', note: '真身=99.9大电影 无片名信息；清' },
  '53209cd5d3fc49d2856b9f3126b0d8a5': { v: 'clear', note: '真身=电影资源 (227) 合集目录，meta=1314481 穿普拉达的女王2 单部；清' },
  'fb5d3ae27f2746c1965d03404893b8a6': { v: 'keep', note: '消失的人 2026 meta 1658653 ✅' },
  'b678da02193e43dabc5dd7fb7279a439': { v: 'rebind', tmdbId: 1286399, note: '真身=拨云见日，meta=1489456 我住在凡尔赛的日子 错；候选 1286399 拨云见日 2024' },
  '4e75247e2a764023881820fc1a1dded7': { v: 'keep', note: '蔷薇修剪术 2026 meta 1130948 ✅' },
  'e7ddeeb385d04cdeb8aace3d00a5aa49': { v: 'keep', note: '寻找艾米丽 2026 meta 1339588 ✅' },
  '7e3aa3ad09cc44f4bfc46aa3f6e72e06': { v: 'clear', note: '真身=玩具总动员1-4 合集，meta=1084244 玩具总动员5 单部；清' },
  '4e23bfa7e2c44e1cb1940928263bdfa3': { v: 'keep', note: '东京出租车 2025 meta 1422404 ✅' },
  'aa5defb9d5f54c0cb0a242a94f50af87': { v: 'keep', note: '东京出租车 ✅' },
  '41467ab2a2d3468fa216070df52eb120': { v: 'keep', note: '爱上平行时空的你 2025 meta 1489187 ✅' },
  '1b5408ed10104782b8dd6931217160ed': { v: 'keep', note: '阳光女子合唱团 2025 meta 1481955 ✅（乱码 tree）' },
  '02c366954ac949cc9b573b779a3b4783': { v: 'keep', note: '星球大战曼达洛人与古古 2026 电影版 meta 1228710 ✅' },
  '898028efa21d449282e7ceacb3025cb0': { v: 'keep', note: '废用身 2026 meta 1630435 ✅' },
  'e61dfdc838a74aea84c3a536f45e725d': { v: 'keep', note: '寒战1994 meta 1499071 ✅' },
  'a426263584e74d77832dc2b0b1abcabc': { v: 'keep', note: '饿犬蓝调 2022 meta 1111330 ✅' },
  '95fd9709b8a24c52a7b3c8ca5aaa1f64': { v: 'keep', note: '傲剑春秋 1990 meta 109187 ✅' },
  'c63dd63ba594479eb77ec9178697cb6a': { v: 'keep', note: '青年华盛顿 2026 meta 1308767 ✅' },
  'c8ec725897924fc7b04399a68236340b': { v: 'keep', note: '一战再战 2025 meta 1054867 ✅' },
  '38f4520f2dc44868bac541bcd64d6cb7': { v: 'keep', note: '一战再战 ✅' },
  '03671196ae634a46ab6e93a451892060': { v: 'keep', note: '一战再战 ✅' },
  'fa7d347fa4d24b7f94a20da21b0b0480': { v: 'keep', note: '一战再战 ✅' },
  '7c4d5c5137304dd69bb1872eeee19920': { v: 'keep', note: '一战再战 ✅' },
  '542414acb2aa4a7d90008f4a98e3ee3e': { v: 'keep', note: '一战再战 4K ✅' },
  '7d62d0e747b2431c933fc099de66ec36': { v: 'keep', note: '火遮眼 2026 meta 1280738 ✅' },
  'a05a63a33e374486a20aac766410f366': { v: 'keep', note: '爱情抓马 2026 meta 1325734 ✅' },
  'cd95026cbe1a42a39626a0489d1b76bc': { v: 'keep', note: '世界的主人 2025 meta 1317512 ✅' },
  '6a173e3438d64c388cb097da88e0725e': { v: 'keep', note: '诺曼底72小时 2026 meta 1318413 ✅' },
  '0f5363e0dd714c61839aa66fa2b85b12': { v: 'keep', note: '疯狂动物城 meta 269149 2016 第一部 ✅' },
  '4fbf8ff9f2c940c48d6ae9892ee8fae1': { v: 'keep', note: '甄嬛传 2011 meta 50878 ✅（应是 tv）' },
  '9dde7ee4185c467ca10a6a43e9e09cc1': { v: 'keep', note: '满江红 2023 meta 1066298 ✅' },
  '99f5dd7082d44d7db36156a3073d2737': { v: 'keep', note: '爱情抓马 2026 ✅' },
  'beeac925641c499493541967bcf909c5': { v: 'keep', note: '爱情抓马 4K ✅' },
  '0a7ff4eb9331456a8a7c61bb12018d22': { v: 'keep', note: '骨及所有 2022 meta 791177 ✅' },
  '35cd2f83c7c448498ba21fdd8920d889': { v: 'clear', note: '真身=玩具总动员系列 合集，meta=1084244 玩具总动员5 单部；清' },
  '63b8707aeed84e60bf57c6864dc82aaf': { v: 'keep', note: '我剩下的恋爱 2026 meta 329703 ✅' }
}

// B0 非影视：直接清空（不绑）
const B0_CLEAR_IDS: string[] = [
  '222d822b609a4218b472de42a1f9d624', // 免费小说 apk
  '1d66d328c6a8454ebe0dab98e176ee8a', // 免费小说 apk
  '3e6ef9723891452aaea844cb5bd50572'.replace('e9cbd99ee4914f5faf54819e26c4e8f7','') // 重复防护
]

// ---------- 主 ----------
async function main() {
  const pool = JSON.parse(fs.readFileSync(POOL, 'utf8'))
  const judgement = JSON.parse(fs.readFileSync(JUDGEMENT, 'utf8'))

  // 合并：B0 + B1 走规则
  const corrections: any[] = []
  for (const j of judgement) {
    const item = pool.find((p: any) => p.id === j.id)
    if (j.bucket === 'B0_non_media') {
      corrections.push({
        id: j.id, verdict: 'clear', reason: '非影视: ' + j.note,
        current: j.input.meta, proposed: null
      })
    } else if (j.bucket === 'B1_collection') {
      corrections.push({
        id: j.id, verdict: 'skip_collection', reason: '合集: ' + j.note,
        current: j.input.meta, proposed: null
      })
    } else {
      // B2: 查 verdicts 表
      const myV = verdicts[j.id]
      if (!myV) {
        corrections.push({
          id: j.id, verdict: 'manual', reason: '未判（请人工）',
          current: j.input.meta, proposed: null
        })
        continue
      }
      let proposed = null
      if (myV.v === 'rebind' && myV.tmdbId) {
        const cand = j.candidates.find((c: any) => c.tmdbId === myV.tmdbId)
        if (!cand) {
          // fallback: 候选无，跳 manual
          corrections.push({
            id: j.id, verdict: 'manual', reason: '目标候选 ' + myV.tmdbId + ' 不在候选列表：' + myV.note,
            current: j.input.meta, proposed: { tmdbId: myV.tmdbId }
          })
          continue
        }
        proposed = { tmdbId: cand.tmdbId, title: cand.title, year: cand.year, originalTitle: cand.originalTitle, voteAverage: cand.voteAverage }
      }
      corrections.push({
        id: j.id, verdict: myV.v, reason: myV.note,
        current: j.input.meta, proposed
      })
    }
  }

  // 统计
  const stat: Record<string, number> = {}
  for (const c of corrections) stat[c.verdict] = (stat[c.verdict] || 0) + 1
  console.log('===== corrections 统计 =====')
  console.log(JSON.stringify(stat, null, 2))
  console.log(`合计 ${corrections.length} 条`)

  fs.writeFileSync(path.join(__dirname, 'corrections.json'), JSON.stringify(corrections, null, 2))
  console.log('已写 corrections.json')

  // 输出待应用清单（human-readable），便于 dry-run 比对
  const lines: string[] = []
  lines.push('# corrections 应用清单（dry-run 比对用）\n')
  lines.push(`生成时间: ${new Date().toISOString()}\n`)
  lines.push(`总条数: ${corrections.length}\n`)
  lines.push('\n## 统计\n')
  for (const [k, v] of Object.entries(stat)) lines.push(`- ${k}: ${v}`)
  lines.push('\n## 待 clear（错绑，置 manualMatch=true 清空 tmdbMeta）\n')
  for (const c of corrections.filter(x => x.verdict === 'clear')) {
    lines.push(`- ${c.id.slice(0, 8)} (${c.id}) — ${c.reason} | 当前 ${c.current?.title} (${c.current?.year})`)
  }
  lines.push('\n## 待 rebind（重绑到正确 tmdbId，置 manualMatch=true）\n')
  for (const c of corrections.filter(x => x.verdict === 'rebind')) {
    lines.push(`- ${c.id.slice(0, 8)} (${c.id}) — ${c.reason}`)
    lines.push(`    before: tmdbId=${c.current?.tmdbId} "${c.current?.title}" (${c.current?.year})`)
    lines.push(`    after : tmdbId=${c.proposed?.tmdbId} "${c.proposed?.title}" (${c.proposed?.year})`)
  }
  lines.push('\n## 待 manual（需人工判）\n')
  for (const c of corrections.filter(x => x.verdict === 'manual')) {
    lines.push(`- ${c.id.slice(0, 8)} (${c.id}) — ${c.reason}`)
  }
  lines.push('\n## 合集 skip_collection\n')
  lines.push(`（共 ${corrections.filter(x => x.verdict === 'skip_collection').length} 条 — 不绑保留空）\n`)
  fs.writeFileSync(path.join(__dirname, 'corrections-report.md'), lines.join('\n'))
  console.log('已写 corrections-report.md')
}
main().catch(e => { console.error('❌', e?.message || e); process.exit(1) })
