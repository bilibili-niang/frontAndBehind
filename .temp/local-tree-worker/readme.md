# local-tree-worker · 本地辅助补树与平台清理工具集（2026-09-29）

## 是干什么的

两个背景任务的家目录：

1. **本地辅助补树 worker**（`local-worker.mts`）：与生产 treeRefresh 定时任务并行跑批
   加速 noTree 队列消化。与生产的互斥靠 `cron_job.status` 双向检查（SequentialItemJob
   的锁是进程内存锁跨进程不互斥）；`--max-batches N` 限批安全阀；批次完成检测靠
   app_log 的 `[ShareFileTree] 任务完成 jobId=<id>` 日志。
2. **115 建树实验与平台清理脚本**（`pan115-*.mts` / `rebuild-pan115.mts` /
   `hard-delete-*.mts`）：115 snap 匿名接口可行性实验 → 分类重建 → 用户拍板全量硬删。

## 跑法（cwd 必须在 app 目录，createRequire 才能解析 pnpm 依赖；用户名键是 USER_NAME）

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/local-tree-worker/local-worker.mts [--max-batches N] [--concurrency N]   # 本地补树
npx tsx ../../../.temp/local-tree-worker/rebuild-pan115.mts --run             # 115 分类重建（已全删，脚本留档）
npx tsx ../../../.temp/local-tree-worker/reset-status.mts                     # 释放 treeRefresh 状态位（worker 强杀后兜底）
npx tsx ../../../.temp/local-tree-worker/count115.mts / verify115.mts         # 进度/终态核查
```

`--concurrency`（0929 新增，缺省 4，1~8 夹紧）：依赖服务端 `runJob` 并发工作池
（`2bd50b35`，concurrency=1 与原串行完全一致，生产 cron 不传零影响）。实测并发 4
速率 13→41+ 条/分，1212 条两批 26 分钟跑完，0 探测异常。

**常驻模式**（0929 23:23 起）：队列空/批次捞空不再退出，休眠 `--poll-minutes`
（缺省 10 分钟）后自动重查——新爬取资源持续入队，本地常驻补生产 2 小时档位空档；
90 分钟批次超时保护仍会退出防僵死锁。worker 进程挂在其所属 AI 会话下，会话关闭
即停，强杀后跑 `reset-status.mts` 释放状态位。

**批次优先级与生产同构**（0929 23:32 起，用户指令「数据量很多，本地多线程去跑」）：
noTree 优先，捞空后进入 stale 旧树重探（`--stale-days` 缺省 10 与生产默认一致）。
首轮 stale 积压 2536 条（QUARK 1391/BAIDU 854/ALIYUN 291），并发 6 于 23:32~00:17
消化完毕：主三批 2457 条更新 2168（重探刷新率 ~88%），顽固失败行（阿里 429 窗口/
夸克预算耗尽）靠 ERROR 不写哨兵自动重进队头。

**尾批退避**（0930 00:22 起）：批次 ≤10 条时完成后按 `--poll-minutes`（缺省 10
分钟）退避而非 15 秒——防微批次紧循环刷日志，顺带给频控窗口冷却；ERROR 行因此
以 10 分钟粒度持续重试而非裸奔。

## 关键结论与教训（2026-09-29）

- **115 snap 接口（webapi.115.com/share/snap）匿名可访问**，结构化判活：
  errno 4100010=分享已取消 / 4100012=需访问码(活) / state=true=免码活+文件列表。
  生产抽样 95% 已取消；verify 提码接口当时返回「服务器开小差」（疑似限流）未走通。
- **用户最终拍板**：115/天翼(TIANYI)/其他(OTHER)/移动云(CMCC) 四平台建树性价比低
  （无 API 探测器、htmlFallback 建不了树），**全量硬删除**（115: 5596 + 天翼 6945 +
  其他 416 + 移动云 134 ≈ 1.31 万行），不留备份；连带清理指向已删资源的孤儿
  share_item_map 边（5545+7485 条）。
- **Windows/Node 管道全缓冲坑**：后台任务的 stdout/stderr 走管道时全缓冲，面板看不到
  输出——根治方案是脚本每行 `fs.appendFileSync` 落盘 `progress.log` + `tail -f` 跟随。
- **Git Bash TaskStop 只杀任务壳**：node 子进程残留并发互写日志/游标（症状：幻影报错
  「snap2 is not a function」实为多实例交错）。清理姿势：
  `wmic process where "name='node.exe'" get processid,commandline | grep <关键词>` 定位
  后 `taskkill //F //PID <pid>`，多杀几轮直到 grep 计数为 0。
- **mysql2 query 结果解构**：SELECT 返回 `[rows, fields]`，UPDATE/DELETE 直接返回
  result 对象——统一用 `await conn.query(...)` 后按语句类型取值，别套同一个解构。

## 终态（2026-09-29 23:13 全队列清零）

share 表 19159 行；可建树平台（ALIYUN/BAIDU/QUARK）无树队列 **23:13 清零**——
并发 4 双批共 1212 条（更新 955 / 无树 257 / 失败 0，建树率 ~78%）26 分钟消化完，
比串行预估提前约 1.5 小时。残余纯 NULL 仅 PAN_123 7 条（htmlFallback 平台，
noTree 队列白名单外，用户已拍板忽略）。

同日补丁（服务端，随 2bd50b35 后续提交上线）：

- 逐条日志补 `reason` 字段（截 80 字）——此前 updated=false 行看不出是无树还是超时
- `linkStatus=ERROR`（网络超时/HTTP 错误）不再写 30 天无树哨兵，计 failed 留队列重试
  （verifyPanLink 从不 throw，原逻辑会把网络抖动误判成「确认无树」藏行 30 天）
