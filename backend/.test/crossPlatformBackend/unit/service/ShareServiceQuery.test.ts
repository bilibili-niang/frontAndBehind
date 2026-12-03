/**
 * ShareService/query.buildShareListWhere 单元测试（方案 §5 svc 矩阵：Share 查询条件构造纯逻辑）
 *
 * 覆盖：
 *   ① 默认 sourceType 口径（crawl+import）/ 显式传入精确过滤
 *   ② status 显式透传（禁止默认值——历史 bug 防回归）、deleted 三态、platform/linkStatus/hasTree
 *   ③ aiReviewStatus（'__none__' NULL 查询 / 白名单 / 非白名单忽略）
 *   ④ metaMatchStatus 白名单三态
 *   ⑤ keyword 长词 FULLTEXT 短语 MATCH / 单字符降级 Op.or LIKE（中文标题 + TMDB 外文原名）
 *   ⑥ genre/country 白名单（防 LIKE 注入）与年份区间换算
 *   ⑦ codeStatus 五派生态（has_code/free/missing/invalid/unchecked）与非法值忽略
 * 手法：纯函数直测（零 stub、零 DB、零网络——模块仅依赖 sequelize 操作符与枚举常量）。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ShareServiceQuery.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Op, literal } from 'sequelize'
import type { Literal } from 'sequelize'

import { buildShareListWhere } from '../../../../apps/crossPlatformBackend/src/service/Share/ShareService/query'
import type { ShareListQuery } from '../../../../apps/crossPlatformBackend/src/service/Share/ShareService/query'
import { PUBLIC_SOURCE_TYPES, LINK_STATUS, TMDB_GENRE_WHITELIST } from '../../../../apps/crossPlatformBackend/src/config/shareEnums'
import ShareRepository from '../../../../apps/crossPlatformBackend/src/repository/ShareRepository'
import { DEFAULT_SEARCH_GATES } from '../../../../apps/crossPlatformBackend/src/service/Share/shared/searchGates'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

/** 便于断言的 where 取值助手 */
const w = (where: Record<string | symbol, unknown>, key: string | symbol) => where[key as any]

test('① 默认 sourceType 为 crawl+import 内容资源口径；显式传入则精确过滤', () => {
  const def = buildShareListWhere({})
  assert.deepEqual(w(def, 'sourceType'), { [Op.in]: [...PUBLIC_SOURCE_TYPES] })
  const explicit = buildShareListWhere({ sourceType: 'crawl' as never })
  assert.equal(w(explicit, 'sourceType'), 'crawl')
})

test('② status 仅显式传入过滤；deleted 三态映射 deletedAt；hasTree 0/1', () => {
  const bare = buildShareListWhere({})
  assert.equal(w(bare, 'status'), undefined, '不传 status 不加默认值（管理端全量口径，历史 bug 防回归）')

  assert.equal(w(buildShareListWhere({ status: 1 }), 'status'), 1)

  assert.deepEqual(w(buildShareListWhere({ deleted: true }), 'deletedAt'), { [Op.not]: null })
  assert.deepEqual(w(buildShareListWhere({ deleted: false }), 'deletedAt'), { [Op.is]: null })
  assert.equal(w(buildShareListWhere({}), 'deletedAt'), undefined)

  assert.equal(w(buildShareListWhere({ hasTree: true }), 'hasTree'), 1)
  assert.equal(w(buildShareListWhere({ hasTree: false }), 'hasTree'), 0)

  assert.equal(w(buildShareListWhere({ platform: 'QUARK' }), 'platform'), 'QUARK')
  assert.equal(w(buildShareListWhere({ linkStatus: 2 }), 'linkStatus'), 2)
})

test('③ aiReviewStatus：__none__ 映射 NULL；白名单透传；非法值忽略', () => {
  assert.deepEqual(w(buildShareListWhere({ aiReviewStatus: '__none__' }), 'aiReviewStatus'), { [Op.is]: null })
  assert.equal(w(buildShareListWhere({ aiReviewStatus: 'passed' }), 'aiReviewStatus'), 'passed')
  assert.equal(w(buildShareListWhere({ aiReviewStatus: 'suspicious' }), 'aiReviewStatus'), 'suspicious')
  assert.equal(w(buildShareListWhere({ aiReviewStatus: "'; DROP TABLE" }), 'aiReviewStatus'), undefined, '白名单外忽略（防注入）')
  assert.equal(w(buildShareListWhere({}), 'aiReviewStatus'), undefined)
})

