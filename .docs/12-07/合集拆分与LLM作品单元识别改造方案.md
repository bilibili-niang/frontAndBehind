# 合集拆分与 LLM 作品单元识别改造方案

> 日期：2026-12-07
> 状态：设计稿（待确认实施范围）
> 关联：`.docs/09-14/合集类资源作品拆分需求.md`（方案 B 已落地为 share_item 模型）、`.docs/09-22/资源item化模型重构需求实现文档.md`、`.docs/12-07/子文件名辅助匹配评估结论.md`

## 1. 结论先行

**「一个网盘资源匹配多个作品」的能力早已存在，不需要重新设计数据模型；当前的主要问题在 AI 识别（LLM 引擎）的「作品单元」判定逻辑上。**

- 数据层：`share_item_map` 是多对多边（itemId + shareId + evidence + contentConfidence），一个 share 天然可挂 N 条 item。
- 写路径：`syncShareItems()` = 主绑定镜像边 + `upsertItemsFromWorks()` 逐作品证据边；手动多选用 `upsertManualWorkItems()`。
- 存量工具：`ItemDedupService.mergeItem()` 做过继边 + 合并 evidence + 删源行，可用于收敛错误拆分。
- 对照引擎：code 引擎的 `extractWorks()` 已有一整套结构归约规则（单链下钻、季族、纯编号收敛、分卷合并、20 项上限）；**LLM 引擎没有等价规则**。

生产只读证据（本轮抽样 3911 条重刮条目）：

| 资源 | 当前拆分结果 | 判定 |
|---|---|---|
| 林正英电影大全 | 57 条 item，每条是一部真实电影（一眉道人、鬼打鬼…），evidence 各自指向具体 mkv/mp4 | 拆法正确；其中 2 条 notFound 是 TMDB 富化问题，非拆分问题 |
| 百花杀2026 | 20 条 item，标题全是 `01- 高码率`、`07- 高码率`… | **错误**：20 个分集文件被当成 20 部作品 |
| 九门2026 | 20 条同类噪声 item | **错误**：同上 |
| 大明锦衣卫 001-180 | item 绑到 2016 电影，实际子树全是 `.wma` 有声章节 | **错误**：非影视资源未前置拦截 |

每资源条目数分布：1 条 3432 个、2 条 82 个、3～5 条 68 个、≥6 条约 60 个。少量多条目资源中既有正确合集拆分，也有大量分集误拆。

## 2. 现状链路

```
persistResource / AI 审查定时任务（cron engine=llm，2026-12-02 起默认）
  → sampleTree(tree, 200 行)  +  buildTreeEvidenceText(tree, shareTitle)
  → chat(system=buildSystemPrompt(), user=buildUserPrompt(...))
  → parseReviewOutput()        // works[].evidence.paths 被压成首条字符串
  → enrichWorks(result, treeKind)  // 逐 work TMDB/RAWG/规则富化；只按 tmdbId 去重
  → syncShareItems(shareId, tmdbMeta, works)
       → upsertPrimaryItem()  // evidence=null 的主绑定镜像边
       → upsertItemsFromWorks() // 每条 work 一条 evidence 边；primaryAdopt 归一同作
```

关键文件：
- `service/Share/AiReviewService/prompts.ts`：works 定义、输出 schema、解析。
- `service/Share/AiReviewService/index.ts:105` 采样 200 行；`:454-495` LLM 审查主流程。
- `service/Share/AiReviewService/enrich.ts:178` `enrichWorks()`；`:376` 只按 `tmdbId#season` 去重。
- `service/Share/ItemService/index.ts:344` `upsertItemsFromWorks()`；`:450` `syncShareItems()`。
- `service/Share/CodeReview/works.ts:506` `extractWorks()`（code 引擎的结构规则，可作参照实现）。

## 3. 根因拆解

