# 电子书修复 QA 独立验证报告

> 日期：2026-12-02
> 验证人：严过关（QA）
> 对象：电子书未识别治本修复（commits `a30c2ea1` / `69dcb294` / `16b54bf9` / `6379cdd8`，HEAD `b4834067`）+ 存量 notFound 修复脚本（`.temp/notfound-book-fix/`）
> 约束：**全程未连接生产库**（122.51.117.18:23303 网络不通），未修改任何业务代码或脚本；所有验证为本地只读/纯内存。
> 关联：[根因文档](./线上资源未识别根因-书籍误走TMDB.md) · [脚本规格](./存量notFound修复脚本设计.md) · [脚本 readme](../../../.temp/notfound-book-fix/readme.md)

---

## 〇、结论先行

| 判定项 | 结论 | 说明 |
|---|---|---|
| **是否可以 push** | ✅ **可以**（附条件） | 治本代码 + 脚本代码测试全绿、逻辑正确。**但 P1-1（双连接断言时序）强烈建议在 push 前一并修复**；若不修，须作为 Known Issue 由 team-lead 明确接受。 |
| **是否可以执行存量写回** | ❌ **不可以** | 三个硬阻断：①生产库网络不通；②P1-1 防呆缺陷未修；③规格 §5 要求的 dry-run 抽检 / 单条写回前后对比 / 备份**一项都未执行**。 |

一句话：**代码质量过关、可以合入；生产写回禁止启动，须先完成本报告第七节的检查清单。**

---

## 一、测试矩阵与结果

独立执行，未采信工程师报告。命令均在 `backend/apps/crossPlatformBackend` 下执行。

| # | 测试项 | 命令/文件 | 用例数 | 通过 | 失败 |
|---|---|---|---|---|---|
| 1 | 治本入库分流单测 | `book-ingest-routing.test.ts`（cross-env NODE_ENV=test dotenv -e .env -- tsx --test） | 16（3 suites） | 16 | 0 |
| 2 | 存量脚本单测 | `../../../.temp/notfound-book-fix/fix-notfound-book.test.mts`（tsx --test） | 21（5 suites） | 21 | 0 |
| 3 | 类型检查 | `cd backend && pnpm adminBackend:typecheck`（tsc --noEmit） | — | ✅ 通过 | 0 |
| 4 | 回归：文本相似度 | `unit/utils/textSimilarity.test.ts` | 7 | 7 | 0 |
| 5 | 回归：AI 审查标题 | `unit/service/ai-review-work-title.test.ts` | 8 | 8 | 0 |
| 6 | 回归：多源搜索 | `unit/service/searchAll.test.ts` | 2 | 2 | 0 |
| 7 | 回归：图片反代 | `http/share-image-proxy.test.ts` | 1 | 1 | 0 |
| 8 | 回归：僵尸链守卫 | `unit/service/pan-crawl-zombie-guard.test.ts` | 3 | 3 | 0 |
| 9 | **QA 独立对抗用例** | 自建临时脚本（已删除），直接调 core.mts 纯函数 | 13 | 13 | 0 |

**合计：70 项用例全部通过，失败 0。** 治本 16/16、存量 21/21、回归 21/21、QA 独立 13/13。

对抗用例（工程师单测未覆盖、我补充验证）：书籍源自身查无行排除、纯格式串 no_query、纯数字书名可查、坏行容错、done:false 跳过、同库同 host 拦截、非回环本地拦截、retrievedAt 深拷贝隔离、CLI 双 flag 报错、命中 meta 源错配拒绝、tmdbId=0 拒绝、guard 同名通过 / 无关拒绝。

> 覆盖缺口：仓库内**没有 proxy-signer 的独立单测**（全库检索仅发现 `http/share-image-proxy.test.ts` 覆盖图片反代路径）。proxySigner 变更不正确性无法由现有测试证明，仅经 `share-image-proxy` 间接回归。

