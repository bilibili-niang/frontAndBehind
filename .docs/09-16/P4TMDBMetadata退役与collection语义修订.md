# P4 tmdbMeta 退役 与 collection 语义修订

> 日期：2026-09-16
> 作者：0916-three-model（Claude Code 会话，基于与用户的设计讨论）
> 状态：**设计修订（待评审拍板，未实施）**
> 配套：[资源影片作品三级模型需求.md §8 P4](./资源影片作品三级模型需求.md) · [ER 图](./资源影片作品三级模型ER图.md)

---

## 1. 为什么修订

P0~P3 三级模型上线后做了 P4 启动前的一轮 TMDB collection 语义梳理，发现**之前对 collection 的理解错了**：

| 之前理解 | 实际 TMDB 语义 |
|---------|---------------|
| "蜘蛛侠是 4 个合集归一个站内作品" | 4 个 collection 各是独立作品（托比三部曲、超凡两部曲、荷兰弟、动画宇宙）——站内应是 4 个独立 series |
| "一级 collection 可挂多部子作品" | collection.parts 是该 collection 内的多季/多部，**一部 IP 一个 collection** |
| "tv 不属于合集" | tv 详情接口**也会**返回 belongs_to_collection（如《权游》可能在"史诗剧"集合里），多数 tv 不在合集但有 |

**修正结论**：

- 一部作品（用户视角）= 一个 TMDB collection = 一行 `share_series`
- `share_series` 与 TMDB collection 是 **1:1**（不是 1:N）
- `share_series.tmdbCollectionIds`（当前 JSON 数组）**应改为** `share_series.collectionId`（单值 INT）
- `share_film.collectionId`（刚加的列）= 该季/部所属 collection 的 id；movie + tv 都会填；季行继承整剧行的 collectionId

---

## 2. 修正后的三层 ↔ TMDB 映射

| 我们的层 | 表 | TMDB 对应 | 关系 |
|---------|----|-----------|------|
| 作品 | `share_series` | TMDB collection | **1:1**（每部作品 = 一个 collection） |
| 影片 | `share_film` | collection.parts[].id（tv）或 `/3/movie/{id}`（movie） | **多:1**（多季 → 一个 collection） |
| 资源 | `share` | 网盘分享链接 | **多:N:1** via `share_film_map` |

collection.parts 才是"季"的真正来源——汇齐后同 collection 的多个 part 自动归到同一个 series，这正是需求 D6「TMDB 合集 1:1 自动建系列」的语义。

---

## 3. 数据模型修订清单（对照 ER 图重画相关字段）

### share_series（修改）

```diff
- tmdbCollectionIds  json  null  // 旧：JSON 数组存多个 TMDB 合集 id
+ collectionId        int   null  // 新：单值 TMDB collection id；1:1 关系（标准 INT 不够大则改 BIGINT）
+ collectionName      varchar(200) null  // 新：冗余展示字段，避免联表拉 TMDB
- source enum('tmdb' | 'auto' | 'manual') default 'tmdb'  // 保留
```

### share_film（修改）

```diff
+ collectionId  int  null  // 新：季/部所属 collection id（tv 季行继承整剧行；movie 仅主行有值）
+ collectionName varchar(200) null  // 同上冗余
```

---

## 4. 当前进度（2026-09-16 收工时）

| 阶段 | 状态 | commit |
|------|------|--------|
| **P0** 三表建模 + 影子迁移 | ✅ 完成 | `652eb787` |
| **P1** 富化采集 + 写入打通 | ✅ 完成 | `8b077c83` |
| **P2** 读路径灰度 + 系列页 | ✅ 完成 | `413e917a`, `4de84bc9` |
| **P3** 管理端归组 UI + 自测 | ✅ 完成 | `7580a5fb`, `1409117f` |
| **P4** tmdbMeta 退役与 collection 语义修订 | ⏳ **待拍板** | 本文档 |

**当前分支**：`share/three-model-p4`（从 P3 commit 切出）
**本地库状态**：
- 三表已建（share_series 7 行 / share_film 5864 行 / share_film_map 9852 边）
- **未生效改动**：本机 `ShareFilm.ts` model 加了 collectionId/collectionName 两列（typeorm 已声明，数据库**未同步建列**）—— 本文档确认前回滚
- 远程库（122.51.117.18）**零改动**

---

## 5. P4 待办清单（拍板后执行）