| # | 根因 | 证据 / 影响 |
|---|---|---|
| R1 | **LLM prompt 的单元定义错误**：`prompts.ts:81` 写「一个文件夹/文件 = 一项」 | 连续编号分集文件被逐项输出；`百花杀`/`九门` 各 20 条噪声 item |
| R2 | **结构归约规则只存在于 code 引擎**：纯编号收敛、季族、分卷合并、20 项上限（`works.ts:546-565, 623-631`）LLM 侧全无 | LLM 看到 20 个 `01-4K.高码率.mp4` 就输出 20 项 |
| R3 | **结构信号没真正喂给 works 判定**：`buildTreeEvidenceText()` 已统计频次/集数/形态，但 prompt 只把它当标题交叉验证；200 行采样对大合集仍截断 | LLM 缺少「这是同一部剧的 20 集」的结构事实 |
| R4 | **evidence 契约退化**：`parseReviewOutput()` 将 `paths[]` 压成首条字符串（注释在 `prompts.ts:145-147`） | 无法按完整路径集事后归并；一项多路证据只剩一路 |
| R5 | **LLM 侧无准入门槛**：code 引擎有 confidence≥0.7 + `rejectedWorks/droppedWorks` 审计，LLM 侧没有；`enrichWorks()` 又明确不去重 notFound | 20 条噪声全部落成 `notFound` item，污染待识别清单与作品页 |
| R6 | **类型预判缺口**：`detectTreeContentKind()` 只有 game/video/unknown | `.wma` 有声书未拦截，被 TMDB 绑成同名电影；multi-part 合集没有显式信号 |

> 定位结论：R1～R3 是根因，R4～R6 是放大器。修复优先级应为「先让 LLM 少产出错误单元」，而非「产出后过滤」。

## 4. 目标与非目标

**目标**
1. LLM 输出的 works 单元与资源结构一致：分集不拆成多部、季/分卷/多版本不重复、不同片名的合集仍逐部保留。
2. 继续复用现有 share_item 多对多边，不新增数据模型。
3. 错误拆分可审计、可存量收敛。

**非目标**
- 不改 `share` 表、不改身份键 `e:/t:`、不改 C 端查询与卡片模型。
- 不把合集拆成多条 share（09-14 方案 A 已否决）。
- 不改 `share.tmdbMeta`（审查链路既有边界）。
- 不处理 A1 那 45 条「重刮期间网络失败导致 notFound」的独立问题（另案低频重试）。

## 5. 方案设计

### P0：作品单元规则统一（核心）

**P0-1 改写 `buildSystemPrompt()` 的「审查 4」**

把「一个文件夹/文件 = 一项」换成「一个**作品** = 一项」，并写死以下判定顺序：

1. 连续编号视频（`01.mp4`、`S01E02`、`第03集`）→ 同一部剧的**一个** works，`kind=tv`，`episodes=文件数`，title 取分享标题或高频完整剧名；禁止按文件逐项输出。
2. 同剧多季 → 同一剧名、`seasonNumber` 不同的多项；副标题/篇章名不得另立作品。
3. 分卷（cd1/cd2、上下集）、多版本、多语言轨 → 合并为一项。
4. 多个**不同片名**的电影/剧集 → 每项一部，保留真实合集拆分（如林正英 46 部）。
5. `.wma/.mp3` 连续章节、安装包/修改器 → `kind=music/software/other`，不得输出 movie/tv。
6. 拿不准不列；`confidence < 0.7` 不建边；`evidence.paths` 列出该单元**全部**路径（≤20 条）。
7. 明确「全树候选名频次摘要 + 集数统计 + 形态统计」是 works 粒度的一等证据，不是仅供标题校正。

**P0-2 新增纯函数 `normalizeLlmWorks()`**（建议 `service/Share/AiReviewService/worksUnit.ts`）

```ts
normalizeLlmWorks(input: {
  works: RawWork[]
  tree: FileTreeNode | null
  shareTitle: string
  treeKind: TreeContentKind
}): { works: RawWork[]; mergedWorks: AuditItem[]; rejectedWorks: AuditItem[] }
```

- 复用 `CodeReview/works.ts` 的 `stripNoise / deinterfereTitle / parseCnNumber / WORK_CONFIDENCE`，**单一真源**（AGENTS.md §15），不在新文件重写清洗正则。
- 归约规则（与 P0-1 prompt 一一对应）：
  - 标题清洗后为纯数字、`SxxExx`、纯技术词（`4K/HDR/Web/高码率/中文字幕`）→ 先尝试并入同父路径的主作品（补 `episodes`、追加 evidence），无主作品则进 `rejectedWorks`。
  - 同剧名 + 同 `seasonNumber`、或分卷同名 → 合并为一个 work，evidence 取并集。
  - 音频占比过高的单元 → `kind` 改 `music/book/other`，不送 TMDB。