---

## 二、边界审查逐条结论

### 2.1 三态写库

| 审查点 | 结论 | 证据 |
|---|---|---|
| matched 写 share + share_item/map 是否同事务 | ✅ 是 | `writeMatched` 里 `beginTransaction` → share UPDATE → item upsert → 查旧边 → edge upsert → rebind → `commit`；任一异常 `rollback` 且不落进度（`fix-notfound-book.mts:100-127`）。 |
| affected !== 1 是否回滚 | ✅ 是 | `buildShareUpdateSql` WHERE = `id + title快照 + notFound='true'` 三条件，`:105` 校验 `affectedRows!==1` 抛错，`:124` rollback。并发/标题变更均不会误写成功。 |
| not_found 是否只刷 retrievedAt | ✅ 是 | `refreshRetrievedAt` 深拷贝原 meta 仅覆盖 `retrievedAt`（`core.mts:191-195`）；`buildRetrievedAtUpdateSql` 只 SET `tmdbMeta, updatedAt`，**不含 metaMatchStatus**（`:263-272`）；不写 item/边。QA 独立验证深拷贝不共享引用通过。 |
| not_found 不动 status / aiReviewStatus | ✅ 是 | SQL 中无这些列；三态均不触碰 status / aiReviewStatus / manualMatch / deletedAt。 |
| failed 是否零写库 | ✅ 是 | failed 分支只 `markDone` 写本地 JSONL 进度/报告，无任何 DB 操作（`:216-225`）。 |
| 源异常是否会被误判成"查无" | ✅ 存量脚本严格区分 | `resolveBookMeta`：`errors.length>0` → `failed`（零写库），只有全部源正常响应且无候选过守卫才 `not_found`（`core.mts:178-187`）。QA 对抗用例验证源错配/tmdbId=0 拒绝。 |
| 治本路径的语义差异 | ⚠️ 可接受但有副作用（见 P3-1） | `enrichForIngest` 全源异常时返回 `buildNotFoundMeta` 写 notFound 占位，不阻塞入库——这是刻意的降级，但源异常期入库的书会被标记 notFound 且不在 metaEnrich（unmatched）队列。 |

### 2.2 命中判定

| 审查点 | 结论 | 证据 |
|---|---|---|
| 要求正 ID | ✅ 是 | `isBookHitMeta` 要求 `Number(meta.tmdbId) > 0`（`core.mts:103`），QA 验证 tmdbId=0 被拒。 |
| source ∈ {googlebooks, douban} | ✅ 是 | `isBookHitMeta(meta, source)` 要求 `meta.source === source`，且 source 只来自 `BOOK_SOURCES`；QA 验证源错配被拒。 |
| mediaType = book | ✅ 是 | `isBookHitMeta` 校验 `mediaType==='book'`；捞数阶段 `resolveBookMeta` 只取 `mediaType==='book'` 的候选（`core.mts:153`）。 |
| guardFirstHitByTitle 守卫 | ✅ 是 | `acceptBookCandidate` 复用真源 `guardFirstHitByTitle`（互相包含或 dice≥0.3），不过则继续下一候选、最多 5 条（`core.mts:113-123,145-176`）。QA 验证同名通过/无关拒绝。 |
| posterPath 空仍算命中 | ✅ 规格明确接受 | `isBookHitMeta` 不校验 posterPath，规格 §2.3.5 与单测均确认（豆瓣 suggest 无封面属正常）。副作用见 P3-2。 |
| 会不会把影视误改成书 | ✅ 风险很低 | 四重收窄：①捞数 SQL 限定 `tmdbId=0 + notFound + mediaType='movie' + source='tmdb'`；②标题强信号（书名号 AND 电子书格式）；③JS 侧 `isEligibleBookRow` 同口径复核；④命中 meta 必须 `mediaType='book'`。影视标题（无书名号/无格式后缀）进不来。 |