| 子项 | 工作量 | 风险 | 阻塞依赖 |
|------|-------|------|---------|
| **5.1** 回滚未拍板的 model 改动 | 5 分钟 | 零 | 无 |
| **5.2** 修正 `share_series` 模型：`collectionId` 单值替换 `tmdbCollectionIds` 数组 | 1 小时 | 中（migration 改造+多处读路径改） | 5.1 |
| **5.3** 修正 `share_film`：加 `collectionId/collectionName` + 富化时同 tmdbId+mediaType 同源写（不只是 seasonNumber=0） | 2 小时 | 低（model + 富化器两处） | 5.1 |
| **5.4** 改 D6 自动归组（`syncSeriesFromCollections`）：按单值 collectionId GROUP BY，每个 collection 自动建一个 series | 1 小时 | 中（影响 P3 已合并的逻辑） | 5.2 |
| **5.5** 写回填脚本（本地一次性）：从 share.tmdbMeta.collectionId 回填到 share_film.collectionId（按同 (tmdbId, mediaType) 扩到所有季行） | 30 分钟 | 低 | 5.3 |
| **5.6** 读路径迁移：把"读 tmdbMeta 拿 poster/year"换成"join share_film_map + share_film"（workVersions/adminDetail 等） | 1 天 | 中（多文件） | 5.5 |
| **5.7** 写入路径迁移：FilmService.attachShareFilms 与富化器双写 film 后停写 share.tmdbMeta | 半天 | 中 | 5.3 |
| **5.8** 观察期 + 1~2 周后 DROP COLUMN tmdbMeta / fileTree | 30 分钟 | 高（不可逆） | 5.6 + 5.7 |

> ⚠️ **5.8 已于 2026-09-17 拍板修订**：fileTree 移出 DROP 清单、tmdbMeta 整列不再退役（职责收窄），
> 详见 §10 执行记录。

当前在做的是 **5.1**（准备回滚），后续按你拍板的优先级推进。

---

## 6. 推荐推进顺序（按风险递增）

1. **5.1** 回滚未拍板改动（当前正在做）
2. **5.2 + 5.3** 数据模型修订（一并做：share_series 单值化 + film 加列）
3. **5.4** D6 自动归组改写（影响最大的逻辑改动，单独一次）
4. **5.5** 回填脚本
5. **5.6 + 5.7** 读写路径迁移（最耗时，分批做）
6. **5.8** 观察期 + DROP

---

## 7. 拍板决策点

### D7：`share_series` 与 `share_film` collectionId 的关系

| 选项 | 含义 |
|------|------|
| a. series 表存 `collectionId`（单值）+ film 表也存 `collectionId`（冗余加速） | 当前推荐：单写责任在 series，film 是冗余展示 |
| b. 只在 film 表存 `collectionId`，series 表按 film.collectionId GROUP BY | 单一事实源；但 series 表的元数据（poster/name）需要 JOIN 多个 film 取 |
| c. 两表都不存 collectionId，用 SQL 视图按 film 实时聚合 | 性能最差；不推荐 |

### D8：自动归组触发时机

| 选项 | 含义 |
|------|------|
| a. 爬取入库即富化 → 富化拿到 collectionId 即归组 | 实时；与当前 attachShareFilms 路径一致 |
| b. 定时任务（每 N 小时扫）全量重归 | 漏掉了可恢复；消耗资源 |
| c. a + b 双轨 | 推荐：实时归组 + 定时补漏 |

---

## 8. 不在 P4 范围

- 远程库同步（与本地库迁移分阶段推进，本期不动远程）
- D5 首页维度切换决策（待你拍板后单独做）
- D6 自动归组的人工合并工具（P3 已做基础，本期不做增强）

---

## 9. 完结定义

~~当 5.8 完成（远程库 + 本地库的 share.tmdbMeta / share.fileTree 都 DROP，且所有 reader 切到 film 表），本任务结题。~~
**已修订（2026-09-17 拍板，见 §10）**：完结定义改为「作品视角读路径全量切三级表 + parity 验收通过」，
tmdbMeta / fileTree 均保留（职责收窄，不再退役）。

---

## 10. 2026-09-17 拍板执行记录（冗余字段审查后定稿）

> 触发：用户要求审查本次长任务涉及数据表的冗余字段。授权「从长远和工程化角度决定，不要怕麻烦」。
> 审计脚本：`.temp/three-model-migrate/audit-columns.js`（列盘点 + 数据分布）、`parity-works.js`（读迁移双跑验收）。

### 10.1 各字段终局决议

| 对象 | 决议 | 依据 |
|------|------|------|
| `share.fileTree` | **保留，移出 5.8 DROP 清单** | C 端详情页文件树展示、聚合 HAS_TREE 公开口径、$.fileCount 投影、ShareFileTreeService 探测任务全压在它上面；film/map 无等价物（evidence.paths 只是识别证据摘要） |
| `share.tmdbMeta` 整列 | **保留，不再退役；职责收窄为「资源级主绑定 + 管线工作集」** | 24 个后端文件在读：爬取管线（titleMatcher/PanCrawl/TmdbIngest 去重键）、审查引擎（匹配基线）、健康检查、补货、follow；三级表承接的是「作品视角」，资源级绑定语义不可替代 |
| `share.tmdbMeta.collectionId/collectionName`（JSON 键） | **已无读者**；唯一消费链是 attachShareFilms 搬运到 film.collectionId，refreshFilmMeta 直连 TMDB 后该链可彻底替代 | 本地库 0 行携带；不单独动，随管线演进自然消亡 |
| `share.tmdbMeta.manualMatched`（JSON 键） | **本轮已清理**：4 处读取统一改 `share.manualMatch` 列（列是 JSON 键的严格超集：62 vs 38，错位 0），MetaMatchService 停写 JSON 键，接口字段删除 | 数据零回退 |
| `aiReviewResult.works`（作品清单 JSON） | **保留**：它是 attachShareFilms 的运行时输入（审查管线产物 → film/map 的源头），不是纯冗余；瘦身前提是匹配管线直写 film/map，属管线重构议题（P5 另立） | 审计报告初判「完全重叠」不成立，予以纠正 |
| `share_film.collectionId/collectionName`、`onlineVersionCount`、`share_series.collectionName` | 保留（D7 方案 a 设计内冗余加速） | — |

