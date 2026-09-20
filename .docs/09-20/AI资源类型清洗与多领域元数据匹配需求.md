# AI 资源类型清洗与多领域元数据匹配需求

> 日期：2026-09-20
> 作者：0916-three-model 系列延续会话（派对模式多角色评审产出）
> 状态：**M2 已实施（2026-09-20 当日落地）**——方案 A 数据模型（`ShareFilm` 枚举扩展 + contentTypeSource/contentConfidence/extraMeta 三列）、`enrich.ts` kind 路由（非影视不再塞 TMDB）、`FilmService` 枚举透传、`works.ts` comic 识别、C 端详情页纯文本降级展示、dry-run 判定脚本（`.temp/ai-content-clean/`，首跑报告在 `report/`）；M3 领域 API PoC / M4 存量落地写库未实施
> 背景：[P4远程库部署清单](../09-17/P4远程库部署清单.md)、[P5匹配管线直写film-map与worksJSON瘦身](../09-17/P5匹配管线直写film-map与worksJSON瘦身.md)、三级模型系列（share → share_film → share_series）

---

## 1. 背景与问题

### 1.1 现状数据画像（2026-09-19 本地库全量摸底，2026-09-20 派对评审口径校准）

| 指标 | 数值 | 说明 |
|---|---|---|
| share 总量 | 3162 | 网盘资源（含软删过滤后） |
| 有作品边的 share | 3257（103%，含软删差异） | 几乎全覆盖 |
| 无边 share | 仅 38 个 | 多为「百度网盘链接」类无内容标题 |
| **share_film_map 边总数** | **9853** | **资源↔作品关联（P5-8.5 后口径；P5-8.8 已下线 aiReviewResult.works JSON 字段，全量走 map 表）** |
| **多边 share（≥2 边）** | **1898 个（59%）** | **主流形态，不是长尾** |
| 单边 share | 1359 个（41%） | 不受本需求影响 |
| **伪影片边（share_film.tmdbId≤0）** | **1789 条 / 涉及 684 share** | **多为「插画典藏版」「带货课程」等占位；既含 archive 兜底 movie/tv 误识（如漫画 zip），也含 TMDB 未命中 fallback** |
| 边数 TOP | 21 边（46 个 share） | 资源号引流大杂烩盘 |
| share_film 表构成 | movie 整部 2291 / tv 整部 1456 / tv 季行 1971 / game 83 / movie 伪季行 63 | 当前 `mediaType` 枚举：`movie / tv / game`（`ShareFilm.ts:14`） |
| 非主绑定边 evidence 覆盖 | 抽样 100% | 每条边都有文件树路径证据可查（evidence JSON 结构 `{coveredSeasons?, paths?}`） |
| MetaProvider 来源现状 | tmdb / anilist / bangumi / game 四 Provider + custom 落库形态 | `MetaProvider/index.ts:16-21`；游戏 RAWG 已实现（`gameProvider.ts:105-154`），仅 controller 与 admin modal 未完全接通 |

### 1.2 问题：works 边混入大量非影视内容

资源内容识别走 **CodeReview（纯规则，默认引擎）+ AiReview（LLM 网关，兜底）双引擎**（`CodeReview/works.ts:extractWorks` + `AiReviewService/prompts.ts`）。works 落到 `share_film_map` 边（P5-8.5/8.8 后 `aiReviewResult.works` JSON 字段已下线，commit `42186036` / `e00c80ad`）；边属性 evidence 是 JSON 结构 `{coveredSeasons?: number[]; paths?: string[]}`（`ShareFilmMap.ts:13-18`）。

实测案例（share `14466e0a…`「美国恐怖故事」引流盘，11 条边）：

