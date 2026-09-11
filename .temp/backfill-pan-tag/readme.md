# backfill-pan-tag —「网盘资源」默认类型标签回填

## 背景与目的

2026-09-11 曾决策退役「网盘资源」标签（见 `.temp/cleanup-pan-resource-tag/`），
同日产品决策推翻：**爬取资源需要有一个默认且不可修改的「网盘资源」类型**。

配套改动：

- 爬虫入库默认打标已恢复：`PanCrawlService.persistResource`（commit 53a2ce6b）
- 服务层守卫：`ShareTagService.setShareTags` 对 `sourceType='crawl'` 强制保留该标签
- 本脚本：补齐存量爬取资源的标签映射（幂等，可重复执行）

## 用法

```bash
# 干跑（只统计不写入）
DRY_RUN=1 node --env-file=backend/apps/crossPlatformBackend/.env .temp/backfill-pan-tag/run.ts

# 实跑
node --env-file=backend/apps/crossPlatformBackend/.env .temp/backfill-pan-tag/run.ts
```

幂等：只给 `sourceType='crawl'` 且未挂载的资源插映射，重复执行自动跳过；
标签行缺失时会自动在「资源分类」类型下重建。

## 执行记录

- 2026-09-12 远程库（.env.development）执行：见下方当次输出。
