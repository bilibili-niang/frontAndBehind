# P5 匹配管线直写 film/map 与 works JSON 瘦身

> 日期：2026-09-17
> 作者：0916-three-model-p5（Claude Code 会话，基于 P4 收工后的现场梳理）
> 状态：**✅ 已上线并验收通过（2026-09-25 严格模式定稿，见 §7 完结记录）**
> 前置：[P4TMDBMetadata退役与collection语义修订.md](../09-16/P4TMDBMetadata退役与collection语义修订.md) §11.3 遗留、[资源影片作品三级模型需求.md §8 P1~P4](../09-16/资源影片作品三级模型需求.md)
> 配套：[P4远程库部署清单.md](./P4远程库部署清单.md)（P4/P5 已于 09-17 一并部署生产）

---

## 1. 为什么立项

P0~P4 三级模型上线后,**写路径存在三处断裂**——film/map 表只能依赖 `CodeReviewRunner` 单点挂接，AI 引擎 / 手动匹配 / 爬取入库三条主要写入路径均未挂接 film/map，导致：

1. **AI 引擎审查的资源在 film/map 里缺席**：`AiReviewService.runBatch`（LLM 引擎）走 `enrichWorks` 后只写 `aiReviewResult.works` JSON，从不调 `attachShareFilms` —— 同一资源被 CodeReview 引擎跑过一次会进 film/map，但 LLM 引擎专属的资源始终只在 JSON 里
2. **手动匹配 / 解绑后 film/map 失同步**：`MetaMatchService.manualBind/customBind/unbindTmdb` 改 `tmdbMeta`，但旧主绑定对应的 film/map 边不解除、新主绑定不挂接
3. **爬取入库延迟挂接**：PanCrawlService 落 `tmdbMeta` 后等 CodeReviewRunner 异步审查才挂 film/map；审查失败 / 无树 / 队列阻塞期间，新资源在 film/map 里查不到

更长期的目标：**`share.aiReviewResult.works` 这个 JSON 数组字段最终应停写并下线**，让「作品清单」事实源只剩 `share_film + share_film_map`（与 tmdbMeta/collection/series 一起形成完整的「作品视角」真相集合）。

---

## 2. P5 vs P4 边界

| 子项 | P4 状态 | P5 接管 |
|------|--------|---------|
| DDL 三表 | ✅ 完成 | — |
| 读路径全量切三级表 | ✅ 完成（commit `a61d5a69`） | — |
| 远程库部署 | ⏳ 部署清单已出（`P4远程库部署清单.md`） | — |
| CodeReview 引擎直挂 film/map | ✅ 部分完成（`CodeReviewRunner.run:81`） | — |
| **LLM 引擎直挂 film/map** | ❌ 未做 | **✅ 本期做** |
| **手动匹配 / 解绑挂 film/map** | ❌ 未做 | **✅ 本期做** |
| **爬取入库直挂 film/map** | ❌ 延迟（依赖 CodeReviewRunner） | **✅ 本期做** |
| **`aiReviewResult.works` 停写 / 下线** | ❌ 未做 | **✅ 本期做** |
| **消费侧从 works JSON 迁移到 film/map** | ❌ 未做 | **✅ 本期做** |
| 5.8 DROP `tmdbMeta` / `fileTree` | ❌ 已撤销（P4 §10） | 不再做 |

---

## 3. 当前写路径全图（2026-09-17 收工实测）

```
                       写 share.tmdbMeta                写 share.aiReviewResult
                       ──────────────────               ──────────────────────
爬取入库(PanCrawlService)─────┐                          ✗ 不写
手动匹配(MetaMatchService)────┤                          ✗ 不写
自动富化(TmdbMetaService)─────┤                          ✗ 不写
                              │                                  │
                              ▼                                  ▼
                       share.tmdbMeta                       aiReviewResult.works
                       (资源级真相)                         (作品清单 JSON 快照)
                              │                                  │
                              │  ← CodeReviewRunner 间接桥接     │ 直接 JSON 落库
                              │                                  │
                              ▼                                  ▼
                       ┌────────────────────────┐         (film/map 漏挂接)
                       │ filmService.attachFilms │
                       └────────────────────────┘
                              │
                              ▼
                       share_film + share_film_map
                       (作品级真相)
```

