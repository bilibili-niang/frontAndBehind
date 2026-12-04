# 作品卡右键「AI 重新匹配」功能方案（2026-12-04）

## 0. 需求与范围

截图场景是 C 端首页 `/share/home` 的作品聚合卡（海报 + 片名 + 年份 + 评分 + 网盘平台/大小）。需求：

1. 在作品卡上支持**右键 → 重新匹配该作品**。
2. 匹配调用**AI 的 LLM 匹配逻辑**（即现有 `AiReviewService` 的 llm 引擎，含文件树证据）。
3. 匹配结果允许修改：
   - **作品信息**（本体 = `share_item` 行及其派生展示字段）；
   - **作品下网盘资源绑定的信息**（= `share.tmdbMeta` 主绑定 + `share_item_map` 证据边 + `share.title`）。
4. 网盘资源绑定侧**哪些信息需要替换，由用户勾选**，而不是系统隐式全量覆盖。

范围边界：

- 本期只做 `frontApps` 的 Web 端首页作品卡；小程序 `mini-app/apps/admin` 的 `share-item-card` 是独立实现，不复用该卡片，不在本期。
- 操作仅管理员可用：前端 `hasPermission('share:manage')`，后端 `jwtMust + roleMust('admin')`。C 端首页本身 `requiresAuth: false`，不能因为没有登录就暴露入口。
- 本期是**单作品重匹配**（一个作品卡对应一个 `workKey`），不做批量。

---

## 1. 现状梳理

### 1.1 卡片与右键入口

| 项 | 现状 | 位置 |
|---|---|---|
| 首页作品卡 | `WorkCardItem`，props 仅 `work: ShareItemCard`，点击跳 `/share/work/:groupKey` | `frontApps/apps/admin/src/views/share/home/components/WorkCardItem/index.tsx:14-34` |
| 列表渲染 | `works.value.map(...)`，无操作入口 | `frontApps/apps/admin/src/views/share/home/index.tsx:495-499` |
| 视觉壳 | `PosterCard` 把 `...attrs` 展开到根节点，业务侧可直接传 `onContextMenu`，无需改 UI 包 | `frontApps/packages/ui/src/components/poster-card/index.tsx:151-159` |
| 右键设施 | `useContextMenu(e, config)` + `ContextMenu` 组件已存在，但 scss 有硬编码 `#fff`，暗色主题需补变量覆盖 | `frontApps/packages/core/src/hooks/useContextMenu.ts:12-55`、`.../components/context-menu/style.scss:7` |
| 更稳妥的菜单 | `Popover trigger="click"` + `Menu` 已有管理端先例（主题/权限口径一致） | `frontApps/apps/admin/src/components/ShareResourceActions/index.tsx:365-409` |
| 权限口径 | `ShareResourceActions` 在 render 中按 `hasPermission('share:manage')` 隐藏，权限异步加载后自动刷新 | 同上 `:354` |
| 类型缺口 | `ShareItemCard` 没有 `displayTitle`，卡片显示 `work.title` | `frontApps/apps/admin/src/api/share/types/public.ts:104-127` |

### 1.2 AI LLM 匹配链路

现有“AI 识别”按钮链路：

```
POST /admin/share/ai-review/:id
  → aiReviewService.startForIds([shareId], { engine: 'llm', userId })
  → runBatch({ ids, engine: 'llm', limit: 0, apply 默认 true })
      → 小树重探测（可能软删空树资源）
      → buildUserPrompt({ title, platform, tmdbMeta 摘要, treeText, treeEvidenceText, treeKind })
      → llmClient.chat + parseReviewOutput（JSON 容错、重试一次）
      → mapStatus → enrichWorks（查 TMDB/RAWG/豆瓣等）
      → shareItemService.syncShareItems(shareId, tmdbMeta, works)
      → delete result.works → Share.update({ aiReviewStatus, aiReviewResult, aiReviewedAt, status? })
      → WS share:ai-review:<runId>:progress|finished + 消息盒子回执
```

关键代码：`ShareMetaAdminController.ts:32-52`、`AiReviewService/index.ts:275-304, 310-622, 453-507`、`prompts.ts:15-50, 52-150`、`treeEvidence.ts:33-122`。

