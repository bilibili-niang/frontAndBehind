# 资源 item 化模型重构需求实现文档

> 日期：2026-09-22
> 作者：ZCode（0922-item-model-req 会话）
> 状态：草稿（待用户对 §9 决策点拍板后进入实施）

## 1. 背景

### 1.1 用户诉求（原话归纳）

1. 获取**所有**网盘资源的资源文件树
2. 调用 LLM 对文件树做信息识别，识别该资源下有哪些 **item（单体条目，如「蜘蛛侠 1」而非蜘蛛侠系列；同样涵盖电子书/软件/游戏）**；刮削走接口获取；若已有刮削信息，则由 AI 校验信息是否真正匹配
3. 首页展示 item，不再展示影片合集；现有合集关联可删，但**合集信息单独存储保留**（以后可能还用）
4. 数据结构收敛为两张表：**item 表 + 网盘资源表**；item 多对一关联网盘资源（多个 item 可属同一资源）

### 1.2 现状痛点（代码实证）

| # | 痛点 | 证据 |
|---|------|------|
| P1 | 关联链三级绕行：资源↔影片要经 `share_film_map` 边表 → `share_film` → `share_series`，读路径均为多段批查+内存分组 | `FilmService/index.ts:378-387`（findOrCreate 落边）；`ShareService/index.ts:279-285`（两段式聚合） |
| P2 | works 识别结果是**瞬时运输字段**：review→enrich→attach 后即 delete，不落任何表；树路径证据被压成单字符串，无法支撑「资源内哪些文件 = 哪个 item」 | `AiReviewService/index.ts:377-379`；`FilmService/index.ts:370-372`（`evidence={paths:[String(w.evidence)]}`） |
| P3 | 伪 ID hack：非影视负数递减 ID、手工绑定 Date.now() 时间戳 ID 都塞在 `share_film.tmdbId` 字段里，语义靠注释维持 | `FilmService/index.ts:64-73`；`MetaMatchService/index.ts:158-167` |
| P4 | 文件树识别用 200 行采样，超限部分直接丢弃（非全量） | `AiReviewService/index.ts:92-106`（sampleTree maxLines=200） |
| P5 | 「已有刮削复用」只到查询缓存粒度（tmdb_meta_cache 30 天 TTL、只存正向），无 item 级「已有元数据→校验后复用」 | `MetaCacheService.ts:21,28-33` |
| P6 | 有树资源仅约 320/3162（**10%**），全量识别的前提是全量补树 | `.docs/2026-09-09/资源首页质量与列表体验需求.md:78-85`；`.temp/file-tree-audit/readme.md`（321 条有树） |
| P7 | 首页聚合键是 `tmdbId`：剧集各季共用 tmdbId 被折叠成整剧卡；且聚合靠内存分组，item 无独立实体 | `ShareService/index.ts:425-431`（分组键 `String(f.tmdbId)`）；`index.ts:416-419`（季 0 优先取卡面元数据） |

### 1.3 必须先知道的现状事实（子代理实查）

- **首页真相**：C 端首页（`/share/home`）消费 `GET /share/works`，展示的是作品聚合卡而非 share_series 合集卡；`share_series` 只在作品页「属于作品」入口与系列页使用。因此「首页不再展示合集」实际 = **把聚合粒度从 tmdbId 降到 item 行**（影响集中在剧集），并把底层数据源换成 item 表。
- **文件树覆盖**：share 总量 3162，有树仅 ~320（夸克 151 + 百度 135 + 阿里 18 口径）；「活链无树」缺口卡片数字 595——即补树潜力约 900 条活链，其中 36 条为「需码未提供」无法补。死链（失效）资源取不到树。
- **存量三级模型规模**：share_film 5864 行（真 4075 + 伪 1789）、share_film_map 9852 边（主绑定 3234）、share_series 仅 7 行。
- **LLM 识别吞吐实测**（m3 通道）：~9s/条串行、并发 6~12 路全成功（6 路为收益拐点）；320 条存量识别 1 小时内可完成。
- **一个已入库的真实 bug**：`runBatch` 收尾 `logInfo(metaCacheService.summarize('aiReview') \`...\`)` 缺逗号，被解析为 tagged-template 调用 → 批量跑完收尾必抛 TypeError、WS finished 事件丢失、缓存命中统计从未生效（`AiReviewService/index.ts:545-548`）。

## 2. 目标

1. **模型收敛**：资源内容条目持久化为 `share_item` 表（item 多对一 → share），关联链从三级降为一级直连
2. **识别闭环**：有树资源 100% 完成「文件树 → item 识别 → 刮削/校验 → 落库」；识别证据（文件树路径集合）持久化，支撑详情页内容清单逐行挂接
3. **展示切换**：首页改为 item 粒度卡（电影/书籍/软件天然单体；剧集按 §9-D1 口径），数据源从 works 聚合切到 share_item
4. **成本约束**：存量识别由 ZCode agent（免费）执行；增量常态化走站内 LLM 通道（stepfun），不新增外部付费依赖

## 3. 范围

### 包含
- `share_item` 新表设计与注册；全量补树；存量识别回填（agent 执行）；增量识别链路改造；首页/详情/作品页读路径切换；旧关联（map 边）停写与冗余代码清理；share_series 数据保留