### 2.3 安全

| 审查点 | 结论 | 证据 |
|---|---|---|
| initDatabase 恒指向本地回环 | ⚠️ 配置正确时成立，**但防呆时序有缺陷（P1-1）** | `initDatabase()` 用 sequelize，读 `process.env.DATABASE_HOST`，当前 `.env` = `127.0.0.1:3306`。但双连接断言在 `initDatabase()` **之后**执行。 |
| DB_DROP_UNREGISTERED=false | ✅ 是 | `:152` 显式设 `process.env.DB_DROP_UNREGISTERED='false'`（覆盖 dotenv），`database-check.ts:72` 据此直接 return，未注册表清理关闭。 |
| 独立 mysql2 只读 .env.development | ✅ 是 | `prod = readDbCfg('.env.development', false)`（`:155-161`），host=`122.51.117.18:23303`；local 读 process.env（.env 注入）。两者分离。 |
| 启动双连接 host 断言是否有效 | ⚠️ 逻辑正确但**位置错误** | `assertProdLocalDistinct` 逻辑本身正确（QA 验证同库同 host、非回环本地均被拦截），但在 `initDatabase()` 之后才跑（详见 P1-1）。 |
| dry-run / force 互斥 | ✅ 是 | `parseCliArgs` 要求二者恰好其一，否则 `error` → `exit(2)`；QA 验证双 flag 报错。 |
| `.dryrun` 进度隔离 | ✅ 是 | `suffix = opts.dryRun ? '.dryrun' : ''`，四类文件（progress/report/live/summary）全部带后缀，dry-run 不污染正式进度。 |
| 按 id 精确 UPDATE 的 WHERE 是否够严 | ✅ 是 | `WHERE id=? AND title=? AND JSON_EXTRACT(tmdbMeta,'$.notFound')='true'`，主键 + 读时标题快照 + notFound 三条件，`affected!==1` rollback。 |

### 2.4 治本分流

| 审查点 | 结论 | 证据 |
|---|---|---|
| 非书路径行为完全不变 | ✅ 是 | `enrichForIngest` 非书分支仍 `tmdbMetaService.enrichByTitle(keyword)`，返回 `{meta, route:'tmdb', source}`；`PanCrawlService` 仅把兜底调用从 `enrichByTitle` 换成 `enrichForIngest`（`:520`），影视标题单测验证 TMDB 零变化。 |
| 单源异常吞掉不阻塞入库 | ✅ 是 | 每源 try/catch 仅 warn 续跑（`MetaEnrichService/index.ts:320-330`），全异常返回 notFound 占位，`persistResource` 外层还有一层 try/catch 兜底（`:519-525`）。 |
| cleanBookQuery 空串后 no_query 守卫 | ✅ 生效 | `searchAndFetch` 首行 `if (!title) return null`（`:336`），两源均零调用后写 notFound 占位；`cleanBookQuery` 对无有效字符返回空串（单测 + QA 验证）。注意治本路径返回的是 notFound 占位而非 failed——见 P3-1。 |
| 文件树兜底判书 | ✅ 是 | `classifyTree(tree)==='book'` 时也走书籍源，单测验证"标题无书名号但树以电子书为主仍按书分流"。 |

### 2.5 断点续跑

| 审查点 | 结论 | 证据 |
|---|---|---|
| 进度 JSONL 格式 | ✅ 合理 | `{id, done, outcome, detail, at}`，三态都落行，`loadDoneIds` 忽略坏行与 `done!==true`（`core.mts:360-372`），QA 验证坏行容错、done:false 跳过。 |
| failed 是否被误标 done | ⚠️ 设计如此，非漏洞 | failed 也 `markDone(done:true)`，默认跳过，需 `--retry-failed` 重试——readme/规格均明示。同源异常会重复失败但不污染数据。 |
| 跳过逻辑 | ✅ 是 | `candidates = rows.filter(isEligibleBookRow && !done.has(id))`，`--retry-failed` 时把 outcome=failed 的 id 重新纳入（QA 验证）。 |
| 连续失败暂停 | ✅ 是 | 10 条自动暂停（`shouldPause`），防源封禁。 |

