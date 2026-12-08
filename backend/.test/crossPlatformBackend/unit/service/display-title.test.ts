/**
 * 展示标题统一产出单测（displayTitle 纯函数，零 ORM/网络依赖）。
 * 运行：cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/display-title.test.ts
 *
 * 覆盖 .docs/12-04/AI短剧识别优化方案.md 步骤 4：
 * - 优先级：tmdb 正式名 > 保守清洗 share.title（不采信可能带噪声的条目名）
 * - 保守清洗只去噪声、不前缀截断
 * - 保护合法短名（A计划/IT狂人/DNA恋人）——不能用 CJK 数量启发式误伤
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cleanDisplayTitle, displayTitleOf } from '@/service/Share/shared/displayTitle'

describe('cleanDisplayTitle — 保守清洗（去噪声不截断）', () => {
  it('短剧原始命名剥序号/集数/演员/年份', () => {
    assert.equal(
      cleanDisplayTitle('54.天亮之前屋里有人（59集）韩琪&祭沅江&张靖涵&雅森2026'),
      '天亮之前屋里有人'
    )
  })

  it('动态漫合集剥形态词与括号，保留剧名主体', () => {
    assert.equal(cleanDisplayTitle('斗罗大陆2绝世唐门·动态漫(合集)'), '斗罗大陆2绝世唐门')
  })

  it('画质技术串整词剥离，不碰剧名', () => {
    assert.equal(cleanDisplayTitle('流浪地球2 1080p 中字'), '流浪地球2 中字')
  })

  it('孤立字母穿插的剧名不被前缀截断（与 cleanTitle 的关键差异）', () => {
    const t = '实习医生G蕾'
    assert.equal(cleanDisplayTitle(t), t)
  })

  it('合法短作品名原样保留（A计划/IT狂人/DNA恋人/G20危机）', () => {
    for (const legal of ['A计划', 'IT狂人', 'DNA恋人', 'G20危机', 'A计划续集']) {
      assert.equal(cleanDisplayTitle(legal), legal)
    }
  })

  it('空输入返回空串', () => {
    assert.equal(cleanDisplayTitle(''), '')
    assert.equal(cleanDisplayTitle(null), '')
  })
})

describe('displayTitleOf — 三端统一优先级', () => {
  it('tmdb 正式名最高优先', () => {
    assert.equal(
      displayTitleOf({ shareTitle: '54.天亮之前屋里有人（59集）...2026', tmdbTitle: '天亮之前屋里有人' }),
      '天亮之前屋里有人'
    )
  })

  it('无 tmdb 时用保守清洗 share.title（不采信条目名，避免残缺串/误判）', () => {
    assert.equal(
      displayTitleOf({ shareTitle: '斗罗大陆2绝世唐门·动态漫(合集)' }),
      '斗罗大陆2绝世唐门'
    )
    assert.equal(displayTitleOf({ shareTitle: '03.盛世谋（84集）蓝博＆谭盐盐2026' }), '盛世谋')
  })

  it('tmdb 名为空串时回退清洗', () => {
    assert.equal(displayTitleOf({ shareTitle: 'A计划 1080p', tmdbTitle: '   ' }), 'A计划')
  })

  it('match=mismatch 时拒绝错绑的 tmdb 名，降级保守清洗 share.title', () => {
    // 短剧被爬虫错绑"泰坦尼克号"——信任 tmdb 会把错名端上桌
    assert.equal(
      displayTitleOf({
        shareTitle: '斗罗大陆2绝世唐门·动态漫(合集)',
        tmdbTitle: '泰坦尼克号',
        match: 'mismatch'
      }),
      '斗罗大陆2绝世唐门'
    )
  })

  it('match 兼容对象/JSON字符串/直接值三种投影形态', () => {
    const shareTitle = '斗罗大陆2绝世唐门·动态漫(合集)'
    const tmdbTitle = '泰坦尼克号'
    // 对象形态（详情接口，Sequelize 自动 parse JSON 列）
    assert.equal(displayTitleOf({ shareTitle, tmdbTitle, aiReviewResult: { match: 'mismatch' } }), '斗罗大陆2绝世唐门')
    // JSON 字符串形态（列表 JSON_OBJECT 投影，mysql2 可能回字符串）
    assert.equal(displayTitleOf({ shareTitle, tmdbTitle, aiReviewResult: '{"match":"mismatch","kind":"tv"}' }), '斗罗大陆2绝世唐门')
    // 直接 match 值形态（调用方已取出）
    assert.equal(displayTitleOf({ shareTitle, tmdbTitle, match: 'mismatch' }), '斗罗大陆2绝世唐门')
    // 非 mismatch 一律信任 tmdb
    assert.equal(displayTitleOf({ shareTitle, tmdbTitle, aiReviewResult: { match: 'match' } }), '泰坦尼克号')
  })

  it('展示去干扰：多个防爬插入字母的标题被清洗为可读名', () => {
    // 生产样本：M没R人H会T听D到N你D的J尖J叫2026
    assert.equal(cleanDisplayTitle('M没R人H会T听D到N你D的J尖J叫2026'), '没人会听到你的尖叫')
    assert.equal(cleanDisplayTitle('Z战L栗C丛L林 2025'), '战栗丛林')
    assert.equal(cleanDisplayTitle('H黑Q枪G高J举2025'), '黑枪高举')
  })

  it('展示去干扰：合法片名单字母开头保留（A计划/IT狂人/哆啦A梦/L伦敦呼叫）', () => {
    assert.equal(cleanDisplayTitle('A计划'), 'A计划')
    assert.equal(cleanDisplayTitle('IT狂人'), 'IT狂人')
    assert.equal(cleanDisplayTitle('DNA恋人'), 'DNA恋人')
    assert.equal(cleanDisplayTitle('哆啦A梦'), '哆啦A梦')
    // 单前缀字母无法与合法片名纯规则区分（A计划续集 vs S上海环球），一律保守保留
    assert.equal(cleanDisplayTitle('S上海环球美食超级争霸赛2026'), 'S上海环球美食超级争霸赛')
    assert.equal(cleanDisplayTitle('A计划续集'), 'A计划续集')
    assert.equal(cleanDisplayTitle('实习医生G蕾'), '实习医生G蕾')
  })

  it('match=match / 未审查时仍信任 tmdb 正式名', () => {
    assert.equal(
      displayTitleOf({ shareTitle: '泰坦尼克号 1080p 中字', tmdbTitle: '泰坦尼克号', match: 'match' }),
      '泰坦尼克号'
    )
    assert.equal(
      displayTitleOf({ shareTitle: '泰坦尼克号 1080p 中字', tmdbTitle: '泰坦尼克号' }),
      '泰坦尼克号'
    )
  })
})

describe('displayTitleOf — 占位 meta 降级（2026-12-08 bug 修复）', () => {
  // 富化失败 meta 形态（enrichByTitle notFound 分支）：tmdbId=0/notFound=true/title=原始脏标题
  const raw = '40.烬九州第四十期（143集）'
  const placeholder = { tmdbId: 0, tmdbNotFound: true, tmdbTitle: raw }

  it('占位 meta 的 title 不能当正式名，降级保守清洗', () => {
    assert.equal(displayTitleOf({ shareTitle: raw, ...placeholder }), '烬九州第四十期')
    assert.equal(
      displayTitleOf({
        shareTitle: '03.盛世谋（84集）蓝博＆谭盐盐2026',
        tmdbTitle: '03.盛世谋（84集）蓝博＆谭盐盐2026',
        tmdbId: 0,
        tmdbNotFound: true
      }),
      '盛世谋'
    )
  })

  it('真命中 meta（tmdbId>0）端正式名，不被降级', () => {
    assert.equal(
      displayTitleOf({ shareTitle: raw, tmdbTitle: '烬九州', tmdbId: 423, tmdbNotFound: false }),
      '烬九州'
    )
    // 合法短名也不被 cleanDisplayTitle 误伤
    assert.equal(
      displayTitleOf({ shareTitle: 'A计划 1080p', tmdbTitle: 'A计划', tmdbId: 60145 }),
      'A计划'
    )
  })

  it('mismatch 与占位 meta 任一成立即降级', () => {
    assert.equal(
      displayTitleOf({ shareTitle: raw, tmdbTitle: '泰坦尼克号', tmdbId: 0, tmdbNotFound: true, match: 'mismatch' }),
      '烬九州第四十期'
    )
    assert.equal(
      displayTitleOf({ shareTitle: raw, tmdbTitle: raw, tmdbId: 0, match: 'match' }),
      '烬九州第四十期'
    )
  })

  it('单判据边界：仅 tmdbNotFound=true 或仅 tmdbId=0 也降级；判据缺省保持旧行为', () => {
    assert.equal(displayTitleOf({ shareTitle: raw, tmdbTitle: raw, tmdbNotFound: true }), '烬九州第四十期')
    assert.equal(displayTitleOf({ shareTitle: raw, tmdbTitle: raw, tmdbId: 0 }), '烬九州第四十期')
    // 缺省判据（老调用方只传 tmdbTitle）行为不变
    assert.equal(displayTitleOf({ shareTitle: raw, tmdbTitle: '烬九州' }), '烬九州')
  })
})
