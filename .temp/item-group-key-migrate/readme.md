# 组键迁移脚本目录

> TMDB movie/tv 同 id 条目组键碰撞修复（方案 B）的数据迁移工具集。
> 设计文档：`.docs/11-27/条目组键媒体类型碰撞修复设计.md`
> 任务台账：`.docs/11-27/条目组键碰撞修复剩余任务.md`

## 文件

| 文件 | 用途 |
|---|---|
| `migrate.cjs` | 组键格式迁移 `e:<source>:<id>:<season>` → `e:<source>:<kind>:<id>:<season>`。幂等（已新格式跳过）、`--dry-run` 只读演练写计划、`--commit` 执行（首次执行前导出 groupKey CSV 备份）、`--rollback` 从备份恢复 |
| `dedup-conflicts.cjs` | 迁移前置：同一作品新旧格式各占一行的重复条目合并（保留新格式行、旧行边并入后删行；事务 + JSON 备份可回滚）。2026-12-01 已执行（2 对） |
| `groupkey-backup-remote.csv` | 远程库 groupKey 全量旧键快照（2026-11-27，21465 行），rollback 数据源；已存在不覆盖 |
| `migrate-plan-remote.json` / `migrate-plan-local.json` | 最近一次 dry-run 产出的迁移计划 |
| `dedup-backup-remote-<时间戳>.json` | dedup-conflicts 执行前的重复行 + 边完整备份（回滚用：按 JSON 把边移回 drop 行并重插 item） |

## 用法

```bash
cd Z:/frontAndBehind
node .temp/item-group-key-migrate/migrate.cjs --target=remote --dry-run   # 演练
node .temp/item-group-key-migrate/migrate.cjs --target=remote --commit    # 执行
node .temp/item-group-key-migrate/dedup-conflicts.cjs --dry-run           # 重复行合并演练
node .temp/item-group-key-migrate/dedup-conflicts.cjs --commit            # 执行合并
```

- `--target=remote` 读 `backend/apps/crossPlatformBackend/.env.development`（122.51.117.18:23303 生产库）；`--target=local` 读 `.env`（本地库）
- DB 连接凭据不落盘，脚本运行时从 env 文件读取

## 状态台账（实时）

- **远程库（生产）**：✅ 2026-12-01 完成——先合并 2 对重复条目（欢迎来龙餐馆 / 沧元图），再迁移 1367 条，终态旧格式 0、新格式 21541/21541、条目 46805、边 80662、uk 无重复
- **本地库**：✅ 2026-12-01 完成——迁移 21388/21388，终态旧格式 0、新格式 21388/21388、条目 46458、边 79594（备份 `groupkey-backup-local.csv`）
