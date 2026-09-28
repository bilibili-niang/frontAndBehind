# 海报错挂排查（0928~0929）

用户在影片详情页发现「黄海」的海报显示的是《黄金神威2》，要求单独排查。**纯只读排查，零写库、零业务代码改动。**

## 结论速览

- 不是海报字段挂错行，是 `share_item` 条目的 **TMDB 锚整个错了**：条目 `e:tmdb:259882`（title=黄海）锚到的是 **《黄金神威：北海道刺青囚人争奪編》(tmdb:259882, tv, 2024)**，海报/简介/年份/评分全来自它。
- **根因**：`TmdbMetaService.enrichByTitle`（src/service/Share/TmdbMetaService/index.ts:298-309）并发搜 movie/tv 后**只取两个 results[0]，纯比 popularity，无任何标题相似度守卫**。「黄海」(2010 老片) 的 popularity 输给字沾边的 2024 热门剧黄金神威。game 路由（AiReviewService/enrich.ts:188）0920 就加了 dice≥0.3 守卫，影视路由漏了同款守卫。
- 0925 三条标题党 QUARK（罪恶之渊/债务人的妻子/初音岛，爬虫标题各异但文件树都是《黄海》电影）按文件树识别挂到该条目——**挂边是对的，条目锚是错的**。
- 0928 识别批次又新建 `t:黄海:movie:0` 兜底条目（2 条边）——《黄海》现分裂为两个条目 6 条边。
- 污染面：`share` 行 tmdbMeta（黄海磁力行）、`tmdb_meta_cache` 的 `q:黄海`（TTL 30 天，0923 写入）、share_item 条目行（kind 也错：识别 kind=movie 但 TMDB 是 tv）。

## 脚本

| 脚本 | 作用 |
|------|------|
| query.py | 查条目/边/缓存三层数据：tmdb_meta_cache 的 q:黄海、share_item externalId=259882、share_item_map 边、反查 title 含黄海的条目 |
| query2.py | 查边证据（share_item_map.evidence 里的文件树路径）与四条 share 行的 tmdbMeta/aiReviewResult，定位各边由哪条链路挂上 |
| query3.py | 影响面：q:黄海% 缓存全行；share_item 全表 dice(title, originalTitle)=0 扫描（2593/7514，多为正常译名，不能自动判错）；t:黄海 兜底条目的边 |

## 修复建议（未实施，等拍板）

1. **个案清创**：e:tmdb:259882 改锚到黄海正确 TMDB ID 并全量刷元数据（或删条目重建）、删 `q:黄海` 缓存、修磁力行 tmdbMeta、合并 t:黄海 两条边。
2. **代码守卫（防复发，最优先）**：enrichByTitle 加标题相似度守卫（dice 或包含关系，对齐 game 路由 0920 同款），配单测。
3. **存量体检**：dice 启发式误报率高（正常译名 dice=0），需「mediaType 与 kind 冲突 + 回源抽验」组合方案，建议单独需求。
