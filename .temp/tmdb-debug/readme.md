# tmdb-debug TMDB 匹配/富化调试

| 文件 | 用途 |
|------|------|
| `debug-tmdb.tsx` / `debug-tmdb-dbg.tsx` | TMDB 查询调试 |
| `tmdbtest.mts` / `tmdb-enrich-probe.ts` | TMDB 接口连通/富化探测 |
| `tmdb-unify-regression.ts` | 元数据口径统一回归 |
| `run-match.mjs` / `run-match.mts` | 标题匹配跑批 |
| `manual-match-share-tmdb.ts` | 通过接口为指定 share 手动匹配 TMDB（登录→搜索→dry-run→`--bind` 绑定→可选 `--query`/`--title` 修正） | 活跃 |

关联：正式富化批量补全脚本在 [../share-meta-backfill/](../share-meta-backfill/)（tmdb-batch-enrich.mts）。

> 注：2026-09-10 定位并修复 batchEnrich 早停根因——`findNeedEnrichMeta` 未过滤 manualMatch 行堵队，详见 `.docs/09-10/攒点工具需求开发文档.md` §2。

运行姿势与注意事项见 [../README.md](../README.md)。
