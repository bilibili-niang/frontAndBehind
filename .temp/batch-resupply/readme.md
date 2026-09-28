# batch-resupply（影巢备份洗刷批量上架执行台账）

方案：`.docs/09-28/未上架资源洗刷与批量上架方案.md`（P0-P4 四阶段）。用户 2026-09-28 授权"根据文档跑，直到所有跑完"。

## 脚本清单（全部本地跑、直连生产库 23303，写库操作均有 dry 模式+分批+台账）

| 脚本 | 阶段 | 作用 |
|------|------|------|
| export-p1-magnet.mts | P1 | 导出磁力 1587 条 + judgeLegal 关键词预判 |
| p1-review-batch-1..4.json | P1 | 子 agent 语义审查结果（legal 1514/illegal 47/suspicious 26） |
| writeback-p1.mts | P1 | 写 aiReview 三列 + 过审上架 1507（--dry 可验） |
| probe-pan-links.mts | P2 | 三平台验活+建树（800ms 间隔、断点续跑、--retry-error 重试轮） |
| onshelf-p2.mts | P2 | VALID+有树批量上架 4263 + code 引擎审查 5852 条（works 提取+富化+建边+违法打回） |
| export-p3-notree.mts | P3 | 导出无树平台 13015 条 |
| enrich-p3.mts | P3 | 规则 judgeLegal + TMDB 4 并发匹配（kind 由 TMDB 反推，99.3% 匹配） |
| p3-review-agent.tsv | P3 | agent 兜底 77 条 notFound 识别 |
| writeback-p3.mts | P3 | 汇总写 aiReview + syncShareItems 建边 13003 + 上架 13003 |
| p1-manual-review.md | 收尾 | 人工复核台账（磁力 illegal 38 / suspicious 35，可翻案） |
| observe-final.py | P4 | 最终观测（库端+接口双视角） |

## 最终结果（2026-09-29 00:4x 实测）

- **上架 3460 → 25027 条**（+21567）；下架剩余 7081（失效 5212 + 违法/可疑 ~370）
- **C 端影片卡 2726 → 12768**；**磁力卡 1 → 564**
- share_item 4612 → 15616；边 33341
- aiReview：passed 21303 / suspicious 288 / unbound 709 / offline_illegal 64 / deleted_invalid 128
- P0：shareMaintain enableOfflineExpire 已关（生产 API）；公开口径 EXISTS 条目边豁免已发版（191e787f）

## 途中修的坑

- db.ts 用户名键是 `USER_NAME` 非 DATABASE_USER（AGENTS.md §17.14 已有记载，踩了）
- 后台子 agent 受平台并发/验证码限制不可用 → 改前台串行 + 本地规则/TMDB 预处理压缩 agent 依赖
- grep 管道块缓冲导致后台日志暂时为空（非故障）
- items 接口曾短暂超时 = webhook 部署窗口容器竞争（非 EXISTS 性能问题，SQL 实测 0.1s）
