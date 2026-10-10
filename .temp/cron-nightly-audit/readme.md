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