---

## 三、发现的问题（按严重度）

### 🔴 P1-1｜双连接安全断言在 initDatabase 之后执行，防呆形同虚设

- **位置**：`fix-notfound-book.mts:151-165`
- **现象**：脚本先 `await initDatabase()`（`:153`），**之后**才读 local/prod 配置并 `assertProdLocalDistinct(local, prod)`（`:165`）。
- **后果**：`initDatabase()` 会 `sequelize.authenticate()` + `sequelize.sync()`（建缺失表）+ `initializeBaseData()`（灌基础数据）。若运维误把 `.env` 的 `DATABASE_HOST` 配成生产地址、或用 `dotenv -e .env.development` 启动，脚本会**先对生产库执行 sync + 灌数据，然后断言才报错**——此时生产已被写。规格 §4.1 明确要求"严禁 initDatabase 指向生产库"，当前实现无法在写操作前拦截。
- **触发条件**：配置误用（正常按 readme 用 `.env`=127.0.0.1 时不触发），故定 P1 而非 P0。
- **建议修复**：把"读 local/prod 配置 + assertProdLocalDistinct + 可选的连接连通打印"整体前移到 `initDatabase()` 之前；断言通过后再 initDatabase。
- **QA 判断**：这是生产写库脚本的安全底线，建议 push 前修复。

### 🟡 P2-1｜typecheck 不覆盖存量脚本与测试文件

- **位置**：`tsconfig.json` 的 `include` 仅 `src/**/*`。
- **现象**：`pnpm adminBackend:typecheck` 全绿，但 `.temp/notfound-book-fix/*.mts` 与 `.test/**/*.test.ts` **都不在 tsc 覆盖范围**；tsx 只转译不校验类型。脚本本身的类型安全处于无人把关状态。
- **建议**：为脚本建立独立 tsconfig（include `.temp/notfound-book-fix` + `.test/crossPlatformBackend`）跑一次 `tsc --noEmit`，或纳入 CI。

### 🟡 P2-2｜proxy-signer 无独立回归测试

- 全库检索未发现 proxySigner 的独立单测，仅 `share-image-proxy.test.ts`（1 用例）间接覆盖反代路径。本次改动间接依赖书籍源反代签名，缺少针对性验证。建议补一个 proxy-signer 签名/时间戳的纯函数单测。

### 🟢 P3-1｜治本路径全源异常仍写 notFound 占位（可接受权衡，需知情）

- `enrichForIngest` 全源异常时返回 `buildNotFoundMeta`，`persistResource` 将其写入 share。语义上"源异常"被记成"查无"，与存量脚本严格区分 failed 的口径不一致。
- **副作用**：源不可用期间入库的书被标记 `metaMatchStatus=not_found`，不在 metaEnrich 的 unmatched 队列，只能等 7 天 notFound 过期重查链路。不阻塞入库是更高优先级，属合理降级；但建议 team-lead 知情，必要时加"源异常"标识以便后续筛选重查。

### 🟢 P3-2｜posterPath 空仍算命中，部分行前端封面仍需后续补位

- 规格已接受（豆瓣 suggest 无封面正常）。命中依据是外部 ID + 守卫，但若书籍源返回 meta 确无 posterPath，写回后该行封面仍为空，需依赖前端/works 聚合的后续封面刮削。规格 §3.2.6 已列"生产 works 缓存 TTL 需运维确认"。

### 🟢 P3-3｜命中相似度阈值 dice≥0.3 相对宽松

- 但已被"捞数强信号 + 书籍源 mediaType=book + 只改 notFound 行"三重收窄，错配风险低；命中候选标题已写入 report 供人工抽查。提示灰度期重点抽查相似度接近 0.3 的命中行。

