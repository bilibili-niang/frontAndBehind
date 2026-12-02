# 线上资源未识别根因：书籍误走 TMDB，非特殊符号问题

> 日期：2026-12-02
> 触发：用户反馈"特殊符号识别问题已修复，但线上仍有很多资源没识别出来（无封面）"，附首页截图（《思虑与风险》《愤怒的天才》《天下的当代性》《无情月球》等电子书卡片显示"暂无资源"占位）
> 方法：截图卡片 → 生产库按标题反查 → 全库规模统计 → 代码链路反查
> 约束：只读查库，未改任何数据/代码

## 结论（先说结论）

**这与已修复的"特殊符号导致 AI 识别失真"是两条不同的链路。** 截图里未识别的全是**电子书**（标题带 `azw3+epub+mobi+pdf` 后缀、书名号《》），它们被**当成电影送进 TMDB 搜索**，必然查无结果 → `tmdbMeta={tmdbId:0, notFound:true, mediaType:'movie', posterPath:null}` → 前端无封面。

- 修复的链路：`AiReviewService` 的 `works[].title` 净化 + `normalizeWorkQueryTitle`（AI 审查的作品清单识别）。
- 出问题的链路：`PanCrawlService.persistResource` 入库时的**主绑定 tmdbMeta 刮削**——它直接 `enrichByTitle(keyword)` 只查 TMDB，**没有做书籍/影视类型路由**。
- `MetaEnrichService` 明明有完整的多源路由（`book → googlebooks/douban`），但**入库时没走它**，只有后续手动"资源刮削"才走。

## 证据

### 1. 截图卡片对应的生产数据（今日新爬取，非存量未重审）

| id 前缀 | 标题 | 审查时间 | tmdbMeta |
|---|---|---|---|
| `14e2391f` | 《无情月球》（azw3+epub+mobi+pdf) | 2026-12-02 06:57 | `{source:'tmdb', tmdbId:0, mediaType:'movie', notFound:true, posterPath:null}` |
| `100844cb` | 《马铃薯的全球史》（azw3+epub+mobi+pdf) | 2026-12-02 10:03 | 同上 |

今日（12-02）新爬取的 15 条书类资源：**15/15 全部 notFound，10 条 `metaMatchStatus=not_found`、5 条 `unmatched`**，无一条命中。且 `meta_source` 全是 `tmdb`、`media_type` 全是 `movie`——**没有一条走 googlebooks/douban**。

### 2. 全库规模

- 有 `tmdbMeta` 的 40,830 条中，**12,070 条（29.6%）`tmdbId=0 + notFound=true`**，全部是 `mediaType='movie'` 占位。
- `metaMatchStatus` 分布：`matched` 27,707 / `not_found` 11,619 / `unmatched` 3,194。

### 3. 代码链路（根因）

`PanCrawlService.persistResource`（`src/service/PanCrawl/PanCrawlService.ts:500-550`）：
- `:500` 初始化 `tmdbMeta = null`
- `:503-507` `matchTitle()` 树×TMDB 别名池匹配——书籍无 TMDB 条目，必失败
- `:516` 兜底 `tmdbMeta = await tmdbMetaService.enrichByTitle(keyword)`——**只查 TMDB，无类型路由**；书名 + 格式后缀（`azw3+epub+mobi+pdf`）作为 query 必 miss
- `:550` `if (tmdbMeta) createPayload.tmdbMeta = tmdbMeta`——把 notFound 占位直接写进库
- `:562-570` 这批书很多连文件树都没建（`linkCheckReason` 显示"百度分享页可达但缺 shareid/uk 未建树"），进一步削弱识别信号

对照 `MetaEnrichService.enrichOne`（`src/service/Share/MetaEnrichService/index.ts:243-291`）：
- `:251-268` 影视树走 TMDB 别名池 + enrichByTitle
- `:270-273` **`kind === 'book'` 时 chain 推入 `googlebooks`、`douban`**——正确的书籍路由
- `:288-291` 全源查无才写 notFound

**但入库路径没有调用 `MetaEnrichService`，只有后续"资源刮削"任务/手动触发才走它。** 而内置 `metaEnrich` 任务是停用的（见生产库审查报告 P1-4），所以新入库的书籍永远停留在 TMDB notFound 占位态。

### 4. 为什么"修复后仍看不到效果"

- 本次代码修复针对 `works[].title` 净化与 TMDB/RAWG 查询词，作用于 **AI 审查（code/llm 引擎）的 works 富化**，不作用于入库时的主绑定 tmdbMeta。
- 主绑定海报来自 `tmdbMeta.posterPath`，这块没被修复覆盖。
- 批量重审脚本也只更新 `aiReviewResult.works` + item 边表，**不改 tmdbMeta**。

## 修复方向（未实施，供决策）

| 方案 | 做法 | 评价 |
|---|---|---|
| A 入库即路由（治本） | `PanCrawlService.persistResource` 的兜底富化改为调用 `MetaEnrichService.enrichOne` 或至少按标题形态（书名号/格式后缀/扩展名）判定 `kind`，book 走 googlebooks/douban | 推荐；需防止拖慢入库（多源网络调用），可异步队列化 |
| B 启用 metaEnrich 任务（治标兜底） | 重新启用内置 `metaEnrich` 任务（当前停用），让新入库书进刮削队列 | 简单，但依赖任务常驻；且任务只处理"从未刮削"的行，`notFound` 已被写过算刮削过，需处理 notFound 过期重查 |
| C notFound 重查 | 对 12,070 条 notFound，按 `retrievedAt` 过期规则重跑刮削 | 存量补救，量大（12k×多源网络调用），需分批 + 成本控制 |

建议 A + B 组合：入库路径按形态分流（书 → Google Books/豆瓣），同时启用 metaEnrich 队列兜底；存量 12k 条另立分批重查任务。

## 相关

- 生产库审查报告：`.docs/12-02/生产库真实数据问题审查.md`
- 特殊符号修复：`.docs/12-02/资源名特殊符号识别失真调查.md`（不同链路）
- 批量重审脚本：`.temp/ai-name-recognition/`（只改 works，不改 tmdbMeta）
