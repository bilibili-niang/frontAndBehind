/**
 * 代码审查器单测：固定样例 + 种子化随机模板批量测试（多次随机，seed 打印可复现）
 *
 * 覆盖：
 *   - works 提取：季Pack（S01/第一季/Season 1 混写）、散文件分季、电影系列、单电影、
 *     分卷合并（cd1/cd2、上/下）、软件/电子书/音乐、空树
 *   - match 四分支：not_applicable / match（全等与 dice）/ uncertain（小树·灰区）/ mismatch
 *   - legal：强词 illegal / 弱擦边 suspicious / 干净 legal / 拉丁词边界
 *   - category：扩展名主形态 → 动态枚举 slug / pan-resource 兜底
 *   - 随机不变量：works 数量合法、title 无范围词、evidence 非空、seasonNumber 域、schema 完整
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { extractWorks, matchSeasonMarker, parseCnNumber, stripNoise, analyzeTree } from '@/service/Share/CodeReview/works'
import { judgeLegal } from '@/service/Share/CodeReview/legal'
import { judgeCategory } from '@/service/Share/CodeReview/category'
import { codeReviewService } from '@/service/Share/CodeReview'
import type { FileTreeNode } from '@/schema/share/Share'

const CATEGORIES = [
  { slug: 'pan-resource', name: '网盘资源' },
  { slug: 'movie', name: '电影' },
  { slug: 'tv', name: '剧集' },
  { slug: 'game', name: '游戏' },
  { slug: 'book', name: '电子书' },
  { slug: 'software', name: '软件' },
  { slug: 'course', name: '课程' },
  { slug: 'music', name: '音乐' }
]

function dir(name: string, children: any[] = []): FileTreeNode {
  return { name, type: 'dir', children } as FileTreeNode
}
function file(name: string, size?: number): FileTreeNode {
  return (size != null ? { name, type: 'file', size } : { name, type: 'file' }) as FileTreeNode
}

// ---- 工具函数 ----

test('parseCnNumber：中文数字与阿拉伯数字', () => {
  assert.equal(parseCnNumber('1'), 1)
  assert.equal(parseCnNumber('十二'), 12)
  assert.equal(parseCnNumber('二十'), 20)
  assert.equal(parseCnNumber('三'), 3)
  assert.equal(parseCnNumber('十'), 10)
  assert.equal(parseCnNumber('abc'), null)
})

test('matchSeasonMarker：S01/第X季/Season N/N季，范围词防误判', () => {
  assert.equal(matchSeasonMarker('Gotham.S01E01'), 1)
  assert.equal(matchSeasonMarker('S07'), 7)
  assert.equal(matchSeasonMarker('哥谭 第一季'), 1)
  assert.equal(matchSeasonMarker('第二十二季'), 22)
  assert.equal(matchSeasonMarker('Season 3'), 3)
  assert.equal(matchSeasonMarker('绝命毒师 4季'), 4)
  assert.equal(matchSeasonMarker('哥谭 1-5季合集'), null)
  assert.equal(matchSeasonMarker('复仇者联盟'), null)
})

test('stripNoise：剥噪声标签与范围词，保留主体', () => {
  assert.equal(stripNoise('哥谭.1080p.BluRay.x265.mkv'), '哥谭')
  assert.equal(stripNoise('蜘蛛侠1-3合集'), '蜘蛛侠1-3') // 仅剥「合集」，数字范围不带季/部词时保留（系列编号语义）
  assert.equal(stripNoise('哥谭 1-5季'), '哥谭')
  assert.equal(stripNoise('某软件 4k 中文版.exe'), '某软件')
})

// ---- works 提取：固定样例 ----

test('works：季Pack（S01-S05 子目录）逐季一项', () => {
  const root = dir('G 哥谭 1-5季合集【4k】', [
    dir('S01', [file('Gotham.S01E01.mp4'), file('Gotham.S01E02.mp4')]),
    dir('S02', [file('Gotham.S02E01.mp4')]),
    dir('S03', [file('Gotham.S03E01.mp4')]),
    dir('S04', [file('Gotham.S04E01.mp4')]),
    dir('S05', [file('Gotham.S05E01.mp4')])
  ])
  const works = extractWorks(root, '哥谭全季')
  assert.equal(works.length, 5)
  assert.deepEqual(works.map((w) => w.seasonNumber), [1, 2, 3, 4, 5])
  assert.ok(works.every((w) => w.title === '哥谭 第' + w.seasonNumber + '季'), JSON.stringify(works.map((w) => w.title)))
  assert.ok(works.every((w) => w.kind === 'tv'))
  assert.equal(works[0].episodes, 2)
  assert.ok(works[0].evidence.includes('S01'))
})

test('works：中文季名混写（第X季）同样逐季一项', () => {
  const root = dir('绝命毒师 全5季', [
    dir('第一季', [file('第1集.mkv')]),
    dir('第二季', [file('第2集.mkv'), file('第3集.mkv')]),
    dir('第三季', [file('第4集.mkv')])
  ])
  const works = extractWorks(root, '绝命毒师')
  assert.equal(works.length, 3)
  assert.deepEqual(works.map((w) => w.seasonNumber), [1, 2, 3])
  assert.equal(works[0].title, '绝命毒师 第1季')
})

test('works：无季目录但散文件带 SxxExx（跨两季）按季归组', () => {
  const root = dir('纸牌屋全集', [
    file('House.of.Cards.S01E01.mkv'),
    file('House.of.Cards.S01E02.mkv'),
    file('House.of.Cards.S02E01.mkv')
  ])
  const works = extractWorks(root, '纸牌屋')
  assert.equal(works.length, 2)
  assert.deepEqual(works.map((w) => w.seasonNumber), [1, 2])
  assert.equal(works[0].episodes, 2)
})

test('works：电影系列（蜘蛛侠/蜘蛛侠2/蜘蛛侠3 目录）每部一项且不带范围词', () => {
  const root = dir('蜘蛛侠1-3合集', [
    dir('蜘蛛侠.1080p', [file('蜘蛛侠.mkv')]),
    dir('蜘蛛侠2.1080p', [file('蜘蛛侠2.mkv')]),
    dir('蜘蛛侠3.1080p', [file('蜘蛛侠3.mkv')])
  ])
  const works = extractWorks(root, '蜘蛛侠三部曲')
  assert.equal(works.length, 3)
  assert.ok(works.every((w) => w.kind === 'movie'))
  assert.ok(works.every((w) => w.seasonNumber == null))
  assert.ok(works.every((w) => !/1-3|合集|三部曲/.test(w.title)), JSON.stringify(works.map((w) => w.title)))
})

test('works：分卷合并（cd1/cd2 是同一部作品不是多部）', () => {
  const root = dir('泰坦尼克号', [file('泰坦尼克号cd1.mp4'), file('泰坦尼克号cd2.mp4')])
  const works = extractWorks(root, '泰坦尼克号')
  assert.equal(works.length, 1)
  assert.equal(works[0].title, '泰坦尼克号')
})

test('works：单电影目录单作品，集数标记文件不拆分', () => {
  const root = dir('流浪地球2.4k国语中字', [
    file('流浪地球2.Linking.Mountain.E01.mp4'),
    file('流浪地球2.Linking.Mountain.E02.mp4')
  ])
  const works = extractWorks(root, '流浪地球2')
  assert.equal(works.length, 1)
  assert.equal(works[0].kind, 'tv')
})

test('works：单季剧集（根名带第X季）seasonNumber 正确', () => {
  const root = dir('曼达洛人第一季', [dir('Mandalorian.S01', [file('Mandalorian.S01E01.mkv')])])
  const works = extractWorks(root, '曼达洛人')
  assert.equal(works.length, 1)
  assert.equal(works[0].seasonNumber, 1)
  assert.equal(works[0].seasons, 'S01')
})

test('works：软件/电子书/音乐形态', () => {
  const soft = extractWorks(dir('某游戏豪华中文版', [file('setup.exe'), file('crack.exe')]), '某游戏')
  assert.equal(soft[0].kind, 'software')
  const books = extractWorks(dir('三体全集', [dir('三体', [file('三体.epub')]), dir('黑暗森林', [file('黑暗森林.epub')]), dir('死神永生', [file('死神永生.epub')])]), '三体')
  assert.equal(books.length, 3)
  assert.ok(books.every((w) => w.kind === 'book'))
  const music = extractWorks(dir('周杰伦合集', [file('七里香.flac'), file('晴天.flac')]), '周杰伦')
  assert.equal(music[0].kind, 'music')
})

test('works：空树/无媒体树兜底单作品且数量上限 20', () => {
  assert.deepEqual(extractWorks(null, '任意'), [])
  const junk = extractWorks(dir('readme', [file('说明.txt')]), '说明')
  assert.equal(junk.length, 1)
  const many = dir('合集', Array.from({ length: 30 }, (_, i) => dir(`电影${i + 1}`, [file(`电影${i + 1}.mkv`)])))
  assert.equal(extractWorks(many, '合集').length, 20)
})

test('works：sizeHint 字节合计（按作品子树求和）', () => {
  const root = dir('哥谭 1-2季', [
    dir('S01', [file('a.mkv', 2 * 1024 ** 3), file('b.mkv', 0.5 * 1024 ** 3)]),
    dir('S02', [file('c.mkv', 1 * 1024 ** 3)])
  ])
  const works = extractWorks(root, '哥谭')
  assert.equal(works.length, 2)
  assert.equal(works[0].sizeHint, '2.5GB')
  assert.equal(works[1].sizeHint, '1.0GB')
})

// ---- legal ----

test('legal：强词命中 illegal，弱擦边 suspicious，干净 legal', () => {
  const strong = judgeLegal({ title: '某资源', treeNames: [{ name: '无码破解版.exe', path: '无码破解版.exe' }] })
  assert.equal(strong.legal, 'illegal')
  assert.equal(strong.legalCategory, 'porn')
  assert.ok(strong.legalEvidence[0].includes('无码'))

  const weak = judgeLegal({ title: '模特日常', treeNames: [{ name: '比基尼写真集/', path: '比基尼写真集' }] })
  assert.equal(weak.legal, 'suspicious')
  assert.equal(weak.legalCategory, 'porn')

  const clean = judgeLegal({ title: '哥谭全季', treeNames: [{ name: 'S01/', path: 'S01' }, { name: 'S01E01.mkv', path: 'S01/S01E01.mkv' }] })
  assert.equal(clean.legal, 'legal')
  assert.equal(clean.legalCategory, null)

  const gamble = judgeLegal({ title: '娱乐资源', treeNames: [{ name: '百家乐教程.txt', path: '百家乐教程.txt' }] })
  assert.equal(gamble.legal, 'illegal')
  assert.equal(gamble.legalCategory, 'gamble')
})

test('legal：拉丁词边界（av 不误伤含 av 子串的正常词）', () => {
  const hit = judgeLegal({ title: '合集', treeNames: [{ name: 'av01.mp4', path: 'av01.mp4' }] })
  assert.equal(hit.legal, 'illegal')
  // jav 里的 av 不是独立词；travel/beaver 含 av 子串也不命中
  const miss = judgeLegal({ title: 'travel guide', treeNames: [{ name: 'beaver valley 4k.mkv', path: 'beaver.mkv' }] })
  assert.equal(miss.legal, 'legal')
})

// ---- category ----

test('category：扩展名主形态映射动态枚举 + 兜底', () => {
  const stats = analyzeTree(dir('剧', [file('a.mkv'), file('a.S01E01.mkv')]))
  const cat = judgeCategory({ stats, title: '剧', rootName: '剧', categories: CATEGORIES })
  assert.equal(cat.kind, 'tv')
  assert.equal(cat.category, 'tv')

  const gameStats = analyzeTree(dir('游戏', [file('setup.exe')]))
  assert.equal(judgeCategory({ stats: gameStats, title: '游戏', rootName: '游戏', categories: CATEGORIES }).category, 'game')

  // 枚举缺失时落 pan-resource
  const cat2 = judgeCategory({ stats, title: '剧', rootName: '剧', categories: [{ slug: 'pan-resource', name: '网盘资源' }] })
  assert.equal(cat2.category, 'pan-resource')
  assert.equal(cat2.categoryConfidence, 0.5)
})

// ---- review 整体 ----

test('review：match 四分支与 schema 完整性', () => {
  const review = (tree: FileTreeNode | null, meta: any, title = '资源') =>
    codeReviewService.review({ title, platform: 'QUARK', tmdbMeta: meta, tree, categories: CATEGORIES })

  assert.equal(review(dir('x', [file('a.mkv')]), null)?.match, 'not_applicable')

  const got = review(
    dir('哥谭 1-5季合集', [dir('S01', [file('Gotham.S01E01.mp4')]), dir('S02', [file('Gotham.S02E01.mp4')])]),
    { title: '哥谭', originalTitle: 'Gotham', mediaType: 'tv', year: 2014 }
  )
  assert.equal(got!.match, 'match')
  assert.equal(got!.engine, 'code')
  assert.ok(Array.isArray(got!.rules) && got!.rules.length > 0)

  const mismatch = review(
    dir('绝命毒师全季', [dir('S01', [file('S01E01.mkv')]), dir('S02', [file('S02E01.mkv')])]),
    { title: '老友记', originalTitle: 'Friends', mediaType: 'tv', year: 1994 }
  )
  assert.equal(mismatch!.match, 'mismatch')
  assert.ok(mismatch!.suggestedTitle && mismatch!.suggestedTitle.includes('绝命毒师'))

  // 小树但标题精确同名 → match（文件名即强证据）；小树且无信号 → uncertain
  const named = review(dir('新世纪福音战士系列', [file('新世纪福音战士系列.rar')]), { title: '新世纪福音战士', originalTitle: null, mediaType: 'tv', year: 1995 })
  assert.equal(named!.match, 'match')
  const tiny = review(dir('xk&8sad', [file('data.bin')]), { title: '新世纪福音战士', originalTitle: null, mediaType: 'tv', year: 1995 })
  assert.equal(tiny!.match, 'uncertain')

  assert.equal(review(null, { title: 'x', originalTitle: null, mediaType: 'tv', year: null }), null)
})

// ---- 随机化测试（种子可复现，多次随机）----

/** mulberry32 确定性 PRNG */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T,>(r: () => number, arr: T[]): T => arr[Math.floor(r() * arr.length)]
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

