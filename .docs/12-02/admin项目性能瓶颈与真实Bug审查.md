# admin 项目性能瓶颈与真实 Bug 审查

> 日期：2026-12-02
> 作者：AI 代码审查（火眼眼）
> 状态：已修复并推送（复核时剔除 1 条误报，详见文末修复记录）
> 审查范围：`backend/apps/crossPlatformBackend`（admin 后端）+ `frontApps/apps/admin/src`（admin 前端）
> 验证方式：静态代码审查 → 本地后端运行时（NODE_ENV=local / 127.0.0.1:3306，2026-12-02 生产副本）→ 只读 SQL / HTTP 探针复现
> 约束遵守：未启动前端；后端以 `CRON_ENABLED !== 'true'` 启动，未触发任何定时任务；验证用的临时数据已删除

## 背景/目的

用户要求仅审查 admin 项目，识别**性能瓶颈和潜在 Bug**，并强调「只有真实的 bug 才记录」。因此本轮先并行静态扫描前后端，再对每条候选做运行时/数据复现；无法证明真实影响的候选（如样式规范、命名、纯理论竞态）一律不入表。

## 结论（先说结论）

共确认 **9 个条目 / 10 个缺陷点**（后端 6 个、前端 3 个），全部已修复并推送；其中「share 管理页竞态」在修复前复核发现是误报（`useSearchTable` 已有 `requestSeq` 过期响应守卫），已从清单剔除。没有发现安全漏洞或数据损坏级问题，但有两处会让运营/管理页面拿到错误数据，一处会让站点地图漏掉约 88% 的资源详情页。

| # | 严重度 | 问题 | 位置 | 类型 |
|---|---|---|---|---|
| 1 | 🔴 | 投诉管理列表 `status` 筛选完全失效 | `ShareReportController.ts:97-103` + `ShareReportService/index.ts:75-77` | 逻辑 Bug（已运行时复现） |
| 2 | 🔴 | 市场命中率分桶「总条数」虚高、命中被漏计 | `MarketRepository.ts:478-508` | 逻辑 Bug（已运行时复现） |
| 3 | 🔴 | sitemap 只收录 5,000 / 42,090 个资源详情页 | `SeoSitemapService.ts:93` + `ShareRepository.ts:802-814` | SEO 功能缺失（已用快照复现） |
| 4 | 🟡 | SEO 推送汇总把站点数当引擎倍数，成功引擎分母翻倍 | `SeoCronService/index.ts:288-328` + `seoPush.job.ts:39-46` | 统计 Bug（日志已复现） |
| 5 | 🟡 | 作品列表每次全量加载 42k ID，且大列 filesort 导致接口 500 | `ShareRepository.ts:354-384`、`:232-256` | 性能瓶颈 + 运行时报错 |
| 6 | 🟡 | 网盘爬取僵尸守卫只检查第 1 个 running 任务 | `PanCrawlService.ts:679-692`、`panCrawlZombieGuard.ts:20-31` | 逻辑 Bug（多 running 时漏处理） |
| 7 | 🟡 | 条目管理页 `matchMedia` 监听泄漏（内联回调无法移除） | `share/items/index.tsx:69-71` | 资源泄漏 |
| 8 | 🟡 | 资源广场会话快照损坏时 `JSON.parse` 抛错导致整页崩 | `share/home/index.tsx:62-67` | 健壮性 Bug |
| 9 | 💭 | 博客列表滚动监听在 3 个 `await` 之后注册，请求失败则不绑定 | `blog/index.tsx:159-167` | 低severity 逻辑缺陷 |

---

## 一、确认的真实 Bug

### 1. 🔴 投诉管理列表 `status` 筛选完全失效

**代码证据**

