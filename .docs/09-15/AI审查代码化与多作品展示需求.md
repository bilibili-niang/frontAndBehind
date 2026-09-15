# AI 审查代码化与多作品展示需求

- 日期：2026-09-15
- 作者：AI（ZCode）
- 状态：已实施（2026-09-16 全步落地，见 §11 实施结果）
- 关联：[../09-14/AI资源审查需求.md](../09-14/AI资源审查需求.md)、[../09-14/TMDB片单批量收录定时任务需求.md](../09-14/TMDB片单批量收录定时任务需求.md)

## 1. 背景

- AI 资源审查（AiReviewService，2026-09-14 服务端化）依赖 LLM 网关：m3 内网免费但仅限公司内网，stepfun 外网通道**按量计费**。存量大库已全量审完（passed 2309 / unbound 622 / suspicious 217 / offline_illegal 13），但**增量爬取持续产生新资源**，长期靠 LLM 审查成本不可控。
- LLM 审查输出的四项结论（category / match / legal / works）中，绝大多数判定依据是**文件扩展名、目录命名、关键词命中**等确定性信号——这部分可以提炼为纯代码规则引擎，零成本、零网络依赖、结果可复现。
- 展示端（C 端资源广场）的作品聚合目前**只认 `share.tmdbMeta.tmdbId`**：一部作品聚合多个资源（版本）已实现；但「一个资源内包含多部作品」（如《哥谭》1-5 季合集、多部电影打包）的信息躺在 `aiReviewResult.works` 里，前端从未消费。
- `share.tmdbMeta` 字段职责随多来源改造（tmdb/anilist/bangumi/game/custom）与 works 的出现逐渐模糊，需要从项目实际出发重新定锚并文档化。

## 2. 结论（先说结论）

1. **审查主引擎切为代码审查**：新增 `CodeReviewService`（纯规则，无 LLM、无网络），输出与 AI 审查**同一 JSON 契约**（同 schema、同状态机阈值），写入同样三列 `aiReviewStatus/aiReviewResult/aiReviewedAt`，`aiReviewResult.engine='code'` 标记来源。LLM 降级为可选引擎（定时任务配置 `engine: code|llm`，默认 code）。
2. **爬取入库即审查**：`persistResource` 写入成功后 fire-and-forget 跑代码审查（含 works 的 TMDB 富化），新资源无需等定时任务即带审查结论。
3. **作品聚合切为 works 驱动**：`listWorks` / `workVersions` 的分组口径从「仅 tmdbMeta.tmdbId」扩展为「tmdbMeta.tmdbId ∪ aiReviewResult.works[].tmdbId」——一部作品聚合多个资源（已有）+ 一个资源可同时出现在它包含的每部作品下（新增）；版本卡带「覆盖季」信息。
4. **tmdbMeta 定位**：**资源的主作品绑定**（详见 §4）。works 是内容清单（事实），tmdbMeta 是主绑定（展示/去重/匹配基线），两者不一致即 unbound 待重绑。

## 3. 现状盘点（实测 2026-09-15，远程库 admin_project）

| 项 | 现状 |
|----|------|
| AI 审查写入 | `aiReviewStatus`（passed/unbound/suspicious/offline_illegal/failed/content_blocked/deleted_invalid）+ `aiReviewResult`（四项结论 + works 富化 TMDB 全量元数据 + keywords）+ `aiReviewedAt` |
| works 富化率 | works 总数 7135，tmdbId>0 占 75%；带季 3861 |
| 分类枚举 | shareCategory 表实际仅 `pan-resource` 一个——AI 的分类修正基本空转，代码审查按动态枚举设计 |
| 前端消费 | `aiReview*` 三列**零消费**；作品页 `workVersions(tmdbId)` 仅按 tmdbMeta 分组 |
| 爬取管线 | persistResource 已有验活/建树/TMDB 富化/去重/打标，无审查环节 |

## 4. tmdbMeta 字段定位（结论）

`share.tmdbMeta` = **资源的主作品绑定**，四个不可替代职责：

1. **展示富化**：C 端卡片/详情/搜索建议的海报、年份、评分、简介唯一来源（works 不进资源详情卡）；
2. **作品聚合兜底锚点**：未审资源（works 为空）仍可按 tmdbId 聚合展示；
3. **爬取去重键**：tmdbIngest 库存过滤用 `tmdbMeta->>'$.tmdbId'` + 归一化 title 双判；
4. **审查匹配基线**：match 校验的「应然」锚点——文件树实际内容（works）与主绑定不一致 → mismatch/unbound，交人工 MetaMatchService 重绑。