const SHOWS = ['哥谭', '绝命毒师', '纸牌屋', '黑镜', '老友记', '权游', 'Breaking Bad', 'Gotham']
const NOISE = ['4k', '1080p', '蓝光', '国语中字', 'WEB-DL', 'x265', '高清全集']
const MOVIES = ['蜘蛛侠', '钢铁侠', '雷神', '美国队长', '蝙蝠侠']

function seasonLabel(r: () => number, n: number): string {
  const style = randInt(r, 0, 3)
  if (style === 0) return `S${String(n).padStart(2, '0')}`
  if (style === 1) {
    const cn = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
    return n <= 10 ? `第${cn[n - 1]}季` : `第${n}季`
  }
  if (style === 2) return `Season ${n}`
  return `${n}季`
}

/** 模板1：季Pack（2~8 季，命名风格随机混写） */
function genSeasonPack(r: () => number): FileTreeNode {
  const show = pick(r, SHOWS)
  const noise = pick(r, NOISE)
  const seasons = randInt(r, 2, 8)
  return dir(`${show} 全${seasons}季${noise}`, Array.from({ length: seasons }, (_, i) => {
    const n = i + 1
    const eps = randInt(r, 2, 12)
    return dir(seasonLabel(r, n), Array.from({ length: eps }, (_, e) => file(`${show}.S${String(n).padStart(2, '0')}E${String(e + 1).padStart(2, '0')}.mkv`)))
  }))
}