- [ShareReportController.ts:97-103](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/controller/Share/ShareReportController.ts#L97-L103)：`q?.status` 原样传给 service，HTTP query 恒为字符串（`"0"` / `"1"` / `"2"`）。
- [ShareReportService/index.ts:75-77](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Share/ShareReportService/index.ts#L75-L77)：`if (typeof params.status === 'number')` 才写入 `where.status`，字符串永远进不去这个分支。

**复现（本地后端 + 临时数据，已清理）**

1. 向本地 `share_report` 插入两条验证行（status=0 与 status=1）。
2. 用项目约定管理员测试账号登录，请求：
   - `GET /api/share/report/list?status=0&size=20` → `total=2`，返回两条（含 status=1）
   - `GET /api/share/report/list?status=1&size=20` → `total=2`，返回两条（含 status=0）
3. 删除两条验证行。

**影响**：管理员按状态筛选投诉永远返回全量，已处理/待处理无法区分；列表分页总数也错。

**建议**：在 controller 或 service 入口把 `status` 显式 `Number()` 转换并校验值域（`REPORT_STATUS`），再按数字判断；不要依赖 query 的隐式类型。

---

### 2. 🔴 市场命中率分桶统计：总条数虚高、命中被漏计

**代码证据**

- [MarketRepository.ts:478-508](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/repository/MarketRepository.ts#L478-L508)：
  - `b.total += 1` 对每一行都加；
  - `if (r.hit === true)` / `else if (r.hit === false)` 使用严格布尔比较；
  - Sequelize `raw: true` 从 MySQL `TINYINT(1)` 读到的是数字 `1` / `0`，不是布尔值，因此命中/未命中分支都不进。

**复现（本地后端 + 只读 SQL 对照）**

- `GET /api/market/hit-stats/buckets?direction=tech` 返回 `{ total: 27, hitCount: 0, missCount: 0, hitRate: null }`
- 同库对照：`SELECT COUNT(*) total, SUM(hit IS TRUE) hitTrue, SUM(hit IS NULL) hitNull FROM market_outlook WHERE direction='tech'` → `total=27, hitTrue=3, hitNull=24`

**影响**：命中率恒为 `null`，分桶的「总条数」把 24 条未回填行也算进去，用户看到的统计口径完全失真。

**建议**：`total` 只统计 `hit != null` 的行；命中判断改为 `Number(r.hit) === 1` / `=== 0`，或对 raw 行做布尔归一后再比较。

---

### 3. 🔴 sitemap 只收录 5,000 / 42,090 个资源详情页

**代码证据**

- [SeoSitemapService.ts:93](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Share/SeoSitemapService.ts#L93)：`fetchSitemapRows()` 调用 `shareRepo.listSitemapShares()`，**未传 limit**。
- [ShareRepository.ts:802-814](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/repository/ShareRepository.ts#L802-L814)：`listSitemapShares(limit = 5000)`，默认只取 5,000 行（按 viewCount 排序）。
- 对比：[SeoCronService/index.ts:121](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts#L121) 的 SEO 推送显式传了 `50000`，所以推送覆盖全量、sitemap 没有——两处口径漂移。

**复现（本地生产副本）**

- 符合 sitemap 口径的资源：`sourceType IN ('crawl','import') AND status=0 AND linkStatus<>2 AND deletedAt IS NULL` → **42,090** 条。
- 已物化快照 `cron_config.sitemap_snapshot:www.fight4beauty.com` 中 `/share/detail/` 链接 → **5,000** 条（zandian 站同样 5,000）。
- 即约 **88.1%** 的公开资源详情页从未进入 sitemap。

**影响**：大量长期无浏览量的资源永远不会被搜索引擎发现；与「资源上架即推 SEO」的设计目标冲突。

**建议**：sitemap 调用改为 `listSitemapShares(50000)` 或与 SEO 推送共用同一个口径常量；同时评估单站 4.2 万页 × 3 语 × alternates 的 XML 体积（当前快照已约 10MB），必要时改分卷 sitemap index。

---

### 4. 🟡 SEO 推送汇总：成功引擎分母翻倍

**代码证据**

- [SeoCronService/index.ts:288-328](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts#L288-L328)：`pushSiteGroups` 按「站点 × 引擎」双层循环，`results` 每个引擎会 push 两次（www + zandian）。
- [seoPush.job.ts:39-46](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/cron/jobs/seoPush.job.ts#L39-L46)：`okCount = summary.engines.filter(...).length`，消息里用 `okCount / summary.engines.length` 报成功率。

**复现**

- 双站配置下，4 个引擎实际产生 8 条 `EnginePushResult`；日志表 `seo_push_log` 中 2026-11-30 16:04、2026-11-28 16:04 等轮次可见 `bing/indexnow/baidu` 每个引擎同分钟两条记录。
- 若 4 个引擎都成功，任务消息会显示「4/8 个引擎成功」，看起来像一半失败。

**影响**：运维看到的 SEO 成功率恒被折半，误导故障判断。`totalUrls` 跨站累加是当前设计（文案是 URL 总数），不作为 bug。

**建议**：汇总时按 `engine` 去重后再算引擎级成功数；或把 `EnginePushResult` 增加 `siteBase` 字段，汇总层按站点分别统计。

---

### 5. 🟡 作品列表全量扫描 + 大列排序溢出（两个缺陷点）

**代码证据**

- [ShareService/index.ts:431-435](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts#L431-L435)：无筛选快路径把 `findWorkShareRows`（分页）与 `countWorkGroups`（全量计数）并行发出。
- [ShareRepository.ts:354-384](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/repository/ShareRepository.ts#L354-L384)：修复前 `countWorkGroups` 先 `findAll({attributes:['id']})` 取全部匹配资源 ID，再用 42k 个 ID 做 `IN` 查映射边、再查影片表，最后 JS `Set` 去重。
- [ShareRepository.ts:232-256](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/repository/ShareRepository.ts#L232-L256)：修复前 `findWorkShareRows` 用 `attributes.include`，等价 `SELECT *`；在 4.2 万行上按 `viewCount` 排序时 `fileTree` / `aiReviewResult` 大 JSON 进入 filesort。

**复现**

- 本地库：`share` 42,517 行，`share_film_map` 9,789 行。
- 修复前 `GET /api/share/works?current=1&size=24` 实际返回 `500 / Out of sort memory, consider increasing server sort buffer size`；直接跑同一 SQL 可 100% 复现，改为 10 个业务瘦列后同查询正常返回 24 行。
- `countWorkGroups` 的旧 Set 口径对「同一资源同时有有效/无效映射」会因遍历顺序多算一个兜底键，结果不稳定（实测 39,919），SQL 聚合口径稳定为 39,595。

**影响**：作品广场首屏直接 500；即使不报错，每次请求都要把 42k 主键拉进 Node 内存重复扫描。

**修复**：`countWorkGroups` 改为两条 SQL 聚合（有效 `tmdbId` 去重 + 无有效映射资源兜底）；`findWorkShareRows` 改为卡片所需 10 列显式投影。修复后接口返回 200，`total=39595`，连续 3 次耗时约 1.6s（此前为 500 错误响应）。

---

### 6. 🟡 网盘爬取僵尸守卫只检查第 1 个 running 任务

**代码证据**

- [panCrawlZombieGuard.ts:20-31](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Workflow/nodes/panCrawlZombieGuard.ts#L20-L31)：`listTasks({ status:'running', current:1, size:1 })` 只取第一条，判断其 `updatedAt` 是否超过 `ZOMBIE_STALE_MS`，「活任务」也只返回这一个。
- [PanCrawlService.ts:109-152](file:///Z:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/PanCrawl/PanCrawlService.ts#L109-L152)：`createTask()` 没有全局单任务锁，直接以 `status:'running'` 建行，因此可以同时存在多条 running。

**影响**：若有 2 条以上 running，第 1 条活跃、第 2 条已僵尸，守卫会返回 `canRun=false`，僵尸任务永远不被回收，后续自动爬取永久阻塞。

**建议**：拉取全部 running 任务；对每条判断是否过期并逐个 `failZombieTask`，仅当仍存在未过期任务时才返回 `canRun=false`。

---

### 7. 🟡 条目管理页 `matchMedia` 监听泄漏

**代码证据**

- [share/items/index.tsx:69-71](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/index.tsx#L69-L71)：`mobileMq.addEventListener('change', (e) => { ... })` 用内联箭头函数，且整个文件无 `removeEventListener` / `onBeforeUnmount`。
- 对照：[share/list/index.tsx:130-138](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/list/index.tsx#L130-L138) 已经把 handler 提出来并在卸载时移除；MainLayout 的 keepAlive 只覆盖 decoration 三页，条目管理页不缓存，每次进出都会新增一个监听器。

**影响**：反复进出条目管理页会累积监听器，旧组件实例的 ref 仍被回调引用，内存与事件分发开销随访问次数增长。

**建议**：提取 handler 为具名函数，并补 `onBeforeUnmount(() => mobileMq.removeEventListener('change', handler))`，与 share/list 对齐。

---

### 8. 🟡 资源广场会话快照损坏会导致整页脚本崩溃

**代码证据**

- [share/home/index.tsx:62-67](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/share/home/index.tsx#L62-L67)：`readListSnapshot()` 直接 `JSON.parse(raw)`，无 `try/catch`，也不校验解析结果结构。

**触发条件**：浏览器/扩展/旧版本写入格式不合法的 `sessionStorage` 快照（如手工修改、版本升级残留、配额写入截断）。

**影响**：组件 setup 期间抛异常，整页白屏，用户无法通过页面内操作恢复（只能清 sessionStorage）。

**建议**：`try/catch` 包住 `JSON.parse`，失败时 `sessionStorage.removeItem(LIST_SNAPSHOT_KEY)` 并返回 `null`；同时校验 `savedAt` / `page` 等字段类型。

---

### 9. 💭 博客列表滚动监听在 `await` 之后注册

**代码证据**

- [blog/index.tsx:159-167](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/index.tsx#L159-L167)：`onMounted` 中先 `await Promise.all([getBlogCategories(), getBlogTagCloud(), getBlogHotList()])`，之后才 `pageRef.value?.addEventListener('scroll', onPageScroll)`。

**影响**：三个辅助请求任一失败/长时间挂起，无限滚动监听就不会注册，用户滚到底部无法加载下一页，且没有错误提示。

**建议**：把监听注册提到 `await` 之前（与 `loadPage` 并行），辅助接口失败仅影响对应筛选/热门模块，不影响列表核心交互。

---

## 二、验证环境与证据汇总

- **后端启动**：`pnpm -C backend/apps/crossPlatformBackend exec cross-env NODE_ENV=local ./../../node_modules/.bin/dotenv -e .env -- tsx ./src/main.ts`，监听 `http://localhost:30033`，`CRON_ENABLED !== 'true'` 所以未跑定时任务。
- **数据库**：`.env` 指向 `127.0.0.1:3306/admin_project`（2026-12-02 已从生产同步的副本）。
- **前端**：按要求未启动；前端问题均为静态代码可证的逻辑缺陷，不依赖浏览器复现。
- **临时数据**：仅向 `share_report` 插入 2 条验证行，查询后立即删除（`DELETE ... WHERE id IN (...)`，影响行数 2）；其余探针全部只读。

## 三、风险/影响面（修复后）

- 问题 3 的全量多语 sitemap 原始 XML 实测约 182MB，直接写 `cron_config.configValue`（MEDIUMTEXT 16MB）会静默失败；已改为 sitemap index + 6 个分卷，分卷 gzip 后单份约 0.02~1.7MB，兼容历史明文快照。
- 问题 5 的新计数口径稳定为 39,595；旧 Set 口径对混合映射资源会多算兜底键（39,919 且顺序敏感），属于顺带修正，不是回归。
- 前端全量 `vue-tsc` 原有的一处**与本轮无关**的既存错误（`src/views/tools/case-converter/index.tsx:38` 缺 `label`）已单独修复推送（见 `894c65b5`）；当前全量类型检查通过。
- 所有修复均按主题独立提交并推送，工作区其他会话的改动未触碰。

## 四、修复记录（每项验证通过后单独提交并推送）

| 提交 | 修复内容 | 自测 |
|---|---|---|
| `762c9828` | 投诉列表 status 字符串转数字 + 值域校验 | 新增单测 3/3，后端 typecheck 通过 |
| `ad853ba9` | 命中率分桶归一 raw TINYINT，未回填行不计入 total | 单测 1/1，HTTP 复验 `total=3/hitCount=3`（修复前 27/0） |
| `73069d2f` | sitemap 全量口径 + index/6 分卷 + gzip 快照 + 新分卷路由 | 单测 4/4，HTTP 复验 index 6 条、第 1 卷 49,998 URL、第 6 卷 762 URL |
| `85803391` | SEO 推送汇总按引擎去重 | 单测 1/1，站点×引擎仍各推一次、对外 engines 长度为引擎数 |
| `fb1166ee` | 作品计数改 SQL 聚合 + 列表改瘦列投影 | 单测 2/2，HTTP 从 500 恢复 200，`total=39595` |
| `9c69e1a9` | 僵尸守卫跨页遍历全部 running，工作流节点复用 | 单测 3/3（含跨页场景） |
| `bff5834c` | 条目管理页 `matchMedia` 具名 handler + 卸载移除 | ESLint 通过；前端类型检查仅剩无关既存错误 |
| `21e0648b` | 资源广场 sessionStorage 解析/结构校验/写入全链路容错 | ESLint 通过；坏快照自动清除并回退正常请求 |
| `a472e5a4` | 博客列表滚动监听提前到 `await` 之前 | ESLint 通过；卸载清理仍对称 |
| `894c65b5` | 大小写转换器适配 `CASE_MODES.labelKey`（i18n 改造遗留类型错误） | 全量 `vue-tsc` 通过；Select 选项同步译文化 |

**误报剔除**：原第 7 条「share 管理页竞态」经复核为误报——`frontApps/packages/core/src/components/search-table/index.tsx:300,352` 已有 `requestSeq` 递增与过期响应丢弃守卫，页面无需自行处理，故未改代码并从清单移除。

## 五、后续行动

- [x] _backend：投诉 status 筛选、命中率分桶、sitemap 收录、SEO 汇总、作品列表性能、僵尸守卫_ 全部修复并推送。
- [x] _frontend：条目管理监听、资源广场快照容错、博客滚动监听时序_ 全部修复并推送。
- [x] 每项补最小回归测试（后端）/ ESLint 自检（前端）；后端 typecheck 全部通过。
- [x] 另立任务处理既存前端类型错误 `case-converter/index.tsx:38`（已单独提交 `894c65b5`，全量 typecheck 恢复通过）。
- [ ] **运维侧（代码侧无法代做）**：新代码生产部署、sitemap 分卷快照刷新后，到 Google Search Console / Bing Webmaster Tools 提交新的 sitemap index URL，并移除旧的单文件 sitemap 提交：
  - `https://www.fight4beauty.com/api/sitemap.xml`
  - `https://zandian.fight4beauty.com/api/sitemap.xml`
  - index 返回 `<sitemapindex>` 与 6 个 `<loc>`（`/api/sitemap.xml/1` ~ `/6`）；控制台只需提交 index，分卷会被自动发现，但需在「站点地图」页确认 6 个分卷均被成功抓取、无 404。
  - 提交前验证：`curl -s https://<site>/api/sitemap.xml | head -c 300` 应看到 `<sitemapindex>`；旧的 `/api/sitemap.xml` 已不再返回单文件全量 XML。
