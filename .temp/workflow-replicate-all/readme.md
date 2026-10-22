# 全量定时任务 1:1 工作流复刻（2026-10-22）

用户需求：所有定时任务通过工作流编排复刻，节点细化为「单一逻辑」的可复用方法（参数静态/动态引用、输出传下游）。

## 交付物

### 新增节点（19 个，全注册于 nodeRegistry，累计 56 节点）

| 拆分自 | 节点 | 单一逻辑 |
|---|---|---|
| seoPush | seoCollectUrls / seoPushEngines | 收集全量 URL / 对给定列表逐引擎推送（SeoCronService 新增公开 pushUrls） |
| dataClean | dataCleanCronLogs / dataCleanAppLog / dataCleanReadMessages / dataCleanPurgeDeadNoTree | cron_log 清理 / app_log 超限清理+压缩 / 已读消息清理 / 硬删死链无树 |
| shareMaintain | shareOfflineExpire / shareInvalidPurge / shareTotalStats | 无访问下架 / 失效软删 / 总数巡检（常量 export 自 job 保证口径 1:1） |
| contentDedup | contentDedupScan / contentDedupRun | 只读扫描 / 执行下架 |
| mailReport | mailReportCollect / mailReportSend | 采集补洞 / 发送（dryRun 支持） |
| tmdbIngest | tmdbIngestRound | 互斥 + runRound（参数全可配） |
| telegramChannel | telegramChannelPull | 逐频道拉取→游标增量→入库（解析函数 export 自 job 复用） |
| treeRefresh | treeQueueCount / treeStartJob | 队列计数 / 触发批次（三级优先级用 condition 条件边原生表达） |
| panCrawl | panCrawlZombieGuard / panCrawlCreateTask | 僵尸守卫（canRun 输出）/ 创建 auto 任务 |
| （前批） | quarkKeepAlive | cookie 保活 |

### 工作流定义（17 个，覆盖全部 18 类内置任务；workflowTrigger 是触发器本身无需复刻）

definitionId 18~34，命名「<任务名>（工作流 1:1 复刻）」。配套 workflowTrigger 定时任务，调度参数 1:1 对齐 BUILTIN_JOB_SEEDS；**除 quarkKeepAlive 外默认停用**（防止与原 job 双跑副作用），工作流编排页逐个启用并停用对应原任务即可切换。

### 实跑验证

- 安全子集实跑 success：dataClean(run#55)、shareMaintain(run#56)、shareHealth(run#57)、quarkKeepAlive(run#54，前批)
- 其余 13 个为副作用类（真实邮件/外网爬取/LLM 额度/写库），定义已过 create 保存期图校验（validateGraph），未实跑

## 脚本

- `build-all.ts`：全量构建+验证，**幂等可重复跑**（定义与定时任务按名复用）

## 切换进度（2026-10-22）

- 批次 1 已切换（脚本 switch-batch1.ts，幂等）：quarkKeepAlive / dataClean / shareMaintain / shareHealth
  ——工作流触发已启用（调度 1:1 修正为原 interval 口径），原任务已停用
- 批次 2 已切换（switch-batch2.ts）：contentDedup/telegramChannel/alertCheck/resupply/tvFollow/aiReview/itemAutoMatch/metaEnrich/tmdbIngest 9 个
  ——定义参数同步对齐 seed（itemAutoMatch limit 200、metaEnrich limit 500），触发调度修正为原口径
批次 3 已切换（switch-batch3.ts + finalize-seopush.ts）：panCrawl/mailReport/seoPush/treeRefresh
  ——以「实际生效行」口径为准（panCrawl 0 */3 每次页2+豆瓣热门高分、seoPush 每日仅 google_sitemap、mailReport 0 9,21），
  三定义先实跑（panCrawl 真实建任务/seoPush 生产实推 27811 条（google_sitemap fail:1 与原 job 同口径）/mailReport 真实发信）后切换
至此 17/17 全部由工作流接管，原任务行零启用；cron_job 表 workflowTrigger 17 行启用 + 内置停用行
另：cron_job 表存在历史重复行（contentDedup×7/tmdbIngest×2/panCrawl×2），已切换类型的全部遗留启用行已清零（stop-legacy-rows.ts），待逐个画布实跑观察后同法切换（SWITCHES 数组加条目重跑）
- 注意：dev 与生产共用同一 MySQL，调度/切换对两端同时生效；workflowService.run 自带运行互斥

