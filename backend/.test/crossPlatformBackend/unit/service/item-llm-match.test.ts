/**
 * 条目 LLM 识别并匹配的纯函数单测（.docs/12-10/条目页LLM识别并匹配方案.md）
 *
 * 覆盖两条数据正确性不变量：
 *   1. 目标 groupKey 遵循 e:tmdb:<kind>:<id>:<season>，movie/tv 分 ID 空间，季号保留
 *   2. 升级 patch 只写有值元数据——覆盖式 replaceItemFields 下 TMDB 缺字段不清空条目已有值
 */
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildTargetGroupKey,
  buildLlmMatchPatch,
  formatLlmMatchLogLine,
  type LlmMatchDetail
} from '../../../../apps/crossPlatformBackend/src/service/Share/ItemService/ItemLlmMatchJob'

/** 复刻前端 messageParser 的 item 行正则（协议契约，改动需同步） */
const ITEM_LINE = /\[(\d+)\/(\d+)\]\s*(?:id=(\S+)\s*)?(.*)$/
const REASON = /reason=(.*)$/

describe('buildTargetGroupKey', () => {
  it('movie 与 tv 同 id 产出不同键（TMDB 两套独立 ID 空间，防串片）', () => {
    const movie = buildTargetGroupKey(4588, 'movie', 0)
    const tv = buildTargetGroupKey(4588, 'tv', 0)
    assert.equal(movie, 'e:tmdb:movie:4588:0')
    assert.equal(tv, 'e:tmdb:tv:4588:0')
    assert.notEqual(movie, tv)
  })

  it('保留原条目的季号（剧集按季出卡，不把 S4 拍平到 S0）', () => {
    assert.equal(buildTargetGroupKey(42009, 'tv', 4), 'e:tmdb:tv:42009:4')
    assert.equal(buildTargetGroupKey(42009, 'tv', 0), 'e:tmdb:tv:42009:0')
  })
})

describe('buildLlmMatchPatch', () => {
  const baseMeta = { title: '星际变种' }
  const tmdbId = 777

  it('身份字段必写：标题/类型/外部ID/状态/置信度一个不少', () => {
    const patch = buildLlmMatchPatch(baseMeta, 'tv', tmdbId, 'X星际变种2026', 0.9)
    assert.equal(patch.title, '星际变种')
    assert.equal(patch.kind, 'tv')
    assert.equal(patch.externalSource, 'tmdb')
    assert.equal(patch.externalId, '777')
    assert.equal(patch.matchStatus, 'matched')
    assert.equal(patch.matchConfidence, 0.9)
    // LLM 置信度为 0 时兜底 0.8
    assert.equal(buildLlmMatchPatch(baseMeta, 'tv', tmdbId, '星际变种', 0).matchConfidence, 0.8)
  })

  it('TMDB 缺字段时已存在的元数据不被清空（patch 里不出现这些键）', () => {
    const patch = buildLlmMatchPatch(baseMeta, 'tv', tmdbId, '星际变种', 0.9)
    for (const key of ['posterPath', 'overview', 'voteAverage', 'year', 'releaseDate', 'originalTitle', 'genres']) {
      assert.equal(key in patch, false, `${key} 不应在 TMDB 缺值时写空`)
    }
  })

  it('TMDB 有值时元数据正常写入', () => {
    const patch = buildLlmMatchPatch(
      {
        title: '星际变种',
        posterPath: '/x.jpg',
        overview: '简介',
        voteAverage: 8.5,
        year: 2026,
        releaseDate: '2026-01-01',
        originalTitle: 'Original',
        genres: ['Sci-Fi', 'Drama']
      },
      'tv', tmdbId, '星际变种', 0.9
    )
    assert.equal(patch.posterPath, '/x.jpg')
    assert.equal(patch.overview, '简介')
    assert.equal(patch.voteAverage, 8.5)
    assert.equal(patch.year, 2026)
    assert.equal(patch.releaseDate, '2026-01-01')
    assert.equal(patch.originalTitle, 'Original')
    assert.deepEqual(patch.genres, ['Sci-Fi', 'Drama'])
  })

  it('voteAverage=0 视为无效不写（防零分覆盖已有评分）', () => {
    const patch = buildLlmMatchPatch({ title: 'X', voteAverage: 0 }, 'movie', 1, 'X', 0.9)
    assert.equal('voteAverage' in patch, false)
  })

  it('TMDB 标题缺失时回退到 LLM query（至少不写空标题）', () => {
    const patch = buildLlmMatchPatch({}, 'movie', 1, '识别出的片名', 0.9)
    assert.equal(patch.title, '识别出的片名')
  })
})

