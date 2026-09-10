# share-resupply-0910 失效自动换源验证脚本（R1）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §5.1（R1 失效自动换源）
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-resupply-0910/verify-resupply-0910.mts`
> 注意：经 `.env` 连 admin_project 生产库；第 4 步会发起**真实搜索请求**。

## 断言内容

| # | 断言 | 对应自测 |
|---|------|---------|
| 1 | jobRegistry 含 resupply 且 configSchema 可序列化 | job 注册 |
| 2 | seedBuiltinJobs 幂等落 1 行且 enabled=0（默认停用） | seed |
| 3 | findCandidates 返回候选且均有标题（失效+crawl+tmdbId，排除冷却与脏标题） | 候选集口径 |
| 4 | resupplyOne 端到端返回布尔结果 + detail + 冷却落 cron_config resupply_state | 端到端 |

## 2026-09-10 自测结论

全部通过。第 4 步因生产 **UAPI apiKey 缺失**（爬取连败 20 次的同根因）走异常路径：不抛错、detail 明确、冷却正常落库——异常路径符合设计；**真搜索链路的集成验证待 UAPI key 配置后重跑本脚本**。

## 遗留

- 补 UAPI key（cron 配置）或切 provider 后：重跑本脚本第 4 步做真换源验证
- 启用任务：管理端 cron 页把「失效自动换源（内置）」手动启用（默认停用）