- 文件树真实内容：大决战（1-49 集）、绝密543（35 集）、胡老四守灵、芒针、三更客栈、神探大战(2022)、狼迹、英叔归来、**闪电战 Blitz.2024**
- 边数据：10 条正确 + **1 条误匹配**（Blitz 2024「闪电战」与 TMDB 592「闪电战士 1985」混匹）
- 其他盘的 evidence 还发现：`漫画合集【168部】/盗墓笔记（10卷全）.zip`（**archive 兜底归 movie/tv**——根因不是「漫画 zip 被识别成 book」，而是 zip 在 `CodeReview/works.ts:29` ARCHIVE_EXT 不含、`EBOOK_EXT` 也不含 zip，kind 走 archive 兜底 movie/tv）、短剧带货课程（伪影片）

**结论**：works 边里混杂着电影/剧集（真影视）、游戏、书籍漫画、课程、以及纯垃圾误匹配——单一「影视」模型无法承载，且这些信息对用户是有价值的（网盘里确实有这些内容）。

### 1.3 为什么不用「清洗删除」方案（评审结论）

派对模式多角色评审（架构/QA/数据/UX/SEO/合规）曾提出「fileTree 证据验证 + 删除误边」，被用户否决，理由成立：

- 这些内容**真实存在于网盘中**，删除边 = 丢失真实信息
- 书籍/游戏/漫画不是「误匹配」，是**领域不同**——应路由到对应领域的元数据 API 匹配正确数据，而不是按影视丢弃

---

## 2. 目标与非目标

### 目标

1. **AI 识别资源真实内容类型**：对每条 works 边（含伪影片边），用 LLM 基于 evidence 路径 + 文件树上下文 + 标题判定真实内容类型（影视/书籍/漫画/游戏/课程/图片/其他）与置信度
2. **按类型路由领域 API 匹配正确元数据**：影视→TMDB（现有）、书籍→书籍 API、游戏→游戏 API、漫画→漫画/书籍 API、其他→不匹配
3. **匹配结果落地为该资源的「包含作品」展示**：每部作品/书籍/游戏显示自己的标题、封面、简介、年份、评分
4. **不删除任何边**：低置信/无匹配的内容降级为纯文本内容说明（不可点、无海报），信息不丢失
5. **AI 判定替代人工审核**：存量清洗的 dry-run 报告样本由 LLM 批量判定，人工只抽检

### 非目标（本期不做）

- 不改变 share 表「一个网盘链接一行」的物理结构
- 不做书籍/游戏资源的独立下载计数/收藏体系（沿用 share 行维度）
- 不做实时判定（离线批处理脚本形态）
- 不改前端页面结构（沿用「包含作品」区块的分级展示：可点作品卡 / 纯文本内容说明）

---

## 3. 核心流程设计

> **派对评审更新（2026-09-20）**：原 §3 默认走 LLM 精判是错的成本假设。CodeReview 引擎（纯规则、`AiReviewService/index.ts:53` 默认值）已识别 kind 枚举 `movie|tv|game|book|software|course|music|other`（`CodeReview/works.ts`）；M2 实施应优先让 code 引擎按 kind 路由真实领域 API，仅对置信度边界样本启用 LLM 兜底。LLM 通道已现成（`AiReviewService/llmClient.ts` 三套适配器：stepfun/litellm/m3），无须新建。

