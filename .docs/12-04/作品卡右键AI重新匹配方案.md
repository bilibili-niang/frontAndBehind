# 作品卡右键「重新匹配 TMDB」方案（2026-12-04 修订版）

> 修订说明：首版把需求理解成“AI 审查建议”，偏离了本意。本版明确——**用户要的是重新匹配 TMDB 信息**，LLM 只负责从标题/文件树里识别出“这到底是什么电影/剧集”，最终动作是**重新查 TMDB 并把匹配结果写回作品与网盘资源绑定**。

## 0. 需求与范围

截图场景：C 端首页 `/share/home` 的作品聚合卡（海报 + 片名 + 年份 + 评分 + 网盘平台/大小）。

需求拆解：

1. 作品卡支持**右键 → 重新匹配 TMDB**。
2. 识别阶段调用 **LLM**：从 `share.title` + 文件树证据中还原标准片名与媒体类型（movie/tv），解决“明显是电影但没识别出来”。
3. 用识别出的片名**重新查 TMDB**，给出候选结果供用户确认。
4. 写回时支持勾选：
   - **作品信息**（`share_item` 本体及其展示字段）；
   - **网盘资源绑定信息**（`share.tmdbMeta` 主绑定、`share_item_map` 证据边、`share.title`）。
5. 不对全部字段隐式覆盖：用户勾选哪些替换，就只替换哪些。

范围边界：

- 本期只做 `frontApps` Web 端首页作品卡；小程序 `mini-app/apps/admin` 的卡片独立实现，不复用。
- 入口仅管理员可见：前端 `hasPermission('share:manage')`，后端 `jwtMust + roleMust('admin')`；首页本身 `requiresAuth: false`。
- 本期单作品重匹配。作品卡对应 `workKey`（可能多季、多资源），需要先解析出目标 `shareId` 并支持作用范围选择。

---

## 1. 为什么“明显是电影却没识别出来”：代码级归因

这是本次功能要解决的核心问题。自动链路的搜索词**始终来自 `share.title`，回退 `fileTree.tree.name`**，从不读 `tmdbMeta.title`：

| 归因 | 代码依据 | 后果 |
|---|---|---|
| 搜索词被污染 | `TmdbMetaService/index.ts:404,454,618`：`const title = share.title || fileTree?.tree?.name`；`cleanTitle`（`:65-74`）只剥「｜尾巴」和分辨率词，**不剥集数/演员/防爬插入字母** | `32 L龙D都M猛H虎...` 原样送 TMDB，搜不到 |
| 清洗能力不对称 | `AiReviewService/enrich.ts:52-77` 有 `normalizeWorkQueryTitle`（去零宽、`cleanName`、分享标题兜底）；`titleMatcher.ts:56-76` 有 `cleanName`（剥 `S01E02`/`第N集`/汉字间夹字母/装饰符）——**这些分享给 works 富化，share.tmdbMeta 富化完全没用** | 同一条资源，作品条目富化能命中，资源主绑定仍 notFound |
| 年份括号 | `enrich.ts:201-214` 注释实测“AI title 带 (2017) 后缀 4/5 未命中”，但 `cleanTitle` 正则不剥年份 | 带年份的标题命中率显著下降 |
| 候选面太窄 | `enrichByTitle`（`:342-360`）movie/tv **各只取 `results[0]`**，再经 `guardFirstHitByTitle`（`:150-167`）要求包含关系或 `dice>=0.3`，一拒就 notFound，**不会试第 2–20 条** | TMDB 明明有条目，却判 notFound |
| 媒体类型二选一 | `:350-359` 用 popularity 在 movie/tv 间选；notFound 结构硬编码 `mediaType:'movie'`（`:312`） | 剧集/电影误判 |
| notFound 缓存 | `NOT_FOUND_RETRY_MS = 7 天`（`shareEnums.ts:53`，`TmdbMetaService:386`）；瞬时失败 `failCache` 5 分钟（`:407-408`）；`titleMatcher` 把空候选数组写 30 天缓存（`titleMatcher.ts:178-179` + `MetaCacheService.ts:21`） | 即使修好了标题，旧缓存仍挡着重查 |
| 手动绑定优先 | `manualMatch=true` 时：`enrichShareNow` 抛 400（`:449-451`）、批量任务跳过（`:576`）、`findNeedEnrichMeta` 排除（`ShareRepository.ts:151`） | 已误绑的资源不会自动纠正 |
| 并发标题快照 | `enrichShareLazy` 用 `updateWhere({id, title:share.title})`（`:413-416`），在途标题被改就放弃写库 | 表现为“点了没生效” |

