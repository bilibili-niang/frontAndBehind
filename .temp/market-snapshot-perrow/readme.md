# market-snapshot-perrow — 事件快照行级化存量回填

## 背景

2026-11-16 市场模块审查发现 P1「targetsSnapshot 跨事件污染」：`marketEventAnalysis` /
`marketNewsBatchAnalysis` 历史上把**本轮全部 impacts 的 6 位代码并集**写进每一行
`targetsSnapshot`，导致：

- 时间轴/事件回顾展示无关标的
- `backfillEventFollowups` 的 hitLevel 按错误标的集合算 T+1 均值
- 异动邮件 `eventOf()` 关联错事件

DB 实锤：id=1676 targets=[511260,512890]（债券）vs snapshot=[512890,513100,588000]（含科技）。

## 脚本做什么

1. 按行 `targets` 重算快照（提取逻辑 `import` 节点侧 `eventTargets.ts`，口径单源）
2. 快照有变化的行 → 更新 `targetsSnapshot` + 清空 `followT1/T3/T5/hitLevel/followFilledAt`
   （重新进入 16:30 后验回填队列，用正确集合重算）
3. 无变化的行（单影响轮次）→ 不动

## 运行

```bash
cd backend/apps/crossPlatformBackend
# dry-run（默认，只统计不写库）
../../node_modules/.bin/tsx ../../../.temp/market-snapshot-perrow/backfill.ts
# 应用
../../node_modules/.bin/tsx ../../../.temp/market-snapshot-perrow/backfill.ts --apply
```

连接口径与 `.temp/market-hitlevel-backfill` 一致：读 `.env.development`（指向生产库
admin_project），可用 `BK_DB_HOST/BK_DB_PORT` 覆盖。

## 验证

- dry-run 输出「需修正 N 行」与样例 id
- `--apply` 后抽查 `SELECT id, targets, targetsSnapshot FROM market_event_impact WHERE id=1676`
  → snapshot ⊆ targets
- 16:30 后验回填 job 跑完后，被清空行的 `hitLevel` 重新有值且均值基于行级集合

## 状态

- 2026-11-16 首次执行（配合节点行级化修复）