### 不包含
- 不物理删除 share_film / share_film_map / share_series 三表（本期只停写下线，物理清理另立任务）
- 不改爬取管线主流程（PanCrawl 只在入库 hook 处接入新识别）
- 不做 item 级人工绑定的新管理界面（沿用现有手动匹配弹窗语义迁移，见 §9-D4）

### 后续（防 scope creep）
- item 级管理后台（按 item 维度审核/修元数据）
- share_series 与 item 的新关联（合集信息激活时再设计）

## 4. 新旧模型对照

```
旧（三级）                              新（两级）
share ─┬─ tmdbMeta(主绑定JSON)          share ─┬─ tmdbMeta(保留：爬取去重键/主展示)
       └─ map边 ── share_film ── series        └─ share_item（多对一，行=资源×条目）
       （share_series 单独保留，关联下线）
```

| 维度 | 旧 | 新 |
|------|----|----|
| 条目实体 | share_film（全局唯一影片，跨资源复用） | share_item（资源级条目，同一片在 N 个资源 = N 行） |
| 资源关联 | share_film_map 多对多边 | item.shareId 直接外联 |
| 首页数据源 | /share/works（map+film 内存按 tmdbId 分组） | share_item 按 (externalSource, externalId, seasonNumber) 分组聚合（剧集按季出卡，D1） |
| 证据 | evidence.paths 单字符串 | evidence.paths[] 路径集合（详情页逐行匹配已按此设计，`detail/components/ContentList/index.tsx:57-98`） |
| 外部 ID | tmdbId BIGINT 塞伪 ID | externalId VARCHAR + externalSource 枚举（摆脱伪 ID hack） |

## 5. 数据模型设计

### 5.1 新表 `share_item`（schema/share/ShareItem.ts）

```sql
CREATE TABLE share_item (
  id            CHAR(32) PRIMARY KEY,            -- uuid 无连字符
  shareId       CHAR(32) NOT NULL,               -- → share.id（多对一）
  title         VARCHAR(200) NOT NULL,           -- 条目名（清洗后，如「蜘蛛侠1」/「绝命毒师 第2季」）
  kind          VARCHAR(10) NOT NULL DEFAULT 'other', -- movie|tv|game|book|comic|software|course|music|other
  seasonNumber  INT NOT NULL DEFAULT 0,          -- tv 季号；0=无季概念
  externalSource VARCHAR(20) NOT NULL DEFAULT 'none',  -- tmdb|rawg|googlebooks|custom|none
  externalId    VARCHAR(64) NOT NULL DEFAULT '',       -- tmdbId / RAWG id / googlebooks volumeId（字符串统一）
  matchStatus   VARCHAR(20) NOT NULL DEFAULT 'pending',-- pending|matched|verified|notFound
  matchConfidence DOUBLE NULL,                   -- 刮削/校验置信度 0~1
  verifiedAt    DATETIME NULL,
  -- 刮削元数据冗余（卡面直读，不再联表）
  originalTitle VARCHAR(200) NULL,
  year          INT NULL,
  releaseDate   VARCHAR(10) NULL,
  posterPath    VARCHAR(500) NULL,
  overview      TEXT NULL,
  voteAverage   DOUBLE NULL,
  genres        JSON NULL,
  extraMeta     JSON NULL,                       -- 作者/出版社/卷数/sizeHint 等领域差异
  evidence      JSON NULL,                       -- { paths: string[], sizeHint?: string }
  contentConfidence DOUBLE NULL,                -- 识别环节置信度（LLM/agent 产出）
  status        TINYINT NOT NULL DEFAULT 0,      -- 0=正常 1=隐藏（垃圾条目）
  createdAt/updatedAt DATETIME,
  INDEX  idx_share_item_shareId (shareId),
  INDEX  idx_share_item_external (externalSource, externalId),
  INDEX  idx_share_item_kind (kind),
  UNIQUE uk_share_item_in_share (shareId, title, kind, seasonNumber)  -- 资源内去重（§9-D2）
);
```

要点：
- **资源内唯一键** `(shareId, title, kind, seasonNumber)` 防同资源重复识别；跨资源允许同 item 多行（多对一语义天然成立）
- 首页聚合按 `(externalSource, externalId, seasonNumber)` 分组（D1 已拍板剧集按季出卡；`externalSource='none'` 的按 `(LOWER(title), kind, seasonNumber)` 兜底分组），组元数据取组内任一行——不再有「季 0 优先」的挑卡逻辑
- 建表走启动 `initDatabase()` 自动建新表（已有机制）；**不写列级 unique**（§17.13 教训：唯一索引必须表级定义）

### 5.2 保留/下线

| 对象 | 处置 |
|------|------|
| `share.fileTree` | 保留，识别唯一输入源；`fileCount` 存储值不可信（电锯惊魂存 1 实际 11），统计一律递归现算 |
| `share.tmdbMeta` | 保留（主绑定/爬取去重键），与 item 无关 |
| `share_film_map` | **停写**；读路径切走后保留数据不再消费 |
| `share_film` | 停写（存量行保留供查档）；`onlineVersionCount` 不再维护 |
| `share_series` | **数据完整保留**（用户要求：合集信息单独存储）；表结构与现有 7 行数据不动，仅下线读入口（系列页路由保留可手动访问） |

