/**
 * schema/share 11 模型契约单测（Wave2 mu / 方案 §5 矩阵 schema）
 *
 * 覆盖口径（任务 E 项落地——实测 src/schema/share/ 为 Sequelize 模型而非 zod schema，
 * 故按"属性契约 + 内存 validate 分支"测，同为纯内存零外呼，覆盖成本相等）：
 * ① 11 个模型 tableName 契约（防误改表名）；
 * ② ShareItem 深测：ITEM_KINDS 九值常量、关键列默认值（kind/seasonNumber/externalSource/matchStatus）、
 *    主键 CHAR(32) 无横线 UUID 默认生成、build validate 缺 groupKey → notNull、合法数据通过；
 * ③ ShareReport 深测：REPORT_STATUS 常量、缺 reason/reportShareId → notNull、默认 reportType/status；
 * ④ ShareTag：唯一索引 uk_shareTag_name、name/typeId 列契约；
 * ⑤ TmdbMetaCache：source+cacheKey 唯一索引、hitCount 默认 0。
 * 其余 6 模型（Share/ShareFilm/ShareFilmMap/ShareHealthSnapshot/ShareItemMap/ShareTagType）
 * 做浅契约（tableName + 模型可实例化），深测投入集中在风险最高的 item 化核心表。
 *
 * Sequelize build().validate() 为纯内存校验（不触库）；守卫兜底防回归。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/schema/share.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type Model from 'sequelize/types/lib/model'
import { Sequelize } from 'sequelize-typescript'
import ShareItem, { ITEM_KINDS } from '../../../../apps/crossPlatformBackend/src/schema/share/ShareItem'
import Share from '../../../../apps/crossPlatformBackend/src/schema/share/Share'
import ShareFilm from '../../../../apps/crossPlatformBackend/src/schema/share/ShareFilm'
import ShareFilmMap from '../../../../apps/crossPlatformBackend/src/schema/share/ShareFilmMap'
import ShareHealthSnapshot from '../../../../apps/crossPlatformBackend/src/schema/share/ShareHealthSnapshot'
import ShareItemMap from '../../../../apps/crossPlatformBackend/src/schema/share/ShareItemMap'
import ShareReport from '../../../../apps/crossPlatformBackend/src/schema/share/ShareReport'
import ShareTag from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTag'
import ShareTagMap from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTagMap'
import ShareTagType from '../../../../apps/crossPlatformBackend/src/schema/share/ShareTagType'
import TmdbMetaCache from '../../../../apps/crossPlatformBackend/src/schema/share/TmdbMetaCache'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）：模型装饰器定义纯内存，守卫兜底防回归
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// sequelize-typescript 模型需挂到 Sequelize 实例（addModels）后 build/validate/rawAttributes 才可用；
// 构造只做元数据初始化，不 authenticate 不触网（纯内存）；ShareTag 的外键依赖 ShareTagType，全量挂载
let seq: Sequelize
before(() => {
  seq = new Sequelize({
    dialect: 'mysql',
    host: '127.0.0.1',
    logging: false,
    models: [Share, ShareFilm, ShareFilmMap, ShareHealthSnapshot, ShareItem, ShareItemMap, ShareReport, ShareTag, ShareTagMap, ShareTagType, TmdbMetaCache]
  })
})
after(async () => {
  try {
    await seq.close()
  } catch {
    // ignore
  }
})

/** 读取模型 rawAttributes（运行时元数据） */
const attrsOf = (m: unknown): Record<string, any> =>
  (m as unknown as { rawAttributes: Record<string, any> }).rawAttributes

/** 内存 validate：返回校验错误明细（通过时为 null） */
async function validateOf(instance: Model): Promise<Array<{ path?: string; validatorKey?: string }> | null> {
  try {
    await instance.validate()
    return null
  } catch (err: unknown) {
    const e = err as { errors?: Array<{ path?: string; validatorKey?: string }> }
    return e.errors ?? [{ path: '(unknown)', message: String(err) }]
  }
}

/** 模型表名 */
const tableNameOf = (m: unknown): string =>
  (m as unknown as { getTableName(): unknown }).getTableName() as string

test('① 11 个 share 模型 tableName 契约（防误改表名/漏注册）', () => {
  assert.equal(tableNameOf(Share), 'share')
  assert.equal(tableNameOf(ShareFilm), 'share_film')
  assert.equal(tableNameOf(ShareFilmMap), 'share_film_map')
  assert.equal(tableNameOf(ShareHealthSnapshot), 'share_health_snapshot')
  assert.equal(tableNameOf(ShareItem), 'share_item')
  assert.equal(tableNameOf(ShareItemMap), 'share_item_map')
  assert.equal(tableNameOf(ShareReport), 'share_report')
  assert.equal(tableNameOf(ShareTag), 'shareTag')
  assert.equal(tableNameOf(ShareTagMap), 'shareTagMap')
  assert.equal(tableNameOf(ShareTagType), 'shareTagType')
  assert.equal(tableNameOf(TmdbMetaCache), 'tmdb_meta_cache')
})

