# tree-dead-purge（无树死链资源复检+硬删除，2026-10-04）

需求：用户拍板「死链直接硬删除，但删除前需再次校验确认真的死了」。目标 = 无真树 + linkStatus=2 + 未软删的全部资源（5836 条：夸克 4139/阿里 1022/百度 615/磁力 63 等）。

## 备份

`backup/dead-links-*.sql.gz`（mysqldump 目标行全量，908KB gz）。回滚：zcat 后重放。

## 脚本

`purge.mts` — 50 条一 chunk 循环：
① POST /api/share/link-check {ids, limit:50} 复检（现成异步任务；**limit 必须显式传 50，默认只有 20**——首跑踩坑：50 个 id 只检 20 个，脚本白等超时后跳过 30 条）
② 轮询 DB 等 chunk 全部出现新 linkCheckedAt（15 分钟超时保护）
③ 复检后仍 linkStatus=2 且检查时间新鲜的 → 软删（/admin/share/remove/:id）→ 批量硬删（/admin/share/batch-hard-delete，≤100/次，仅软删行生效）
翻活/检测异常/超时未检的一律豁免（保守不删）。硬删走服务层 purgeShareRelations（边/孤儿条目连带清理）。

## 复检价值（实测）

首批 20 条：翻活 3 条（15% 误判率）——「死链」里约 1/7 复检后实际可用，逐一复验是必要的。运行中每 chunk 持续出现 2-4 条豁免。

## 状态

- 执行中（后台，117 chunks × ~2min ≈ 4 小时），完成后补核验数据：删除总数、翻活豁免总数、悬空边清零、share 总数
- 删除口径：仅「复检后仍 linkStatus=2 且检查时间新鲜」的行；live/uncertain 一律保留