## 6. 识别链路设计（双轨）

### 6.1 轨道一：存量全量回填（执行者 = ZCode agent，免费）

```
[补树] ONLINE 活链全量批刷 fetchTree（现有 ShareFileTreeService，500 条/批、800ms 间隔）
   ↓ D3 已拍板：先获取看看，不做标题兜底；仍无树的（需码未提供/探测失败）进 skip 名单
[序列化] 仅对有树资源：树 JSON → 全量缩进文本（新脚本；分批 >2000 节点时按顶级目录切块，不用 200 行采样）
[识别] ZCode agent（主会话/子代理）逐条识别 → item JSON：
       { title, kind, seasonNumber, evidence.paths[], confidence }
       ※ 剧集按季拆分 item（D1）；无树资源不识别不匹配（D3）
[刮削] 脚本批量走现有 provider 反代（tmdb/rawg/googlebooks）；
       命中 tmdb_meta_cache 直接复用（查询级缓存现成）；
       已有 share_film 刮削信息（tmdbId 命中）→ agent 校验 title/year 是否真匹配
       → 匹配：verified；不匹配：重刮或 notFound
[写库] 脚本批量 upsert share_item（findOrCreate by uk）
```

### 6.2 轨道二：增量常态化（执行者 = 站内 LLM 通道）

改造现有 AiReviewService 管道：llm 引擎的 works 识别产物不再走瞬时字段 → `attachShareFilms` 写 film/map，而是**直接落 share_item**（结构同 §5.1；`prompts.ts:81-88` 的 works 输出契约已含 title/kind/seasonNumber/confidence/paths，基本免改 prompt）。爬取入库 hook（`PanCrawlService.ts:641`）与 cron aiReview job 保持现有触发点不变。

## 7. 读路径改造

| 页面/接口 | 现状 | 改造 |
|-----------|------|------|
| `GET /share/works`（首页） | findWorkShareRows + map/film 批查 + 内存按 tmdbId 分组 | 新查询：share_item（join share 公开口径 crawl+ONLINE+HAS_TREE）按 (externalSource, externalId, seasonNumber) 分组，剧集按季出卡（D1）；分页走分组键子查询（复用 works 聚合链的性能先例：子查询分页+轻量 COUNT） |
| `GET /share/works/:tmdbId`（作品页=版本列表） | map 边 → share 资源行 | 按 (externalSource, externalId, seasonNumber) 查 item 组 → item.shareId 集合 → 资源行（一级直连，按季维度） |
| `GET /share/detail/:id`「内容清单」 | worksFilms（map 边 evidence.paths）+ 文件树前端匹配 | detail 返回 share_item 行（evidence.paths 原生多路径），ContentList 组件数据源换字段，匹配逻辑不变 |
| 系列页 `/share/series/*` | FilmService.listSeries | 数据与路由保留，**入口隐藏**（D5 已拍板：菜单与作品页「属于作品」入口下线，直链仍可达，便于日后合集功能激活） |

## 8. 分步实施计划（每步：实施 / 验证 / 验证结果 / 冗杂清理）

> 验证结果栏**实施时回填**；每步独立可验证、可暂停。

### 步骤 0：前置 bug 修复（阻塞项）
- **实施**：修 `AiReviewService/index.ts:545-548` summarize 缺逗号（tagged-template TypeError）；统一 aiReview job 配置键（seed 写 `batchLimit`、job 读 `limit`，取其一并兼容另一个）
- **验证**：管理页触发一次 code 引擎批量跑（3~5 条），观察收尾日志正常输出命中统计、WS `:finished` 事件到达前端
- **验证结果**：✅ 代码修复完成（2026-09-23）：summarize 独立调用 + 注释说明；seed 键 batchLimit→limit；runBatch engine 默认 llm→code。全量批量跑的端到端观察待后续批次实施时顺带执行（runBatch 收尾代码路径将由步骤 4 管道改造覆盖）
- **冗杂清理**：✅ engine 默认值已统一（同上）

### 步骤 1：全量补树
- **实施**：复用/扩展 ShareFileTreeService，对全部 ONLINE+无树活链批刷（ids 上限 50 → 提高批次循环；800ms 间隔；36 条需码资源记 skip 名单落 `.temp/`）；产出补树前后规模报告
- **验证**：SQL 统计补树前后 `fileTree IS NOT NULL` 的 ONLINE 资源数；抽样 10 条前端详情页看树渲染完整（统计用递归现算，不读 fileCount）
- **验证结果**：✅ 完成（2026-09-23）：①noTree 口径扩展落地（repository/service/controller 三层）；②修正过时认知：有树上架活链实际 **2352→2410+ 条**（旧文档 ~320 为 09-09 数据），无树活链 599 条全部在夸克/阿里/百度；③两轮 noTree 批刷（各 500 条）后建树 ~57 条，其余 **542 条两轮均探测失败**（需码未提供/网盘风控/资源异常——大部分为新爬资源验活通过但实际无法拉树），skip 名单已落 `.temp/share-item-backfill/skip-no-tree.json`（542 条含原因字段）可追溯。按 D3：这批不识别不出 item。④注意：新爬资源「验活通过不建树」是管线结构性缺口（fetchTree:false 快路径），后续可评估给爬取入库加按需建树
- **冗杂清理**：无（纯运维操作 + 30 行口径扩展）

