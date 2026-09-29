# tree-crawl-audit · 文件树主动获取链路生产核查（2026-09-29）

## 是干什么的

用户问「主动获取文件树的逻辑，每次是不是只获取一个」。本目录的 `check.mts` 连生产库
（`.env` 的 `DATABASE_*`，即 admin_project）做只读核查，配合源码梳理输出结论。

## 脚本

- `check.mts`：纯 SELECT，查三件事——
  1. `cron_job` 全表任务清单 + 文件树相关任务的完整配置（实际只查出 panCrawl 一行且停用）
  2. `share` 表无树存量：总数 3161 / 活链无树 595（treeRefresh noTree 批刷的目标集）
  3. `cron_log` 近 300 条有无文件树任务执行记录（无——treeRefresh 在生产从未跑过）

跑法（cwd 必须在 app 目录，createRequire 才能解析 pnpm 依赖；用户名键是 `USER_NAME`）：

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/tree-crawl-audit/check.mts
```

## 核查结论（2026-09-29 实测）

1. 「每次只获取一个」是误会：`treeRefresh` job 的 `batchCount` 默认 1 是「1 批 ≤500 条」，
   不是 1 条（单批上限 `STALE_HARD_LIMIT=500`，条目间隔 800ms 防风控，全局单任务锁）。
2. 真正的问题：**生产从未自动补树**——`cron_job` 表无 treeRefresh 行（seed 未执行，
   根因是 `CRON_ENABLED !== 'true'` 时 `initCron` 整个不启动：不 seed 不调度），
   `cron_log` 零记录，595 条活链无树被 D3「有树门槛」锁在 C 端首页外。
3. 次要发现：`batchCount`（默认 1，max 10）在全局单任务锁下形同虚设——第二批触发会
   复用进行中的 jobId，配再多批也不叠加。

## 结论落点

详见当日会话报告；处理方案（开 CRON_ENABLED / seed 补建 / batchCount 参数去留）待用户拍板。
