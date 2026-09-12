# 题目收集平台 · 爬取最小 demo

> 归档说明：本目录为 2026-09-12「题目收集平台」需求的链路验证 demo（`题库爬取` 前期调研产物）。

## 干什么

验证「试题文章爬取 → 切题 → 去重 → 落盘」最小链路：瑞文网 + unjs 两个真实源，各抓少量试题文章，切题去重后写 JSONL。

- 每源限 8 篇、请求间隔 400ms，只验证链路不做规模爬取
- 依赖挂在 `backend/apps/crossPlatformBackend`（用该 app 的 tsx/依赖跑）

## 怎么跑

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/question-crawl-demo/run.ts
```

产物：`output/questions.jsonl` + `output/summary.json`

## 文件说明

| 文件 | 职责 |
|------|------|
| `run.ts` | demo 入口：调度两个源 → 切题 → 去重 → 落盘 |
| `fetcher.ts` | HTML 抓取（含 sleep 限速工具） |
| `questionSchema.ts` | 题目数据结构定义 |
| `questionSplitter.ts` | 文章正文切题 |
| `providers/` | 爬取源抽象与实现（`ruiwenProvider` 瑞文网 / `unjsProvider` unjs / `metaInfer` 标题推断学科学段 / `types` 源抽象契约） |

## 已知特征（实测 2026-09-12）

- 瑞文网：GBK 编码；栏目页文章链接为完整 URL；正文 = 整张试卷纯文本，靠标题关键词过滤 K12 文章
- 学科/学段由标题关键词推断（demo 版），正式版可升级题干二次推断或 LLM 分类