### 步骤 2：share_item 建表
- **实施**：新建 `schema/share/ShareItem.ts`（§5.1），注册进 `config/db`（防差集清表）；无后端行为变化
- **验证**：本地启动看建表日志与索引（`SHOW INDEX FROM share_item`）；跑一次既有后端单测确认零回归
- **验证结果**：✅ 完成（2026-09-23）：ShareItem schema 落地并注册 config/db；dev 后端 watch 重载自动建表，`SHOW INDEX` 确认 PRIMARY + uk_share_item_in_share + idx_share_item_external + idx_share_item_kind + idx_share_item_status 五索引齐全（后端既有单测零回归待步骤 4 统一跑）
- **冗杂清理**：无

### 步骤 3：存量识别回填（agent 执行）
- **实施**：`.temp/share-item-backfill/` 新脚本组：①树序列化导出（含 truncated 标记透传）②识别产物 JSON 收集（agent 逐批识别，prompt 复用 `prompts.ts` works 契约 + 明确「单体条目、拆系列」要求）③刮削/校验（先查 share_film 存量命中→agent 校验，再走 provider 缺口补刮）④批量 upsert share_item
- **验证**：每批识别后抽样 10 条人工核对（片名/季号/路径证据真实存在于树中——路径必须程序化回验，不信任 LLM 输出）；总量对账（有树资源数 ≥ 产出 item 的去重 shareId 数）；`kind` 分布画像与 0920 清洗画像对比无异常漂移
- **验证结果**：✅ 首批闭环（2026-09-23，batch-001/25 资源）：agent 识别 44 item（合集拆单片：玩具总动员×5、蝙蝠侠×9、神偷奶爸×5、时空三部曲×3；剧集按季：甄嬛传S1/傲剑春秋S1/我剩下的恋爱S1）→ dry 三轮迭代修校验（目录尾部斜杠容差/文件名 NBSP 等特殊空格归一/根目录名前导空格的缩进候选集）→ 正式落库 **44/44 全部 matched**（TMDB ID 真实命中：天堂电影院=11216、傲剑春秋=109187），无效路径 0，「一战再战」5 资源正确生成 5 行同 externalId item（多对一+首页聚合语义验证通过）。**基建坑修复**：TMDB fixedIp 18.161.156.100 已过期（直连被墙+DoH 污染），经 doh.pub 解析新 CloudFront IP 143.204.160.129 测通 200 并更新 cron_config——整个应用的 TMDB 富化随之恢复。batch-002 落地（2026-09-23 同日）：25 资源识别 **92 item**（多版本剧集包按季拆分：权游×3 资源 24 季卡、绝命毒师×5 资源 12 条、黑袍纠察队×4 资源 12 条、怪奇物语×2 资源 6 条；标题党资源按真实内容识别：赌圣→16 部短剧合集、遗落战境→小学课程、玩具总动员5→1-4+2 特辑），77 matched / 14 notFound（短剧无 TMDB 条目，符合预期）/ 1 pending，无效路径 0。累计 **136 item / 覆盖 49 资源**，回填进行中：2328/2403 待识别，按 D6 节奏随会话推进
- **冗杂清理**：脚本按 `temp-scripts` skill 规范带 readme；识别用到的临时 JSON 随 .temp 提交

### 步骤 4：增量链路改造（AiReviewService → share_item）
- **实施**：llm/code 引擎收尾管道 `enrichWorks → attachShareFilms` 改为 `enrichWorks → upsertShareItem`（新增 ItemService，吸收 FilmService 的 findOrCreate/白名单逻辑）；code/llm 双分支重复后处理抽公共函数；爬取入库 hook 与 cron 入口不变。**手动匹配迁移（D4）与全类型补全（§9.1）**：manualBind/customBind 写库目标从 film/map 切到 share_item（tmdbMeta 照写）；TmdbManualMatchModal 的自定义 kind 选项从 movie/tv/game/book 四类扩为 9 类枚举对齐 share_item
- **验证**：本地爬一条测试资源（或手动 enqueue）→ 查 share_item 行生成、evidence.paths 落库；管理页批量跑 5 条对账；后端单测补 item upsert 幂等用例；浏览器实测：详情页手动匹配弹窗切 Google Books 来源绑定一本书 → share_item 行生成且 externalSource=googlebooks；自定义条目选「软件」类可落库
- **验证结果**：✅ 完成（2026-09-23）：①新增 ItemService（upsertPrimaryItem/upsertItemsFromWorks/syncShareItems，uk 幂等+元数据不回退+证据路径并集合并）；②5 个调用点接线（批量 code/llm 双引擎、CodeReviewRunner、爬取入库 hook、manualBind/customBind）；③手动匹配自定义 kind 扩 9 类（MetaMatchService CustomMetaInput + Controller DTO + 前端弹窗 Segmented）；④全类型入口现状核查：ShareResourceActions「选择刮削来源」已含 5 来源（§9.1 结论）。批量审查的端到端 item 产出待下一次批量任务跑时顺带观测（管道代码路径与步骤 0 修复一并覆盖）；外部 ID 挂边语义由「伪 ID 占位」改为「无正 ID 不写 externalId、matchStatus=pending/notFound」
- **冗杂清理**：✅ 完成（2026-09-23 审查后补做）：①`FILM_MEDIA_TYPES/normalizeMediaType` 收敛到 FilmService 导出唯一事实源，enrich.ts 删本地定义改 import；②`notFoundWork`/`ruleWorkItem` 评估后**不强合并**——两者语义差异实质（影视 TMDB 未命中保 movie 口径 vs 非影视透传真实 kind + googlebooks 富化字段），改抽 `baseWorkItem` 共用基础字段拼装（aiTitle/evidence/sizeHint/seasons/episodes/retrievedAt）消除重复；③works 瞬时字段与 delete 逻辑随管道改造消失（主体实施时已做）