test('④ metaMatchStatus 白名单三态', () => {
  assert.equal(w(buildShareListWhere({ metaMatchStatus: 'matched' }), 'metaMatchStatus'), 'matched')
  assert.equal(w(buildShareListWhere({ metaMatchStatus: 'unmatched' }), 'metaMatchStatus'), 'unmatched')
  assert.equal(w(buildShareListWhere({ metaMatchStatus: 'not_found' }), 'metaMatchStatus'), 'not_found')
  assert.equal(w(buildShareListWhere({ metaMatchStatus: 'hacker' }), 'metaMatchStatus'), undefined)
})

test('⑤ keyword trim 后：长词走 FULLTEXT 短语 MATCH（Op.and），单字符降级 Op.or 双路 LIKE', () => {
  // 2026-12-03：长词走 ngram FULLTEXT（4~6s → ~30ms），短语包裹保证与 LIKE 语义一致
  const longWhere = buildShareListWhere({ keyword: '  三体  ' })
  const and = w(longWhere, Op.and) as any[]
  assert.equal(and.length, 1, 'trim 后走单条 MATCH literal')
  assert.match((and[0] as Literal).val, /MATCH\(`share`\.`title`, `share`\.`originalTitle`\) AGAINST \('"三体"' IN BOOLEAN MODE\)/)
  assert.equal(w(longWhere, Op.or), undefined, '长词不占 Op.or（避免覆盖 publicScope hasTree 门槛）')

  // 单字符：ngram token_size=2 无法成词，必须降级 LIKE 双分支（保持原语义、不漏结果）
  const shortWhere = buildShareListWhere({ keyword: '  a  ' })
  const or = w(shortWhere, Op.or) as any[]
  assert.deepEqual(or, [
    { title: { [Op.like]: '%a%' } },
    { 'tmdbMeta.originalTitle': { [Op.like]: '%a%' } }
  ])

  // 纯空白 keyword 不生效
  assert.equal(w(buildShareListWhere({ keyword: '   ' }), Op.or), undefined)
  assert.equal(w(buildShareListWhere({ keyword: '   ' }), Op.and), undefined)
})