```
存量 share_film_map 边（9853）+ 伪影片边（1789，tmdbId≤0）
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│ 第一层：kind 识别（CodeReview 默认引擎，零成本）              │
│  现成 kind 枚举：movie / tv / game / book / software /     │
│   course / music / other（CodeReview/works.ts）              │
│  实施扩展项（M2 评审拍板）：                                  │
│   - comic 新增：archive 内含图 + 目录名带「漫画/动漫/番外」      │
│   - audio/image 与 music/course 合并归类                      │
│  kind 决定下一层路由目标                                       │
└─────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│ 第二层：领域 API 元数据匹配（按 kind 路由真实 Provider）         │
│  movie/tv   → MetaProvider（已现成 tmdb/anilist/bangumi）     │
│  game       → MetaProvider.game（RAWG 已实现，需 container 反代）│
│  book       → Google Books（首选）/ Open Library（M2 实施）    │
│  comic      → Google Books（按卷，M2 实施）                  │
│  software/course/music/other → 不匹配，纯文本展示（M2 实施）    │
│  ⚠️ 当前现状：`AiReviewService/enrich.ts:106` 只走 TMDB，      │
│     book/software/course/music 项被强制塞进 TMDB 失败 →       │
│     走 `nextPseudoId` 落负数伪影片 ID                          │
└─────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│ 第三层：LLM 兜底（仅对 kind=other 或 API 未命中样本启用）        │
│  复用 `AiReviewService/llmClient.ts` 三套适配器                 │
│  （AI_REVIEW_PROVIDER 切换 stepfun/litellm/m3）               │
│  输入：evidence.paths 数组（≤10 条）+ 文件树片段 + share 标题   │
│  输出：contentType / cleanTitle / year / confidence / reason │
└─────────────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│ 落地：share_film 行更新（contentType + 领域元数据）              │
│  - `FilmService.findOrCreateFilm` 按新 mediaType 枚举写入      │
│  - 实施补丁：`attachShareFilms` 之前按 kind 路由，             │
│    `FilmService/index.ts:322` 当前对非 tv/game 强制 movie 写    │
│  展示分级（详见 §3.3）：                                       │
│   已匹配作品 → 可点卡片（跳作品页/详情）                          │
│   other/低置信/伪影片 → 纯文本内容说明（不可点，**新建路径**）     │
└─────────────────────────────────────────────────────────┘
```

### 3.1 LLM 判定规范（仅兜底层启用）

- **触发条件**：`kind=other` 或领域 API 未命中 或 confidence < 阈值（默认 0.7）
- **通道复用**：`llmClient` 三套适配器已现成（stepfun=外网订阅；litellm=内网网关；m3=内网 MiniMax-M3 免费），AI_REVIEW_PROVIDER 切换；改 .env 即生效（每次调用现读 env）
- **输入组装**（每条边一次调用，可批量合并为单次多条降低成本）：
  - `evidence.paths` 数组（JSON 结构，非字符串；已有 72% 覆盖，非主绑定边抽样 100%）
  - 该 evidence 路径的同目录文件名片段（≤10 条）
  - share 标题（引流名仅作参考，prompt 中标注「标题可能是引流，以内容为准」）
- **输出 JSON Schema**（强制 JSON 模式或 few-shot 约束；M2 评审拍板）：

```json
{
  "contentType": "movie|tv|book|comic|game|software|course|music|other",
  "cleanTitle": "清洗后的标准作品名",
  "year": 2024,
  "confidence": 0.0-1.0,
  "suggestApi": "tmdb|anilist|bangumi|googlebooks|rawg|none",
  "reason": "一句话判定依据（引用 evidence.paths 关键词）"
}
```

> 派对评审口径：枚举与 CodeReview 已识别 kind 对齐（**含 book/software/course/music**，不含 image/audio——后者已合并 music/course 归类）。`comic` 是 M2 实施新增枚举（CodeReview `extractWorks` 与 LLM prompt schema 需同步扩展）。

- **成本控制**：code 引擎先吃大头（默认），LLM 仅对 kind=other 与 API 未命中启用；同 share 同作者同系列合并判定；LLM 结果落库缓存不重复判定
- **并发与限流**：沿用 AI_REVIEW 任务的批处理与限流策略（MAX_TOKENS=8000 / 60s timeout / 网络 5xx 一次重试 / 敏感拒审重送必拒 / 额度类错误整轮熔断；详见 `llmClient.ts:36-46`）

### 3.2 dry-run 报告 + AI 判定工作流

1. **dry-run 脚本**产出待判定样本集（JSONL：shareId / filmId / evidence / 文件树片段 / 现有标题），**不写库**
2. LLM 批量判定 → 产出判定报告（类型分布 / 置信度分布 / 每类样本 20 条）
3. **人工抽检**：高置信（≥0.9）抽样 20 条、中置信（0.7~0.9）抽样 30 条、低置信抽样 30 条
4. 抽检通过率 ≥95% 才允许执行「落地写库」；否则调整 prompt/规则后重跑

