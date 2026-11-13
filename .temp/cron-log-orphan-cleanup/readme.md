# cron-log-orphan-cleanup — 定时任务日志孤儿行清理

## 背景（2026-11-13 生产审计）

排查「邮件日报定时任务统计恒为 0」时顺带发现：`cron_log` 全表 **19468 行 `running`
vs 18356 行 `success`**，且 24h 内两者**完全相等**（556/556、12/12、1/1）——
每次运行产生 2 行，只有 1 行被 update 成功。

### 根因

`scheduler.executeJob`（`src/cron/scheduler.ts`）先建 running 行（**uuid32** 主键，
来自 `uuidv4().replace(/-/g,'')`），随后调 `logCron({level:'start'})`；
`CronLogger.logCron` 对 `level==='start'` **又建一行**（**jobId前16位 + base36时间戳**
主键）。`finishExecution` 只 update 前者，后者永久卡在 `running`。

scheduler 侧注释本就写「输出到 cron.log **文件**」——建库是多余动作。

### 4 个可见影响（生产实测）

| # | 影响 | 证据 |
|---|------|------|
| ① | 日志列表每次运行重复 2 条 | `CronLogService.list` 返回全部行 |
| ② | 实时进度永远显示「执行中 · 已运行 N」 | `getLiveProgress` 查 `status='running'` 最新行，孤儿恒在 |
| ③ | **alertCheck 连败告警失效** | `countConsecutiveScheduledFailures` 遇非 `failed` 即 break；孤儿 running 与真实行同 `startedAt` 交错，阈值 3 永远数不到 |
| ④ | `getStats` totalRuns 膨胀约 2 倍、successRate 失真 | 19468 running + 18356 success |

### 识别规则（实测 100% 命中）

```sql
-- A 孤儿（logCron 建）：18963 条
status='running' AND id NOT REGEXP '^[0-9a-f]{32}$' AND LEFT(id,16)=LEFT(jobId,16)

-- B 崩溃残留（调度器建，uuid32）：518 条，全部 >24h
status='running' AND id REGEXP '^[0-9a-f]{32}$'
```

`LEFT(id,16)=LEFT(jobId,16)` 命中数 = 非 uuid32 running 总数（18963 = 18963），无误伤。

## 脚本

| 脚本 | 作用 |
|------|------|
| `cleanup.ts` | 默认 dry-run 打印统计；`--apply` 执行删除。安全阈值：孤儿 >10min、崩溃残留 >1h（防误删进行中行） |

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/cron-log-orphan-cleanup/cleanup.ts           # dry-run
../../node_modules/.bin/tsx ../../../.temp/cron-log-orphan-cleanup/cleanup.ts --apply   # 执行
```

连生产库 `122.51.117.18:23303/admin_project`（`CLEAN_DB_*` 可覆盖）。

## ⚠ 执行顺序

**必须先部署 `CronLogger` 修复再跑 `--apply`**，否则新孤儿持续产生、边清边涨
（审计当刻 10 分钟内就从 18958 涨到 18963）。

## 为什么不加启动期自动回收

本机 dev 后端与生产容器**共写同一张 `cron_log`**，启动时无差别把 `running` 标失败
会误杀另一进程的进行中行——同 `RunEngine.recoverStaleRuns` 在 2026-11-13 14:12
误杀生产 def33 run 7265 的实证。故只做一次性清理 + 根因修复，不做自动回收。

崩溃残留（B 类）按 `cron_job.resetRunning` 的中性口径删除而非标 `failed`：
重启把僵死 running 重置为中性态、不记作失败，避免虚增 `failCount` 触发误告警。

## 退役条件

根因修复部署 + 本脚本 `--apply` 跑通、复查 `running` 行数正常后，本目录可删
（历史可溯 git）。