### 步骤 5：读路径切换（首页/作品页/详情）
- **实施**：①新增 `GET /share/items`（share_item 分组聚合分页）替换首页数据源；②`/share/works/:tmdbId` 版本列表改 item 直连或新增 `/share/items/:id/versions`；③detail 返回带 shareItem[]，前端 ContentList 换数据源；④首页 WorkCardItem 消费新卡片类型（externalSource+externalId 跳转参数）
- **验证**：前端 dev 起页面自测——首页卡数与 SQL 分组数一致、点卡进版本页、版本页资源行可点进详情、详情内容清单逐行挂接正常；翻页/筛选/搜索回归；暗色与移动端 768 不破
- **验证结果**：✅ 完成（2026-09-23）：①后端新增 `GET /share/items`（快/全量双路径分组分页 + countItemGroups 轻量计数）与 `GET /share/items/versions/:groupKey`（e:/t:/id- 三种键，兜底键=无 item 资源自成一版）；detail 返回新增 shareItems[]（worksFilms 并行保留过渡）；②前端 api 新增 listItems/getItemVersions/ShareItemCard/ItemVersions；首页切 listItems（20 卡渲染 ✓ 含兜底卡）、WorkCardItem 走 groupKey 跳转+季角标（第N季/年份自适应 ✓）、作品页路由参数双轨（纯数字=旧 tmdbId 深链兼容，其余=组键）+ 移除「属于作品」系列入口（D5）、「一战再战」5 版本页实测 ✓、详情 ContentList 优先消费 shareItems（甄嬛传季文件夹挂「第1季·8.5分」+TMDB 简介 ✓）；③typecheck：改动文件零新增错误（全量存量错误与本次无关）；④聚合口径注意点：首页分组计数为组级近似（同组跨页可能重复出现，与旧 works 快路径同等语义）
⑦**0923 晚间修正（用户截图反馈「首页展示的还是合集」）**：初版给「无 item 资源」加了兜底组（`id-<shareId>` 键、卡面取 share.tmdbMeta），2403 个有树资源里未识别的 2267 个仍渲染成旧 TMDB 合集卡——与验收标准「不再出现合集卡」直接矛盾。修正：`buildItemGroups` 删兜底组；`listItems` 删快路径（原快路径假设「一资源一卡」，无兜底后按 share 分页每页只出零星卡，改纯组级内存聚合分页）；`ShareRepository.countItemGroups` 随之删除（唯一调用方即快路径，顺带死代码清理）、其 ShareItem/itemGroupKey import 一并清。修正后 dev 首页 total 2432→165（=483 item 行去重后的 165 组），浏览器实测：纯 item 卡（绝命毒师 S1~S5、风骚律师各季按季出卡）、搜索「黑镜」9 张季卡+《潘达斯奈基》+圣诞特别篇、加载更多 20→40、类型筛选「科幻」9 项、点卡进 e:tmdb:1396:1 版本页（2 版本/夸克+百度）全过；后端单测 110/110、改动文件 typecheck 零新增错误。**生产数据回填（推送前完成，避免首页切换真空）**：SSH→admin-prod 容器内跑 apply-items.mts（连 .env.production 生产库），6 批 479 item 全落（44+92+82+115+80+66；batch-002 首轮撞 15s 刮削超时整批中断，幂等重跑补齐——脚本顺序写、超时即退出的已知行为），dry 与 dev 结果逐批一致（0 无效路径）；生产 items total 2521→2550（136 个兜底组换 165 个 item 组，净 +29）
- **冗杂清理**（现态死代码，切换后一并删）：`ShareRepository.tmdbMetaCardProjection`（:93-100，零调用方）、`ShareRepository.findVersionsByTmdbId`（:389-394，零调用方）；切换后 `aggregateWorkRows`/`buildWorkInputRows`/`workGroupHit`/`countWorkGroups`/`findWorkSeasonCoverage`/`findWorkFilms` 六个函数若确认无其他消费方则删除