/** 模板2：电影系列（2~6 部不同影片目录） */
function genMovieSeries(r: () => number): FileTreeNode {
  const base = pick(r, MOVIES)
  const n = randInt(r, 2, 6)
  return dir(`${base}系列合集`, Array.from({ length: n }, (_, i) => dir(`${base}${i + 1}.${pick(r, NOISE)}`, [file(`${base}${i + 1}.mkv`)])))
}

/** 模板3：单电影（噪声随机） */
function genSingleMovie(r: () => number): FileTreeNode {
  const m = pick(r, MOVIES)
  return dir(`${m}.${pick(r, NOISE)}`, [file(`${m}.mkv`, randInt(r, 1, 8) * 1024 ** 3)])
}

/** 模板4：软件/游戏（exe 为主） */
function genSoftware(r: () => number): FileTreeNode {
  return dir(`${pick(r, ['实战课程', '某软件', '游戏包'])}`, [file('setup.exe'), file('readme.txt'), ...(r() > 0.5 ? [file('crack.exe')] : [])])
}

/** 模板5：随机噪声树（乱码/无扩展名，兜底单作品） */
function genJunk(r: () => number): FileTreeNode {
  const names = ['xk&8sad', '未命名文件夹', 'asdf.QQ', '新增文件夹 (2)']
  return dir(pick(r, names), Array.from({ length: randInt(r, 1, 5) }, () => file(pick(r, ['数据.bin', 'list.txt', 'a.bak']))))
}

