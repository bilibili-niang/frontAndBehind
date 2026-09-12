/**
 * 离线验证：Sequelize 6.37.8 JSON 路径 where / order 的 SQL 生成结果
 *
 * 目的：为 .docs/09-12/代码审查报告.md「原生 SQL 整改」章节提供依据——
 * 证明报告中建议的 ORM 写法（'col.path' JSON 路径查询）能生成等价 SQL，
 * 无需连库（纯 queryGenerator 生成），可离线跑。
 *
 * 运行：cd backend/apps/crossPlatformBackend && node_modules/.bin/tsx ../../../.temp/sequelize-json-path-demo/check-json-path.ts
 */
import { createRequire } from 'node:module'

const require = createRequire(
  new URL('../../backend/apps/crossPlatformBackend/package.json', import.meta.url)
)
const { Sequelize, DataTypes, Op } = require('sequelize') as typeof import('sequelize')

// 假连接串即可：queryGenerator 只做 SQL 生成，不会真正建立连接
const seq = new Sequelize('mysql://user:pass@127.0.0.1:1/db', { logging: false })

const Share = seq.define('Share', {
  fileTree: DataTypes.JSON,
  tmdbMeta: DataTypes.JSON,
  manualMatch: DataTypes.BOOLEAN,
  linkStatus: DataTypes.INTEGER,
  sourceType: DataTypes.STRING,
  status: DataTypes.INTEGER
}, { paranoid: true, tableName: 'share' })

const qg = (seq.getQueryInterface() as unknown as { queryGenerator: Record<string, (...a: unknown[]) => string> }).queryGenerator

const show = (name: string, opts: Record<string, unknown>) => {
  const sql = qg.selectQuery(Share.getTableName(), { ...opts, model: Share } as never, Share)
  console.log(`\n== ${name} ==\n${sql}`)
}

// 1. HAS_TREE 等价：fileTree.tree 非空
show('HAS_TREE: fileTree.tree 非空', { where: { 'fileTree.tree': { [Op.ne]: null } } })

// 2. NOT HAS_TREE 等价：fileTree.tree 为空（含 fileTree 整体 NULL）
show('NOT HAS_TREE: fileTree.tree 为空', { where: { 'fileTree.tree': { [Op.is]: null } } })

// 3. tmdbId 非空
show('tmdbId 非空', { where: { 'tmdbMeta.tmdbId': { [Op.ne]: null } } })

// 4. originalTitle LIKE（中文参数化）
show('originalTitle LIKE', { where: { 'tmdbMeta.originalTitle': { [Op.like]: '%螃蟹%' } } })

// 5. notFound 布尔 + retrievedAt 超期（应用侧传 Date）
show('notFound 且 retrievedAt 超期', {
  where: {
    'tmdbMeta.notFound': true,
    'tmdbMeta.retrievedAt': { [Op.lt]: new Date('2026-09-05T00:00:00.000Z') }
  }
})

// 6. probedAt 过滤 + JSON 路径排序 + limit（文件树批刷场景）
show('probedAt 过滤 + 排序 + limit', {
  where: { 'fileTree.probedAt': { [Op.lt]: '2026-09-01T00:00:00.000Z' } },
  order: [['fileTree.probedAt', 'ASC']],
  limit: 500
})

// 7. 常规列条件（对照组：manualMatch=0 或 NULL，crawl 来源）
show('crawl 且 manualMatch 空', {
  where: {
    sourceType: 'crawl',
    manualMatch: { [Op.or]: [false, null] } as never
  }
})

// 8. year 数值区间比较（query.ts:48-51 的 literal 替代）
show('year 数值区间', {
  where: {
    'tmdbMeta.year': { [Op.gte]: 2020, [Op.lte]: 2026 } as never
  }
})

// 9. genres 数组 LIKE（query.ts:45 的 literal 替代）
show('genres 数组 LIKE', {
  where: { 'tmdbMeta.genres': { [Op.like]: '%"爱情"%' } as never }
})

// 10. 嵌套对象写法（项目先例 findVersionsByTmdbId 风格）：tmdbId 非空
show('嵌套对象 tmdbMeta.tmdbId 非空', {
  where: { tmdbMeta: { tmdbId: { [Op.ne]: null } } } as never
})

// 11. 嵌套对象写法：HAS_TREE 等价（fileTree.tree 非空）
show('嵌套对象 fileTree.tree 非空', {
  where: { fileTree: { tree: { [Op.ne]: null } } } as never
})

// 12. 聚合分组：byPlatform 一次查完（COUNT + SUM CASE WHEN 保留 fn/literal——Repository 层最后阵地）
show('byPlatform 聚合（fn 版）', {
  attributes: [
    'platform',
    [require('sequelize').fn('COUNT', require('sequelize').col('*')), 'total'],
    [require('sequelize').fn('SUM', require('sequelize').literal("CASE WHEN linkStatus = 1 THEN 1 ELSE 0 END")), 'valid']
  ],
  group: 'platform'
})

console.log('\n[done] 以上为 queryGenerator 纯生成结果，未连接数据库')
