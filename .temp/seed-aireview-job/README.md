# seed-aireview-job — 内置定时任务 seed 一次性执行脚本

## 这个脚本是干什么的

直接调用 `backend/apps/crossPlatformBackend/src/cron/index.ts` 的 `seedBuiltinJobs()`，把 `BUILTIN_JOB_SEEDS` 里的内置任务幂等写入本地 `cron_job` 表，**不启动调度器**。

存在原因：dev 环境 `CRON_ENABLED !== 'true'`，`main.ts` 的启动路径会跳过 `startCrons()`（seed + 调度），导致 0922 T6.1 新增的「AI 资源审查（内置）」seed 无法在本地验证落库。生产环境启动即自动 seed，无需此脚本。

## 跑法

```bash
cd backend/apps/crossPlatformBackend
npx cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/seed-aireview-job/run.mts
```

（必须带 env 加载：脚本内 import 了 app 的 config，不加载 `.env.development` 会连到错误库。）

## 验证

```bash
mysql -h 127.0.0.1 -u root -p123456 admin_project -e "SELECT name, type, enabled, config FROM cron_job WHERE type='aiReview';"
```

预期：一行 `AI 资源审查（内置）`，`enabled=0`（默认停用，管理员确认后一键开启），`config={"engine":"code","batchLimit":20}`。

## 注意

- 只写 cron_job 表，幂等（按 type+name 判重，重复执行无副作用）。
- 不要在生产库跑；生产由启动路径自动 seed。