写入边界不变：AI/代码审查**永不写 tmdbMeta**；只有爬取管线（titleMatcher/富化）与管理员手动绑定（MetaMatchService）可写。

## 5. 代码审查器设计

### 5.1 输入 / 输出

- 输入：与 AI 审查同构 `{ title, platform, tmdbMeta 摘要, fileTree, categories }`（categories 动态查表注入）。
- 输出：与 `parseReviewOutput` 完全同 schema 的 JSON：

```json
{
  "engine": "code",
  "category": "<slug>", "kind": "movie|tv|game|book|software|course|music|other",
  "categoryConfidence": 0-1, "categoryEvidence": ["..."],
  "match": "match|mismatch|uncertain|not_applicable", "matchConfidence": 0-1,
  "matchEvidence": ["..."], "suggestedTitle": null,
  "legal": "legal|illegal|suspicious", "legalConfidence": 0-1,
  "legalCategory": "porn|gamble|drug|weapon|terror|political|privacy|null",
  "legalEvidence": ["..."],
  "works": [{ "title", "kind", "seasonNumber", "seasons", "episodes", "evidence", "sizeHint" }],
  "worksCount": 0,
  "rules": ["命中规则名列表（排查用）"]
}
```

- 状态机复用 `mapStatus` 同阈值（违法 0.85 / unbound 0.85 / 分类 0.8），`aiReviewResult.engine='code'`。

### 5.2 四项规则

| 审查 | 规则要点 |
|------|---------|
| works 提取 | ① 季Pack：兄弟目录/文件名带 S01…/第X季/Season N（中文数字转换），≥2 个季兄弟 → 剧名 + 每季一项，episodes 按视频文件数/集号 max 估算；② 系列片：顶层单元（视频文件/视频目录）同名带编号后缀（蜘蛛侠/蜘蛛侠2/蜘蛛侠3）→ 每部一项，title 剥范围词（1-2/合集/全X季）；③ 兜底：无法分单元 → 根名一项。title 清洗复用 titleMatcher.cleanName，evidence 必须是真实路径 |
| match | works 归一化 title（cleanName+dice≥0.75，全等 1.0）对照 tmdbMeta.title/originalTitle → match；树过小（<3 条目）→ uncertain；否则 mismatch + suggestedTitle=首个 work |
| legal | 七类红线关键词表（porn 含既有 CONTENT_BLOCKLIST 词 + 强/弱两级：强词 0.9 illegal，弱擦边词 0.55 suspicious；gamble/drug/weapon/terror/political/privacy 各自强词表）；命中词必须回写 legalEvidence |
| category/kind | 扩展名统计主形态（视频/音频/电子书/软件/文档）→ kind；kind→slug 动态映射（英 slug 直接命中 / 中文 name 关键词表），兜底 `pan-resource`（存在时）否则 `other` |

### 5.3 与 LLM 引擎的分工

- code 引擎：确定性结论（扩展名/关键词/结构），无 legal 灰色地带判别力 → 弱擦边只到 suspicious，不硬判 illegal。
- llm 引擎：保留现逻辑（净化重审、小树判定等），用于 code 结论的抽查/复核与疑难行（suspicious）二次审。
- 小树复检（tinyTree）：code 引擎跳过 AI 判定分支（不删资源，保守 passed+suspicious 处理），llm 引擎保持现状。

## 6. 爬取 / 审查链路改造

1. `persistResource` 写入 + 打标成功后：`void codeReviewQueue.run(share)`（进程内串行队列防 TMDB 富化并发冲击），异常只记日志不影响爬取主流程。
2. `AiReviewService.runBatch` 增加 `engine?: 'code' | 'llm'`（默认 code）：code 路径纯本地计算（高并发安全、intervalMs 无意义），llm 路径保持现状。
3. `aiReview.job` 配置 schema 增加 `engine` select（默认 code），preCheck 仅 llm 引擎要求 LLM 探活；description 同步。

## 7. 展示改造

| 层 | 改动 |
|----|------|
| `ShareService.listWorks` | 分组口径 tmdbMeta ∪ works；组元数据（title/poster/year/rating）优先 rep.tmdbMeta，缺失回退组内成员 works 命中项的全量元数据；卡片带 coveredSeasons（该作品在代表资源中的季覆盖） |
| `ShareService.workVersions` | 成员 = tmdbMeta.tmdbId 命中 ∪ works[].tmdbId 命中；每个版本带 coveredSeasons（该资源覆盖该作品的哪些季）；按活链优先排序不变 |
| C 端作品详情页 | 版本卡显示季覆盖 chip（如「S01–S05」） |
| C 端资源详情页 | `aiReviewResult.works` 数 ≥2 时渲染「包含作品」区（海报 chip，点击跳对应作品页） |