**结论**：问题不是“没有 TMDB 数据”，而是**搜索词脏 + 候选面窄 + 缓存/状态阻断**。LLM 辅助识别正好解决第一项，并给第二项提供更好的候选词。

---

## 2. 现有可复用能力（改动比首版方案小得多）

| 能力 | 位置 | 结论 |
|---|---|---|
| LLM 作品识别 | `AiReviewService` llm 引擎：`prompts.ts` + `treeEvidence.ts` + `AiReviewService/index.ts:453-507` | 已在用文件树证据；输出 `works[{title, kind, evidence.paths}]`，但**只写 `share_item`，从不写 `share.tmdbMeta`** |
| 作品名清洗 | `enrich.ts:52` `normalizeWorkQueryTitle`（已 export）、`titleMatcher.ts:56` `cleanName` / `:79` `dice` | 可直接把 LLM 标题清洗成 TMDB 查询词 |
| TMDB 任意关键词搜索 | `MetaMatchService.search(query, type, page, source)`（`:72-80`）→ `tmdbProvider.search` 把 query 原样送 `/3/search/{type}`（`:16-19`） | **接口已支持自定义关键词，provider 零改动** |
| 全平台搜索 | `adminTmdbSearchAll({query,page})`（controller `:177-190`），前端 `TmdbManualMatchModal/index.tsx:123` 已调用 | 前端搜索候选逻辑已现成 |
| 手动绑定 | `adminTmdbManualBind` → `metaMatchService.manualBind`（`:144-194`）：传 `items[{source,externalId,mediaType}]` 直接 `fetchDetail` → 写 `tmdbMeta/manualMatch/title/metaMatchStatus` → `syncShareItems` → 附加边 → 可选 purge | 可直接绑定指定 TMDB ID，**但写入是整块覆盖，不支持部分字段替换** |
| 作品组解析 | `workKeyOfGroupKey`（`itemGroupKey.ts:49-54`）、`ShareService.resolveWorkKeyByKey`（`:695-758`，private）、`itemVersionsByScope`（`:760-837`） | 可复用读路径拼出 `workKey → shareIds`，需把 private 解析抽 public |

---

## 3. 功能设计：LLM 识别 → TMDB 候选 → 勾选写回

### 3.1 完整流程

1. 管理员右键作品卡 → 「重新匹配 TMDB」。
2. 弹窗先解析作品卡 `groupKey/workKey` → 目标资源列表（代表条目 / 全作品组 / 指定资源）。
3. 点「AI 识别片名」→ 后端 `POST /admin/share/work/tmdb-identify`：
   - 输入 `shareId`（或 `groupKey` + 代表 shareId）；
   - 复用 `buildTreeEvidenceText(share.fileTree.tree, share.title)` + 标题原文 → LLM；
   - 输出 `{ query, mediaType, confidence, evidence, reason }`，**不写任何库**；
   - 前端展示识别结果，允许手工修正 query（LLM 只是初值，不强制采纳）。
4. 用 query 调现有 `adminTmdbSearchAll` 搜索候选；多来源（TMDB/AniList/Bangumi/豆瓣等）并列展示，用户勾选（首位为主匹配，其余为附加作品边）。
5. 用户勾选**写回字段**（见 §4），确认后提交新的 `POST /admin/share/meta-rebind`（或扩展 `meta-manual-bind` 增加 `fieldMask`）。
6. 事务化写入；成功后刷新作品卡与详情，清理首页快照。

### 3.2 LLM 识别阶段的边界

