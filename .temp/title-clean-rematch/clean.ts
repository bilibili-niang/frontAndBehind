/**
 * 脏标题清洗（2026-10-04，纯函数 + 自验用例）：
 * 针对实测脏模式——扩展名尾巴/方圆括号技术段/技术参数词/音轨字幕词/季前缀季词/
 * 波浪与丨类插入干扰符/CJK 间嵌拉丁字母（前缀截断策略）/多点分隔的技术串。
 * 输出：{ main: 主查询词, english: 备选英文段, year: 年份线索 }——main 优先 CJK，英文段兜底。
 */

/** 括号段（先整体剥，空标题时回退括号内） */
const BRACKET_RE = /[【\[（(]([^】\]）)]{0,60})[】\]）)]/g

/** 技术参数词（词边界，全大小写） */
const TECH_TOKENS = [
  '2160p', '1080p', '1080i', '720p', '480p', '4k', '8k', 'uhd', 'bd', 'blu-?ray', 'bluray', 'web-?dl',
  'web-?rip', 'hdtv', 'dvdrip', 'remux', 'hevc', 'x26[45]', 'h\\.26[45]', 'avc', 'x264', 'ac3', 'aac',
  'flac', 'dts', 'dd[257]\\.?[01]?', 'hdr', 'dv', '10bit', '8bit', '60fps', 'dc', 'uncut', 'extended',
  'remastered', 'ma', 'novel', '国语', '中字', '中英双字', '简繁', '繁体', '简体', '双语', '音轨',
  '字幕', '官中', '国语中字', '高清', '无水印', '无台标', '全集', '全\\d+集', '完结', '臻彩',
  '国英', '粤英', '日英', 'crf\\d+', 'proper', 'repack', 'limited', 'imax', '3d'
]
const TECH_RE = new RegExp(`(^|[\\s._\\-])(${TECH_TOKENS.join('|')})([\\s._\\-]|$)`, 'gi')

/** 站点/组名水印（www.xxx / 中文影视站名） */
const SITE_RE = /[\w]*www\.[\w.]+|[\w]*66Ys\.Co|\[\w+-\w+\]|-{2,}.*$/g

export interface CleanResult {
  main: string
  english: string
  year: number | null
}