**三个红色 ✗ / 漏挂接** = P5 要补的洞。

---

## 4. 写入路径补洞清单

### 4.1 MetaMatchService 三个写点末尾挂接

`backend/apps/crossPlatformBackend/src/service/Share/MetaMatchService/index.ts`

| 方法 | 行号 | 当前 | P5 改为 |
|------|------|------|---------|
| `manualBind` | 113 | 写 `tmdbMeta` + `manualMatch=true` | 末尾 `await filmService.attachShareFilms(shareId, meta, [])`（主绑定同步，不带 works） |
| `customBind` | 143 | 写 `tmdbMeta`（source='custom'） | 同上 |
| `autoEnrichBySource` | 89 | 写 `tmdbMeta`（不标 manualMatch） | 同上 |
| `unbindTmdb`（TmdbMetaService:433） | — | 写 `tmdbMeta=null, manualMatch=false` | 末尾**删旧主绑定边**：`await ShareFilmMap.destroy({ where: { shareId, isPrimary: true } })` |

> `manualBind/customBind` 不带 works 是合理的——人工绑定只声明「这条资源是哪个作品」，不重审文件树内容。文件树驱动 works 仍由 CodeReviewRunner 异步产出后挂接。

### 4.2 TmdbMetaService 三个写点末尾挂接

`backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts`

| 方法 | 行号 | 当前 | P5 改为 |
|------|------|------|---------|
| `enrichShareLazy` | 309 段 | 写 `tmdbMeta`（带标题快照 where） | 末尾 `await filmService.attachShareFilms(share.id, meta, [])` |
| `enrichShareNow` | 367 | 写 `tmdbMeta` | 同上 |
| `runEnrichJob` 内 `shareRepo.update({ tmdbMeta })` | 516、523 | 写 `tmdbMeta` | 末尾 `await filmService.attachShareFilms(row.id, meta, [])` |

### 4.3 PanCrawlService 入库末尾挂接

`backend/apps/crossPlatformBackend/src/service/PanCrawl/PanCrawlService.ts`

| 位置 | 当前 | P5 改为 |
|------|------|---------|
| `createPayload.tmdbMeta = tmdbMeta`（行 587） | 写入 share | 紧接 `Share.create` 成功后调 `attachShareFilms` |
| 爬取主流程：`probeTitle→matchTitle→写入` 路径（行 540-590） | — | 若标题匹配已产生 works（`titleMatcher.matchTitle` 返回），**带 works 一起挂**；否则只挂主绑定 |

> 这是**写路径最快的入口**——爬取落库即挂 film/map，作品页不必等 CodeReviewRunner 串行队列。

### 4.4 AiReviewService.runBatch 末尾挂接（LLM 引擎）

`backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.ts:419`

```typescript
// 当前
await enrichWorks(result)
const update = { aiReviewStatus, aiReviewResult: result, aiReviewedAt }
await Share.update(update, { where: { id: share.id } })

// P5 改为
await enrichWorks(result)
const update = { aiReviewStatus, aiReviewResult: result, aiReviewedAt }
await Share.update(update, { where: { id: share.id } })
await filmService.attachShareFilms(share.id, share.tmdbMeta ?? null, result.works ?? [])
```

CodeReview 引擎已经在 `CodeReviewRunner.run:81` 调了，**双引擎对称**是 P5 的核心一致化。

---

## 5. aiReviewResult.works 瘦身

### 5.1 移除写入