- **只识别，不审查**：不跑 `AiReviewService.runBatch`，因此不会触发小树软删、违法下架、`aiReviewResult` 覆写。
- **只产 query，不产最终绑定**：LLM 输出是 TMDB 搜索词的初值；最终 TMDB ID 必须由用户从真实搜索结果里勾选，避免 LLM 幻觉直接落库。
- **输入证据**：`share.title` + 文件树 Top10 频次/集数连续段/形态统计（`buildTreeEvidenceText`）+ `normalizeWorkQueryTitle` 清洗；prompt 里明确“残缺串/防爬插入字母反推完整片名”“电影不要因为文件树像剧集就判成 tv”。
- **降级**：LLM 不可用或识别置信度低时，用 `normalizeWorkQueryTitle(share.title)` 作为 query 继续搜索，不阻断功能。

---

## 4. 写回字段勾选矩阵

### A. 作品信息（`share_item`）

| 字段 | 默认 | 语义 / 风险 |
|---|---|---|
| `title` / `kind` / `seasonNumber` / `externalSource` / `externalId` | 否 | 参与 `groupKey`，改动需重算键；撞唯一键 → 409（复用 `resolveAdminRekey`） |
| `originalTitle / year / releaseDate / posterPath / overview / voteAverage / genres / extraMeta` | 是 | 覆盖写（现有 `resolveItem` 是“仅补 null”，本功能要显式替换） |
| `matchStatus / matchConfidence / verifiedAt` | 否 | 现有语义只升不降；高级项，显式勾选才覆盖 |
| `status` | 否 | 0 正常 / 1 隐藏，沿用 `setItemStatus` |

### B. 网盘资源绑定（`share_item_map`）

| 字段 | 默认 | 语义 |
|---|---|---|
| `evidence.paths` | 是 | **整组替换**而非并集；预览里展示将摘除/新增的路径 |
| `evidence.sizeHint` | 是 | 随 evidence 整块替换 |
| `evidence.manual` | 否 | 现有合并逻辑让 `manual=true` 粘住；要改回 false 必须整块替换 |
| `contentConfidence` | 是 | 显式覆盖，不再“仅补 null” |
| `status` | 否 | 本期只读展示，避免误隐藏 |
| `itemId / shareId` | 不直接开放 | 只能“删旧边 + 建新边”，唯一键 `uk_share_item_map` 兜底 |

### C. 主绑定 / 资源展示（`share`）

| 字段 | 默认 | 语义 |
|---|---|---|
| `tmdbMeta` 展示字段（`title/originalTitle/year/releaseDate/posterPath/backdropPath/overview/voteAverage/genres/collectionId/...`） | 是 | 应用层读旧 JSON 合并后写回，禁止整块盲覆盖丢字段 |
| `manualMatch` | 否 | **设为 true 会阻断后续所有自动富化**（见 §1）；必须显式勾选并二次确认 |
| `metaMatchStatus` | — | 由 `tmdbMeta` 派生（`metaMatchStatusOf`），随写同步，不作勾选项 |
| `share.title` | 否 | 现有 `manualBind` 会强制改成 `meta.title`；本功能默认保留原始资源标题 |

### D. 不可替换 / 派生字段

`id`、`groupKey`（只能随键字段重算）、`workKey`、`displayTitle`、`tmdbTitle`、`isPrimary`、`versionCount`、`coveredSeasons`、`rating`、`viewCount/totalSize/fileCount`、`aiReviewStatus/aiReviewResult/aiReviewedAt`（审查审计，不静默覆盖）、`suggestedTitle/matchEvidence`（只在审查 JSON 里，不自动映射成 title）。

### E. 危险副作用（独立勾选，默认全关）

| 项 | 说明 |
|---|---|
| 摘除旧主绑定边 | `upsertPrimaryItem` 重绑时会摘 `evidence=null` 的旧镜像边，旧条目无剩余边则硬删；预览必须展示将摘除的边 |
| `purgeForeignWorks` | 删除选中集合之外的**全部边** + 孤儿条目；现有 `TmdbManualMatchModal:111` 默认 `true`，本功能必须改为默认 `false` 且二次确认 |
| 覆盖 `share.title` | 默认关，理由见 §4C |
| `manualMatch=true` | 默认关，理由见 §1 |

