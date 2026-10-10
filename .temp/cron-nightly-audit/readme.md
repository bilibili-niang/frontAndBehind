# cron-nightly-audit — 定时任务夜间执行审计

## 背景

2026-10-10 用户问「昨晚定时任务跑的怎么样」，直连生产库（122.51.117.18:23303，只读）审计
2026-10-09 18:00 ~ 2026-10-10 10:00 的 cron_log / cron_job / pan_crawl_task。

## 脚本

| 脚本 | 作用 |
|------|------|
| `query_night.py` | 四节：昨晚逐次统计 / 失败明细 / 任务注册表现状 / metaEnrich 专属检查 |
| `query_followup.py` | 追查三疑点：panCrawl 未闭合 running（结论 0 条，链路干净）/ itemAutoMatch 历史失败（全是 10-05 搜索源网络不可达）/ 四个 daily 任务 10 月零执行 |
| `query_enrich_tree.py` | 第二轮用户追问「导入资源的建树/刮削任务进度」：treeRefresh / metaEnrich 的 result 走势 + 导入平台分布 + noTree 队列构成 |
| `ssh_deploy_check.py` | SSH 查 webhook 部署日志与容器状态（修复 30762f8 部署验证） |
| `ssh_trigger_jobs.py` | SSH 宿主机 curl 生产 API（icestone 登录 → POST /api/cron/jobs/:id/execute）手动补跑四个停摆任务 |
| `ssh_smoke_batch_apis.py` | 批量操作 P1 三项上线后的生产冒烟（不存在 id / 非法参数，零业务副作用） |

## 关键结论（第三轮：调度器 bug 修复 + 补跑验证）

1. 修复 commit `30762f8`（resumeJob 沿用 DB nextRunAt + 过期补跑 + init 先 resetRunning），
   09:48 部署 health 200；本次重启四任务 nextRunAt 在未来 → 走 timer 分支（正确，无补跑日志）。
2. 手动补跑四连全部 success：dataClean 清 24.2 万条过期 app_log（还清 13 天欠账）；
   shareHealth 快照落库（建树率 29.9%）；quarkKeepAlive **注册以来首次执行成功**
   （夸克 cookie SUPER_VIP 滑动续期）；seoPush 跑通但 google_sitemap 引擎失败
   （该 ping 端点 Google 已弃用关闭，且 baidu/indexnow 引擎均未配 key——待用户配置）。
3. 修复效果观察点：**10-11 00:55:29** 四任务应自动到点执行（cron_log 有记录、nextRunAt 顺延至 10-12）。

## 关键结论（第二轮：导入资源富化链路）

1. 昨晚导入 35086 条（QUARK 29840 / ALIYUN 4100 / BAIDU 1145），两任务零失败。
2. treeRefresh 每 2h 消化 1000 条：34072 → 30087（10-10 08:55），预计 10-12 中午清完。
3. metaEnrich 每 2h 消化 500 条，但建树入队速率相当，队列横盘在 10400 左右；
   树清完后队列将涨至约 4 万，全刮完预计 10-17。
4. 已建树抽检：导入资源树链 linkStatus 全部有效（2465/2465）。

## 关键结论

1. 昨晚 6 类任务全部 success，零失败零取消（僵尸兜底根治后首个干净夜）。
2. **发现 scheduler 真 bug**：`startJob → calculateNextRun` 对 interval 型任务每次重启都从 now 重算
   nextRunAt（now+interval），丢弃 DB 已存值。重启间隔 < 任务 interval 时被无限顺延。
   受害者：dataClean / seoPush / shareHealth / quarkKeepAlive（均 24h），最后执行 2026-09-27，
   quarkKeepAlive 自注册起从未跑过。修复方向：interval 型沿用 DB nextRunAt，过期则立即补跑。
