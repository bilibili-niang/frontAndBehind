# market-hitlevel-backfill — hitLevel 漏标一次性回填

## 背景（2026-11-16）

`market_event_impact.hitLevel`（T+1 幅度命中分档）由迁移 `2026-11-13-001` 添加，
但 11-12 已完成 `followFilledAt` 回填的 **493 行**写在列存在之前，hitLevel 恒为 null。

线上回填 job（`MarketService.backfillEventFollowups`）只挑 `followFilledAt IS NULL` 的行，
**永远不会回头补这批**——漏标即永久。

影响：promptVersion/hitStatsByBucket 分桶对比缺 11-12 及以前的样本；
「加连续性喂历史对错」的方案 A 上线后历史对错信息大面积缺失。

## 脚本

| 脚本 | 作用 |
|------|------|
| `backfill.ts` | 从已存 `followT1` 重算 hitLevel（不重查行情）。默认 dry-run；`--apply` 写库 |

重算口径与 `MarketService.backfillEventFollowups` L346-356 **逐字对齐**
（strong≥1% / normal≥0.3% / weak 同向<0.3% / miss 反向 / 中性 flat / pctList 空保持 null），
改口径须两处同步。只 UPDATE `hitLevel IS NULL` 的行，幂等可重复跑。

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/market-hitlevel-backfill/backfill.ts           # dry-run
../../node_modules/.bin/tsx ../../../.temp/market-hitlevel-backfill/backfill.ts --apply   # 执行
```

连生产库 `122.51.117.18:23303/admin_project`（`BK_DB_*` 可覆盖）。

## 执行结果（2026-11-16 已完成）

| 轮次 | 动作 | 结果 |
|------|------|------|
| dry-run | 只读评估 | 493 行待补：可算出标签 304（miss175/normal27/flat34/strong64/weak4）、pctList 空 189 |
| apply | 写库 | **更新 303 行**（首行在读 affectedRows 取错下标前已更新，次轮幂等补 1 行）；189 行按设计保持 null（无关联标的） |

**全表 hitLevel 分布（补后）**：miss 179 / normal 37 / flat 36 / strong 64 / weak 4 / null 1116
（null 主体是 followFilledAt 未到期的近期行 + 189 无标的行；**有标签 16 → 320**）

## 退役条件

执行成功并复核全表 hitLevel 分布后，本目录可删（历史可溯 git）。
