# code-review-dev — AI 审查代码化开发探针

代码审查器（`backend/src/service/Share/CodeReview/`，2026-09-15）的开发与校准工具。
运行方式（@/ 别名与依赖解析都需要在 app 目录下跑）：

```bash
cd backend/apps/crossPlatformBackend
pnpm exec tsx ../../../.temp/code-review-dev/<脚本>.mts [参数]
```

## 脚本清单

| 脚本 | 作用 |
|------|------|
| `sample-ai-results.mjs` | 查看库里 AI 审查结果结构与分布（状态分布/works 数分布/富化率/样例） |
| `compare-ai.mts` | **随机抽已审资源跑代码审查 vs AI 结论对齐率**：`pnpm exec tsx ../../../.temp/code-review-dev/compare-ai.mts [样本数=200]`，输出 status/match/legal 一致率 + works 双向命中率 + 分歧样例 |
| `inspect-row.mts` | 按标题片段抽查单条：树采样 + AI works vs 代码 works + match 判定对照；`... inspect-row.mts <标题片段> [条数=3]` |
| `e2e-code-engine.mts` | code 引擎批量审查端到端（定向 ids 重审，自动备份/恢复 aiReview* 三列） |
| `probe-display.mts` | works 驱动展示聚合自测：listWorks 卡片（coveredSeasons/rating）+ workVersions 新口径 |
| `tree-sample.mts` | inspect-row 的树采样辅助（缩进树文本） |

## 校准结论（2026-09-15，500 样本随机抽测）

- status 一致 ~70% / match 一致 ~70% / legal 一致 ~97%
- 剩余分歧主要来自 AI 的世界知识（乱码目录名反推真实剧名、无重叠的译名变体），
  代码引擎对这些场景保守输出 uncertain/suspicious（宁可疑而不误判）。
- 迭代规则记录：中文数字一~九单字、季族命名家族判定（防合集误拆）、纯编号文件族收敛、
  单子链下钻、分段相似度（titleMatcher.segments）、汉字重叠率 ≥0.6 桥接译名变体。

## 追加（2026-09-16）

| 脚本 | 作用 |
|------|------|
| `profile-sql.mjs` | 作品聚合查询分段计时（全行 vs JSON_OBJECT 投影 vs 纯标量），定位 works 全量行传输瓶颈 |
| `e2e-code-engine.mts` / `probe-display.mts` | 见上表 |

## 性能结论

works 全量元数据入库后，公开口径全行 findAll 实测 listWorks 120s+ / workVersions 95s；
归属下推 SQL + JSON 瘦身投影（`findWorkGroupRows`/`findWorkVersionRows`）后 1.5s / 0.4s。