### 3.3 展示分级（**当前前端为剔除伪影片边**，纯文本降级是 M2 新建路径）

> **派对评审更新（2026-09-20）**：现状与文档原 §3.3 假设相反。`frontApps/apps/admin/src/views/share/detail/index.tsx:142` 的 `worksOfShare` 计算中，`tmdbId <= 0` 项直接 `continue` **剔除**，未做降级展示。已匹配影视/游戏（tmdbId>0）走可点卡片（`worksOfShare` 第 148-157 行），其他全部不显示。新需求要求 book/comic/software/course/music 等非影视项**不剔除而降级为纯文本**，需要改 `worksOfShare` 让 `tmdbId<=0` 但有 `kind`/`cleanTitle` 的项走纯文本分支。

| 内容等级 | 判定 | 当前展示形态 | M2 目标展示形态 |
|---|---|---|---|
| 已匹配影视/游戏（tmdbId>0） | 走通 TMDB/AniList/Bangumi/RAWG、confidence ≥ 阈值 | 可点卡片（海报/标题/年份/评分/简介），跳作品页 | 同现状 |
| 已匹配 book/comic（领域 API 命中） | 走通 Google Books 等 | 当前**不展示**（被剔除） | 可点卡片（书籍封面/作者/年份/简介），点击不跳作品页（**无对应作品页**，跳预留的 `/share/book/:id` 占位路由，M2 评审拍板） |
| other/低置信/伪影片边 | LLM 判 other 或 confidence < 阈值 或 领域 API 未命中 | 当前**剔除**（`worksOfShare:142`） | 纯文本内容说明：cleanTitle + contentType 角标（book/comic/course/software/music）+ sizeHint（若 evidence 有） |
| 强错误匹配（如 Blitz 2024 ↔ 闪电战士 1985） | LLM 识别为 mismatch | 当前展示错误卡片 | 仅显示降级纯文本，**不展示错误元数据** |

> **纯文本降级 UI 待评审**：含 cleanTitle + contentType 角标（书/漫/课/软/其他）+ 不展示海报；位置在「包含作品」区底部，弱视觉权重（与现有"包含作品"卡片视觉对齐，主色调不变）。

---

## 4. 数据模型影响（两案，实施前评审拍板）

### 方案 A：扩展 share_film 表枚举（推荐，改动小）

> **派对评审更新（2026-09-20）**：当前 `share_film.mediaType` 枚举已是 `movie / tv / game`（`ShareFilm.ts:14`，方案立项时文档误写为 `movie/tv`）。M2 实施时扩展目标枚举：

- `share_film.mediaType` 枚举扩展：`movie / tv / game / book / comic / software / course / music / other`（与 CodeReview `extractWorks` 已识别 kind + LLM prompt schema 同步对齐）
- 新增可空字段：`contentTypeSource`（`tmdb | anilist | bangumi | rawg | googlebooks | llm | rule`）、`contentConfidence`
- 领域差异元数据（书籍作者/出版社、游戏平台等）落 `extraMeta` JSON 字段，不强拆列
- **实施补丁**：`FilmService.findOrCreateFilm`（`index.ts:322`）当前对 `mediaType !== 'tv' && !== 'game'` 强制写 `'movie'`，M2 必须按 kind 透传真实枚举；`nextPseudoId`（`index.ts:46-53`）对所有 `tmdbId<=0` 项发伪 ID，M2 改为仅对 kind=other 发伪 ID
- 优点：map 边、作品聚合、「包含作品」区块全部零改动；缺点：film 表语义从「影视作品」泛化为「内容作品」
- **同步改造点**：`MetaProvider/types.ts:18` `MetaSearchResultItem.mediaType` 与 `ShareFilmMap.ts:13` evidence 结构同步对齐（M2 评审拍板）

### 方案 B：按领域分表（book/game 独立表）