| 能力 | 现状 |
|---|---|
| 粒度 | **按 `shareId`（单条网盘资源）**，没有按 `groupKey` / `workKey` 的触发入口 |
| 输入 | `title / platform / tmdbMeta 摘要 / treeText / treeEvidenceText / treeKind`；llm 分支自动注入 `treeEvidenceText`，code 分支不注入 |
| 输出 | `kind / match / matchConfidence / matchEvidence / suggestedTitle / legal* / works[{title, kind, seasonNumber, confidence, evidence.paths}]` |
| 落库 | 只写 `share.aiReviewStatus / aiReviewResult / aiReviewedAt`；`apply` 只在 `offline_illegal` 时写 `status=1`；**`works` 经 `syncShareItems` 写条目/边** |
| 副作用 | 小树判定全空会 `Share.destroy` 软删；`LlmFatalError` 熔断；`LlmContentRejectedError` 净化重审；`syncShareItems` 吞异常返回 `null` |
| 并发 | `running` 布尔锁是**进程内**，多实例部署不互斥；worker 池 + 300ms 间隔；单次 LLM 超时 240s |
| 幂等 | `ids` 定向语义是**强制重审**，每次覆写审查列，非幂等 |

### 1.3 数据模型与写入点

**不存在独立的 works 表**。作品本体是 `share_item`（`groupKey` 全站唯一），作品卡是读时派生：

- `worksAggregate.ts:99-173` 去季分组 → `pickWorkMeta`（`workCards.ts:217-228`，按海报 +4 / 外部ID +2 / matched +1 / overview +1 选代表）→ 代表条目的 `title/posterPath/year/voteAverage` 成为卡片字段。
- `coveredSeasons / versionCount / viewCount / totalSize / fileCount / 是否主绑定` 全部是读时派生，不是可写列。

三层“绑定信息”必须区分：

| 层 | 存储 | 关键字段 |
|---|---|---|
| 主绑定 | `share.tmdbMeta`（JSON）+ `share.manualMatch` + `share.metaMatchStatus` | 整块 JSON 覆盖写；镜像是 `share_item_map` 中 `evidence=null` 的边 |
| 证据边 | `share_item_map` | `itemId / shareId`（唯一键）、`evidence {paths, sizeHint, manual}`、`contentConfidence`、`status` |
| 资源展示 | `share.title` | `manualBind` 会把它改成 `meta.title`；`displayTitle` 本身不落库（`shared/displayTitle.ts:115-120`） |

现有写入方法（均在 `backend/apps/crossPlatformBackend/src/service/Share/ItemService/index.ts`）：

| 方法 | 写什么 | 风险 |
|---|---|---|
| `syncShareItems` `:399-410` | `upsertPrimaryItem` + `upsertItemsFromWorks` | **try/catch 吞异常**，调用方无法判断成败 |
| `upsertPrimaryItem` `:267-315` | 主绑定镜像边；重绑时摘掉指向旧条目的 `evidence=null` 边，旧条目无剩余边则**硬删** | 会改变作品归属，卡片可能消失 |
| `upsertItemsFromWorks` `:318-355` | 每条 work 一条证据边；`evidence.paths` 取首条路径；元数据**仅 null 补齐** | 与用户“替换元数据”诉求不一致 |
| `upsertEdge` `:244-260` | `paths` 并集合并、`manual` 一方 true 即 true、`contentConfidence` 仅补 null | 不能表达“替换/删除” |
| `updateAdminItem` `:813-852` | 管理端白名单 patch，动键字段时重算 `groupKey`，冲突 409 | 可复用其 `resolveAdminRekey` 口径 |
| `purgeForeignWorkEdges` `:496-522` | 删除不在 keep 集合的全部边 + 孤儿条目 | 最危险，必须独立勾选且默认关 |

LLM 输出字段最终落点：

