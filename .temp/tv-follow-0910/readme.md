# tv-follow-0910 剧集追更验证脚本（R2）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §5.2（R2 剧集追更）
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/tv-follow-0910/verify-tv-follow-0910.mts`
> 注意：经 `.env` 连 admin_project 生产库；第 5 步会真调 TMDB API（fixedIp workaround）。

## 断言内容

| # | 断言 | 对应自测 |
|---|------|---------|
| 1 | jobRegistry 含 tvFollow 且 configSchema 可序列化 | job 注册 |
| 2 | seedBuiltinJobs 幂等落 1 行且 enabled=0（默认停用） | seed |
| 3 | parseLocalProgress 单测 7 例：SxxExx/跨季取最大季进度/第x集/EPxx/1080p 不误匹配/空树 | 集数解析宁漏不误判 |
| 4 | findTvCandidates 返回候选（tv+crawl+活链+tmdbId，最久未查优先） | 候选集口径 |
| 5 | checkOne 端到端真调 TMDB /3/tv/{id}，hasNew/detail 合理且 tv_follow_state 落库 | 端到端 |

## 2026-09-10 自测结论

全部通过。端到端实例：怪奇物语（tmdbId 66732）→ TMDB 返回 in_production=false → 「剧集已完结，跳过追更」，轮询状态正常落库。追更收录（搜索→persistResource）链路与 R1 同构，其搜索段依赖 UAPI key 恢复后才能真实验证。