- 优点：领域模型纯粹；缺点：map 边要跨表关联、「包含作品」聚合查询需 UNION，改动波及面大
- 结论：**除非书籍/游戏资源量级增长到与影视同档，否则不选**

---

## 5. 领域 API 选型调研要点（实施前需验证连通性与覆盖）

| 领域 | 首选 | 备选 | 现状 | 关键验证点 |
|---|---|---|---|---|
| 影视（movie/tv） | MetaProvider `tmdb`（已现成） | `anilist`（动漫）/ `bangumi`（条目，需反代） | ✅ 已稳定运行（`tmdbProvider.ts` + `anilistProvider.ts` + `bangumiProvider.ts`） | TMDB 反代 / AniList 直连 / Bangumi 需 CF 反代（与 RAWG 同款，`CronConfigRepository` `rawg_config` 模式扩展） |
| 游戏（game） | MetaProvider `game`（RAWG 已现成） | IGDB（Twitch OAuth）/ Steam 搜索 | ⚠️ `gameProvider.ts:105-154` 已实现；container 反代未实测；admin modal `SOURCE_OPTIONS` 未列 game（`TmdbManualMatchModal/index.tsx:32`） | RAWG 反代连通、中文游戏名匹配、限流（免费 20k/月） |
| 书籍（book） | Google Books API | Open Library | 🆕 M2 待建 | 中文书籍覆盖率、限流（免费 1000/IP/day，按 key 25k/day） |
| 漫画（comic） | Google Books（按卷） | AniList（manga 域） | 🆕 M2 待建 | 日漫 / 国漫覆盖 |
| 课程/软件/音乐（course/software/music） | 不匹配 | — | N/A | 纯文本展示 |

> **派对评审更新（2026-09-20）**：原 §5 表第 1 列把影视标"TMDB 现有"是过去时分的项目。MetaProvider 已 4 来源（tmdb/anilist/bangumi/game）+ custom 落库形态。游戏 RAWG 已实现但 UI/Controller 未接通。书籍/漫画待 M2 建设。
>
> 服务器网络约束：TMDB 生产可达；Google Books / RAWG 的容器内连通性需实施前实测（参照 09-19 实测方法论：DDG 被墙、uapis 可达；RAWG `api.rawg.io` 国内直连超时，需 CF 反代，模式同 Bangumi）。

---

## 6. 验收标准（M2 实施时）

1. **dry-run 判定报告**：全量 9853+1789 条边完成类型判定，报告含类型分布/置信度分布/抽样；code 引擎命中率 ≥95%（LLM 兜底 ≤5%）
2. **人工抽检通过率 ≥95%**：高/中/低置信分层抽样 80 条
3. **回归验证**：「漫画 zip」「带货课程」两类从影视边降级为纯文本内容说明
   - **资源详情页「包含作品」区**：不再渲染海报卡片，改为 cleanTitle + contentType 角标（book/comic/course…）
   - **作品页** `/share/work/:tmdbId`：**不受影响**（仅 tmdbId>0 影视作品进入作品页，`frontApps/apps/admin/src/views/share/work/index.tsx` 按 tmdbId 查 ShareFilm 行；伪影片边本就进不来）
4. **书籍/游戏领域 API 匹配**：样本各 ≥10 条正确展示封面/简介/年份
5. **M5 提链准入门槛**（防新增污染）：M2 评审后独立需求排期

---

## 7. 风险与备注

| 风险 | 缓解 |
|---|---|
| LLM 误判（漫画判成影视等） | 双层判定（规则+LLM）+ 置信度阈值 + 人工抽检门禁 |
| LLM 成本（约 1.1 万条边） | 规则粗分先行收敛、批量合并调用、结果缓存 |
| 领域 API 国内连通性 | 实施前逐个实测（方法论同 09-19：直连/代理分别验证） |
| film 表语义泛化 | 方案 A 评审时明确「内容作品」定义并更新相关文档 |
| 误匹配边（闪电战士 1985 ↔ 闪电战 2024） | LLM 清洗天然覆盖：判定时会发现文件树证据与旧匹配不符并输出正确类型 |