- `match / suggestedTitle / matchEvidence / result.kind` → **只进 `aiReviewResult` JSON**，不写任何 title 列。
- `works[].title` → `share_item.title`（经 `normTitle`，参与 `groupKey`）；`works[].mediaType/seasonNumber/tmdbId` 同理参与键。
- `works[].year/posterPath/overview/voteAverage/genres/...` → `share_item`，但**仅 null 补齐**。
- `works[].evidence` → `share_item_map.evidence.paths`（并集）；`works[].contentConfidence` → 仅补 null。
- `aiTitle / work.confidence` → 不落 item/edge。

---

## 2. 关键结论：为什么不能直接复用“AI 识别”按钮

| 结论 | 依据 |
|---|---|
| 不能复用 `startForIds` 做“可勾选替换” | `runBatch` 审完即 `syncShareItems` + 写 `aiReviewResult`，没有 dry-run/proposal 阶段；`apply` 只控制下架，不控制 works 写入 |
| 不能把作品卡当单行 | 一个 `workKey` 可能有多季 `share_item`、多条边、多个 `share`；代表条目只是读时挑选的结果 |
| 不能直接覆盖元数据 | 现有 `resolveItem` 是“null 补齐 / 只升不降 / 取 max”，用户要的是“勾选后替换” |
| 不能忽略事务 | 现有链路无事务，`syncShareItems` 还会吞异常；摘镜像边 + 硬删孤儿条目会造成半截状态 |
| 不能忽略键冲突 | `title/kind/seasonNumber/externalSource/externalId` 任一改动都会重算 `groupKey`，撞唯一键需 409 |
| 不能忽略代理副作用 | 小树软删资源、违法自动下架在“用户只想改匹配”的语境下必须默认关闭 |

**因此本功能的核心不是再写一个 LLM 调用，而是在现有 AI 链路上插入一层「proposal（建议）→ fieldMask（用户勾选）→ 事务化 apply（应用）」。**

---

## 3. 交互设计

### 3.1 流程

1. 管理员在首页作品卡右键 → 菜单「重新匹配该作品」。
2. 打开 `WorkRematchModal`，先展示**作用范围**选择：
   - `representative`（默认）：仅当前代表条目对应的资源；
   - `work`：该 `workKey` 下全部季条目 / 全部网盘资源；
   - `selected`：在资源清单里勾选部分 `shareId`（弹窗内多选）。
3. 点击「生成 AI 建议」→ 后端 `POST /admin/share/work/rematch/preview`，异步跑 LLM（复用 WS 进度协议），返回 `proposalId` 与结构化建议。
4. 弹窗展示三块 diff 预览：
   - **作品信息**：字段 → 旧值 → AI 建议值 → 是否勾选；
   - **网盘资源绑定**：逐资源列出主绑定 / 证据边 / 资源展示字段的旧值与新值，逐字段勾选；
   - **副作用项**（默认关、需显式勾选）：摘除旧主绑定边、清除非选中作品的绑定边（`purgeForeignWorks`）、覆盖 `share.title`、自动下架/删除空树资源。
5. 提交 `POST /admin/share/work/rematch/apply`，带 `proposalId + fieldMask + expectedRevision`。
6. 成功后 `loadWorks()` 重拉列表，并清理首页快照 `share-home:list-snapshot:v2`（先例：`views/share/work/index.tsx:302-308`）。

### 3.2 字段勾选矩阵（前端呈现给用户的口径）

**A. 作品信息（`share_item`，作品本体）**

| 字段 | 默认勾选 | 替换语义 / 风险 |
|---|---|---|
| `title` | 否 | 走 `normTitle`；改动触发 `groupKey` 重算，冲突 409 |
| `kind` | 否 | 同上；LLM 的 `kind` 可能把 movie 改 tv |
| `seasonNumber` | 否 | 同上；作品卡层恒为 0，但成员条目可多季 |
| `externalSource` / `externalId` | 否 | 同上；由 `enrichWorks` 的 TMDB/RAWG 命中结果提供 |
| `originalTitle / year / releaseDate / posterPath / overview / voteAverage / genres / extraMeta` | 是 | 覆盖写（区别于现有“仅补 null”）；`originCountries` 模型缺 `@Column`，本期不开放 |
| `matchStatus / matchConfidence / verifiedAt` | 否 | 高级项：现有语义只升不降，显式替换需单独确认 |
| `status` | 否 | 0 正常 / 1 隐藏，沿用 `setItemStatus` |

