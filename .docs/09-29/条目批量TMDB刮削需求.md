# 条目批量TMDB刮削需求

> 日期：2026-09-29
> 作者：0929-item-enrich 会话（AI 代拟）
> 状态：已批准（用户提出：条目管理页应支持多选 + TMDB 刮削）

## 1. 背景

0928 Excel 导入的 3441 条资源已全部完成条目识别挂边，但条目元数据（海报/评分/年份）处于
`matchStatus='pending'` 未刮削态——条目管理页封面列显示「无」。需要产品化的条目级批量刮削能力
（此前刮削只有资源级「匹配 TMDB」任务，作用于 share.tmdbMeta，不写 share_item）。

## 2. 目标

条目管理页支持多选条目 → 一键 TMDB 刮削 → 逐条进度 → 封面/评分/年份回填。

## 3. 范围

### 包含
- 后端：`POST /api/admin/share/items/enrich`（ids 多选，异步任务 + WS 进度 `share:item-enrich:{jobId}:*`）
- 后端：`ItemEnrichJob`（SequentialItemJob 模式，逐条 `TmdbMetaService.enrichByTitle`——自带相似度守卫与 LRU/DB 双缓存）
- 前端：条目管理页 rowSelection 多选 + toolbar「TMDB 刮削」按钮 + useShareAsyncJob 进度

### 不包含
- 不做 scope=全量待刮模式（多选已覆盖；后续可加）
- 不改条目 groupKey（刮削命中只补元数据与 externalSource/externalId，归并键不变——同片双键问题留给既有合并功能）

## 4. 刮削规则

| 条目当前状态 | 行为 |
|------|------|
| verified | 跳过（已验证不复刮） |
| matched | 允许重刮：命中→元数据覆盖+保持 matched；未命中→保持 matched（状态只升不降） |
| pending | 命中→matched（conf 0.8）+ 元数据回填；未命中→notFound |
| notFound | 允许重试：命中→matched；未命中→保持 notFound |
| kind 非 movie/tv | skipped（enrichByTitle 仅 TMDB 影视） |

命中写回字段：externalSource='tmdb'、externalId=String(tmdbId)、originalTitle、year、releaseDate、
posterPath、overview、voteAverage、genres、matchConfidence=0.8。title/kind/seasonNumber/groupKey 不动。

## 5. API 契约

```
POST /api/admin/share/items/enrich   { ids: string[] }（1~500 个）
Response.data: { jobId, total, reused }
WS: share:item-enrich:{jobId}:progress → { jobId, current, total, item: { title }, enriched, notFound, skipped, failed }
WS: share:item-enrich:{jobId}:finished → { total, enriched, notFound, skipped, failed }
```

## 6. 验收标准

- [ ] 条目管理页可多选、toolbar 出现「TMDB 刮削」，未选中时置灰
- [ ] 触发后 WS 进度 toast，完成后列表刷新，封面出现
- [ ] 单条 curl 刮削验证 TMDB 反代连通（dev 远程库）
- [ ] 对 excel 条目实测一批，封面回填成功
- [ ] verified 条目不被覆盖；状态只升不降