## 8. 测试策略（代码审查器重点）

1. **单元测试**（`backend/.test/crossPlatformBackend/unit/service/`，tsx --test）：
   - 固定样例：季Pack（S01-S05 中英混写）、电影系列、单电影、软件、电子书、空树、乱码树；
   - **随机化测试（多次随机，用户点名要求）**：种子随机生成器批量构造随机树模板 × 随机噪声注入，断言不变量（works 非空、evidence 真实存在、季号∈[1,100]、无范围词残留、schema 合法）；每轮随机种子打印可复现；
   - legal 规则表正/负样例（强词命中/弱擦边/干净资源不误伤）。
2. **真库对比探针**（`.temp/code-review-dev/`）：随机抽 N=200 条已审资源，代码审查 vs AI 结论对齐率报告（status 一致率、works 标题 Jaccard、match/legal 分歧明细），迭代规则直至合理（预期 status 一致率 ≥85%，works 主标题命中率 ≥80%）。
3. 端到端：本地 dev 后端跑 runBatch(engine=code, limit 小) 观察落库。

## 9. 风险与回滚

| 风险 | 缓解 |
|------|------|
| 代码规则误判（LLM 语义理解缺失） | 弱信号只到 suspicious 不硬处置；apply 阈值与 AI 相同；llm 引擎随时可切回 |
| works 聚合扩大导致作品页重复组 | 组键=tmdbId 去重；works 与 meta 同 tmdbId 只入一次 |
| 爬取管线被审查拖慢 | 审查 fire-and-forget + 串行队列，异常不阻断入库 |
| 存量已审行 | 断点续跑语义不变（aiReviewStatus IS NULL 才进候选）；存量不重刷 |

## 10. 实施步骤（每步一提交，均不 push）

| 步骤 | 内容 | 提交 |
|------|------|------|
| ① | CodeReviewService 规则引擎（works/match/legal/category）+ 单测（含随机化）+ 真库对比探针调参 | `feat(share)` |
| ② | 爬取管线接入 + AiReviewService engine 双引擎 + job 配置 | `feat(share)` |
| ③ | listWorks/workVersions works 驱动聚合 + coveredSeasons | `feat(share)` |
| ④ | C 端作品页季覆盖 chip + 详情页「包含作品」区 | `feat(share)` |
| ⑤ | tmdbMeta 定位文档化（模型注释 + 本文档收口） | `docs(share)` |

## 11. 实施结果（2026-09-16 收口）

| 步骤 | 结果 | 提交 |
|------|------|------|
| ① 代码审查器 | CodeReviewService 四规则模块（works/match/legal/category）+ 单测 19 例（含 5 种子×1000 棵随机树）；真库 500 样本对齐率 status 70% / match 70% / legal 97%，剩余分歧为 AI 世界知识场景（乱码反推/无重叠译名），代码引擎保守输出 uncertain/suspicious | 0e66a8ee |
| ② 双引擎 + 爬取接入 | runBatch engine=code\|llm（job 默认 code）；persistResource 入库即审查（串行队列 fire-and-forget）；e2e 备份/恢复探针验证落库 | de298644 |
| ③ works 驱动聚合 | listWorks/workVersions 归属 = tmdbMeta ∪ works；coveredSeasons/rating 修复；**性能收口**：works 全量行 findAll 实测 120s+/95s 超时（重 JSON 远程传输），归属下推 SQL + JSON_OBJECT 瘦身投影后 1.5s / 0.4s | 4e875e3d + f6d15770 |
| ④ C 端展示 | 作品页季覆盖 chip + 头部评分；详情页「包含作品」区（按 tmdbId 去重，多部/多季才渲染）；浏览器实测渲染与点击跳转闭环 | 09a8a541 |
| ⑤ tmdbMeta 定位 | 模型注释收口（主绑定四职责 + works 内容清单语义） | 本提交 |

遗留：真库对齐率可随规则迭代继续爬坡（探针已沉淀 `.temp/code-review-dev/compare-ai.mts`）；
存量 AI 审查结论不重刷（断点续跑语义），新引擎只覆盖增量与定向重审。