**B. 网盘资源绑定（`share_item_map`）**

| 字段 | 默认勾选 | 替换语义 |
|---|---|---|
| `evidence.paths` | 是 | **整组替换**而非并集；需显示将摘除/新增的路径 |
| `evidence.sizeHint` | 是 | 整块 evidence 替换时可带 |
| `evidence.manual` | 否 | 现有合并逻辑让 `manual=true` 粘住；要改成 false 必须整块替换 evidence |
| `contentConfidence` | 是 | 显式覆盖，不再“仅补 null” |
| `status` | 否 | 0/1，本期先只读展示，避免误隐藏资源 |
| `itemId / shareId` | 不开放直接改 | 只能“删旧边 + 建新边”，按唯一键去重 |

**C. 主绑定 / 资源展示（`share`）**

| 字段 | 默认勾选 | 替换语义 |
|---|---|---|
| `tmdbMeta` 展示字段（`title/originalTitle/year/releaseDate/posterPath/backdropPath/overview/voteAverage/genres/...`） | 是 | 应用层读出旧 JSON 合并后写回，禁止整块盲覆盖丢字段 |
| `manualMatch` | 否 | 必须与 `tmdbMeta` 同步；改 true 会影响后续 `mapStatus` |
| `metaMatchStatus` | — | 由 `tmdbMeta` 派生（`metaMatchStatusOf`），随写同步，不作为勾选项 |
| `share.title` | 否 | 覆盖会改变原始资源标题，默认关闭 |

**D. 明确不可替换 / 派生字段**：`id`、`groupKey`（只能随键字段重算）、`workKey`、`displayTitle`、`tmdbTitle`、`isPrimary`、`versionCount`、`coveredSeasons`、`rating`、`viewCount/totalSize/fileCount`、`aiReviewStatus/aiReviewResult/aiReviewedAt`（审查审计，不静默覆盖）、`suggestedTitle/matchEvidence`（只在 `aiReviewResult` 里，不自动映射成 title）。

---

## 4. 后端设计

### 4.1 新增端点（均 `jwtMust + roleMust('admin')`）

| 端点 | 入参 | 返回 |
|---|---|---|
| `POST /admin/share/work/rematch/preview` | `{ groupKey, scope, shareIds? }` | `{ proposalId, shareIds, work: {...}, resources: [...], conflicts, warnings }` |
| `POST /admin/share/work/rematch/apply` | `{ proposalId, fieldMask, expectedRevision, options? }` | `{ appliedItems, appliedEdges, appliedShares, conflicts, warnings }` |
| `GET /admin/share/work/rematch/:proposalId` | — | 刷新建议（可选，用于页面重开后恢复） |

建议放在 `controller/Share/ShareMetaAdminController.ts`（与现有 AI/meta 端点同族），zod 校验 scope 枚举与 `shareIds` 上限（建议 ≤ 200）。

### 4.2 proposal 存储

新增轻量表 `share_rematch_proposal`（模型必须同时声明 `@Column`，否则 `seq.sync({alter:true})` 会删列）：

| 列 | 用途 |
|---|---|
| `id` CHAR(32) PK | proposalId |
| `groupKey` / `operatorId` | 溯源 |
| `payload` JSON | AI 建议快照（作品信息 + 逐资源绑定建议 + diff 基线） |
| `revision` INT | 乐观锁 |
| `status` | `prepared / applying / applied / failed / expired` |
| `expiresAt` / `createdAt / updatedAt` | 建议有效期（建议 30 分钟） |

写审计另建 `share_rematch_audit` 或复用消息盒子：记录 `operator / proposalId / before / after / fieldMask`，便于回滚。

### 4.3 Service 分层与改动点

