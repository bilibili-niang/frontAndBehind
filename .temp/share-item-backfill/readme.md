# share-item-backfill（item 化存量回填脚本组）

需求文档：`.docs/09-22/资源item化模型重构需求实现文档.md` 步骤 3（存量识别回填，执行者 = ZCode agent）。

## 三段式工作流

1. **导出**（脚本跑）：`export-trees.mts` 把「上架+活链+有树」资源导出为识别批次 `batches/batch-XXX.json`
   （每批 25 条，含 treeText 全路径缩进行；跳过 share_item 已有条目的资源，幂等增量）
2. **识别**（ZCode agent 跑）：读批次文件 → 识别 item（title/kind/seasonNumber/confidence/paths，
   剧集按季拆分，D1）→ 写 `identified/batch-XXX.items.json`；存量 share_film 已有刮削且核对匹配的
   标 `match:{verified:true}`（需求2：已有刮削信息经 AI 校验复用）
3. **落库**（脚本跑）：`apply-items.mts --batch batch-XXX` → 证据路径程序化回验（无效路径剔除）→
   元数据优先级「agent 校验复用 > agent 核对 ID > 按 kind 刮削（tmdb/RAWG/Google Books）」→
   uk(shareId,title,kind,seasonNumber) 幂等 upsert 进 `share_item`

## 用法（backend/apps/crossPlatformBackend 目录下）

```bash
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/export-trees.mts --batches 3
# agent 识别 batches/batch-001.json → 手写 identified/batch-001.items.json
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001 --dry   # 先验
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001         # 落库
```

## 状态台账

| 日期 | 动作 | 结果 |
|------|------|------|
| 2026-09-23 | 脚本骨架创建 | export-trees / apply-items 两脚本 + 本 readme |
| 2026-09-23 | batch-001 识别+落库 | 25 资源 → 44 item 全 matched（TMDB 真实 ID 命中），dry 三轮迭代修校验（目录尾斜杠/NBSP 归一/前导空格候选集） |
| 2026-09-23 | batch-002 识别+落库 | 25 资源 → 92 item（77 matched/14 notFound/1 pending），标题党资源按内容识别（赌圣→16 短剧等），多季剧集包按季拆分 |
| 2026-09-23 | skip 名单 | skip-no-tree.json：542 条两轮补树仍无树（需码/风控），按 D3 不识别不出 item |
| 2026-09-23 | 基建 | TMDB fixedIp 过期修复（doh.pub 解析新 CloudFront IP 更新 cron_config） |

累计：136 item / 覆盖 49 资源；批次文件编号有空洞（batch-003 缺号，编号生成按目录文件数累加所致），不影响流程（apply 按 batchId 找同名 .items.json 与 .json 对）。
后续批次注意：①识别时对显示截断的文件行用其父目录路径作 evidence（校验集合含目录两种形态）；②空壳引流资源（apk/txt 无内容）不出 item；③树导出编号空洞待修（低优先）。

## 注意

- 前置：`share_item` 表已建（步骤 2，2026-09-23 dev 库验证通过）
- 树导出对 `fileTree.fileCount` 不信任（存储值不可信），真实文件数递归现算
- 识别产物路径必须来自批次文件 treeText 的原样行（apply 会程序化回验，无效路径剔除计数）
- 大树截断 800 行/条，截断标记行 `...` 开头不参与路径校验