---

## 5. 后端改动点

| 文件 | 改动 |
|---|---|
| `service/Share/AiReviewService/TitleIdentifyService.ts`（新增） | `identify({ title, treeEvidenceText, treeKind })` → `{query, mediaType, confidence, evidence}`：调 `llmClient.chat`，用精简 prompt（复用安全规则与 treeEvidence），解析 JSON，失败降级；**全程不写库** |
| `service/Share/TmdbMetaService/index.ts` | `enrichByTitle` 可选加 `mediaType` 参数（定向单一池）与候选 topN（替代只取 `results[0]`），供识别流程复用；自动链路行为保持不变；识别前对新 query 做 `metaCacheService.invalidate`（绕过 7 天 notFound 缓存） |
| `service/Share/MetaMatchService/index.ts` | `manualBind` 增加可选 `fieldMask` 与 `options.manualMatch` / `options.overwriteShareTitle`；或新增 `rebindWithMask(shareId, items, fieldMask, options)`；把“取详情 → 写 share → syncShareItems → 挂边 → purge”包进**一个事务**，按 fieldMask 决定写哪些字段 |
| `service/Share/ItemService/index.ts` | 新增 `replaceItemFields(id, patch, where)`（覆盖语义 + 重键 409）、`replaceEdgeFields(edgeId, patch)`（整块 evidence）、`replaceShareBinding(shareId, patch)`（tmdbMeta 合并写 + `metaMatchStatus` 同步）；现有 `resolveItem`/`upsertEdge` 保持原语义不变 |
| `service/Share/shared/worksCache.ts` | 事务提交后 `invalidateWorksCache()`；不要在事务内调用 |
| `controller/Share/ShareMetaAdminController.ts` | 新增 `POST /admin/share/work/tmdb-identify`、`POST /admin/share/meta-rebind`（或扩展 `adminTmdbManualBind` 的 zod schema），均 `jwtMust + roleMust('admin')` |
| `service/Share/ShareService/index.ts` | 把 `resolveWorkKeyByKey` 抽 public；新增 `resolveShareIdsByWorkKey(workKey)` 供作品卡右键解析资源列表 |

### 5.1 事务边界

LLM 识别、`fetchDetail`、`enrichWorks` 等外部调用**必须在事务外**；事务内只做本地写：

1. 按排序后的 `share_item.id` / `share_item_map.id` 行 `SELECT ... FOR UPDATE`（排序避免死锁）。
2. 写 `share_item`：按 fieldMask 覆盖；动键字段先跑 `resolveAdminRekey`，冲突 409。
3. 写 `share_item_map`：按 fieldMask 整块替换 evidence / contentConfidence / status；删建边用唯一键兜底，`ER_DUP_ENTRY` → 409。
4. 写 `share`：`tmdbMeta` 读旧 JSON 合并后写，同步 `metaMatchStatus`；`share.title` 仅显式勾选才写；`manualMatch` 仅显式勾选才置 true。
5. 可选 purge 单独执行，默认关。
6. 提交后清缓存、发 WS、写审计（operator / before / after / fieldMask）。任一失败整体回滚。

---

## 6. 前端改动点

| 文件 | 改动 |
|---|---|
| `views/share/home/components/WorkCardItem/index.tsx` | props 加 `onRematch?: (work: ShareItemCard) => void`；根节点挂 `onContextMenu`（`preventDefault`，必要时 `stopPropagation`） |
| `views/share/home/index.tsx` | 按 `hasPermission('share:manage')` 决定是否传回调；成功后 `loadWorks()` 并清 `share-home:list-snapshot:v2` |
| `components/TmdbManualMatchModal/index.tsx` | 复用其搜索/多选 UI；新增“AI 识别片名”按钮回填 `searchQuery`；新增字段勾选区；`purgeForeignWorks` 默认改 `false`；提交改调 `meta-rebind` |
| 新增 `components/WorkTmdbRematchModal/index.tsx` | 若不想改动原弹窗，可包一层：负责作品组作用范围、LLM 识别、字段勾选，内部复用原弹窗的候选列表 UI |
| `api/share/` | 新增 `tmdbIdentify` / `metaRebind` 请求；沿用 `request.ts` 的 `Blade-Auth` 注入 |
| `locales/{zh-CN,en-US,ja-JP}/shareAdmin.json` | 菜单、识别按钮、字段说明、危险项二次确认文案 |

