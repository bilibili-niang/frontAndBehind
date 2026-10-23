# ai-manual-review

> AI（MiniMax-M3 推理）手动审查 share 表未审查条目。
> 2026-10-14 起，审查标准与 `service/Share/AiReviewService/prompts.ts` 一致；
> 落库字段：`aiReviewStatus` / `aiReviewResult` / `aiReviewedAt`，可选 `status=1`（apply 下架）。

## 流程（每轮）

```
fetch  → 审查  → decide  → apply  → verify  → 下一轮
   1         3         4         5         6
```

1. **fetch**：3-fetch-batch.mjs 拉一批候选到 `pending-batch-{offset}.json`
   - 候选口径：`status=0 AND aiReviewStatus IS NULL AND deletedAt IS NULL`（与 aiReviewService.runBatch 一致）
   - 每轮默认 12 条（offset 自增）
3. **AI 审查**：把 pending JSON 交给 MiniMax-M3 推理，逐条生成审查 JSON（kind / match / legal / works）
   - 输出文本：`decisions-batch-{offset}.json`（用户保存到本地）
   - 审查标准见本目录的 `prompt-template.md`
   - 黑名单关键词：'内衣秀' / '比基尼模特' / '比基尼大赛' / '大尺度写真' —— 命中即 offline_illegal
4. **decide**：4-decide-batch.mjs 把 decisions JSON 翻译成 SQL UPDATE 列表
   - 输出：`apply-input-{offset}.json`
5. **apply**：5-apply-batch.mjs 跑 UPDATE（先 --dry-run 看一遍）
   - WHERE 包含 `aiReviewStatus IS NULL` 防覆盖已审行
   - offline_illegal + `setDown=true` 同时 UPDATE status=1
   - 输出：`apply-result-{offset}.json`
6. **verify**：看 affectedRows 与最终 aiReviewStatus 分布

## 一次性命令（仓库根）

```bash
# 第 0 轮 fetch（12 条）
cd backend && node ../.temp/ai-manual-review/3-fetch-batch.mjs 0 12

# 把 pending-batch-000.json 内容贴给 AI，AI 产出审查结果（保存到本地）
# 然后：
node ../.temp/ai-manual-review/4-decide-batch.mjs 0

# 干跑 apply（只打印 SQL 不执行）
node ../.temp/ai-manual-review/5-apply-batch.mjs 0 --dry-run

# 正式跑 apply（实际 UPDATE）
node ../.temp/ai-manual-review/5-apply-batch.mjs 0
```

## 状态

| 轮次 | offset | 状态 | 备注 |
|------|--------|------|------|
| 0 | 0~11 | 待 fetch | |
| 1 | 12~23 | 待 fetch | |
| ... | ... | ... | 共 9 轮（105 / 12 ≈ 9） |

## 落库写入边界（与项目 aiReviewService 一致）

- ✅ 写：`aiReviewStatus`、`aiReviewResult`、`aiReviewedAt`
- ⚠️ 可选：`share.status = 1`（仅 `offline_illegal` + `applyOfflineIllegal=true`）
- ❌ 不写：`tmdbMeta`、`fileTree`、`metaMatchStatus`、`manualMatch`、其它字段

## aiReviewResult JSON 形状（落库格式）

```json
{
  "kind": "movie|tv|game|book|software|course|music|other",
  "match": "match|mismatch|uncertain|not_applicable",
  "matchConfidence": 0.85,
  "matchEvidence": ["文件名依据"],
  "suggestedTitle": null,
  "legal": "legal|illegal|suspicious",
  "legalConfidence": 0.95,
  "legalCategory": "porn|gamble|drug|weapon|terror|political|privacy|null",
  "legalEvidence": ["文件名依据"],
  "works": [{"title":"…","kind":"…","confidence":0.9,"evidence":"相对路径"}],
  "engine": "manual-ai",
  "manualReason": "简短理由",
  "manualAppliedOffline": false
}
```

## 候选规模（2026-10-14 dry-run 快照）

- 全表 `share`：32,004 行
- 候选 `status=0 AND aiReviewStatus IS NULL AND deletedAt IS NULL`：**105 条**
- 100% `crawl` 来源、最近 2 天（2026-10-12 ~ 2026-10-14）
- 平台抽样：BAIDU 为主