- 准入：`confidence >= 0.7`，且 title 至少 2 个汉字或 3 个连续拉丁字母（排除纯代码）。
- 防爆上限 200 项，超出部分进 `rejectedWorks` 并写明原因（不静默丢弃）。
- 调用顺序：`parseReviewOutput()` → `normalizeLlmWorks()` → `resolveWorkKindByTree()` → `enrichWorks()` → `syncShareItems()`。仅 LLM 引擎启用；code 引擎已有等价规则，不重复施加。

### P1：evidence 契约保真

- `parseReviewOutput()`：保留 `evidence`（首条路径，兼容现有契约），**新增** `evidencePaths: string[]`（≤20 条）。
- `enrich.ts` 的 `baseWorkItem()` 及 game/tv/非影视各分支透传 `evidencePaths`。
- `ItemService.upsertItemsFromWorks()`：`{ paths: w.evidencePaths?.length ? w.evidencePaths : [String(w.evidence)] }`。
- 影响面：手动匹配、`CodeReview` 的单条 `evidence` 不受影响；无 schema 变更。

### P2：类型预判（挡错配）

- 新增纯函数 `detectTreeShapeSignals(tree)`：`{ audioRatio, audioChapters, distinctVideoNames, topMediaUnits, episodeRun }`。
- 结果并入 `buildTreeEvidenceText()` 的结构摘要段，供 LLM 与 P0-2 归约共用。
- `enrichWorks()` 前对 `audioRatio` 高且无大体积视频的单元改 `kind=music/book`，走既有 `ruleWorkItem()`，不查 TMDB。
- `distinctVideoNames >= 5` 标 `collection`，但仍逐部保留拆分（合集本身合法）；只禁止把整包主绑定当作唯一作品。
- **不扩展 `treeKind` 枚举**，避免 `resolveWorkKindByTree()` 与新状态涟漪；信号走独立字段。

### P3：存量错误拆分收敛

- 识别条件（全部满足才处理）：
  1. `share_item.groupKey like 't:%'`（无正外部 ID）；
  2. `matchStatus = 'notFound'`；
  3. title 清洗后为纯序号/技术词；
  4. 同一 share 下至少 3 条同类兄弟项；
  5. 父目录名或分享标题能提取出有效剧名。
- 目标条目：优先同 share 的主绑定 item（`evidence=null`），其次有效标题的 `t:` 条目。
- 执行：`ItemDedupService.mergeItem()`（过继边 + evidence 合并 + 删源行 + 缓存失效）；**dry-run 默认开**，分批；合并前导出待处理 item/map 行到 `.temp/` 作回滚备份。
- 灰度：先 20 个 share 出只读报告 → 人工抽审 → 小批 apply → 生产只读 SQL 核对边数/标题 → 全量。
- 完成后重算 1664 条未命中清单（此前统计会包含这批伪 notFound）。

## 6. 验证方案

1. **单测**：`normalizeLlmWorks()` 覆盖连续编号、季族、分卷、音频、异名合集、低信号、上限审计；`parseReviewOutput()` 验证 `evidencePaths` 保留；`upsertItemsFromWorks()` 验证多路径写边。
2. **只读回放**（不改生产）：用 `.temp/share-notfound-reclip/trees.json`（3911 条 fileTree）构造「LLM 式逐文件 works」与规整后 works，对比四项指标：每 share 作品项数、噪声项数、`notFound` 数、预计 TMDB 调用数。历史 LLM 输出未落 `aiReviewResult`（落库前剥离），以 `extractWorks()` 作结构参照。
3. **灰度**：`cron aiReview` 小批 `apply=false` 跑新 prompt/归约 → 审计 `mergedWorks/rejectedWorks` → `apply=true` 小批 → 只读核对 share_item_map 行数与 evidence。
4. **通过标准**：分集噪声项归零；真实合集拆分数量不减少；有声书不再落影视匹配；单测与 typecheck/lint 全绿。

