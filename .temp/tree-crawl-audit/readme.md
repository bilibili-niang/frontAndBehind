# tree-crawl-audit · 文件树主动获取链路生产核查与修复（2026-09-29）

## 是干什么的

用户反馈「主动获取文件树的逻辑，每次只获取一个？」。本目录脚本全程只读
（SELECT/findAll），完成三轮核查并支撑修复：

| 脚本 | 用途 |
|------|------|
| `check.mts` | 库配置总览（cron_job 全表 / 无树存量 / cron_log）——注意它连的是 **127.0.0.1 快照库**（app_log 停在 09-20），结论不可用于生产实况 |
| `db-freshness.mts` | 库实时性鉴定：app_log 最新写入判断所连库是否生产实况 |
| `prod-check.mts` | **直连 122.51.117.18 生产库**（.env.development 的连接）核查 cron 实况与真实无树存量 |
| `name-diff.mts` | 两行 treeRefresh 的 name 十六进制对比（排除 seed 重复建行疑云） |
| `tree-log.mts` / `applog-tree.mts` | treeRefresh 触发日志与每批实际消化量（app_log 双写） |
| `notree-breakdown.mts` | 无树队列构成（平台×链况 / 纯 NULL vs tree=null） |
| `offline-count.mts` | shareMaintain 开启首批下架命中量预估 |
| `verify-orm.mts` | findNoTreeRows 新口径 Sequelize 实跑验证（只读 findAll） |

跑法（cwd 必须在 app 目录，createRequire 才能解析 pnpm 依赖；用户名键是 `USER_NAME`）：

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/tree-crawl-audit/<脚本名>.mts
```

## 核查结论（2026-09-29，以直连生产库为准）

1. **「每次只获取一个」是误会**：treeRefresh 生产已由管理员启用（runCount=26），
   `batchCount=1` 是「每 2 小时触发 1 批 ≤500 条」，不是 1 条。
2. **真正的根因是死队列**：`findNoTreeRows` 旧口径（fileTree 纯 NULL 或 tree=JSON null）
   + createdAt 升序，而探测拿不到树的行 unchanged 分支**不写任何标记**——生产实测
   每批 500 条更新率仅 0~14%（多批「更新 0/无树 500」），队头（3 月底资源）被反复
   重探，队列半年不前进；生产无树存量 1.77 万条全部纯 NULL 堆积。
3. 生产调度体系健康（CRON_ENABLED 已开：shareMaintain 1437 次 / panCrawl 1345 次）；
   本地 127.0.0.1 的 admin_project 是 09-20 快照库，与生产（122.51.117.18 直连）是两码事。

## 修复（随本目录同批提交）

- `ShareRepository.findNoTreeRows`：口径改「fileTree 纯 NULL + 哨兵
  `noTreeProbedAt` 早于 30 天（周期性重试）」，JSON 谓词 literal 收敛仓储层；
- `ShareFileTreeService.runJob` unchanged 分支：确认无树写哨兵 `fileTree.noTreeProbedAt`，
  让死队头出队（HAS_TREE 双判对哨兵行仍判无树，不影响 C 端口径）；
- `main.ts`：seedBuiltinJobs 与 CRON_ENABLED 开关解耦（关调度也落库）+ seed 单项容错；
- 效果：队列每批真正前进 500 条，1.77 万存量约 36 批（~3 天）消化完毕。