/** 随机不变量断言（对任何树都成立的契约） */
function assertInvariants(root: FileTreeNode, shareTitle: string, ctx: string) {
  const works = extractWorks(root, shareTitle)
  assert.ok(works.length >= 1 && works.length <= 20, `${ctx}: works 数量 ${works.length}`)
  for (const w of works) {
    assert.ok(w.title && w.title.trim().length > 0, `${ctx}: title 非空`)
    assert.ok(!/合集|全\s*\d+\s*季|\d{1,2}\s*[-~到至]\s*\d{1,2}\s*季/.test(w.title), `${ctx}: title 带范围词「${w.title}」`)
    assert.ok(w.evidence && w.evidence.length > 0, `${ctx}: evidence 非空`)
    if (w.seasonNumber != null) {
      assert.ok(w.seasonNumber >= 1 && w.seasonNumber <= 100, `${ctx}: seasonNumber 越界 ${w.seasonNumber}`)
      assert.equal(w.seasons, `S${String(w.seasonNumber).padStart(2, '0')}`, `${ctx}: seasons 与 seasonNumber 不一致`)
    }
    assert.ok(['movie', 'tv', 'game', 'book', 'comic', 'software', 'course', 'music', 'other'].includes(w.kind), `${ctx}: kind 非法 ${w.kind}`)
  }
  // 季号不重复（同一资源内同一部作品同一季只出现一项）
  const seasonKeys = works.filter((w) => w.seasonNumber != null && w.kind === 'tv').map((w) => w.title)
  assert.equal(new Set(seasonKeys).size, seasonKeys.length, `${ctx}: 同名季项重复 ${seasonKeys.join(',')}`)
  return works
}