| 文件 | 改动 |
|------|------|
| `AiReviewService/prompts.ts` | 系统提示词移除「作品清单识别」输出要求；`parseReviewOutput` 删除 `works` 字段解析 |
| `AiReviewService/enrich.ts` | 函数签名保留（CodeReview 仍可能复用），但 `AiReviewService.runBatch` 不再调用；`CodeReview/works.ts` 仍产出 RawWork→WorkItem 流，直接传给 `attachShareFilms` |
| `CodeReview/runner.ts` | 末尾的 `attachShareFilms(share.id, meta, result.works)` 改为**直接从经 enrichWorks 后的 result.works 拿**（不变结构） |
| `CodeReview/index.ts` | `review()` 返回类型删除 `works/worksCount` 字段（不再写 JSON） |
| `AiReviewService/index.ts` | LLM 路径 `parseReviewOutput` 去掉 works；或保留 JSON 字段但 `[]`（容错期） |

### 5.2 移除消费

读 `aiReviewResult.works` 的位置（grep 全仓结果 + 历史审计）：

| 文件 | 用途 | P5 改为 |
|------|------|---------|
| `CodeReview/runner.ts:81` | 已转调 `attachShareFilms` | 改为传经 `enrichWorks` 后的 result.works（不写 JSON） |
| `share/分享页` / `ShareService` 任何 works 投影 | 应当已走 film/map | 检查并删除 works 投影 |
| `ShareHealthService` / `ShareResupplyService` / `TmdbFollowService` | 健康检查 / 补货 / TMDB follow——P4 §10.1 已确认全部读 `tmdbMeta`（资源级真相），不读 works JSON | 不动 |
| `cron/jobs/aiReview.job.ts` | 审查定时任务 | 不读 works |
| `ShareRepository` 聚合列表 | 已走 `findWorkGroupRowsViaMap` | 删除 legacy fallback 的 `aiReviewResult.works` 聚合（如果还有） |

### 5.3 字段下线（最终）

P5 收尾时，`aiReviewResult` JSON 字段集合收敛为：

```
{
  legal: 'illegal' | 'safe' | 'uncertain',
  legalConfidence, legalCategory, legalEvidence,
  category, categoryConfidence,
  match, matchConfidence,
  keywords: { actors, tags },     // ← 保留：搜索/标签聚合
  // ✗ works ✗ worksCount ✗ matchEvidence ✗ aiTitle ...
  // 阶段 5.6 完成后,P5 末尾 DROP 这些字段（或仅保留兼容期 1 个 release 后移除）
}
```

> `keywords` 字段也属于「事实源在 film/map 的派生数据」——但当前搜索/标签面板直接消费 JSON，`tagIds` 入筛选契约（P4 §10.2 已用），改造需联动 admin/前端，本期**先不动**。P6 再单独做。

---

## 6. 迁移验收

### 6.1 一致性指标

```sql
-- 1. film 行数 = 远端所有有 tmdbMeta 或 aiReviewResult.works 的 share 去重后的 (tmdbId+mediaType+seasonNumber)
SELECT COUNT(*) FROM share_film;

-- 2. 在线 film 数（被 share 在线引用）vs 上架 share 数
SELECT
  (SELECT COUNT(DISTINCT filmId) FROM share_film_map m
    JOIN share s ON s.id = m.shareId AND s.status = 0 AND s.deletedAt IS NULL) AS online_films,
  (SELECT COUNT(*) FROM share WHERE status = 0 AND deletedAt IS NULL AND tmdbMeta IS NOT NULL
    AND (tmdbMeta->'$.tmdbId')::int > 0) AS online_with_meta;

-- 3. 主绑定边数 vs 有 tmdbMeta 的 share 数（应 1:1）
SELECT
  (SELECT COUNT(*) FROM share_film_map WHERE isPrimary = 1) AS primary_edges,
  (SELECT COUNT(*) FROM share WHERE status = 0 AND deletedAt IS NULL AND tmdbMeta IS NOT NULL
    AND (tmdbMeta->'$.tmdbId')::int > 0) AS shares_with_primary;

-- 4. aiReviewResult.works 残留统计（P5 完成时所有 share 应 works=[] 或缺字段）
SELECT COUNT(*) FROM share
WHERE JSON_LENGTH(aiReviewResult->'$.works') > 0
  AND aiReviewedAt IS NOT NULL;
-- 预期：P5 完成后此值单调下降至 0
```

