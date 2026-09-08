# baidu-pwd-recovery-demo（百度无码链接提取码找回 demo）

> **强关联需求文档**：[.docs/09-08/百度无码链接提取码找回需求.md](../../.docs/09-08/百度无码链接提取码找回需求.md)——背景数据、根因、方案设计、4 个待拍板方向、风险与验收标准；本 readme 是脚本速查版，两边同步更新。
> 创建：2026-09-08　状态：方向 C（提链器正文提码）已实施，方向 A（批量找回）已跑

## 目的

对 `share` 表中「linkStatus=1 但 extractCode 为空」的百度网盘链接，通过 UAPI 反搜收录页找回提取码，并用百度 verify 接口实证后再回填。

## 脚本清单

| 脚本 | 干什么 | 用法 |
|------|--------|------|
| `check-targets.mts` | 只读核实：目标清单规模、同标题去重、UAPI 配置可用性 | `npx tsx ../../../.temp/baidu-pwd-recovery-demo/check-targets.mts`（在 backend/apps/crossPlatformBackend 下） |
| `pick-sample.mts` | 挑样本：列出 linkStatus=1、无码的百度链接（近 15 条） | `npx tsx pick-sample.mts` |
| `recover-pwd-demo.mts` | 单条 demo：①库里挑样本（或命令行传 URL）→ ②UAPI 两轮搜索 → ③正文配对目标 surl + 提码正则 → ④候选码逐个百度 verify（errno=0 即命中） | `npx tsx recover-pwd-demo.mts [盘链URL]`，不传 URL 自动取最新一条 |
| `recover-batch.mts` | **批量正式版（方向 A）**：全部目标跑搜索→配对→verify→回填，query 结果跨行共享缓存省配额；verify 风控（errno -20/-62）即熔断当日；UAPI 429 熔断本轮；只回填 `extractCode` 一个字段 | `npx tsx recover-batch.mts [--limit N] [--dry-run] [--id <shareId>]` |
| `diag-uapi-500.mts` | 诊断 UAPI 500 波动：三种 query 形态重试对照 | `npx tsx diag-uapi-500.mts` |
| `diag-hits.mts` | 诊断反搜结果形态：每条命中的正文里 surl/pwd/提取码字样分布 | `npx tsx diag-hits.mts` |

批量产物：`batch-report-<时间戳>.json`（逐条 outcome：recovered / page-no-code / no-index-page / search-failed / verify-exhausted / skipped-quota / skipped-risk-abort）。

## 已验证结论（2026-09-08）

1. 反搜盘链 URL 命中率低：引擎不精确索引收录页，返回全是垃圾页
2. 标题线能命中真聚合页，但正文不含库里那条特定 surl（同主题不同页）
3. 两条样本（从零开始异世界生活 `1NimQYb08TqXWjgJqH3efWQ`、纸钞屋 `1aU4L1BW1N8TRNzAo3FRs_Q`）均未找回——卡点在「链接是否被第三方收录」这一数据前提（批量实测数据见需求文档 §5/§8）
4. UAPI 服务端忽 500 忽 200（脚本已加 3 次重试）；429 = 免费层日限额
5. verify 验证环节代码就绪，未等到命中候选码，实测环节未触发

## 依赖说明

- `mysql2` / `dotenv` 用绝对路径动态导入 `R:/frontAndBehind/backend/node_modules/`（.temp 脚本不解析 workspace 依赖，Git Bash 中文传参走 Node 不走 curl）
- 数据库连接读 `backend/apps/crossPlatformBackend/.env`（该 .env 连远程线上库 admin_project；`recover-batch.mts` 回填时会写库，其余脚本只读）
- UAPI key 从 `cron_config` 表 `pan_crawl_search_providers` 键读取（apiKey 在 `config.apiKey` 嵌套层）

## 后续

方向 C 已实施（`panLinkExtractor.ts` 正文配对提码，单测 `.test/backend/unit/panLinkExtractor.test.ts`）；方向 A 批量跑完见 batch-report 与需求文档进展节。剩余可选：B 收录站定向搜索 / D 缺码标记（C 端角标）。脚本如有变更需同步更新本 readme 与需求文档。