describe('formatLlmMatchLogLine（消息盒子明细协议）', () => {
  const detail: LlmMatchDetail = {
    query: '星际变种',
    source: 'llm',
    confidence: 0.92,
    reason: '汉字间 X 为防爬干扰，文件树高频节点为星际变种',
    evidence: ['/星际变种/S01', '/星际变种/S02'],
    tmdbTitle: '星际变种',
    tmdbId: 777,
    mediaType: 'tv'
  }
  const jobId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'

  it('行首为 [ItemLlmMatch]（dbAppender 依赖此提取 category，否则明细查不到）', () => {
    const line = formatLlmMatchLogLine(jobId, 2, 5, 'X星际变种2026', 'matched', detail)
    assert.equal(line.startsWith('[ItemLlmMatch] '), true)
  })

  it('能被前端 messageParser 的 item 正则解析，序号/正文/reason 齐全', () => {
    const line = formatLlmMatchLogLine(jobId, 2, 5, 'X星际变种2026', 'matched', detail)
    const m = ITEM_LINE.exec(line)
    assert.ok(m, `行应匹配 item 协议：${line}`)
    assert.equal(m![1], '2')
    assert.equal(m![2], '5')
    assert.equal(m![3], undefined, '不写 id=，避免条目 id 被误当资源 id 回填')
    assert.ok(m![4]!.includes('X星际变种2026 → 星际变种'))
    assert.ok(m![4]!.includes('[llm/0.92]'))
    assert.ok(m![4]!.includes('TMDB:星际变种(tv/777)'))
    assert.equal(REASON.exec(m![4])?.[1], detail.reason)
  })

  it('jobId 嵌在序号之前：既隔离并发任务，又不污染展示正文', () => {
    const line = formatLlmMatchLogLine(jobId, 1, 1, '标题', 'matched', detail)
    assert.ok(line.includes(`jobId=${jobId} [`))
    const m = ITEM_LINE.exec(line)!
    assert.equal(m[4]!.includes('jobId='), false)
  })

  it('跳过/未找到的明细也带 LLM 依据，运营能区分「降级」与「TMDB 无收录」', () => {
    const fallback: LlmMatchDetail = { ...detail, source: 'fallback', confidence: 0.3, tmdbId: null, reason: 'LLM 不可用，按标题清洗降级' }
    const m = ITEM_LINE.exec(formatLlmMatchLogLine(jobId, 1, 2, '5守夜人2024', 'skipped', fallback))!
    assert.ok(m[4]!.includes('[fallback/0.30]'))
    assert.ok(m[4]!.includes('skipped'))
    assert.equal(REASON.exec(m[4])?.[1], 'LLM 不可用，按标题清洗降级')
    assert.equal(m[4]!.includes('TMDB:'), false)
  })

  it('片名/依据里的协议触发词被剥离，避免误判为 start/finish 行', () => {
    const dirty: LlmMatchDetail = { ...detail, reason: '任务完成后确认这是任务启动的片名' }
    const line = formatLlmMatchLogLine(jobId, 1, 1, '任务已开始的片子', 'matched', dirty)
    assert.equal(/任务启动|已开始|任务完成|导入完成|刮削完成|检测完成|刷新完成/.test(line), false)
  })

  it('evidence 最多取 3 条（LLM 给 5 条，明细不灌满）', () => {
    const many: LlmMatchDetail = { ...detail, evidence: ['a', 'b', 'c', 'd', 'e'] }
    const line = formatLlmMatchLogLine(jobId, 1, 1, '标题', 'matched', many)
    assert.ok(line.includes('evidence=a|b|c'))
    assert.equal(line.includes('|d'), false)
  })
})