UI 约束：从 `@pkg/ui` / `@pkg/core` 包根导入；颜色走 `var(--ice-color-*)` / `var(--text-*)`，透明度用 `color-mix`，禁硬编码与行内样式；命令式弹窗走 `useModalHost`；触屏无右键，保留卡片「更多」入口兜底；页面标题单一数据源（`routeMeta.title`）不受影响。

---

## 7. 风险与护栏

| 风险 | 护栏 |
|---|---|
| LLM 识别错片名 | query 只是初值，用户可改；最终 TMDB ID 必须用户从真实搜索结果勾选 |
| 缓存挡住重查 | 识别后按新 query 主动 `metaCacheService.invalidate`；7 天 notFound 缓存对新 query 不生效 |
| 摘旧主绑定边导致作品卡消失 | 预览列出将摘除的边；摘边与 purge 默认关 |
| 重键唯一冲突 | 复用 `resolveAdminRekey`，409 并提示“改用合并操作” |
| 部分字段替换与现有“补齐/合并”语义冲突 | 新增专用 `replace*` 方法，不改 `resolveItem`/`upsertEdge` 既有语义，避免影响爬取管线 |
| 误置 `manualMatch=true` 后永远不再自动富化 | 默认关 + 二次确认；帮助文案说明需 `meta-unbind` 才能恢复 |
| 无事务留下半截边 | 本地写全部包事务；失败回滚；提交后才清缓存 |
| 审计缺失 | 记录 operator / before / after / fieldMask / query / 选定的 TMDB ID |

---

## 8. 测试计划

1. **单测**
   - LLM 识别解析：残缺/插入字母标题 → 正确 query + mediaType；LLM 失败降级到 `normalizeWorkQueryTitle`。
   - 新 query 绕过 notFound 缓存；`enrichByTitle` topN 候选选择。
   - fieldMask 应用：未勾字段保持原值；键字段重键冲突 409；边 evidence 整块替换；`manual true→false`。
2. **集成测试（测试库）**
   - 选一个当前 `notFound` 但明显是电影的资源 → LLM 识别 → 新 query 搜到 TMDB → rebind → `share_item`/`share_item_map`/`share` 三方字段与勾选一致。
   - 事务失败注入：中途抛错 → 所有写回滚，旧边仍在。
   - `manualMatch` 两种取值下的后续自动富化行为验证。
3. **端到端**
   - 首页作品卡右键入口：管理员可见、普通用户不可见、直接调 API 403、触屏兜底可用。
   - 重匹配后首页卡/作品详情/搜索页展示一致。

---

## 9. 分期与验收

| 期 | 内容 | 验收 |
|---|---|---|
| P0 | 后端 `tmdb-identify` + `meta-rebind` + 事务化字段替换 | 单测/集成通过；notFound 资源能被重新识别并绑定；失败回滚 |
| P1 | 前端右键入口 + 弹窗识别/候选/字段勾选 | 管理员可见；query 可改；勾选字段与落库一致；purge 默认关 |
| P2 | 审计、消息盒子回执、作品详情页同入口 | 可追溯 before/after；任务结果可查 |
| P3 | 小程序端评估、批量重匹配 | 另行方案 |

**总验收口径**：对一个“明显是电影但没识别出来”的作品，右键 → AI 识别片名 → 搜到正确 TMDB 条目 → 只勾选部分字段 → 应用后，作品与网盘资源绑定按勾选更新、未勾选字段保持原值、无半截摘边，首页卡片展示新值。
