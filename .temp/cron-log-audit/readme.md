# cron-log-audit — 定时任务日志审计

## 背景（2026-10-12）

排查需求：用户问"看看定时任务的日志，有没有一些需要注意的"。本目录是一次性审计脚本与报告存放位置。

## 脚本

| 脚本 | 作用 | 用法 |
|------|------|------|
| `audit.mts` | 8 段只读审计（环境基准/cron_job/cron_log 汇总/失败详情/卡死/连败/app_log 错误/表大小） | `cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/cron-log-audit/audit.mts` |

## 审计维度

1. **环境基准** — 服务器时区、库名、MySQL 版本（解读 createdAt 用）
2. **cron_job 启用状态** — type 维度启用率 + 每个任务的 lastRunAt/nextRunAt
3. **cron_log 最近 7 天汇总** — 每个 jobType 的 success/failed/canceled/running + 平均最大耗时
4. **cron_log 最近 24h 失败/取消** — 任务名 + 错误信息 + 触发方式（scheduled/manual）
5. **卡死任务** — status=running 且 > 30 分钟
6. **连续失败** — 每个任务最近 10 次 scheduled，3+ 连败标 ⚠
7. **app_log error/fatal 热点** — 最近 24h 按 category 聚合 + Top 5 抽样
8. **表大小** — cron_log + app_log 实时（SET expiry=0）

## 数据源

远程腾讯云库（与 `.temp/accelerate-meta/monitor.mts` 同源）：

- host=122.51.117.18 port=23303 db=admin_project
- user/password：脚本内硬编码（与 monitor.mts 一致）

## 时间解读

- 服务器 MySQL 时区 CST（UTC+8），session.tz / global.tz 在运行时打印
- ORM 写入 +08:00（`db.ts` L71，2026-09-29 起）
- 报告中所有 createdAt/startedAt/nextRunAt 直接按 db 时区显示

## 输出原则

- 只读，不修改任何数据
- 失败也不重试（一次性诊断脚本）
- 输出到 stdout，需要归档请重定向到文件