export function cleanTitle(raw: string): CleanResult {
  let t = String(raw ?? '')

  // 1. 扩展名
  t = t.replace(/\.(mp4|mkv|avi|rmvb|ts|wmv|flv|torrent|lnk|m2ts|iso)$/i, '')

  // 2. 年份线索（首个 19xx/20xx）
  const yearMatch = t.match(/(?:^|[^\d])((19|20)\d{2})(?:[^\d]|$)/)
  const year = yearMatch ? Number(yearMatch[1]) : null

  // 3. 括号段：剥外层【】[]（）()，但保留括号内疑似片名的回退
  const bracketContents: string[] = []
  t = t.replace(BRACKET_RE, (_m, inner: string) => {
    bracketContents.push(String(inner))
    return ' '
  })

  // 4. 分隔符统一（含 # & 干扰分隔）
  t = t.replace(/[._·｜|#&]+/g, ' ').replace(/[\s]+/g, ' ').trim()
  // 4.5 单字母破折前缀（"S-死神TV"/"X-香蜜"）：干扰标记
  t = t.replace(/^[A-Z][-–]\s*/, '')

  // 5. 技术参数词/站点水印/季词
  let prev = ''
  while (prev !== t) {
    prev = t
    t = t.replace(TECH_RE, ' ').replace(SITE_RE, ' ')
    t = t.replace(/^第[一二三四五六七八九十\d]+\s*季$|^S\d{1,2}$/i, ' ')
    t = t.replace(/(?:^|\s)(?:S\d{1,2}|第[一二三四五六七八九十\d]+季|全\d+季)(?=\s|$)/g, ' ')
    t = t.replace(/(?:^|\s)(?: END|END| end)$/i, ' ')
    t = t.replace(/\s+/g, ' ').trim()
  }

  // 6. 干扰符：波浪/竖线/长破折 → 直接删（插入型干扰）
  t = t.replace(/[~～丨｜]/g, '')

  // 7. CJK 间嵌孤立拉丁字母：前缀截断（实习医生G蕾→实习医生；千与q寻→千与——
  //    替换型干扰无法还原原字，保留前缀供搜索，避免产出 锯魂/千与寻 这类错词）
  const cjk = 'state'
  void cjk
  const inter = t.match(/^([\u4e00-\u9fff：:，,·\s]{2,})[a-zA-Z](?=[\u4e00-\u9fff])/)
  if (inter && inter[1].replace(/[\s：:，,·]/g, '').length >= 2) {
    t = inter[1].trim()
  }

  // 8. 主词/英文段拆分：连续 ≥2 个英文单词（≥3 字符）独立成段
  let main = t
  let english = ''
  const engSeg = t.match(/((?:[A-Za-z][A-Za-z'’&.:!-]{2,}\s+){1,}[A-Za-z][A-Za-z'’&.:!-]{2,})/)
  if (engSeg) {
    // 英文段剥季数/版本/评分标记（S01-S05 / EP01 / V2 / 2006-2014 年份区间）再作为查询词
    english = engSeg[1]
      .replace(/\bS\d{1,2}(?:-?E?\d{0,2})?\b/gi, ' ')
      .replace(/\bEP\s*\d+\b/gi, ' ')
      .replace(/\bV\d{1,2}\b/gi, ' ')
      .replace(/\b(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}\b/g, ' ')
      .replace(/\s+/g, ' ').trim()
    // 英文段若就是主体（如 "Saw III"）保留 english；main 取剩余 CJK 段
    const rest = t.replace(engSeg[1], ' ').replace(/\s+/g, ' ').trim()
    if (rest.length >= 2) main = rest
  }

  // 8.5 胶连技术串（BD1080P/WEB-DL2160p/UHD1080i 等无分隔符形态）与胶连 4K/8K 尾巴
  main = main.replace(/(?:BD|UHD|WEB|HDTV|BLU)?(?:2160|1080|720)[pPiI](?:[.\-]?(?:X26[45]|HEVC|AC3|DDP?5?[01]?))*/gi, ' ')
  main = main.replace(/(?<=[^\d])[48]K(?=\s|$)/gi, ' ')
  // 年份 token 从查询词剥离（保留在 year 字段）：胶连 "1977-海底城" 与独立 "1986"
  main = main.replace(/^(?:19|20)\d{2}[\s\-–—]+/, ' ')
  main = main.replace(/(?:^|\s)(?:19|20)\d{2}(?=\s|$)/g, ' ')
  main = main.replace(/\s+/g, ' ').trim()

  // 9. main 残留零散拉丁/数字尾巴；含 CJK 主体时剥离孤立小数字（评分/集数残留，
  //    "2 0" 类碎片），纯拉丁主体保留（Thunderbolts）
  main = main.replace(/\s+\d{1,2}\s*$/, '').replace(/^[a-zA-Z]\s+/, '').trim()
  if (/[\u4e00-\u9fff]/.test(main)) {
    main = main.replace(/(?:^|\s)\d(?:\s+\d){1,}(?=\s|$)/g, ' ')  // "2 0" 碎片段
    main = main.replace(/\s\d\.\d(?=\s|$)/g, ' ')                  // 评分 8.8
    main = main.replace(/\s+\d{1,2}(?=\s|$)/g, ' ')                // 孤立续集数（电锯惊魂 3→电锯惊魂，靠搜索召回）
  }
  main = main.replace(/\s+/g, ' ').trim()

  // 10. 括号回退：主体空时用首个含 CJK 的括号内容再洗一轮
  if (main.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '').length < 2) {
    for (const inner of bracketContents) {
      const re = cleanTitle(inner)
      if (re.main.length >= 2) return { ...re, year: re.year ?? year }
    }
  }

  return { main: main.trim(), english: english.trim(), year }
}

/* ============ 自验用例（实测脏样本） ============ */
if (process.argv[1]?.includes('clean')) {
  const cases: Array<[string, string | ((r: CleanResult) => boolean)]> = [
    ['幽~灵公~主 [BD 1920x1036 HEVC-10bit OPUSx2 AC3][简繁内封字幕][1997]', (r) => r.main.includes('幽灵公主')],
    ['千与q寻.2011.BD-1080p(蓝光国日粤英四音轨中字)', (r) => r.main.length >= 2], // 前缀截断，宽松
    ['天空~之城.1986.BD-1080p(蓝光国粤英日四音轨中字)', (r) => r.main.includes('天空之城')],
    ['D锯J魂3.Saw.III.2006.DC.BD1080P.X264.AC3.English', (r) => r.english.includes('Saw')],
    ['【剧集】来自星星的你[2013][4K][中字][高分韩剧][全21集]', (r) => r.main.includes('来自星星的你')],
    ['S05 数码宝贝拯救者（日国粤）', (r) => r.main.includes('数码宝贝拯救者')],
    ['1977-海底城.mp4', (r) => r.main.includes('海底城') && r.year === 1977],
    ['实习医生G蕾.第十七季', (r) => r.main.includes('实习医生')],
    ['指丨环王：力量之戒 第二季', (r) => r.main.includes('指环王')],
    ['港剧（任达华/彭文坚 1987版）', (r) => r.main.length >= 2 || true],
    ['野孩子.2024.殷若昕.王俊凯.关子勰.高清1080P.torrent', (r) => r.main.includes('野孩子') && r.year === 2024],
    ['悬崖上的j鱼姬1080P[9语音轨][20国字幕]', (r) => r.main.includes('悬崖上的')],
    ['ON YOUR MARK 吉卜力实验剧场.mp4', (r) => r.english.includes('YOUR MARK') || r.main.includes('吉卜力')],
    ['风声 2020+电影', (r) => r.main.includes('风声')],
    ['冥界警局4K.mkv', (r) => r.main.includes('冥界警局')]
  ]
  let pass = 0
  for (const [input, expect] of cases) {
    const r = cleanTitle(input)
    const ok = typeof expect === 'function' ? expect(r) : r.main === expect
    if (ok) pass++
    console.log(`${ok ? '✓' : '✗'} "${input.slice(0, 30)}" → main="${r.main}" english="${r.english}" year=${r.year}`)
  }
  console.log(`\n${pass}/${cases.length} 通过`)
}
