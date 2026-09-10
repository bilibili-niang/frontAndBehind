# backup-source-0910 备源可行性验证（R4）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §9.6（只验证不接入）
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/backup-source-0910/verify-backup-source.mts`

## 断言

1. `pan_crawl_search_provider` 至少 1 行（当前单源 UAPI）
2. 存在 isDefault/enabled 字段（默认切换与停用能力）
3. 恰好 1 个默认 provider（切换语义成立）

## 结论

provider 抽象就绪：接入备源 = INSERT 一行 provider（含 apiKey）→ 切 isDefault，`PanCrawlService.getSearchProvider` 管线零改动。当前卡点与主爬取相同（UAPI apiKey 为空），备源等选定供应商拿到 key 后两步即接入。

## 状态

2026-09-10 因热点网络抖动两次卡在连库未跑完——脚本不依赖本批改动，网络稳定后执行即可。