| 文件 | 改动 |
|---|---|
| `service/Share/shared/itemGroupKey.ts` | 复用 `workKeyOfGroupKey`；把 `ShareService.resolveWorkKeyByKey`（`ShareService/index.ts:695-758`，private）抽成可复用的 public 解析函数，支持 32hex id / 完整 groupKey / workKey / `id-` 兜底 |
| `service/Share/ShareService/index.ts` | 新增 `resolveShareIdsByWorkKey(workKey)`：复用 `itemVersionsByScope` + `listEdgesByItemIds` 得到去重 `shareIds` |
| `service/Share/AiReviewService/index.ts` | `RunBatchOptions` 增加 `dryRun?: boolean`；dryRun 下跳过小树软删、`status=1`、`syncShareItems`、`aiReviewStatus/Result` 写入，仅返回/推送结构化建议；`startForIds` 透传该开关 |
| `service/Share/AiReviewService/enrich.ts` | 允许在 dryRun 下只产出 `works` 建议（含候选来源与置信度），不要求已落库 |
| `service/Share/RematchService/index.ts`（新增） | `preview(scope)` 编排 LLM + 组装 diff + 冲突检测；`apply(proposalId, fieldMask)` 事务化应用 |
| `service/Share/ItemService/index.ts` | 新增 `replaceItemFields(id, patch, where)`（覆盖语义 + 重键冲突，复用 `resolveAdminRekey`）、`replaceEdgeFields(edgeId, patch)`（整块 evidence 替换）、`replaceShareBinding(shareId, patch)`（tmdbMeta 合并写 + `metaMatchStatus` 同步） |
| `service/Share/shared/worksCache.ts` | 提交后调 `invalidateWorksCache()`，不要在事务内调用 |
| `frontApps/apps/admin/src/api/share/` | 新增 rematch API 封装（沿用 `request.ts` 的 `Blade-Auth` 注入） |

### 4.4 apply 事务边界

LLM 调用、`enrichWorks` 外部查询**必须在事务外**完成；事务内只做本地 DB 写：

1. 按 proposalId 读 proposal 并检查 `status=prepared && expiresAt > now && revision 匹配`；置 `applying`（CAS）。
2. 按排序后的 `share_item.id` 列表 `SELECT ... FOR UPDATE`（排序避免死锁），必要时锁 `share_item_map` 行。
3. 写 `share_item`：按 fieldMask 覆盖；若涉及 `REKEY_FIELDS`，先跑 `resolveAdminRekey`，冲突返回 409 并回滚。
4. 写 `share_item_map`：按 fieldMask 整块替换 evidence / contentConfidence / status；“删旧边 + 建新边”用唯一键 `uk_share_item_map` 兜底，`ER_DUP_ENTRY` 转 409。
5. 写 `share`：`tmdbMeta` 读旧 JSON 合并后写，同步 `metaMatchStatus`、`manualMatch`；`share.title` 仅显式勾选才写。
6. 可选 `purgeForeignWorkEdges` 单独执行，默认关，且必须在确认弹窗中二次勾选。
7. 提交，更新 proposal 为 `applied`；提交后清缓存、发 WS 完成事件、写审计。
8. 任一步失败：整体回滚、proposal 置 `failed`、返回具体冲突/错误，不留下半截摘边。

并发冲突口径：proposal 的 `revision` 做 CAS；DB 行 `updatedAt` 仅在不支持新增列时作为降级 CAS（必须以服务端读出的原值回传，不能客户端生成时间）。

---

## 5. 前端改动点

| 文件 | 改动 |
|---|---|
| `views/share/home/components/WorkCardItem/index.tsx` | props 增加 `onRematch?: (work: ShareItemCard) => void`；根节点挂 `onContextMenu`（`e.preventDefault()`，必要时 `stopPropagation()`，避免误触打开详情） |
| `views/share/home/index.tsx` | render 中按 `hasPermission('share:manage')` 决定是否传回调；成功后 `loadWorks()` + 清快照 |
| 新增 `components/WorkRematchModal/index.tsx` + `index.scss` | 范围选择、AI 建议 diff 预览、字段勾选矩阵、副作用二次确认、WS 进度、结果汇总 |
| `components/ShareResourceActions/index.tsx` | 可选：在资源级「更多」菜单里加同一弹窗入口（传 shareId，scope 固定 representative） |
| `api/share/rematch.ts`（新增） | preview / apply / get proposal 三个请求 |
| `locales/{zh-CN,en-US,ja-JP}/shareAdmin.json` | 菜单、弹窗、字段说明、冲突提示文案 |
| `api/share/types/public.ts` | 视情况补 `displayTitle`（若首页卡改用统一展示标题） |