test('②a ShareItem：ITEM_KINDS 九值常量契约与关键列默认值', () => {
  assert.deepEqual(
    ITEM_KINDS.slice(),
    ['movie', 'tv', 'game', 'book', 'comic', 'software', 'course', 'music', 'other']
  )
  const attrs = attrsOf(ShareItem)
  assert.equal(attrs.kind.defaultValue, 'other')
  assert.equal(attrs.seasonNumber.defaultValue, 0)
  assert.equal(attrs.externalSource.defaultValue, 'none')
  assert.equal(attrs.matchStatus.defaultValue, 'pending')
  assert.equal(attrs.status.defaultValue, 0)
  assert.equal(attrs.groupKey.allowNull, false)
  assert.equal(attrs.title.allowNull, false)
  // 主键 CHAR(32) 无横线 UUID 默认生成
  const idDefault = attrs.id.defaultValue as () => string
  assert.match(idDefault(), /^[0-9a-f]{32}$/, '主键默认值为 32 位无横线 UUID')
})

test('②b ShareItem：build validate——groupKey 显式 null 报 notNull；合法条目数据通过', async () => {
  // notNull 校验只对显式 null 触发（undefined 在 build 阶段跳过校验）
  const missing = ShareItem.build({ title: '蜘蛛侠1', groupKey: null })
  const missingErrors = await validateOf(missing)
  assert.ok(missingErrors, 'groupKey=null 应校验失败')
  assert.ok(
    missingErrors?.some((e) => e.path === 'groupKey' && e.validatorKey === 'is_null'),
    '错误应指向 groupKey 的 notNull 校验'
  )

  // 合法数据（必填齐备）
  const ok = ShareItem.build({ groupKey: 'e:tmdb:671:1', title: '哈利·波特与魔法石', kind: 'movie' })
  assert.equal(await validateOf(ok), null, '必填齐备的条目应通过内存校验')
})

test('③ ShareReport：REPORT_STATUS 常量 + 缺 reason/reportShareId 报 notNull + 默认值', async () => {
  const { REPORT_STATUS: statusConst } = await import('../../../../apps/crossPlatformBackend/src/schema/share/ShareReport')
  assert.deepEqual(statusConst, { PENDING: 0, HANDLED: 1, IGNORED: 2 })

  const attrs = attrsOf(ShareReport)
  assert.equal(attrs.reportType.defaultValue, 'infringement')
  assert.equal(attrs.status.defaultValue, 0)
  assert.equal(attrs.reason.allowNull, false)
  assert.equal(attrs.reportShareId.allowNull, false)

  const missing = ShareReport.build({ reportShareId: null, reason: null })
  const errors = await validateOf(missing)
  assert.ok(errors?.some((e) => e.path === 'reportShareId' && e.validatorKey === 'is_null'))
  assert.ok(errors?.some((e) => e.path === 'reason' && e.validatorKey === 'is_null'))

  const ok = ShareReport.build({ reportShareId: '0'.repeat(32), reason: '测试投诉内容' })
  assert.equal(await validateOf(ok), null, '合法投诉通过校验')
})

test('④ ShareTag：唯一索引 uk_shareTag_name + name/typeId 列契约', () => {
  const options = (ShareTag as unknown as { options: { indexes: Array<{ name?: string; unique?: boolean; fields: string[] }> } }).options
  const uniqueIdx = options.indexes.find((i) => i.name === 'uk_shareTag_name')
  assert.ok(uniqueIdx, '表级唯一索引 uk_shareTag_name 应存在')
  assert.deepEqual(uniqueIdx?.fields, ['name'])
  assert.equal(uniqueIdx?.unique, true)

  const attrs = attrsOf(ShareTag)
  assert.ok(attrs.typeId, 'typeId（外键）列存在')
  assert.equal(attrs.isBuiltin.defaultValue, false)
  assert.equal(attrs.sort.defaultValue, 0)
})

test('⑤ TmdbMetaCache：source+cacheKey 唯一索引 + hitCount 默认 0 + 必填列', () => {
  const options = (TmdbMetaCache as unknown as { options: { indexes: Array<{ name?: string; unique?: boolean; fields: string[] }> } }).options
  const uniqueIdx = options.indexes.find((i) => i.name === 'uk_tmdb_meta_cache_source_key')
  assert.ok(uniqueIdx, 'source+cacheKey 唯一索引应存在')
  assert.deepEqual(uniqueIdx?.fields, ['source', 'cacheKey'])
  assert.equal(uniqueIdx?.unique, true)

  const attrs = attrsOf(TmdbMetaCache)
  assert.equal(attrs.source.allowNull, false)
  assert.equal(attrs.cacheKey.allowNull, false)
  assert.equal(attrs.meta.allowNull, false)
  assert.equal(attrs.hitCount.defaultValue, 0)
})

test('⑥ 浅契约：其余 6 模型可实例化且关键结构存在', () => {
  for (const model of [Share, ShareFilm, ShareFilmMap, ShareHealthSnapshot, ShareItemMap, ShareTagType]) {
    assert.equal(typeof model, 'function', `模型 ${model.name} 为可实例化类`)
    assert.ok(Object.keys(attrsOf(model)).length > 0, `模型 ${model.name} 具备属性元数据`)
    const instance = model.build()
    assert.ok(instance, `模型 ${model.name} build 不抛错（纯内存）`)
  }
})