test('⑤b keyword + codeStatus 同时存在：MATCH 条件不被 codeStatus 的 Op.and 覆盖', () => {
  const where = buildShareListWhere({ keyword: '三体', codeStatus: 'has_code' })
  const and = w(where, Op.and) as any[]
  assert.equal(and.length, 3, 'MATCH literal + 有码两段与')
  assert.match((and[0] as Literal).val, /MATCH\(/)
  assert.deepEqual(and[1], { extractCode: { [Op.ne]: null } })
  assert.deepEqual(and[2], { extractCode: { [Op.ne]: '' } })
})

test('⑥ genre/country 白名单（zh-CN 名称 / 两位大写 ISO），年份区间换算', () => {
  assert.ok((TMDB_GENRE_WHITELIST as readonly string[]).includes('科幻'), '前置：科幻在白名单')
  assert.deepEqual(w(buildShareListWhere({ genre: '科幻' }), 'tmdbMeta.genres'), { [Op.like]: '%"科幻"%' })
  assert.equal(w(buildShareListWhere({ genre: '不存在类型' }), 'tmdbMeta.genres'), undefined)

  assert.deepEqual(w(buildShareListWhere({ country: 'cn' }), 'tmdbMeta.originCountry'), { [Op.like]: '%"CN"%' }, '小写归一大写')
  assert.equal(w(buildShareListWhere({ country: 'C1' }), 'tmdbMeta.originCountry'), undefined, '非两位大写字母拒绝')

  assert.deepEqual(w(buildShareListWhere({ yearFrom: 2000 }), 'tmdbMeta.year'), { [Op.gte]: 2000 })
  assert.deepEqual(w(buildShareListWhere({ yearTo: '2020' }), 'tmdbMeta.year'), { [Op.lte]: 2020 }, '字符串年份强转')
  assert.deepEqual(w(buildShareListWhere({ yearFrom: 1990, yearTo: 1999 }), 'tmdbMeta.year'), { [Op.gte]: 1990, [Op.lte]: 1999 })
  assert.equal(w(buildShareListWhere({ yearFrom: 1900 }), 'tmdbMeta.year'), undefined, '1900 边界（>1900 才生效）')
  assert.equal(w(buildShareListWhere({ yearFrom: 'abc' }), 'tmdbMeta.year'), undefined, 'NaN 忽略')
})

test('⑦ codeStatus=has_code：有码两段与', () => {
  const where = buildShareListWhere({ codeStatus: 'has_code' })
  const and = w(where, Op.and) as any[]
  assert.deepEqual(and, [{ extractCode: { [Op.ne]: null } }, { extractCode: { [Op.ne]: '' } }])
})

test('⑧ codeStatus=free：无码且有树（literal 生成列）', () => {
  const where = buildShareListWhere({ codeStatus: 'free' })
  const and = w(where, Op.and) as unknown[]
  assert.equal(and.length, 2)
  assert.deepEqual(and[0], { [Op.or]: [{ extractCode: { [Op.is]: null } }, { extractCode: '' }] })
  assert.match((and[1] as Literal).val, /`share`\.`hasTree` = 1/)
})

test('⑨ codeStatus=missing：无码无树且链接有效', () => {
  const where = buildShareListWhere({ codeStatus: 'missing' })
  const and = w(where, Op.and) as any[]
  assert.equal(and.length, 3)
  assert.match((and[1] as Literal).val, /`share`\.`hasTree` = 0/)
  assert.equal(and[2].linkStatus, LINK_STATUS.VALID)
})

test('⑩ codeStatus=invalid：无码无树且链接失效', () => {
  const where = buildShareListWhere({ codeStatus: 'invalid' })
  const and = w(where, Op.and) as any[]
  assert.equal(and[2].linkStatus, LINK_STATUS.INVALID)
})

test('⑪ codeStatus=unchecked：无码无树且未检测/检测异常', () => {
  const where = buildShareListWhere({ codeStatus: 'unchecked' })
  const and = w(where, Op.and) as any[]
  assert.deepEqual(and[2].linkStatus, { [Op.in]: [LINK_STATUS.UNCHECKED, LINK_STATUS.ERROR] })
})

test('⑫ 非法 codeStatus 值忽略（不进 Op.and）', () => {
  const where = buildShareListWhere({ codeStatus: 'anything' } as never)
  assert.equal(w(where, Op.and), undefined)
})

test('⑬ 组合筛选互不覆盖（status+deleted+keyword+hasTree 同构）', () => {
  const where = buildShareListWhere({ status: 1, deleted: false, hasTree: true, keyword: 'x' })
  assert.equal(w(where, 'status'), 1)
  assert.deepEqual(w(where, 'deletedAt'), { [Op.is]: null })
  assert.equal(w(where, 'hasTree'), 1)
  assert.ok(Array.isArray(w(where, Op.or)))
})

// 2026-12-03 bug 回归：findSuggestRows 单字符降级的 Op.or 曾覆盖 publicScope 的 hasTree 门槛。
/** 用固定默认 gates 走真实合并逻辑，stub model.findAll 捕获 where（零 DB） */
async function captureSuggestWhere(keyword: string): Promise<Record<string | symbol, unknown>> {
  const repo = new ShareRepository()
  ;(repo as any).buildPublicScopeWhere = async (extra: Record<string | symbol, unknown>) =>
    (repo as any).buildPublicScopeWhereSync(extra, DEFAULT_SEARCH_GATES)
  let captured: any = null
  ;(repo as any).model = { findAll: async (opts: any) => { captured = opts; return [] } }
  await repo.findSuggestRows(keyword)
  return captured.where
}

test('⑭ findSuggestRows 单字符：hasTree 门槛 Op.or 保留，关键词 LIKE 以嵌套 OR 共存', async () => {
  const where = await captureSuggestWhere(' 沙 ')
  // 门槛三项不能被关键词 Op.or 覆盖
  const scopeOr = w(where, Op.or) as any[]
  assert.ok(Array.isArray(scopeOr), 'hasTree 门槛 Op.or 必须保留（不被单字符 LIKE 覆盖）')
  assert.equal(scopeOr.length, 3)
  // 关键词条件包在 Op.and 内的 Op.or（嵌套 OR 语义，摊平会退化成 AND）
  const and = w(where, Op.and) as any[]
  assert.equal(and.length, 1)
  assert.deepEqual(and[0], {
    [Op.or]: [
      { title: { [Op.like]: '%沙%' } },
      { 'tmdbMeta.originalTitle': { [Op.like]: '%沙%' } }
    ]
  })
})

test('⑮ findSuggestRows 长词：MATCH 走 Op.and 且门槛 Op.or 保留', async () => {
  const where = await captureSuggestWhere('三体')
  assert.ok(Array.isArray(w(where, Op.or)), '长词路径门槛同样保留')
  const and = w(where, Op.and) as any[]
  assert.equal(and.length, 1)
  assert.match((and[0][Op.and] as Literal).val, /MATCH\(`share`\.`title`, `share`\.`originalTitle`\) AGAINST \('"三体"' IN BOOLEAN MODE\)/)
})

test('⑯ findSuggestRows 空关键词：只留 publicScope 门槛，不引入关键词条件', async () => {
  const where = await captureSuggestWhere('   ')
  assert.ok(Array.isArray(w(where, Op.or)), '门槛保留')
  assert.equal(w(where, Op.and), undefined, '空词不加任何 Op.and 条件')
})