test('随机化：5 轮种子 × 5 模板 × 40 棵随机树，不变量全过（季Pack 拆分精确）', () => {
  let checked = 0
  for (let seed = 20260915; seed < 20260915 + 5; seed++) {
    const r = rng(seed)
    for (let i = 0; i < 40; i++) {
      const pack = genSeasonPack(r)
      const expected = (pack.children as FileTreeNode[]).length
      const works = assertInvariants(pack, '剧名', `seed=${seed} i=${i}`)
      assert.equal(works.length, expected, `seed=${seed} i=${i}: 季Pack 应逐季一项（${works.length} != ${expected}）`)
      assert.ok(works.every((w) => w.kind === 'tv' && w.seasonNumber != null && w.episodes != null && w.episodes >= 2))

      const series = assertInvariants(genMovieSeries(r), '系列', `seed=${seed} i=${i}`)
      assert.ok(series.length >= 2, `seed=${seed} i=${i}: 系列应拆分（${series.length}）`)

      const single = assertInvariants(genSingleMovie(r), '单电影', `seed=${seed} i=${i}`)
      assert.equal(single.length, 1, `seed=${seed} i=${i}: 单电影应一项`)

      assertInvariants(genSoftware(r), '软件', `seed=${seed} i=${i}`)
      assertInvariants(genJunk(r), '噪声', `seed=${seed} i=${i}`)
      checked += 5
    }
  }
  console.log(`    随机测试通过：5 seeds × 40 轮 × 5 模板 = ${checked} 棵树`)
})