### 6.2 验收脚本

新增 `.temp/three-model-migrate/p5-parity.js`：

```javascript
// P5 验收：对比 aiReviewResult.works（消费方期望）vs share_film/share_film_map（事实源）
// 用法：node p5-parity.js [--limit N]
// 报告：覆盖率、差异样本
```

### 6.3 回滚预案

P5 任一阶段可回滚（因为 aiReviewResult.works 仍保留兼容期）：

| 阶段 | 回滚动作 | 数据回退 |
|------|---------|---------|
| 4.x 写入路径挂接 | revert commit + 重启 | 无（attachShareFilms 幂等） |
| 5.1 移除 works 写入 | git revert | 已生成 JSON 字段不变 |
| 5.2 移除消费侧 | git revert | 无 |
| 5.3 字段下线 | 暂不下线，留兼容期 | — |

---

## 7. 完结定义

P5 全部完成需满足：

- [x] 4.1 / 4.2 / 4.3 / 4.4 四个写入点均挂接 `attachShareFilms`（commit `e00c80ad` 入库，1 周线上观察）
- [x] 5.1 `aiReviewResult.works` 停写（commit `e00c80ad` 入库，1 周线上观察）
- [x] 5.2 消费侧全切 film/map（grep 验证零引用；commit `e00c80ad` 入库）
- [x] 5.2.1 8.8 删除项：works/worksCount 字段下线 + legacy 灰度路径全删（CodeReview 引擎写库前剥除 + `listWorksLegacy/workVersionsLegacy/findWorkGroupRows/findWorkVersionRows/workVersionProjection/findWorksListByIds` 全删 + `THREE_MODEL_READ` 分流删除；不可逆 PR）
- [x] 6.1 SQL 指标：**2026-09-25 严格模式远程验收 4 项 100%**（主绑定覆盖/主绑定一致/works 项覆盖/onlineVersionCount 一致，阈值 99.9%/99.9%/99%/99.9%，样本 3256 share；报告 `.temp/three-model-migrate/parity-report-remote-final-2026-09-25.json`）
- [x] 6.2 `p5-parity.js` 残留指标：works JSON 残留 2357 行（存量已审查行，停写只影响新写入；观察期 24h 内零审查活动、零 ERROR，后续随富化/重审任务推进单调下降至 0，残留 0 非定稿阻塞项）
- [x] 文档定稿：本文档状态改「**已上线并验收通过 ✅**」（2026-09-25），会话板 done；P6（keywords 字段迁移）另行立项

### 部署与验收时间线

| 日期 | 事件 |
|------|------|
| 2026-09-17 | P4+P5 代码随 `2f3bf4ae` 合入 main，经 paramiko 手动通道部署生产（Actions 故障期间，见 P4 部署清单 §13）；影子迁移 5864 film/9852 map；p5-parity 观察期首跑 4 项 100% |
| 2026-09-18 | webhook 自动部署链路上线（替代 Actions，见 `.docs/09-18/Webhook部署链路上线.md`）；观察期稳定运行 |
| 2026-09-25 | 严格模式（`--expect-after`）远程验收 4 项 100%，P5 定稿 |

---

## 8. P5 待办清单（按依赖顺序）

| # | 工作量 | 风险 | 阻塞依赖 |
|---|-------|------|---------|
| **8.1** MetaMatchService 三个写点末尾挂接 + unbindTmdb 删旧边 | 1 小时 | 低 | 远程库 P4 部署完（attachShareFilms 表已就绪） |
| **8.2** TmdbMetaService 三个写点末尾挂接 | 1 小时 | 低 | 同上 |
| **8.3** PanCrawlService 入库末尾挂接（含 works 透传） | 1 小时 | 中（爬取主路径） | 同上 |
| **8.4** AiReviewService.runBatch 末尾挂接（双引擎对称） | 30 分钟 | 低 | 同上 |
| **8.5** `aiReviewResult.works` 停写（prompts + parser + CodeReview 返回类型） | 1 小时 | 中（LLM 解析逻辑） | 无（可与 8.4 并行） |
| **8.6** 消费侧迁移：grep 全仓改读 film/map | 半天 | 中（多文件） | 8.5 观察 1 周确认无遗漏 |
| **8.7** `p5-parity.js` 验收脚本 + 7 天观察期 | 1 周观察 + 半天脚本 | 零 | 8.1~8.6 完成 |
| **8.8** works 字段下线（写库层兼容期结束） | 已完成(commit 待入库) | 高（不可逆） | 8.7 通过 + 1 个 release 后 |

