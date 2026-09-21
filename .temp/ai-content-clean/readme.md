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
- `report/audit-sample-2026-09-20.md`：人工抽检清单 + AI 代审结论（80 条分层抽样）

## 配套脚本

| 脚本 | 用途 |
|---|---|
| `apply.mts` | **M4 落地写库**：读判定 jsonl，conf≥0.7 的伪影片边更新 film.mediaType + 判定来源；低置信跳过。幂等可重跑；首次运行自动补 contentTypeSource/contentConfidence/extraMeta 三列（本地/dev 库未重启 sync 时）。`--dry` 只统计 |
| `verify-works.mts` | M4 回归验证：抽含非影视边的 share 调 findShareWorks 验证 mediaType/extraMeta 透出 |
| `probe-llm.mts` | m3 LLM 通道探活 |
| `probe-prod.mjs` | 生产 API 探活（Node 代发，公司 shell 直连不通外网） |
| `check-config.mts` | 查 cron_config 反代配置现状 |
| `set-proxy-config.mts` | 写 cron_config 反代配置（googlebooks/rawg/bangumi host+apiKey + §5.4 proxy_secret：env 指定 > DB 沿用 > 首次自动生成并打印） |
| `backfill-works-edges.mts` | P5-8.8 回归窗口（0917~0921）works 边定向回填：窗口内已审资源重跑 review→enrich→attach，只补边不动审查结论；--dry 列样本 |
| `enrich-books.mts` | §5.3 书籍卡化：存量 book/comic 行 googlebooks 批量富化（poster/overview/year + extraMeta authors/publisher/volumeId；繁简折叠+卷号剥离守卫防错配；幂等跳过已有封面，--force 重刷 --limit N） |
| `sign-probe.mjs` | 反代签名探针（§5.4）：手动按 proxySigner 同款算法签名直打三个反代域名，打印真实状态码定位 401/500 归因；无需 DB，密钥从 argv[2] 读 |

## 首跑结论（2026-09-20，本地库全量）

- 9852 边（正边 8063 / 伪影片边 1789），涉及 share 3123 个
- LLM 兜底 1008/1008 全判（47 分钟，m3 通道）：no-signal 778→3、book 178→412、需写库变更 1413→1198
- **人工抽检（AI 代审 80 条）**：高置信 100% / 中置信 ~90% / 低置信 ~80%；发现并修复「游戏汉化」被 comic 词表误伤 bug（works.ts 汉化→汉化组）
- **M4 已执行（本地库）**：类型变更 1161 + 仅标记 569，低置信 59 跳过；伪影片行终态 book=410 / movie=385 / tv=347 / software=281 / other=95 / game=91 / comic=65 / course=64 / music=52

## 与正式逻辑的关系

- 运行时链路（新爬取资源）已上线（commit a80ba987 起）：`enrich.ts` kind 路由（非影视不塞 TMDB；book/comic 试 Google Books 富化、被墙熔断 10 分钟）+ `FilmService` 枚举透传 + `ShareFilm` 三新列 + 前端 `share/detail` 纯文本降级 + 手动匹配弹窗接通 game（RAWG）
- `googlebooksProvider`：**离线富化专用**（不进手动匹配 providers 表——volumeId 字符串与 externalId:number 体系冲突）；反代口 cron_config `googlebooks_config` { host }，CF Worker 建好后即通
- 存量清洗：本地库已完成（apply.mts）；线上库待部署窗口后用 `apply.mts --host` 模式或服务器内跑（判定 jsonl 可复用）