---

## 8. 里程碑建议

| 阶段 | 内容 | 产出 |
|---|---|---|
| M1 | 本文档评审拍板（含方案 A/B 选择、API 选型确认） | 需求定稿 |
| M2 | 规则粗分 + LLM 判定脚本（dry-run 只读） | 判定报告 + 人工抽检 |
| M3 | 领域 API 匹配验证（书籍/游戏各 10 样本 PoC） | PoC 结论 |
| M4 | 落地写库 + 展示分级回归 | 全链路上线 |
| M5 | 提链准入门槛（防新增污染）独立需求 | 后续评审 |

---

## 9. 关联文档与记忆

- 姊妹需求：[游戏手动匹配Steam源需求与剩余任务路线](./游戏手动匹配Steam源需求与剩余任务路线.md)——M3 领域 API 的游戏子项（Steam 免 key 可达）提前独立立项，书籍匹配仍留 M3


- 三级模型系列：[P4远程库部署清单](../09-17/P4远程库部署清单.md)、[P5匹配管线直写](../09-17/P5匹配管线直写film-map与worksJSON瘦身.md)
- 资源详情「包含作品」区块：commit `13a4702a`（worksFilms 接入 C 端）、`cd2048ab`（按季逐条展示）
- works JSON 字段下线 + 全量走 share_film_map：commit `42186036`（P5-8.8 legacy 灰度路径全删）、`e00c80ad`（P5 写路径全量对齐 film/map）
- MetaProvider 多来源改造：commit `930dcb12` 之前已合入（TMDB/AniList/Bangumi/RAWG 四 Provider + custom 落库）
- schema 查询规范：仓库记忆（禁 sequelize.query 原生 SQL）
- 评审出处：
  - 2026-09-19 派对模式多角色评审（数据摸底 + 方案碰撞），用户决策「不清洗、走 AI 清洗 + 领域 API 匹配」
  - **2026-09-20 派对模式评审 v2**：本版本派对产出，按 read-back 清单更新事实错误/缺漏/已过时表述（M2 实施补丁见 §3/§4/§5/§6 备注）

## 10. 派对评审变更日志（2026-09-20）

派对模式（installed room · session 模式）多角色（Mary 业务分析 / John PM / Sally UX / Winston 架构 / Amelia 工程）对照代码逐节评审，变更如下：

- §1.1 数据画像：补 share_film_map 口径、伪影片边根因、share_film 表当前枚举、MetaProvider 来源现状
- §1.2 问题段：删 `titleMatcher`（不存在）；改 works JSON 字段下线事实；漫画 zip 根因纠正为 archive 兜底（非 ebook 误识）
- §3 核心流程：架构图改为三层（kind 识别 → 领域 API → LLM 兜底）；明确 `code` 引擎默认；标注 `enrich.ts:106` 只走 TMDB、`FilmService/index.ts:322` 强制 movie 写为实施瓶颈
- §3.1 LLM 规范：触发条件收窄（仅 other/未命中/低置信）；通道复用 llmClient 三套适配器；evidence 改为 JSON 结构描述；contentType 枚举对齐 CodeReview
- §3.3 展示分级：明确当前为剔除而非降级；目标新增纯文本降级形态（cleanTitle + contentType 角标 + sizeHint）；UI 评审项分离
- §4 方案 A：纠正 share_film.mediaType 当前值（已是 movie/tv/game）；扩展目标枚举与 CodeReview/LLM prompt 同步对齐；增 `findOrCreateFilm` 与 `nextPseudoId` 实施补丁
- §5 领域 API：影视/游戏标"已现成"；标 gameProvider 已实现但 UI/Controller 未接通；书籍/漫画标"M2 待建"
- §6 验收：增 code 引擎命中率门槛；明示作品页不受影响
- §9 关联：补 P5-8.5/8.8 commit、MetaProvider 多来源改造时点；增本版本评审出处
