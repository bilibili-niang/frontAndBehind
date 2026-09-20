# AI 资源类型清洗 dry-run 判定脚本

> 需求：`.docs/09-20/AI资源类型清洗与多领域元数据匹配需求.md`（§3.2 dry-run 工作流 / §6 M2 验收）
> 状态：2026-09-20 首版；**只读不写库**——全量 share_film_map 边分层判定，产出判定清单 + 汇总报告。

## 干什么的

对存量 works 边做「真实内容类型」判定（AI 资源类型清洗 M2 阶段）：

- **层1 规则直读**：`film.tmdbId > 0` → kind = 现有 mediaType（TMDB 已确认），confidence=1.0
- **层2 规则引擎**：伪影片边（tmdbId≤0）→ 同 share 重跑 `CodeReview/extractWorks` 按 title 相似度（dice bigram ≥0.6）挂 kind；挂不上走 evidence.paths 扩展名启发式 + 标题关键词（漫画/课程强标记）
- **层3 LLM 兜底**（默认关）：规则置信 <0.7 的样本走 `AiReviewService/llmClient`（§3.1 输出 schema），`--llm-sample N` 控成本

## 用法（backend/apps/crossPlatformBackend 目录下）

```bash
# 全量规则层（约 30s，无 LLM 成本）
../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts

# 试跑前 30 个 share 的边
../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts --limit 30

# 启用 LLM 兜底（m3 内网免费通道；--llm-sample 限条数）
../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/dry-run.mts --llm --llm-sample 100
```

参数：`--limit N` 只取前 N 个 share 详情；`--llm` 启用兜底；`--llm-sample N` LLM 最多判 N 条；`CONF_THRESHOLD=0.7`（脚本内常量）。

## 产出

- `report/content-type-judgments-<日期>.jsonl`：每边一行判定（mapId/shareId/filmTitle/kind/confidence/via/kindChanged/needsWrite）
- `report/summary-<日期>.md`：类型分布 / 判定途径 / 需写库变更清单 / 低置信抽检清单

## 首跑结论（2026-09-20，本地库全量）

- 9852 边（正边 8063 / 伪影片边 1789），涉及 share 3123 个
- 类型分布：tv 6267 / movie 2389 / other 778 / book 178 / software 156 / music 33 / comic 29 / course 12 / game 10
- **需写库变更 1413 条**（伪影片边 movie→book/other 等重分类）；LLM 兜底候选 1008 条（conf<0.7）
- code 引擎判定覆盖：extractWorks 607 + paths 启发式 391 + 标题关键词 20（LLM 兜底占比符合验收 ≤5% 预期，待 --llm 实跑确认）

## 与正式逻辑的关系

- 本脚本**只读**；落地写库是 M4 阶段（抽检通过率 ≥95% 后另行授权执行）
- 运行时链路（新爬取资源）的 kind 路由已落地在源码：`enrich.ts`（非影视不再塞 TMDB）+ `FilmService.attachShareFilms`（mediaType 透传真实枚举）+ `ShareFilm` schema（枚举扩展 + contentTypeSource/contentConfidence/extraMeta 三新列）+ 前端 `share/detail`（非影视纯文本降级展示）