### 10.2 5.6 读迁移：作品视角已全量切三级表（本轮完成）

- **works 聚合列表**：新增 `findWorkGroupRowsViaMap`（share LEFT JOIN map/film 一把出），分组/组元数据/组间排序全走三级表；genre/year/keyword 改为**组级筛选**（作品自身影片命中才入列）——legacy 的「主绑定命中」会让多作品合集串组（genre=动作 296→387 中含 legacy 漏掉的真动作组，语义修正）。
- **workVersions**：归属 + 头元数据 + 逐资源季覆盖全走 film/map（`findWorkVersionRowsViaMap` + `findWorkFilms` + `findWorkSeasonCoverage`），资源行投影不再携带 worksList/tmdbMetaCard 两个 JSON 投影。
- **口径开关反转**：`THREE_MODEL_READ=legacy` 为逃生门（回旧 JSON 口径），默认 map。（**注：P5-8.8 已下线 legacy 路径,逃生门不存在;紧急回退 = git revert + restart**）
- **Parity 验收**（11 works 组合 + 8 版本样本，legacy 基线 vs map 实测）：
  - versions 8/8 完全一致；
  - 无筛选浏览（hot/平台/标签）**组键集合完全相等**，仅同 viewCount 平局的相邻顺序抖动（legacy 平局序取决于 works JSON 数组序，本质任意）；
  - 评分小数位漂移 = film 表经 TMDB 刷新后与 JSON 旧值的数据级差异，非逻辑差异；
  - genre/year/keyword 总数变化为组级筛选语义修正（见上）。
- **部署顺序⚠️**：远程库三表（share_series/share_film/share_film_map）为 0 行，必须先同步 P4 DDL + 跑影子迁移（migrate.js）再部署本口径，否则线上作品页为空。（**注：P5-8.8 后回滚方案变更为 git revert + restart,THREE_MODEL_READ=legacy 不再可用**）

### 10.3 5.7 撤销

原「停写 share.tmdbMeta」不再执行：管线以 tmdbMeta 为资源级工作集（去重键/审查基线/富化产物），
停写即断管线。tmdbMeta 与三级表的职责边界以此为准：**资源级真相在 tmdbMeta，作品级真相在三级表**。

---

## 11. 2026-09-17 前后端字段对齐审查 + 系列状态管理补全

### 11.1 字段对齐审查结论（删/改/增三类）

- **已删字段**：`tmdbCollectionIds` 全仓零残留；`tmdbMeta.manualMatched` 唯一漏网读者
  `TmdbManualMatchModal` 已补修（改读 `share.manualMatch` 列）。
- **结构变更**：WorkCard / WorkVersion / WorkVersions 与 map 口径响应逐字段吻合（WorkCard 类型补声明
  后端已返回的 `coveredSeasons`）；系列 6 接口 zod 入参与前端类型逐字段一致。
- **新增字段**：`collectionId/collectionName`（series/film）管理端与 C 端消费端全部就位；
  mini-app 无 share 类型依赖不受影响。
- **存量同源 bug 顺带修复**：`rank()` 榜单读 `tmdbMeta?.rating`（字段不存在恒 null，2026-09-15 修
  作品卡时漏了榜单），改 `numOrNull(voteAverage)`，实测恢复返回评分。

### 11.2 系列状态管理补全（本次修复）

**问题**：`series.status`（0=上架/1=下架）此前无任何写路径，且 `listSeries` 对公开/管理端共用
`where status=0`——系列一旦下架（只能直改库）在两端同时消失，管理端无法恢复。

**修复**：
1. `FilmService.listSeries` 增加 `includeOfflined` 参数；管理端列表放开，公开口径维持仅上架。
2. 新增 `POST /api/admin/share/series/:id/status`（body: `{ status: 0|1 }`）——系列状态唯一写入口。
3. `getSeriesDetail`（公开）对下架系列返回 null（详情页 404），防绕过列表直链访问。
4. 管理端系列页：新增「状态」列（上架/已下架 Tag）+ 每行「上架/下架」操作按钮；
   `SeriesCard` 类型补 `status` 字段。

### 11.3 备注

- §10 执行与 §11 审查实际跨 2026-09-16 深夜至 09-17，统一以 09-17 为定稿日期。
- 遗留：远程库 P4 DDL + 影子迁移 + 部署（须先于读口径代码上线）；works JSON 瘦身（P5 管线重构议题）。