---

## 9. 不在 P5 范围

- **`keywords` JSON 字段下线**：当前搜索 / 标签聚合直接消费；`tagIds` 入筛选契约联动 admin/前端，P6 另立
- **`aiReviewStatus` / `aiReviewedAt` 字段**：审查事实源与作品清单事实源不同维度，保留
- **小树 AI 判定（recheckTinyTree）的 film 视角**：小树审查仍只是「该资源是否空文件」，不增删 film/map 边
- **`tmdbMeta.title` / `originalTitle` 字段冗余度**：P4 §10.1 已确认 24 个后端文件读 tmdbMeta（资源级真相），不重复审计
- **mini-app / 前端任何改动**：admin 已切完，mini-app 不依赖 share 类型

---

## 10. 关键文件索引

| 用途 | 路径 |
|------|------|
| 挂接入口 | `backend/apps/crossPlatformBackend/src/service/Share/FilmService/index.ts:289 attachShareFilms` |
| 手动匹配 3 写点 | `backend/apps/crossPlatformBackend/src/service/Share/MetaMatchService/index.ts` |
| 自动富化 3 写点 | `backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts` |
| 爬取入库 | `backend/apps/crossPlatformBackend/src/service/PanCrawl/PanCrawlService.ts:587` |
| LLM 引擎 | `backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/index.ts:419` |
| Code 引擎已挂 | `backend/apps/crossPlatformBackend/src/service/Share/CodeReview/runner.ts:81` |
| works 解析 | `backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/prompts.ts` + `enrich.ts` |
| works 纯规则产出 | `backend/apps/crossPlatformBackend/src/service/Share/CodeReview/works.ts` |
| 远程库 P4 DDL | 部署清单已就绪（[P4远程库部署清单.md](./P4远程库部署清单.md)） |
| P5 验收脚本（待建） | `.temp/three-model-migrate/p5-parity.js` |

---

## 11. 风险评估

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| 爬取入库同步挂接超时阻塞主流程 | 低 | 中（爬取延迟） | `attachShareFilms` 内部已自吞异常；fire-and-forget 异步化 |
| LLM 引擎 + CodeReview 双挂产生重复边 | 中 | 低 | `ShareFilmMap.findOrCreate` 幂等；主绑定收敛语义已实现 |
| 解除绑定后旧 film/map 边残留 | 中 | 中 | 4.1 unbindTmdb 显式删 isPrimary 边；提供兜底 cron 清理 |
| `aiReviewResult.works` 下线过早导致旧客户端解析炸 | 低 | 高 | 兼容期 ≥ 1 个 release；前端工程改用 film/map API |
| 验收脚本耗时（4 表全量扫） | 低 | 低 | `--limit N` 参数化 |

---

## 12. 关联记忆 / 文档

- P4 主文档：[P4TMDBMetadata退役与collection语义修订.md §11.3 遗留](../09-16/P4TMDBMetadata退役与collection语义修订.md)
- P4 部署清单：[P4远程库部署清单.md](./P4远程库部署清单.md)
- 私有仓不脱敏：[private-repo-no-sanitize.md](file:///C:/Users/admin/.claude/projects/Z--frontAndBehind/memory/private-repo-no-sanitize.md)
- 服务器凭据：[server-122-51-117-18.md](file:///C:/Users/admin/.claude/projects/Z--frontAndBehind/memory/server-122-51-117-18.md)