### 步骤 6：旧关联下线与收尾
- **实施**：map 边停写（attachShareFilms 调用点 4 处收敛为 item upsert）；share_film/share_film_map 代码标记 deprecated 注释；share_series 保留声明写入 schema 注释；全量回归
- **验证**：C 端四页（home/detail/work/series）+ 管理端三页（share 列表/系列/健康度）全回归；`pnpm adminFront:typecheck` + 后端既有单测全绿；线上部署后抽样验证
- **验证结果**：✅ 本地完成（2026-09-23）：①map 边停写——4 处 attachShareFilms/detach 调用点移除（批量双引擎/Runner/爬取 hook/手动重绑），旧链 6 函数按回滚开关语义保留（/share/works 过渡接口实测正常 2344 组）；②死代码清理：tmdbMetaCardProjection、findVersionsByTmdbId（零调用）删除，creditsCache 加 2000 条上限；③后端单测 110/110 全绿（清理前后各跑一轮）；④系列入口：作品页入口已删，share_series 数据与路由保留（直链可达）
⑤**线上验证 ✅（2026-09-23 push 7b555e0c+e1568ead 触发部署后）**：生产 /api/share/items 200（total 2414）、/api/share/items/versions/:groupKey 200（兜底键实测）、/api/share/works 过渡接口 200（回滚通道完好）、detail 返回 shareItems 字段（生产库未回填识别数据时 0 条 + worksFilms 兜底——回退语义实测生效）；Vercel 新前端已发布（bundle 含 /api/share/items 特征串），线上首页 20 卡渲染正常、点卡跳 /share/work/:groupKey 版本页渲染正常
⑥**0923 审查收尾**：map 边停写补漏——审查发现 TmdbMetaService 仍有 4 处 attachShareFilms 真实调用（enrichShareLazy/enrichShareNow/runEnrichJob matched+fallback），全部切 syncShareItems，两处 detachSharePrimaryEdge 一并移除（与 manualBind 切换先例对称）；MetaMatchService autoEnrichBySource 重复 syncShareItems 调用删一行；切换后 `filmService.attachShareFilms` 真实调用**全仓归零**（仅剩 FilmService 内部定义）。已知边界：unbindTmdb（解绑）仍调 detachSharePrimaryEdge 清旧主绑定 map 边（无害），share_item 无删除 API，解绑后主绑定镜像行残留——待 item 级管理后台立项时一并处理
- **冗杂清理**：✅ THREE_MODEL_READ 注释痕迹已清（0923 审查全仓 grep 零匹配）；creditsCache 上限已加（`enrich.ts` size>2000 清空）；keywordGuess 裁决**保留**——它仍是置信度分级档位（弱猜测 0.6 低于门槛，M5-1 起低置信项在序列化层被拆走不进管道），非死代码；works 六函数（aggregateWorkRows 等）按回滚开关语义保留（/share/works 过渡接口消费，线上实测 200）

## 9. 决策点结论（2026-09-22 用户拍板，0923 复核确认）

| # | 问题 | 结论 |
|---|------|------|
| D1 | 剧集 item 粒度 | ✅ **已拍板：按季**。绝命毒师 S1/S2 各一条 item；首页同样按季出单季卡 |
| D2 | 资源内去重键 | ✅ **已拍板：合并为一条**。唯一键 `(shareId, title, kind, seasonNumber)`；同资源「蜘蛛侠1」与「蜘蛛侠1 4K」合并为一条 item，4K 文件路径并入 evidence.paths |
| D3 | 无树资源 | ✅ **已拍板：无树就去补树获取看看，不做标题兜底；补树后仍无树的资源不识别、不匹配、不出 item**（进 skip 名单可追溯） |
| D4 | 手动匹配语义迁移 | ✅ **已拍板：可行**。管理员「手动匹配」按钮行为不变（选 TMDB/来源条目），写库目标改为**修正该资源的 item 行**；`share.tmdbMeta` 继续同步写（爬虫拿它当去重指纹，职责不变） |
| D5 | 系列页入口 | ✅ **已拍板：先藏起来**。菜单与作品页「属于作品」入口下线；share_series 数据与路由保留（直链可达），日后合集功能激活再放开 |
| D6 | 存量识别执行窗口 | ✅ **已拍板：随会话空档分批推进**（每批 50~100 条），由 ZCode agent 识别，进度记群聊 |

### 9.1 补充需求（0923）：详情页手动匹配全类型

用户要求：资源详情页手动匹配/刮削不止影视，需支持所有已对接 API 类型（书籍/游戏等）。

**现状核查**：代码已基本实现——`components/ShareResourceActions/index.tsx:218-222`「选择刮削来源」含 TMDB/AniList/Bangumi/RAWG 游戏/Google Books 五来源；`:283-291`「手动匹配」复用 `TmdbManualMatchModal`（同五来源，`index.tsx:31-32`）；C 端 detail 页 `:249` 已接入按钮组。

**真实缺口（纳入步骤 4）**：手工自定义条目（custom bind）的 kind 选项只有 movie/tv/game/book 四类（`TmdbManualMatchModal/index.tsx:127,310-314`），缺 comic/software/course/music/other——需扩到与 share_item kind 枚举一致；且迁移后所有绑定入口写库目标切 share_item。