test('随机化：review() 全链路 schema 不变量', () => {
  const r = rng(777)
  const metas = [
    null,
    { title: pick(r, SHOWS), originalTitle: null, mediaType: 'tv', year: 2020 },
    { title: '不存在的剧', originalTitle: 'No Such Show', mediaType: 'tv', year: null }
  ]
  for (let i = 0; i < 60; i++) {
    const tree = pick(r, [genSeasonPack, genMovieSeries, genSingleMovie, genSoftware, genJunk])(r)
    const result = codeReviewService.review({
      title: pick(r, SHOWS),
      platform: 'QUARK',
      tmdbMeta: pick(r, metas),
      tree,
      categories: CATEGORIES
    })
    assert.ok(result, '有树必有结果')
    assert.equal(result!.engine, 'code')
    assert.ok(['match', 'mismatch', 'uncertain', 'not_applicable'].includes(result!.match as string))
    assert.ok(['legal', 'illegal', 'suspicious'].includes(result!.legal as string))
    // P5-8.8：works / worksCount 字段下线，断言改 schema 不变量
    assert.equal(result!.keywords?.actors?.length ?? 0, 0)
    assert.equal(result!.keywords?.tags?.length ?? 0, 0)
    assert.ok(typeof result!.categoryConfidence === 'number' && result!.categoryConfidence > 0)
  }
})

// ---- AI 资源类型清洗 M2：comic 识别（.docs/09-20 §3 第一层扩展项）----

test('works：漫画 zip 兜底（目录名带漫画标记 → comic，不再落 other/book）', () => {
  // 纯压缩包树（zip 内不可穿透）：「漫画合集/盗墓笔记.zip」是 archive 兜底重灾区
  const root = dir('漫画合集【168部】', [file('盗墓笔记（10卷全）.zip'), file('斗破苍穹 1-25卷.rar')])
  const works = extractWorks(root, '漫画打包下载')
  assert.equal(works.length, 1)
  assert.equal(works[0].kind, 'comic', `漫画 zip 应判 comic，实得 ${works[0].kind}`)
})

test('works：漫画强标记词表覆盖（汉化组/单行本/manga），「卷」单字不误伤影视', () => {
  const cases: Array<[FileTreeNode, string, string]> = [
    [dir('海贼王单行本 1-100', [file('海贼王 第1卷.zip')]), '海贼王漫画', 'comic'],
    [dir('進擊的巨人 汉化组合集', [file('進擊的巨人 c001-c139.zip')]), '巨人漫画包', 'comic'],
    [dir('One Piece Manga Digital', [file('vol 01-99.rar')]), '海贼王', 'comic'],
    // 「第一卷」是影视分卷语义，无其他漫画信号时不判 comic
    [dir('某纪录片 第一卷', [file('cd1.mkv'), file('cd2.mkv')]), '纪录片', 'movie']
  ]
  for (const [tree, title, expected] of cases) {
    const works = extractWorks(tree, title)
    assert.ok(works.length >= 1)
    assert.ok(
      works.every((w) => w.kind === expected),
      `title=${title} 应全为 ${expected}，实得 ${works.map((w) => w.kind).join(',')}`
    )
  }
})

test('works：游戏汉化包不被「汉化」词误伤为 comic（2026-09-20 抽检实锤案例）', () => {
  // 《爱丽丝：疯狂回归》游戏汉化及修改资源——「汉化」是 patch 语义，非漫画信号
  const root = dir('爱丽丝疯狂回归', [file('游戏汉化及修改资源.zip'), file('Alice.exe')])
  const works = extractWorks(root, '爱丽丝游戏下载')
  assert.ok(works.length >= 1)
  assert.ok(
    works.every((w) => w.kind !== 'comic'),
    `游戏汉化包不应判 comic，实得 ${works.map((w) => w.kind).join(',')}`
  )
})

test('works：散图画集树（≥10 张图无其他媒体）→ comic', () => {
  const images = Array.from({ length: 12 }, (_, i) => file(`page_${String(i + 1).padStart(3, '0')}.jpg`))
  const works = extractWorks(dir('某画集 CG 合集', images), '画集下载')
  assert.equal(works.length, 1)
  assert.equal(works[0].kind, 'comic', `散图画集应判 comic，实得 ${works[0].kind}`)
})

test('works：漫画 zip 优先级（漫画+图书双关键词 → comic，不落 book）', () => {
  // 纯 zip 树（目录内 zip 不计媒体，archive 兜底 other → 关键词修正）；comic 词条在 book 前
  const root = dir('漫画 图书 合集', [file('盗墓笔记（10卷全）.zip'), file('斗破苍穹（1-25卷）.zip')])
  const works = extractWorks(root, '网盘打包下载')
  assert.equal(works.length, 1)
  assert.equal(works[0].kind, 'comic', `双关键词应判 comic，实得 ${works[0].kind}`)
})
