# baidu-pwd-recovery-demo（百度无码链接提取码找回 demo）

> **强关联需求文档**：[.docs/09-08/百度无码链接提取码找回需求.md](../../.docs/09-08/百度无码链接提取码找回需求.md)——背景数据、根因、方案设计、4 个待拍板方向、风险与验收标准；本 readme 是脚本速查版，两边同步更新。
> 创建：2026-09-08　状态：链路已跑通，等待扩大批量验证（方向 A）

## 目的

对 `share` 表中「linkStatus=1 但 extractCode 为空」的百度网盘链接，通过 UAPI 反搜收录页找回提取码，并用百度 verify 接口实证后再回填。本目录是技术验证 demo，未接正式管线。

## 脚本清单

| 脚本 | 干什么 | 用法 |
|------|--------|------|
| `pick-sample.mts` | 挑样本：列出 linkStatus=1、无码的百度链接（近 15 条） | `npx tsx pick-sample.mts` |
| `recover-pwd-demo.mts` | **主 demo**：①库里挑样本（或命令行传 URL）→ ②UAPI 两轮搜索（标题线「标题+百度网盘 提取码」优先 / 反搜盘链 URL）→ ③正文配对目标 surl + 提码正则 → ④候选码逐个百度 verify（errno=0 即命中） | `npx tsx recover-pwd-demo.mts [盘链URL]`，不传 URL 自动取最新一条 |
| `diag-uapi-500.mts` | 诊断 UAPI 500 波动：三种 query 形态重试对照 | `npx tsx diag-uapi-500.mts` |
| `diag-hits.mts` | 诊断反搜结果形态：每条命中的正文里 surl/pwd/提取码字样分布 | `npx tsx diag-hits.mts` |

## 已验证结论（2026-09-08）

1. 反搜盘链 URL 命中率低：引擎不精确索引收录页，返回全是垃圾页
2. 标题线能命中真聚合页，但正文不含库里那条特定 surl（同主题不同页）
3. 两条样本（从零开始异世界生活 `1NimQYb08TqXWjgJqH3efWQ`、纸钞屋 `1aU4L1BW1N8TRNzAo3FRs_Q`）均未找回——卡点在「链接是否被第三方收录」这一数据前提
4. UAPI 服务端忽 500 忽 200（脚本已加 3 次重试）；429 = 免费层日限额
5. verify 验证环节代码就绪，未等到命中候选码，实测环节未触发

## 依赖说明

- `mysql2` / `dotenv` 用绝对路径动态导入 `Z:/frontAndBehind/backend/node_modules/`（.temp 脚本不解析 workspace 依赖，Git Bash 中文传参走 Node 不走 curl）
- 数据库连接读 `backend/apps/crossPlatformBackend/.env`（该 .env 连远程线上库 admin_project，全部脚本只读查询）
- UAPI key 从 `cron_config` 表 `pan_crawl_search_providers` 键读取（apiKey 在 `config.apiKey` 嵌套层）

## 后续

按需求文档 §6 待拍板：A 扩大批量验证 / B 收录站定向搜索 / C 提链器正文提码（治本）/ D 缺码标记。脚本如有变更需同步更新本 readme 与需求文档。