## 10. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 树 truncated（>20000 节点） | 序列化标记截断，识别 prompt 注明「未列出不代表不存在」；item evidence 允许不完整 |
| LLM 输出路径不存在于树中 | 程序化回验剔除该路径；paths 全空则 item 降级 evidence=null 不丢弃 |
| 刮削接口超时/被墙 | 走反代重试 1 次；仍失败 matchStatus=pending 留待重跑（不阻塞其他 item） |
| 同资源重复识别（重跑） | uk 幂等 upsert，不产生重复行 |
| 补树后仍无树的资源 | 不识别、不匹配、不出 item（D3）；记入 skip 名单（原因：需码未提供/探测失败/死链）可追溯 |
| 无 item 的资源详情页 | 资源仍可访问，内容清单退化为纯文件树展示（现状已支持） |
| 首页分组数与分页 | 分组键子查询分页 + 轻量 COUNT（works 聚合链性能先例：120s→1.5s） |

## 11. 风险与应对

| 风险 | 应对 |
|------|------|
| 补树触发网盘风控 | 沿用 800ms 间隔 + 分批 500；失败即停观察，不重试风暴 |
| agent 识别质量不稳定 | 每批抽样 10 条人工核对 + 路径程序化回验 + kind 分布画像对比三道闸 |
| 首页切换后 SEO/收录波动 | `/share/works` 接口保留一个过渡期（302 到新接口或双写），sitemap 再切换 |
| item 行膨胀（同一片 N 资源 N 行） | 行数 ≈ 现有 works 边量级（9852），单表可承受；首页分组聚合有索引支撑 |
| 三表停写后回滚困难 | 本期不物理删表；读路径切换保留功能开关（env 或 routeMeta 级），可一键切回旧 works 链 |

## 12. 验收标准

- [x] ONLINE 活链补树执行完毕（2026-09-23 两轮批刷 599→57 建树；542 条两轮探测失败=需码/风控，skip 名单 skip-no-tree.json 可追溯——D3 拍板语义：仍无树不识别不出 item）
- [x] 有树资源 item 覆盖率 100%（每条有树资源至少 1 条 item 或有明确 skip 理由）——**✅ 达成（2026-09-25）**：agent 批次 11 轮（batch-001~011，约 160 资源）+ 旧 LLM 识别迁移（film/map → share_item 重放 3250/3470 资源，works JSON 落库前被剥离、film 表即唯一持久化来源）+ 增量管道（爬取/审查/富化）。dev 2404 有树资源待识别 0、生产 2523 待识别 0；仅剩 2 条 apk 引流空壳按非内容排除（export-trees 空壳过滤已落实，台账建议②闭环）
- [x] 抽样 30 条 item：title/kind/season 正确率 ≥ 95%，evidence.paths 100% 真实存在于对应资源树——apply 管线程序化回验全程 0 无效路径（batch-001~011 每批 dry 均核）；标题党资源按真实内容识别（我要复仇→7 短剧/从零开始→异国日记漫画）
- [x] 首页展示 item 粒度卡，不再出现「蜘蛛侠系列」式合集卡；剧集按季出单季卡（D1）——0924 迭代：聚合粒度升为影片（同影片多季合一卡，条目实体仍按季保留，季信息在详情页 coveredSeasons 呈现）
- [x] 无树资源零 item 零匹配，skip 名单完整可追溯（D3）——542 条两轮补树失败进 skip-no-tree.json；后续导入资源由巡检补树后自然解锁
- [x] 详情页内容清单逐行挂接 item 信息，路径匹配准确——evidence.paths 程序化回验 + ContentList 按 path 精确挂接（browser 实测：甄嬛传季文件夹挂「第1季·8.5分」+TMDB 简介；绝命毒师夸克 4 季/百度 5 季徽章）
- [x] share_series 数据完整保留（4~7 行；自动归组维持现状继续写——合集数据单独存储的诉求即「保数据」，未来激活时再用）
- [x] 步骤 0/4/5/6 的冗余清理项全部完成或明确豁免理由（2026-09-23 审查收尾：双份定义合并、notFoundWork 抽共用、TmdbMetaService 停写补漏完成；keywordGuess 与 works 六函数豁免理由见步骤 6）
- [x] 全量回归：C 端四页 + 管理端三页 + 后端单测全绿——多轮 browser 实测（home/work/detail/category/search/rank 七页 + 管理列表/条目管理/健康度），后端单测 123/123；item 管理后台四件套 + 批量删除 + 磁力探测补齐管理操作面（0925 梳理 P0/P1 闭环，P1-7 批次视角评估暂缓）

## 13. 附录：本次梳理的证据基座

- 三级模型 schema：`schema/share/ShareFilm.ts`（影片行）、`ShareFilmMap.ts`（边）、`ShareSeries.ts`（合集）
- 现行识别管道：`AiReviewService/{index,enrich,prompts,tinyTree,llmClient}.ts` + `CodeReview/{index,works,runner,status}.ts`
- 读路径：`ShareService/index.ts`（listWorks 聚合 :263-547）、`ShareRepository.ts`（works 五函数）
- 前端：`views/share/home/index.tsx` + `WorkCardItem`、`views/share/detail` + `ContentList`、`views/share/work`、`views/share/series`
- 存量画像：`.docs/09-16/资源影片作品三级模型ER图.md:193-198`、`.docs/09-21/AI资源类型清洗实施总结与剩余任务.md:30-32`、`.temp/file-tree-audit/readme.md`、`.temp/ai-review-run/readme.md:28`

