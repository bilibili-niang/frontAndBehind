# Sequelize JSON 路径查询验证

## 脚本是干什么的

离线验证 Sequelize 6.37.8 对 **JSON 列路径查询**（`where: { 'tmdbMeta.tmdbId': … }`）的 SQL 生成结果，为 `.docs/09-12/代码审查报告.md` 的「B2 原生 SQL 与 literal 使用专项审查」章节提供改造依据。

核心结论：报告建议的 ORM 替代写法（JSON 路径 where / order）在本项目 sequelize 版本下真实可行，同时实测发现 **3 个迁移坑**（`Op.is: null` 生成 `IS 'null'` 对 SQL NULL 行漏值、传 Date 触发 `CAST AS DATETIME` 的时区/版本风险、`Op.ne: null` 语义比原 literal 更严——JSON null 也判无值）。

**纯 SQL 生成，不连接数据库**（用假连接串构造 Sequelize 实例，走 `queryGenerator.selectQuery`），公司离线环境可直接跑。

## 怎么运行

```bash
cd backend/apps/crossPlatformBackend
# SQL 生成验证（不连库）
npx tsx ../../../.temp/sequelize-json-path-demo/check-json-path.ts
# 健康度新旧口径数值对比（连 .env 库只读查询；迁移后保留作回归基线）
npx tsx --tsconfig tsconfig.json ../../../.temp/sequelize-json-path-demo/verify-health-stats.mts
```

（脚本通过 `createRequire` 从 backend app 解析 sequelize 依赖，脚本自身在 app 目录外）

## verify-health-stats.mts 实测结论（2026-09-12，远程线上库）

`ShareRepository.collectHealthStats()`（新 ORM 口径）vs 迁移前 5 条原生 SQL（旧口径）逐项对比：
**26 项全部一致**（byPlatform 4 平台 × 4 指标、linkStatus 4 档、sourceType 2 项、extractCount、tmdbMissing、notFoundStale、liveNoTree）。

## 用例清单与结论（2026-09-12 实测）

| 用例 | ORM 写法 | 生成 SQL（关键部分） | 结论 |
|------|---------|---------------------|------|
| HAS_TREE 等价 | `'fileTree.tree': { [Op.ne]: null }` | `json_unquote(json_extract(fileTree,'$.tree')) != 'null'` | ✅ 可用；JSON null 也判无值（比原 literal 更严） |
| NOT HAS_TREE | `'fileTree.tree': { [Op.is]: null }` | `… IS 'null'` | ⚠️ **坑**：fileTree 整体 SQL NULL 的行三值逻辑不命中，会漏行；需 `Op.or: [{ fileTree: { [Op.is]: null } }, { 'fileTree.tree': 'null' }]` |
| tmdbId 非空 | `'tmdbMeta.tmdbId': { [Op.ne]: null }` | `json_unquote(json_extract(tmdbMeta,'$.tmdbId')) != 'null'` | ✅ 可用 |
| originalTitle LIKE | `'tmdbMeta.originalTitle': { [Op.like]: '%关键词%' }` | `json_unquote(json_extract(...)) LIKE '%关键词%'` | ✅ 参数化，无需手写转义 |
| notFound 超期 | `'tmdbMeta.retrievedAt': { [Op.lt]: new Date(...) }` | `CAST(json_unquote(json_extract(...)) AS DATETIME) < '2026-09-05 00:00:00'` | ⚠️ **坑**：传 Date 触发 CAST + 本地时区串；应传同格式 ISO 字符串走字典序比较 |
| probedAt 过滤+排序 | `order: [['fileTree.probedAt','ASC']]` | `ORDER BY json_unquote(json_extract(fileTree,'$.probedAt')) ASC` | ✅ JSON 路径排序可用 |
| year 数值区间 | `'tmdbMeta.year': { [Op.gte]: 2020, [Op.lte]: 2026 }` | `CAST(json_unquote(json_extract(...)) AS DECIMAL) >= 2020` | ✅ 数值语义正确 |
| genres 数组 LIKE | `'tmdbMeta.genres': { [Op.like]: '%"爱情"%' }` | `json_unquote(json_extract(...)) LIKE '%"爱情"%'` | ✅ 与原 literal 等价 |
| byPlatform 聚合 | `fn('SUM', literal('CASE WHEN …'))` | `SUM(CASE WHEN linkStatus = 1 THEN 1 ELSE 0 END)` | ✅ 聚合场景 fn/literal 是 ORM 唯一逃生舱，留在 Repository 层合规 |

## 维护说明

- sequelize 版本升级后建议重跑一遍（生成行为可能变化，尤其 `Op.is/ne: null` 的 JSON 特判）。
- 项目 JSON 列 schema：`Share.fileTree`（`src/schema/share/Share.ts` FileTreeColumn）、`Share.tmdbMeta`（TmdbMetaColumn）。
