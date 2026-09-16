# three-model-migrate 临时脚本目录

三级模型（share_series / share_film / share_film_map）迁移与验收的临时脚本集合。
数据库连接均为本地库（127.0.0.1 admin_project），脚本内 mysql2 通过绝对路径引用 backend 依赖。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `migrate.js` | 影子迁移：从 share.tmdbMeta + aiReviewResult.works 拆解生成 share_film 行与 share_film_map 边（幂等，对账输出） |
| `backfill-collection.js` | P4-5.5 回填：share.tmdbMeta.collectionId → share_film.collectionId（按同 tmdbId+mediaType 扩到所有季行）；本地数据 0 行命中（legacy JSON 无 collectionId），仅留档 |
| `check-collection.js` | film/series 表 collectionId 覆盖率抽查 |
| `test-p1*.ts` / `test-p2*.ts` / `test-p3*.ts` | P1/P2/P3 各阶段链路验证脚本（tsx 运行，连本地库） |
| `test-p4-sync.ts` | P4 归组试跑：syncSeriesFromCollections + refreshFilmMeta（60 条扫描 / 3 系列创建） |
| `audit-columns.js` | 冗余字段审计：四表列盘点 + tmdbMeta/fileTree/manualMatch/works 数据分布（只读） |
| `parity-works.js` | 5.6 读迁移验收：`node parity-works.js baseline` 抓 legacy 口径 API 基线，口径切换后 `compare` 对比组键集合/卡片字段/版本列表差异（报告口径见 P4 文档 §10.2） |
| `parity-baseline.json` | parity 对比的 legacy 口径基线快照（2026-09-16 抓取） |

## 运行方式

```bash
node migrate.js            # 或对应 js 脚本
npx tsx test-p4-sync.ts    # ts 脚本
```