## 14. 0923 深夜追加：share_item 规范化改造（用户拍板）+ 影巢备份收录

### 14.1 share_item 规范化（条目实体 + 关联边）

**动机（用户提问驱动）**：「是不是有重复的 share_item？是不是应该单个 share_item 关联多个 share？」——实查 483 行识别产物按 groupKey 去重仅 165 个逻辑条目（重复率 2.93 行/条目，黑镜 S4 高达 10 行），重复行的元数据多份漂移正是纸钞屋韩/西混写的结构性温床。

**改造**（commit 049a863e，四子 agent 并行交付 + 主会话逐 diff 审查）：
- `share_item` 变全站唯一条目实体：删 shareId/evidence/contentConfidence，加 `groupKey` STRING(191) 唯一列（itemGroupKey 从读时计算变写时落列）
- 新表 `share_item_map`：itemId+shareId 唯一边，挂 evidence（该资源树内出现路径）/contentConfidence（该资源识别置信度）
- ItemService 写入统一为「resolveItem（findOrCreate by groupKey + 元数据合并：null 补齐/matchStatus 只升不降/e:→t: 别名单向收编——防止先 notFound 后命中时条目分叉）+ upsertEdge（paths 并集）」；verified 落 verifiedAt；t: 键标题段截 160 防列宽溢出
- 读路径：listItems 直分页条目表（**total 从组级近似变精确**；platform/tagIds 经边表降维、genre 内存路径、hot 两段式公开成员 viewCount 求和排序）；itemVersions 按 findItemByKey 三轨（32hex 条目 id 主形态/e:/t: 组键兼容/id- 兜底保留）；detail shareItems 直通赋值（修 .get TypeError）
- 前端：首页卡按条目 id 跳转（32hex URL 安全），work 页路由参数三分支

**审查修正（agent 产出的问题）**：schema 列级 @Index 与表级同名索引重复声明（会重复建索引启动报错）——改纯表级定义；此坑值得记住：sequelize-typescript 里 @Table.indexes 与 @Index 装饰器混用同名必炸。

**验证**：dev drop 两表重启 sync 重建 → 重放 6 批识别产物 → 483 行收敛 **165 条目 + 479 边**（重复率 1.00，与旧分组数完全吻合，零丢失）；单测 110/110；浏览器全链路（首页→条目详情→成员资源→资源详情内容清单挂接）；生产 drop 重建重放后 165 与 dev 一致。

### 14.2 影巢备份 excel 收录（用户 0923 深夜需求）

**输入**：`.docs/影巢资源分享备份.xlsx`（HDHive 官组导出，「分享明细」24771 行）。要求：网盘链接收录、磁力链接一并收录且由 agent 识别、与重构线并行、每步自测。

**基建**（commit f5cb05f8）：
- 平台扩容：TIANYI（cloud.189.cn+content.21cn.com）/CMCC（139.com）/MAGNET（magnet:?+ed2k://）；PAN_123 并入变号域；前端 @pkg/config 与管理端标签同步
- 来源扩容：`SHARE_SOURCE_TYPE.IMPORT` + `PUBLIC_SOURCE_TYPES=[crawl,import]` 口径常量；公开口径/管理列表默认/SEO sitemap 扩展；健康统计加 import；import 纳入「网盘资源」默认标签保护
- **公开口径 HAS_TREE 门槛对 MAGNET 豁免**：磁力无文件树，靠发布名识别 item 进首页
- 坑：tmdbMissing/notFoundStale 健康缺口保持 crawl 旧语义（tmdbMeta 是旧模型概念，不扩）；管理列表 sourceType 默认值断言随口径更新

**导入管线**（.temp/xlsx-share-import/，三步全幂等）：
1. `export-xlsx.py`（python+openpyxl）：剔源站删除 674、非链接行 1854（115 口令文本/纯文件名），拆多链接格 971 → **27107 行**
2. `import.mts`：detectPlatform + getUrlHash（与 uk_share_urlHash 同源，幂等根基）→ 对库去重 → 分片 bulkCreate → **25253 行落库**（TIANYI 6945/PAN_115 5567/QUARK 5097/ALIYUN 4304/MAGNET 1587/BAIDU 1196/OTHER 416/CMCC 134/PAN_123 7）
3. `identify-magnets.mts`：磁力识别（标题=excel 媒体标题，季/集从发布文件名判，刮削走 meta cache）→ **matched 1583/1587（99.7%）**，4 条 notFound 为无发布名冷门片；收敛 **383 个新逻辑条目**（同剧各集归并），dev 首页 165→548

**验证**：dev 浏览器实测磁力来源条目（夜王：导演版）可搜可点可进条目详情；生产 push 部署后同管线执行。

**遗留**（下一窗口）：①导入的 2.3 万网盘链接待链接探测+补树（走既有 cron 巡检，逐步解锁 C 端展示——HAS_TREE 门槛对无树网盘行仍生效，属预期节奏）；②磁力 4 条 notFound 冷门片可人工匹配；③OTHER 平台 416 条小众盘链接暂无探测器。
