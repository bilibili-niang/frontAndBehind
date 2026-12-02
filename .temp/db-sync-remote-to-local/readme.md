# db-sync-remote-to-local — 远程库覆盖本地库（带实时进度）

> 创建：2026-11-24 · 用途：把生产库 `122.51.117.18:23303/admin_project` 全量覆盖到本地 `127.0.0.1:3306/admin_project`

## 做什么

1. 连接远程（凭据读 `backend/apps/crossPlatformBackend/.env.development`）与本地（读 `.env`），不硬编码密码
2. **先清空本地库**：DROP 本地全部视图 + 表（FK 检查临时关闭）
3. 逐表：远程 `SHOW CREATE TABLE` 重建结构 → 流式 `SELECT` → 批量 `INSERT`（排除生成列，JSON/日期按字符串搬运防时区与 JSON 对象坑）
4. 全表 `COUNT(*)` 双端校验，输出逐表进度与速率

## 用法

```bash
cd backend/apps/crossPlatformBackend

# 预演：只打印表清单与行数估计，不写库
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --dry-run

# 正式执行（交互终端会要求输入 yes 确认清空）
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts

# 后台/脚本环境（跳过确认）
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --force

# 常用变体
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --skip=app_log,illegal_request   # 跳过大日志表
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --only=share,share_item          # 只同步指定表
npx tsx ../../../.temp/db-sync-remote-to-local/sync-remote-to-local.mts --batch=200                      # 调小批次
```

## 参数

| 参数 | 说明 |
|---|---|
| `--dry-run` | 只看清单不写库 |
| `--force` | 跳过交互确认（非 TTY 环境必须） |
| `--only=t1,t2` | 只同步这些表 |
| `--skip=t1,t2` | 跳过这些表（如 `app_log,illegal_request` 大日志表） |
| `--batch=500` | 每批 INSERT 行数（默认 500，另受 max_allowed_packet 4MB 上限保护） |
| `--skip-verify` | 跳过最终 COUNT 校验 |
| `--lh/--lp/--lu/--lpass/--ldb`、`--rh/--rp/--ru/--rpass/--rdb` | 覆盖本地/远程连接参数 |

## 安全防线（防误删）

- 本地 host 必须是 `127.0.0.1` / `localhost` / `::1`，否则直接拒绝
- 远程 host 是本机地址、或两端 host+port+库完全相同 → 拒绝执行
- TTY 下需手动输入 `yes` 才会清库

## 已知边界（实测口径）

- 只搬 **BASE TABLE**；视图、存储过程、事件、触发器不随同步（DROP 表时本地触发器会一并消失，与远程触发器无关）
- `app_log` / `illegal_request` 全量可能很大，介意速度可用 `--skip` 跳过
- 同步期间请勿让本地后端写库（`adminBackend:dev:debug` 走的是本地库）

## 增量同步（sync-incremental.mts）

不想每次 9 分钟全量时用：水位线 + 幂等 UPSERT，只搬 `updatedAt >= 水位` 的行。

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --dry-run   # 看计划（增量/全量分类）
npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --force     # 执行
npx tsx ../../../.temp/db-sync-remote-to-local/sync-incremental.mts --force --rebuild=app_log,cron_log  # 漂移表强制重建
```

机制：

- 本地状态表 `_sync_state_remote`（表名 / 水位 / 结构指纹 / 行数）——**全量脚本会 DROP 它**，全量后首次增量按「计数相等播种水位」秒级完成
- 幂等：水位含边界秒重拉 + `ON DUPLICATE KEY UPDATE`，重复执行不产生重复行
- 远程加列/改列 → 结构指纹不符 → 该表自动转全量重建；增量异常（如本地缺表）也自动回退全量
- **硬删除不自动同步**：结束时的双端 COUNT 漂移报告会列出远程比本地少的表，`--rebuild=` 精确对齐
- 无 `updatedAt` 列或无唯一键的表每次都走全量（自动判定，计划里标注原因）

## 状态台账

- 2026-11-24：脚本创建，dry-run 验证连通性与表清单
- 2026-11-24：v2（压缩协议 + 表并行 x3 + 写并发 x4）全量实测通过：51 表 9m6s，606,906 行 / ~1.1GB。
  校验 43/51 全等；8 张不等表（app_log/cron_log/market_news/workflow_run*/pan_crawl*/market_event_impact）均为**同步期间生产库新增写入**所致（复制完成时双端计数一致，校验时远程又多了 1~63 行），非复制缺陷。生产库为活库，本方案无事务快照，追赶增量属预期。
- 实测速率参考：market_gold_quote_intraday 8,198 行/s、app_log 2,939 行/s、share（大文本行）84 行/s 为瓶颈长尾
- 2026-11-24：增量脚本实测通过——修复三处问题后验证：50 表增量秒级完成（app_log 12 行/0.2s、market_news 29 行/0.3s），UPSERT 行别名语法正常
  - 坑1：MySQL 8.4 移除了 ODKU 的 `VALUES()` 函数 → 改行别名 `AS new ... col=new.col`
  - 坑2：mysql2 流式查询 `rawConn.query({sql})` 不传 `values` 时 `?` 占位符原样发给服务器报语法错误
  - 坑3：`reopen()` 曾漏重建 `lConn` 导致全表级联失败；压缩协议偶发 `packets out of order` 连接悬挂 → 加 90s 流卡死看门狗
- ⚠️ ~~待办~~ 已闭环：2026-11-24 11:4x 服务器 122.51.117.18 整机不可达约 40 分钟；12:23 恢复后执行 `--force --rebuild=workflow_run_step`，50 表增量追平 46,352 行 + 1 表重建，6m24s 完成，无删除漂移，本地库重新对齐生产
- 2026-11-25：增量实测通过（51 表 5m40s，更新 2,166 行 + workflow_run_step 全量 50,956 行，无删除漂移）；同日修复空水位坑——状态表水位为 `''` 时 `WHERE updatedAt >= ''` 被 MySQL 拒绝（Incorrect DATETIME value），曾致 5 张空表逐个「增量失败转全量」走异常回退路径；修复后空水位改走计数播种分支，播种不出（0 行表 MAX 为空）直接按全量计划，不再走异常回退
- 2026-12-02：全量覆盖中途断网，`share`/`workflow_run_step` 卡死（全量脚本无看门狗）；杀进程后用 `--only=share,workflow_run_step --rebuild=...` 精确重建两表（8m49s），再跑全库增量追平（51/51 成功，45 表计数全等、6 表生产持续写入多 3~13 行、无删除漂移）。结论：断网后不要重跑全量，用增量脚本按表重建 + 全库增量追平。覆盖前备份 `backup-local-before-sync-2026-12-02.sql`（814 MB）。
