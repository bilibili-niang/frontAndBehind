# three-model-migrate 临时脚本目录

三级模型（share_series / share_film / share_film_map）迁移与验收的临时脚本集合。
数据库连接默认本地库（127.0.0.1 admin_project），脚本内 mysql2 通过绝对路径引用 backend 依赖；
`migrate.js` / `p5-parity.js` / `apply-ddl.js` 均支持 `--host/--port/--user/--password/--database` 覆盖连接（远程库为 122.51.117.18:23303，凭据见 P4 部署清单）。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `apply-ddl.js` | P4 部署阶段 1：从本地库读三表 SHOW CREATE TABLE（model 真值），在目标库 DROP+重建（默认 dry-run，`--apply` 执行，非空表保护）。2026-09-17 已对远程库执行（清掉 P0 旧 schema 残留：tmdbCollectionIds JSON / 缺 collectionId 列 / tmdbId int） |
| `migrate.js` | 影子迁移：从 share.tmdbMeta + aiReviewResult.works 拆解生成 share_film 行与 share_film_map 边（幂等全量重灌，对账输出）。2026-09-17 已跑远程库（3299 share → 5864 film / 9852 map / 3234 主绑定） |
| `backfill-collection.js` | P4-5.5 回填：share.tmdbMeta.collectionId → share_film.collectionId（按同 tmdbId+mediaType 扩到所有季行）；本地/远程均 0 行命中（legacy JSON 无 collectionId），仅留档 |
| `check-collection.js` | film/series 表 collectionId 覆盖率抽查 |
| `test-p1*.ts` / `test-p2*.ts` / `test-p3*.ts` | P1/P2/P3 各阶段链路验证脚本（tsx 运行，连本地库） |
| `test-p4-sync.ts` | P4 归组试跑：syncSeriesFromCollections + refreshFilmMeta（60 条扫描 / 3 系列创建） |
| `audit-columns.js` | 冗余字段审计：四表列盘点 + tmdbMeta/fileTree/manualMatch/works 数据分布（只读） |
| `parity-works.js` | 5.6 读迁移验收：`node parity-works.js baseline` 抓 legacy 口径 API 基线，口径切换后 `compare` 对比组键集合/卡片字段/版本列表差异（报告口径见 P4 文档 §10.2；P5-8.8 删 legacy 后此脚本留档） |
| `parity-baseline.json` | parity 对比的 legacy 口径基线快照（2026-09-16 抓取） |
| `p5-parity.js` | P5-8.7 验收：share.tmdbMeta/aiReviewResult.works（消费方期望）vs share_film_map（事实源）四项覆盖率对账（主绑定覆盖/主绑定一致/works 覆盖/onlineCount 一致），双轨阈值，exit 1 便于 CI 拦截。2026-09-17 远程全量 4 项 100% 通过（迁移后首跑） |
| `parity-report-remote-2026-09-17.json` | 上述远程首跑报告留档 |
| `deploy-backend.py` | 手动后端部署（CI backend-deploy 自 2026-09-05 起持续失败期间的手动通道）：git archive backend/ → SFTP → 解包（static/admin 需 sudo 子树解包）→ pnpm install → docker restart admin-prod。2026-09-17 实测部署 P4/P5 代码成功 |

## 运行方式

```bash
node migrate.js            # 或对应 js 脚本（默认本地库）
node migrate.js --host 122.51.117.18 --port 23303 --user root --password *** --database admin_project   # 远程库
npx tsx test-p4-sync.ts    # ts 脚本
```