UI 约束：从 `@pkg/ui` / `@pkg/core` 包根导入；颜色走 `var(--ice-color-*)` / `var(--text-*)`，透明度用 `color-mix`，禁硬编码与行内样式；命令式弹窗沿用 `useModalHost`；触屏无右键，需在卡片上保留一个可点击的「更多」入口兜底。

---

## 6. 风险与护栏

| 风险 | 护栏 |
|---|---|
| AI 建议把作品改错（短剧无 TMDB 收录、插入字母污染） | 已有 `treeEvidenceText` + `pickTitleCandidateWithRef` 作为依据；建议里展示证据路径与置信度，默认只勾元数据、不勾键字段 |
| `syncShareItems` 摘旧主绑定边导致作品卡消失 | dryRun 阶段展示“将摘除的边 / 将孤儿化条目”；`purgeForeignWorks` 与摘边默认关 |
| 重键唯一冲突 | 复用 `resolveAdminRekey`，409 并提示“改用合并操作” |
| 多实例运行 AI 任务不互斥 | 现有 `running` 是进程内锁；preview 阶段用 proposal 状态 + DB 行锁兜底，长期建议改 DB 任务锁 |
| 用户勾完字段后数据已被别人改过 | proposal `revision` CAS + 事务行锁；冲突提示重新生成建议 |
| LLM 额度/敏感拦截 | 沿用 `LlmFatalError` 熔断与 `LlmContentRejectedError` 净化重审；错误不进入 apply 阶段 |
| 缓存与首页快照陈旧 | 事务提交后 `invalidateWorksCache()`；清 `SHARE_HOME_LIST_SNAPSHOT_KEY` |
| 审计缺失 | proposal payload + 审计记录保存 before/after/fieldMask/operator，支持人工回滚 |

---

## 7. 测试计划

1. **单测**
   - `workKey → shareIds` 解析：32hex id / 完整 groupKey / workKey / `id-` 兜底 / 空组。
   - fieldMask 应用：`none` / 全勾 / 仅元数据 / 含键字段；断言不改未勾字段。
   - 重键冲突：目标键已存在 → 409 且事务回滚。
   - 边替换：`paths` 整组替换、`manual true→false`、唯一键冲突。
   - proposal 状态机：过期、重复 apply、revision 不匹配。
2. **集成测试（测试库）**
   - preview → apply 全链路：断言 `share_item` / `share_item_map` / `share` 三方字段与 diff 一致。
   - 失败注入：apply 中途抛错 → 所有写均回滚，边未被摘除。
   - 缓存失效：apply 后首页列表/作品详情拿到新数据。
3. **端到端**
   - 用真实作品卡验证：右键入口仅管理员可见；非管理员直接调 API 返回 403；触屏兜底入口可用。
   - 生产前用只读探针统计目标作品的多季/多边规模，确认 `shareIds` 上限与耗时。

---

## 8. 分期与验收

| 期 | 内容 | 验收 |
|---|---|---|
| P0 | 后端 dryRun proposal + preview/apply 端点 + 事务化字段替换 | 单测/集成通过；非管理员 403；失败回滚可验证 |
| P1 | 前端右键入口 + 弹窗 diff/勾选 + 刷新 | 管理员可见、普通用户不可见；勾选字段与落库一致 |
| P2 | 审计/回滚、消息盒子回执、资源级入口复用 | 可从审计定位 before/after；任务结果可追溯 |
| P3 | 小程序端评估、批量重匹配 | 另行方案 |

**总验收口径**：选中一个作品 → 生成 AI 建议 → 只勾选部分字段 → 应用 → 作品信息与被勾选的网盘资源绑定字段按 diff 更新，未勾选字段保持原值，无半截摘边，首页卡片刷新后展示新值。
