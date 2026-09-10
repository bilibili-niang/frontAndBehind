# r3-r10-batch-0910 后端批量自测（R3/R5/R6/R7/R10）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §9（全量落地批次）
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/r3-r10-batch-0910/verify-backend-0910.mts`
> 注意：经 `.env` 连 admin_project 生产库；直调 service/controller（不起后端）。

## 断言覆盖（17 项）

| 需求 | 断言 |
|------|------|
| R5 | genre+yearFrom 过滤正确 / SQL 链路正常 / rating 排序非升 / Op.and 合并不互吞（过滤后 total ≤ 全量） |
| R6 | suggest 命中+去重 / keyword 命中 originalTitle（外文原名 'Stranger' 实测 2 行） |
| R3 | listWorks 分组唯一（同 tmdbId 不重复）/ versionCount≥1 / workVersions 与 versionCount 对齐 / 活链优先排序 |
| R7 | hot viewCount 非升 / weekly 全部近 7 天 |
| R10 | sitemap XML 结构 / 含详情 URL / 失效链不进 sitemap（抽 5 条失效 id） |

## 结论（2026-09-10）

全部通过。工程化重构（原生 SQL → Repository 语义方法 + JS 内存分组）后回归同样全绿，行为不变。