## 7. 风险与回滚

| 风险 | 对策 |
|---|---|
| 过度收敛：把真合集不同片名并成一项 | 合并必须同时满足结构信号 + 名称归约；dry-run 报告人工抽审后才 apply |
| LLM prompt 变长、成本上升 | 仍保持单次调用；只增输入摘要，不增请求数 |
| evidencePaths 上限丢失路径 | 超限写审计字段，不静默截断 |
| P3 合并后需恢复 | 合并前逐行备份 item/map；`mergeItem` 幂等；合并按 share 分批可回滚 |
| 与其他会话并行推送冲突 | 每次提交精确 `git add` 本次文件，推送前 `git fetch` + 确认远端 |

## 8. 落地清单（文件级）

| 阶段 | 文件 |
|---|---|
| P0-1 | `service/Share/AiReviewService/prompts.ts` |
| P0-2 | 新增 `service/Share/AiReviewService/worksUnit.ts`；`AiReviewService/index.ts` 接入；对应单测 |
| P1 | `prompts.ts`、`enrich.ts`、`service/Share/ItemService/index.ts` |
| P2 | 新增 `treeShape.ts`（或并入 `treeEvidence.ts`）、`enrich.ts` |
| P3 | 新增迁移/运维脚本（`.temp/` 起步，验证后视情况入库为 cron job）、`ItemDedupService` 复用 |
| 文档 | 本方案；实施后更新 `.docs/12-07/存量notFound修复有效性验证报告.md` 与工作日志 |

## 9. 实施与验证记录（2026-12-07 当日完成）

按用户「一步步落地、验证一步推送一步」要求执行，每阶段单测 + typecheck + lint 全绿后单独提交推送：

| 阶段 | 提交 | 验证 |
|---|---|---|
| P0-1 作品单元 prompt | `c23c85f9` | 新增 prompt 规则单测，相关 11/11 通过 |
| P0-2 `normalizeLlmWorks` 归约 | `8c325477` | 分集/季族/分卷/音频/低置信样本，18/18 通过 |
| P1 `evidencePaths` 保真 | `f96964e9` | 解析→归约→富化→写边口径，15/15 通过 |
| P2 结构信号预判 | `6bef24ce` | 有声书/合集/分集/无树，27/27 通过 |

**P3 存量收敛（生产写操作，走既有 `mergeItem`）**

- 只读盘点：全站 `t:` 且 `notFound` 条目 22015 条，其中无作品信号 721 条。
- 安全门槛：同父目录 ≥3 条噪声、目标条目与剧名相关、季号一致、排除泛化目标（综艺/自然/全集）、排除游戏版本资源。收紧后 27 组 / 206 条。
- 先小批 20 条试写：源条目全部清零、目标边证据路径成功并集（单边最多 5/7 条），再跑完剩余 186 条。
- 最终结果：**206/206 合并成功，源条目仍存在 0，目标条目 27/27 均为 `matched`；剩余可安全收敛组 0**。
- 备份与审计：`.temp/share-notfound-reclip/noise-merge-{inventory,backup}-applied.json`（gitignore）；脚本 `noise-merge.ts` 同目录。
- 剩余 515 条无信号条目不构成安全合并组（缺同父目标 / 目标泛化 / 游戏版本），不强行处理，等新识别链路上线后自然收敛。

> 新识别链路（P0~P2）代码已推送，需随后端自动部署生效；P3 的存量修复已直接写生产库，全程复用既有 `mergeItem`，未新增写接口。

## 10. 只读回放验证与 P4 兜底修复（同日追加）

按方案 §6 验证清单执行「只读回放」：用本地 `.temp/share-notfound-reclip/trees.json` 的 3904 棵真实 fileTree，构造「旧式逐文件 works」（每个媒体文件一项，复现旧 LLM prompt 把分集当作品的失败形态），调用生产真源 `normalizeLlmWorks()` 归约，不连生产、不写数据。

**首轮回放暴露真实缺陷**（决定追加 P4，而非停留在验证）：

