/**
 * 存量书类 notFound 修复核心逻辑单测（纯内存，零生产库/零网络）
 *
 * 覆盖：query 清洗与行级守卫、三种 outcome 分流、相似度守卫、写回字段、CLI/连接守卫。
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   npx cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../../.temp/notfound-book-fix/fix-notfound-book.test.mts
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  prepareBookQuery, isEligibleBookRow, isBookHitMeta, acceptBookCandidate, resolveBookMeta,
  parseJson, deriveMetaMatchStatus, refreshRetrievedAt, buildItemBase, itemUpsertSql, buildShareUpdateSql,
  buildRetrievedAtUpdateSql, buildEdgeUpsertSql, buildRebindSql, buildTargetSql,
  parseCliArgs, assertProdLocalDistinct, assertCandidatePoolCount, loadDoneIds, shouldPause,
  type ProviderLike, type BookSource
} from './core.mts'
import { guardBeforeInit } from './fix-notfound-book.mts'

function bookMeta(title = '无情月球', source: BookSource = 'googlebooks') {
  return {
    tmdbId: 123456,
    source,
    mediaType: 'book',
    title,
    originalTitle: title,
    releaseDate: null,
    year: null,
    posterPath: 'https://cover.example/a.jpg',
    backdropPath: null,
    overview: '',
    voteAverage: null,
    genres: ['历史'],
    retrievedAt: '2026-01-01T00:00:00.000Z'
  }
}

function fakeProvider(source: BookSource, behaviour: 'hit' | 'reject' | 'empty' | 'throw'): ProviderLike {
  return {
    async search(query, type, page) {
      assert.equal(type, 'multi')
      assert.equal(page, 1)
      if (behaviour === 'throw') throw new Error(`${source} 熔断`)
      if (behaviour === 'empty') return { results: [] }
      return {
        results: [
          { externalId: 1, mediaType: 'book', title: query },
          { externalId: 2, mediaType: 'book', title: query }
        ]
      }
    },
    async fetchDetail(id) {
      if (behaviour === 'throw') throw new Error(`${source} detail 失败`)
      // 首个候选用无关标题触发守卫拒绝，第二个候选才命中（验证最多 5 候选逐个评估）
      return bookMeta(behaviour === 'reject' ? '黄金神威北海道刺青囚人争夺编' : '无情月球', source)
    }
  }
}

function providers(map: Partial<Record<BookSource, ProviderLike>>) {
  return (source: BookSource): ProviderLike => {
    const p = map[source]
    if (!p) throw new Error(`no provider ${source}`)
    return p
  }
}

const NOTFOUND_ROW = {
  id: 'share-1',
  title: '《无情月球》（azw3+epub+mobi+pdf)',
  tmdbMeta: JSON.stringify({ tmdbId: 0, source: 'tmdb', mediaType: 'movie', notFound: true, posterPath: null, retrievedAt: '2026-01-01T00:00:00.000Z' }),
  manualMatch: 0,
  aiReviewStatus: 'passed',
  sourceType: 'crawl',
  deletedAt: null
}

describe('query 清洗与行级守卫', () => {
  it('复用治本 helper：书名号+格式簇剥成干净 query', () => {
    assert.equal(prepareBookQuery('《无情月球》（azw3+epub+mobi+pdf)'), '无情月球')
    assert.equal(prepareBookQuery('《愤怒的天才》.mobi'), '愤怒的天才')
  })

  it('长度守卫：空/超长 query 记 no_query', () => {
    assert.equal(prepareBookQuery('《》.epub'), '')
    assert.equal(prepareBookQuery('《' + '书'.repeat(81) + '》.pdf'), '')
  })

  it('行级守卫：书类 notFound 纳入；影视/人工/违规/非爬取一律排除', () => {
    assert.equal(isEligibleBookRow(NOTFOUND_ROW), true)
    assert.equal(isEligibleBookRow({ ...NOTFOUND_ROW, title: '星际穿越 1080p' }), false)
    assert.equal(isEligibleBookRow({ ...NOTFOUND_ROW, manualMatch: 1 }), false)
    assert.equal(isEligibleBookRow({ ...NOTFOUND_ROW, aiReviewStatus: 'offline_illegal' }), false)
    assert.equal(isEligibleBookRow({ ...NOTFOUND_ROW, sourceType: 'manual' }), false)
    assert.equal(isEligibleBookRow({ ...NOTFOUND_ROW, tmdbMeta: JSON.stringify({ tmdbId: 42, notFound: false, mediaType: 'movie' }) }), false)
  })

  it('捞数 SQL 用逗号 JOIN + DISTINCT 且只收强信号', () => {
    const { sql, params } = buildTargetSql(['a', 'b'])
    assert.match(sql, /JSON_TABLE\(s\.tmdbMeta/)
    assert.match(sql, /SELECT DISTINCT/)
    assert.doesNotMatch(sql, /NOT EXISTS/)
    assert.match(sql, /s\.id IN \(\?,\?\)/)
    assert.deepEqual(params, ['a', 'b'])
    assert.match(sql, /LOWER\(s\.title\) REGEXP/ig)
  })

  it('DISTINCT 下 ORDER BY 字段必须来自 SELECT list（防 ER_FIELD_IN_ORDER_NOT_SELECT）', () => {
    const { sql } = buildTargetSql([])
    const selectList = sql.match(/SELECT DISTINCT ([\s\S]*?)\s+FROM /)?.[1] ?? ''
    assert.match(selectList, /CAST\(jt\.m->>'\$\.retrievedAt' AS CHAR\) AS retrievedAt/)
    assert.match(sql, /ORDER BY retrievedAt ASC$/)
    // ORDER BY 不得再出现裸 JSON 表达式（与 SELECT list 不同即被 MySQL 8.4 拒绝）
    assert.doesNotMatch(sql.split('ORDER BY')[1] ?? '', /jt\.m->>/)
  })
})

describe('命中判定与 guardFirstHitByTitle', () => {
  it('书籍命中基础条件：正 ID + 书籍源 + mediaType=book + 非占位标题', () => {
    assert.equal(isBookHitMeta(bookMeta(), 'googlebooks'), true)
    assert.equal(isBookHitMeta({ ...bookMeta(), tmdbId: 0 }, 'googlebooks'), false)
    assert.equal(isBookHitMeta({ ...bookMeta(), notFound: true }, 'googlebooks'), false)
    assert.equal(isBookHitMeta(bookMeta('无情月球', 'douban'), 'googlebooks'), false)
    assert.equal(isBookHitMeta({ ...bookMeta(), title: '(未命名)' }, 'googlebooks'), false)
  })

  it('相似度守卫：同名通过，无关候选拒绝', () => {
    const pass = acceptBookCandidate('无情月球', bookMeta('无情月球'))
    const reject = acceptBookCandidate('无情月球', bookMeta('黄金神威北海道刺青囚人争夺编'))
    assert.equal(pass.ok, true)
    assert.equal(pass.sim, 1)
    assert.equal(reject.ok, false)
  })

  it('posterPath 为空仍算命中（豆瓣 suggest 正常形态）', () => {
    assert.equal(isBookHitMeta({ ...bookMeta(), posterPath: null }, 'googlebooks'), true)
  })
})

describe('三种 outcome 分流（mock provider，零写库）', () => {
  it('matched：googlebooks 首候选被守卫拒绝、第二候选命中，取书籍 meta', async () => {
    const staged: ProviderLike = {
      async search() {
        return { results: [{ externalId: 1, mediaType: 'book' }, { externalId: 2, mediaType: 'book' }] }
      },
      async fetchDetail(id) {
        return id === 1 ? bookMeta('黄金神威北海道刺青囚人争夺编') : bookMeta('无情月球')
      }
    }
    const result = await resolveBookMeta('《无情月球》（azw3+epub+mobi+pdf)', providers({
      googlebooks: staged,
      douban: fakeProvider('douban', 'hit')
    }))
    assert.equal(result.outcome, 'matched')
    assert.equal(result.query, '无情月球')
    assert.equal(result.source, 'googlebooks')
    assert.equal(result.meta.title, '无情月球')
    assert.equal(result.candidates.length, 2)
    assert.equal(result.candidates[0].accepted, false)
    assert.equal(result.candidates[1].accepted, true)
  })

  it('matched：googlebooks 异常吞掉降级 douban 命中，errors 记为 partial', async () => {
    const result = await resolveBookMeta('《无情月球》(epub)', providers({
      googlebooks: fakeProvider('googlebooks', 'throw'),
      douban: fakeProvider('douban', 'hit')
    }))
    assert.equal(result.outcome, 'matched')
    assert.equal(result.source, 'douban')
    assert.equal(result.errors.length, 1)
    assert.match(result.errors[0], /googlebooks/)
  })

  it('not_found：所有源正常响应但无候选过守卫，detail=all_sources_no_candidate', async () => {
    const result = await resolveBookMeta('《无情月球》(epub)', providers({
      googlebooks: fakeProvider('googlebooks', 'reject'),
      douban: fakeProvider('douban', 'reject')
    }))
    assert.equal(result.outcome, 'not_found')
    assert.equal(result.meta, null)
    assert.deepEqual(result.errors, [])
    assert.equal(result.detail, 'all_sources_no_candidate')
  })

  it('failed：源异常/熔断不算查无，errors 汇总且不产出 meta', async () => {
    const result = await resolveBookMeta('《无情月球》(epub)', providers({
      googlebooks: fakeProvider('googlebooks', 'throw'),
      douban: fakeProvider('douban', 'throw')
    }))
    assert.equal(result.outcome, 'failed')
    assert.equal(result.meta, null)
    assert.equal(result.errors.length, 2)
    assert.equal(result.detail, 'source_error:2')
  })

  it('failed：无 query 直接 no_query，零 provider 调用', async () => {
    let called = 0
    const result = await resolveBookMeta('《》.pdf', () => { called++; return fakeProvider('googlebooks', 'hit') })
    assert.equal(result.outcome, 'failed')
    assert.equal(result.detail, 'no_query')
    assert.equal(called, 0)
  })
})

describe('写回字段（仅生成 SQL/参数，不连库）', () => {
  it('matched：metaMatchStatus 派生 matched，UPDATE 带 title 快照与 notFound 条件', () => {
    const meta = bookMeta()
    assert.equal(deriveMetaMatchStatus(meta), 'matched')
    const upd = buildShareUpdateSql({ id: 'id-1', title: '《无情月球》(epub)' }, meta, 'matched', '2026-12-02 00:00:00')
    assert.match(upd.sql, /SET tmdbMeta=\?, metaMatchStatus=\?, updatedAt=\?/)
    assert.match(upd.sql, /WHERE id=\? AND title=\?/)
    assert.match(upd.sql, /JSON_UNQUOTE\(JSON_EXTRACT\(tmdbMeta,'\$\.notFound'\)\)='true'/)
    assert.deepEqual(upd.params.slice(1), ['matched', '2026-12-02 00:00:00', 'id-1', '《无情月球》(epub)'])
    assert.equal(JSON.parse(upd.params[0]).title, '无情月球')
  })

  it('not_found：只刷 retrievedAt，保留 source/mediaType/tmdbId/notFound，不动 metaMatchStatus', () => {
    const original = parseJson(NOTFOUND_ROW.tmdbMeta)
    const refreshed = refreshRetrievedAt(original, '2026-12-03T00:00:00.000Z')
    assert.equal(refreshed.retrievedAt, '2026-12-03T00:00:00.000Z')
    assert.equal(refreshed.notFound, true)
    assert.equal(refreshed.tmdbId, 0)
    assert.equal(refreshed.source, 'tmdb')
    assert.equal(refreshed.mediaType, 'movie')
    assert.equal(deriveMetaMatchStatus(refreshed), 'not_found')
    const upd = buildRetrievedAtUpdateSql({ id: 'id-1', title: NOTFOUND_ROW.title }, refreshed, '2026-12-03 00:00:00')
    assert.doesNotMatch(upd.sql, /metaMatchStatus/)
    assert.equal(upd.params.length, 4)
  })

  it('主绑定 item：e: 键 + book + matched + 0.9 置信度；边 evidence/contentConfidence NULL', () => {
    const base = buildItemBase(bookMeta(), '2026-12-02 00:00:00')
    assert.match(base.groupKey, /^e:googlebooks:book:123456:0$/)
    assert.equal(base.matchStatus, 'matched')
    assert.equal(base.matchConfidence, 0.9)
    assert.equal(base.status, 0)
    const stmt = itemUpsertSql(base)
    assert.match(stmt.sql, /ON DUPLICATE KEY UPDATE/)
    assert.match(stmt.sql, /matchConfidence = CASE WHEN/)
    const edge = buildEdgeUpsertSql('item-1', 'share-1', '2026-12-02 00:00:00')
    assert.match(edge.sql, /evidence,contentConfidence,status/)
    assert.match(edge.sql, /VALUES \(\?,\?,\?,NULL,NULL,0/)
  })

  it('重绑：删旧 evidence=NULL 边，旧 item 无剩余边才硬删；带证据边不动', () => {
    const stmts = buildRebindSql(['old-item', 'item-1'], 'item-1', 'share-1')
    assert.equal(stmts.length, 2)
    assert.match(stmts[0].sql, /evidence IS NULL AND itemId<>\?/)
    assert.match(stmts[1].sql, /DELETE FROM share_item WHERE id=\? AND NOT EXISTS/)
    assert.deepEqual(stmts[1].params, ['old-item', 'old-item'])
  })
})

describe('CLI 与连接安全', () => {
  it('dry-run / force 必须且只能指定一个', () => {
    assert.match(parseCliArgs([]).error, /必须且只能/)
    assert.match(parseCliArgs(['--dry-run', '--force']).error, /必须且只能/)
    assert.equal(parseCliArgs(['--dry-run']).error, '')
    assert.equal(parseCliArgs(['--force']).error, '')
  })

  it('limit / only / retry-failed / interval 解析', () => {
    const o = parseCliArgs(['--force', '--limit=20', '--only=a,b', '--retry-failed', '--interval-ms=100'])
    assert.equal(o.limit, 20)
    assert.deepEqual(o.onlyIds, ['a', 'b'])
    assert.equal(o.retryFailed, true)
    assert.equal(o.intervalMs, 100)
  })

  it('本地库必须是回环地址且与生产不同，否则拒绝启动', () => {
    const local = { host: '127.0.0.1', port: 3306, database: 'admin_project_test' }
    const prod = { host: '122.51.117.18', port: 23303, database: 'admin_project' }
    assert.doesNotThrow(() => assertProdLocalDistinct(local, prod))
    assert.throws(() => assertProdLocalDistinct(prod, prod), /拒绝启动/)
    assert.throws(() => assertProdLocalDistinct({ ...local, host: '10.0.0.2' }, prod), /回环地址/)
  })

  it('断点续跑：retry-failed 时 failed 行重新纳入，matched/not_found 跳过', () => {
    const lines = [
      JSON.stringify({ id: 'a', done: true, outcome: 'matched' }),
      JSON.stringify({ id: 'b', done: true, outcome: 'not_found' }),
      JSON.stringify({ id: 'c', done: true, outcome: 'failed' })
    ]
    assert.deepEqual([...loadDoneIds(lines, false)].sort(), ['a', 'b', 'c'])
    assert.deepEqual([...loadDoneIds(lines, true)].sort(), ['a', 'b'])
  })

  it('连续失败 10 条自动暂停', () => {
    assert.equal(shouldPause(9), false)
    assert.equal(shouldPause(10), true)
  })

  it('候选池自检按候选池口径：811 条放行，0/NaN 抛错（不再用 12070 全量口径）', () => {
    assert.doesNotThrow(() => assertCandidatePoolCount(811))
    assert.doesNotThrow(() => assertCandidatePoolCount(257))
    assert.throws(() => assertCandidatePoolCount(0), /候选池数量级自检失败/)
    assert.throws(() => assertCandidatePoolCount(Number.NaN), /候选池数量级自检失败/)
  })
})

describe('连接自检必须先于 initDatabase（QA P1）', () => {
  const prod = { host: '122.51.117.18', port: 23303, database: 'admin_project' }
  const local = { host: '127.0.0.1', port: 3306, database: 'admin_project_test' }

  it('local 误指生产地址：断言在 initDatabase 之前失败，零初始化且退出码非 0', async () => {
    const order: string[] = []
    await assert.rejects(
      guardBeforeInit({
        readLocal: () => ({ ...prod }), // .env 被误配成生产地址
        readProd: () => ({ ...prod }),
        emitLine: (line) => order.push(line),
        initialize: async () => { order.push('INIT_DATABASE_CALLED') },
        exitWith: (code) => { throw new Error(`EXIT_${code}`) }
      }),
      /EXIT_2/
    )
    assert.equal(order.includes('INIT_DATABASE_CALLED'), false, '断言失败后绝不能调用 initDatabase')
    assert.ok(order.some(l => l.includes('连接自检失败')), '必须打印拦截原因')
    assert.ok(order.some(l => l.includes('未执行 initDatabase')), '必须明示未初始化')
  })

  it('两端相同也必须在 initDatabase 之前拦截', async () => {
    let initCalls = 0
    await assert.rejects(
      guardBeforeInit({
        readLocal: () => ({ ...local, database: prod.database, host: prod.host, port: prod.port }),
        readProd: () => ({ ...prod }),
        emitLine: () => {},
        initialize: async () => { initCalls++ },
        exitWith: (code) => { throw new Error(`EXIT_${code}`) }
      }),
      /EXIT_2/
    )
    assert.equal(initCalls, 0)
  })

  it('自检通过才调用 initDatabase，且两端连接在初始化前已打印', async () => {
    const order: string[] = []
    await guardBeforeInit({
      readLocal: () => ({ ...local }),
      readProd: () => ({ ...prod }),
      emitLine: (line) => order.push(line),
      initialize: async () => { order.push('INIT_DATABASE_CALLED') },
      exitWith: (code) => { throw new Error(`EXIT_${code}`) }
    })
    const initAt = order.indexOf('INIT_DATABASE_CALLED')
    assert.ok(initAt >= 0)
    assert.ok(order.some((l, i) => i < initAt && l.includes('本地库（sequelize/provider）')))
    assert.ok(order.some((l, i) => i < initAt && l.includes('生产库（独立 mysql2）')))
    assert.equal(process.env.DB_DROP_UNREGISTERED, 'false')
  })
})