---

## 四、可以 push 吗

**✅ 可以 push（附条件）**。理由：
- 治本 4 个 commit 逻辑正确，非书路径行为不变，单源异常不阻塞入库，16/16 单测 + typecheck 全绿；
- 存量脚本 21/21 单测 + QA 独立 13/13 边界验证全绿，三态写库/命中判定/断点续跑均符合规格。

**条件**：P1-1 属生产写库脚本的安全底线，强烈建议同批修复后再 push；若决定带病 push，须将 P1-1 登记为 Known Issue 并由 team-lead 明确签字接受，且在执行清单完成前**禁止运行脚本**。

## 五、可以执行存量写回吗

**❌ 不可以。** 三个硬阻断，任一未解除均不得启动：

1. 生产库 `122.51.117.18:23303` 网络不通（当前事实），连通性与数量级自检（`COUNT_POOL_SQL` 预期 12070±30%）无法验证；
2. P1-1 防呆时序缺陷未修复，误配 `.env` 可导致 initDatabase 先污染生产；
3. 规格 §5 的验收动作一项未做：provider 连通探针、dry-run 20 条抽检、单条真实写回前后 SQL 对比、备份、回归 SQL、灰度 200 条观察 24h。

---

## 六、执行前必做检查清单

**代码/配置层（push 前）**
- [ ] 修复 P1-1：将 local/prod 配置读取 + `assertProdLocalDistinct` 前移到 `initDatabase()` 之前（P2-1/P2-2 建议同批处理）。
- [ ] 确认 `.env`（本地 sequelize）恒为 `127.0.0.1:3306`，`.env.development`（生产 mysql2）恒为 `122.51.117.18:23303`；脚本启动日志打印两连接 host/port/database 后人工核对再放行。
- [ ] 为 `.temp/notfound-book-fix/*.mts` 补一次独立 `tsc --noEmit`。

**生产执行层（网络恢复后，按顺序）**
- [ ] ① 连通探针：本地 initDatabase 后分别 `getMetaProvider('googlebooks').search('三体','multi',1)` 与 douban search，确认 key/反代/豆瓣可达（写本地缓存属预期）。
- [ ] ② `--dry-run --limit=20`，人工抽查 5 条报告：query 去《》与格式簇、候选 mediaType=book、相似度、outcome 分布；确认 `.dryrun` 进度文件与正式隔离。
- [ ] ③ 备份：对目标行 `mysqldump --where="id IN (...)"` 导出到 `.temp/notfound-book-fix/backup/`，记录行数与校验和。
- [ ] ④ 单条真实写回：`--force --only=<dry-run 中一条 matched 的 id>`，执行前后只读 SQL 对比 `share(tmdbMeta/metaMatchStatus/status/aiReviewStatus)` 与 `share_item_map` 主绑定边，确认只改 meta+status、主绑定指向 `e:` 新 item、status/aiReviewStatus 未变。
- [ ] ⑤ 回归 SQL：剩余书类 notFound 递减、状态零影响、悬空写（matched 但无 evidence IS NULL 边）= 0。
- [ ] ⑥ 灰度 `--limit=200`，观察 24h（C 端封面/作品卡、无异常告警）；确认生产 works 聚合缓存 TTL 或运维重启窗口。
- [ ] ⑦ 正式批量：每批 ≤200~500，夜间低峰；全程断点续跑，保留 progress/report/live/summary 四类文件。

---

## 七、验证范围声明

- 未连接生产库，未执行任何写库动作（含 dry-run 未跑，因生产网络不通）。
- 所有测试使用本地测试库（NODE_ENV=test，.env 注入 127.0.0.1）+ 纯内存 mock provider。
- 未修改任何业务代码或脚本；QA 临时验证脚本已删除。
- 本报告结论基于当前 HEAD `b4834067` 的代码快照。