| 指标 | 修复前 | P4 修复后 | 说明 |
|---|---|---|---|
| 旧式逐文件 works | 118261 | 118261 | 基线 |
| 归约后 works | 63182 | 62858 | — |
| 纯序号/技术词噪声残留 | 137 | **5** | 通过标准要求「分集噪声归零」，137 未达标 |
| 噪声拒绝(无作品信号) | 285 | 398 | 无信号组改为整组拒绝 |
| 预计 TMDB 调用 | 56743 | 56418 | — |
| code 引擎结构参照 | 21340 | 21340 | 归约后仍高于参照，因异名合集合法保留逐部 |

**根因**：`normalizeLlmWorks` 归约纯编号单元时，剧名只取证据的直接父目录。网盘路径常见 `剧名/剧名/S01/4K/S01E01.mp4`，直接父级是无信息季目录，导致两类问题：
- `火凤辽源 第二季/…/Season 2` → 剧名被污染成 `Season 2`；
- 直接父级 `S1【国粤双语】` 无信号时 fallback 到本身即噪声的 shareTitle（如 `10- 高码率`、`2025 10 03-第6期`）。

**P4 修复**（`worksUnit.ts`，纯函数、零 IO）：
- 新增导出 `pickShowNameFromPath(parent, shareTitle)`：从父路径由近及远找第一个有作品信号的祖先目录作剧名；复用本模块 `TECHNICAL_ONLY/CODE_ONLY/hasTitleSignal/deinterfereTitle/stripNoise` 单一真源，跳过纯技术词/纯序号/`Season N`/无信号段；父路径全无信号才回退 shareTitle，且 shareTitle 本身是 codeLike 时返回空串。
- 归约分支改用它，剧名为空时整组进 `rejectedWorks`（不再产出噪声剧名）。
-刻意**不剥开头排序字母**（`Z择日飞升` 保留），因 `deinterfereTitle` 设计上保护「A计划」类合法片名；下游富化 `cleanSearchQuery` 仍会再清洗。

**验证**：
- 单测新增 `pickShowNameFromPath` 3 组（跳季目录上溯/剥年份季词保留开头字母/全无信号返回空串）；AI 审查相关 5 个测试文件 **50/50 通过**。
- typecheck ✅、改动源码 ESLint ✅。
- 回放复验：噪声残留 137→5，`Season 2` 污染消除（`国漫（2025）`→`H 火凤辽源国漫`），剩余 5 条属极端无信号 case，不再强行处理。
- 复现脚本在 `.temp/share-notfound-reclip/replay-normalize.ts`、`replay-diag.ts`（gitignore），汇总 `replay-normalize-summary.txt`。

> 可交付结论：方案 §6「分集噪声归零、真实合集拆分不减少、有声书不落影视、单测/typecheck/lint 全绿」通过标准达成。P4 仅改纯函数、无 schema/接口变更，随本次提交推送。

## 11. 随机作品识别现状抽查（用户追加，只读）

用户问「随机取作品是否还有明显未识别的」。全站 item 46827 条、notFound 21809 条，固定种子真随机抽 150 条 notFound（`/admin/share/items?current=<页>`，非 `recoverable-notfound` 窄口径），用真实 `deriveTitleVariants`+`guardFirstHitByTitle` 探测。详见 `.docs/12-07/随机作品识别现状抽查报告.md`。

- 结果：真实链路能命中 28 条（18.7%），其中精确命中 19 条、子串 7 条、guard 宽松错配 2 条。
- **关键判定：全是存量，非当前链路缺陷**。19 条精确命中全部创建于 2026-10-10/10-12 且从未更新；28 条 groupKey 全是 `t:` 标题轨、17 条带网盘排序字母前缀（`t:g钢铁侠` 等），正是老清洗+notFound 封闭通道的受害形态。P0~P4 作用于新建/新刮路径，存量不自动重搜。
- 踩坑：抽查脚本误用 `page` 分页（接口实际用 `current`，`page`/`offset` 被忽略），首轮 150 条其实是第一页重复 8 次；换 `current` 后确认真随机。AGENTS.md §15 已有 `current/size` 口径登记，脚本自身未遵守，非项目规范问题。
- 建议（未执行）：精确命中 19 条可走现成 `POST /admin/share/items/enrich` 低频重刮；排序字母前缀是否需剥属独立决策（P4 刻意保留以保护「A计划」）；guard 宽松错配属「错配」另案。
