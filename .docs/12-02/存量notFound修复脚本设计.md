# 存量notFound修复脚本设计

> 日期：2026-12-02
> 作者：高见远（架构师）
> 状态：评审中（**只出规格，未写脚本本体、未改业务代码、未连生产库**）
> 关联：[线上资源未识别根因-书籍误走TMDB.md](./线上资源未识别根因-书籍误走TMDB.md)、[未识别资源批量重审 readme](../../../.temp/ai-name-recognition/readme.md)

## 背景与目标

生产库约 **12,070 条** `share.tmdbMeta = {tmdbId:0, notFound:true, mediaType:'movie', posterPath:null}`（多为电子书被误送 TMDB，见关联根因文档）。治本改动（入库路径按书籍/影视分流）由 software-engineer 并行实现；**本规格只覆盖存量**：在本地跑独立脚本，按 `restore → 查询书籍源 → 校验命中 → 逐条写回生产库（修一条写一条）`，不触碰治本代码。

**一句话结论**：脚本复用 `MetaProvider` 的 googlebooks/douban provider 查询，**不调用 `MetaEnrichService.enrichOne`**（其 `writeBack` 走 sequelize 本地库），生产写入全部走独立 mysql2 + 逐条事务 + JSONL 断点续跑；只处理书类 notFound，影视 notFound 本期不纳入。

---

## 1. 存量筛选口径

### 1.1 纳入 / 排除

| 维度 | 口径 | 理由 |
|---|---|---|
| 主形态 | `tmdbId=0 AND notFound=true AND mediaType='movie' AND (source='tmdb' OR source IS NULL)` | 精确锁定 12,070 条误走 TMDB 的占位形态；不碰 googlebooks/douban 自身查无的行 |
| 优先级 1（书类信号） | 标题含书名号 `《…》` **且** 含 `azw3\|epub\|mobi\|pdf\|azw\|djvu` 后缀（大小写不敏感）；或文件树文档扩展名占比 ≥0.6（`MetaEnrichService.classifyTree` 同口径，`:51/76-85`） | 命中率最高，先修；无树行靠标题信号也能纳入（这类恰恰是根因文档提到的 5 条 `unmatched` 无树书） |
| 优先级 2（弱书类信号） | 标题只有书名号、或只有格式后缀 | 次轮处理，命中判定更严格（相似度守卫） |
| 排除 | `deletedAt IS NOT NULL`、`manualMatch=true`（对齐 `TmdbMetaService:449-451`）、`aiReviewStatus='offline_illegal'`（对齐已有重审脚本安全边界）、`sourceType<>'crawl'`（可选，按用户确认） | 缩小范围、避免覆盖人工绑定/违规资源 |
| **影视 notFound** | **本期不纳入** | ①影视 notFound 的正确路径是 `retrievedAt` 过期的 TMDB 重查 + `matchTitle` 树匹配（另一条链路，`TmdbMetaService:382-388`）；②很多需 `probeShare` 打网盘接口，网络与风控成本高；③避免把"查无"误改成"matched"的合规/质量风险。另出后续队列 SQL（`§1.3`），不在本次脚本执行 |

### 1.2 脚本内捞数 SQL（关键坑：JSON_TABLE 必须用逗号 JOIN）

```sql
SELECT DISTINCT
  s.id, s.title, s.platform, s.tmdbMeta, s.metaMatchStatus, s.manualMatch,
  jt.m->>'$.retrievedAt' AS retrievedAt
FROM share s,
     JSON_TABLE(s.tmdbMeta, '$' COLUMNS (m JSON PATH '$')) jt
WHERE s.deletedAt IS NULL
  AND COALESCE(s.manualMatch, 0) = 0
  AND COALESCE(s.aiReviewStatus, '') <> 'offline_illegal'
  AND CAST(jt.m->>'$.notFound' AS CHAR) = 'true'
  AND CAST(jt.m->>'$.tmdbId' AS UNSIGNED) = 0
  AND CAST(jt.m->>'$.mediaType' AS CHAR) = 'movie'
  AND COALESCE(CAST(jt.m->>'$.source' AS CHAR), 'tmdb') = 'tmdb'
  AND (
        (s.title REGEXP '《[^》]+》' AND s.title REGEXP '(azw3|epub|mobi|pdf|azw|djvu)')
        OR (s.title REGEXP '《[^》]+》')
        OR (s.title REGEXP '(azw3|epub|mobi|pdf|azw|djvu)')
      )
-- --only / --limit 在 JS 侧追加，保持 SQL 主体固定
ORDER BY
  CASE WHEN s.title REGEXP '《[^》]+》' AND s.title REGEXP '(azw3|epub|mobi|pdf|azw|djvu)' THEN 0 ELSE 1 END,
  CAST(jt.m->>'$.retrievedAt' AS CHAR) ASC;
```

> ⚠️ 已实测：本库 MySQL 8.4 上 `JSON_TABLE` 放进 `EXISTS` 相关子查询**恒返回 0**，必须用**逗号 JOIN + `DISTINCT`**（与 `.temp/ai-name-recognition/review-unrecognized.mts:216-223` 同坑同解）。`DISTINCT` 必需：JSON_TABLE 展开数组时同一 share 可能多行。
>
> 运行时断言：脚本启动先打印 `COUNT(*)`（同一 where），若与预期量级（约 1.2 万）差异 > 30% 直接退出，防止 SQL 写错导致大范围误改。

### 1.3 后续队列（本次只记录，不执行）

```sql
-- 影视 notFound 存量（单独排期，需 tree/matchTitle 链路）
SELECT DISTINCT s.id, s.title FROM share s,
       JSON_TABLE(s.tmdbMeta, '$' COLUMNS (m JSON PATH '$')) jt
WHERE s.deletedAt IS NULL AND CAST(jt.m->>'$.notFound' AS CHAR)='true'
  AND CAST(jt.m->>'$.mediaType' AS CHAR) IN ('movie','tv')
  AND CAST(jt.m->>'$.source' AS CHAR)='tmdb'
  AND s.title NOT REGEXP '《[^》]+》'
  AND s.title NOT REGEXP '(azw3|epub|mobi|pdf|azw|djvu)';
```

---

## 2. 修复链路

### 2.1 调用方式选择

| 选项 | 结论 | 原因 |
|---|---|---|
| 调 `MetaEnrichService.enrichOne` | ❌ 禁止 | `enrichOne` 内部 `writeBack`（`MetaEnrichService/index.ts:306-310`）用 `shareRepo.update` / `shareItemService.syncShareItems` → **sequelize 连本地库**，会把结果写到本地库而非生产库，且违反"initDatabase 绝不指生产"边界 |
| 调治本新增的 `MetaEnrichService.enrichForIngest(keyword, tree)` | ❌ 禁止（存量脚本） | 该方法供**入库路径**使用（书→googlebooks/douban、影视→TMDB，逐源吞异常），内部仍经 `MetaEnrichService.writeBack` / `MetaMatchService` **写本地库**；与"生产写入全部 mysql2"约束冲突。存量脚本只 import 下述两个纯函数，provider 调用与生产写库按本规格自行实现 |
| 复用 `MetaProvider` registry | ✅ 推荐 | `getMetaProvider('googlebooks' / 'douban')`（`MetaProvider/index.ts:20-43`），只做查询；provider 内部 `metaCacheService.put` 写本地缓存表（本地库，允许），生产写入由脚本 mysql2 独占 |
| 脚本自己直接打 Google Books/豆瓣 API | ❌ 不推荐 | 会重复实现 HMAC 反代签名、密钥读取、熔断、图床代理路径改写（`googlebooksProvider.ts:80-125`、`doubanMetaProvider.ts:148-170,94-99`） |

复用 `MetaEnrichService.searchAndFetch` 的**语义**（`:295-303`，方法本身 private，脚本内等价实现约 10 行）：
`provider.search(query, 'multi', 1)` → 取首个 `mediaType==='book'` 的 result → `provider.fetchDetail(result.externalId, 'book')`。

### 2.2 query 清洗

1. 去书名号包裹：`《xxx》` → `xxx`（残留孤立 `《`/`》` 一并去掉）。
2. 去格式后缀簇：`(azw3|epub|mobi|pdf|azw|djvu)` 及其 `+` 组合（如 `azw3+epub+mobi+pdf`）、包含这些后缀的括号段，全部剥除。
3. 去常见资源噪声：压缩空白、去首尾分隔符；保留中文/英文/数字/空格。
4. 长度守卫：清洗后 `1 ≤ length ≤ 80`，否则记 `no_query` 并跳过（**不写库**）。
5. **复用治本 helper（已最终对齐，commit 16b54bf9）**：脚本**必须 import** 以下两个纯函数，不得复制正则：
   ```ts
   import { isBookLikeTitle, cleanBookQuery }
     from '@/service/Share/MetaEnrichService/bookTitle'
   ```
   - `isBookLikeTitle(title: string): boolean`：书名号 `《》` + 电子书格式标记（`azw3/epub/mobi/pdf/azw/djvu/txt`）**同时命中**才判书（保守策略，纯 epub 无书名号判 false，靠文件树兜底）。
   - `cleanBookQuery(title: string): string`：去书名号与格式尾巴，例：`《无情月球》（azw3+epub+mobi+pdf)` → `无情月球`。
   - **为何从 `bookTitle.ts` 而非 `MetaEnrichService/index.ts` 导入**：`bookTitle.ts` 是新建的纯函数模块（零 DB / 零网络 / 零 Sequelize 依赖图）；从 `index.ts` 导入会顺带拉起 `MetaEnrichService` 的 Sequelize 依赖图（交接文档坑 4：tsx 直引 ORM 模型会触发 `emitDecoratorMetadata` 崩溃）。
   - **旧名别名可用，存量脚本用新名**：`inferBookByTitle` / `cleanBookQueryTitle` 在 `bookTitle.ts:24/43` 以 `export const = 同一函数` 形式保留，`index.ts:31` 也重导出四个名字；单测已断言三者同一引用，**不存在两份正则**。存量脚本统一使用新名 `isBookLikeTitle` / `cleanBookQuery`，不从 `index.ts` 导入（避免拉起 Sequelize 依赖图）。
   - 上述 §1~§4 的清洗步骤以 `cleanBookQuery` 的输出为准；长度守卫与比对用 `cleanName` 仍保留。
   - ⚠️ `enrichForIngest(keyword, tree)` public 方法（治本入库分流用）存量脚本**禁止调用**（见 §2.1），只取这两个纯函数。
6. 比对用 `cleanName`（`PanCrawl/search/titleMatcher.ts:56-76`）只用于相似度守卫，**不要**拿 `cleanName` 的结果当查询词（它会去掉年份等可能有用的信号）。

### 2.3 命中判定（复用现有验收规则）

按 `MetaEnrichService:270-286` 的顺序 `googlebooks → douban`，逐源 `try/catch`（单源异常≠查无，继续下一源）。候选按 provider 返回顺序评估，取**首个同时满足**以下条件的 meta：

1. `Number(meta.tmdbId) > 0` 且 `meta.notFound !== true`（与 `review-unrecognized.mts:103-106` 的 `isHit` 同口径；书籍 tmdbId 是 FNV-1a 正数哈希）；
2. `meta.source ∈ {'googlebooks','douban'}` 且 `meta.mediaType === 'book'`；
3. `String(meta.title || '').trim()` 非空（不接受 `(未命名)` 占位）；
4. 相似度守卫复用 `guardFirstHitByTitle`（`TmdbMetaService/index.ts:143-167`：清洗后互相包含或 `dice >= 0.3`）——把书籍候选投影为 `{title: meta.title, original_title: meta.originalTitle}` 传入；不通过则评估下一候选（最多 5 条），全不通过视为**未命中**。
5. `posterPath` 为空**仍算命中**（douban suggest 无封面时 `posterPath=null` 属正常；命中依据是外部 ID）。

> 严禁把"provider 抛错 / 熔断 / fetchDetail 缓存未命中"（`googlebooksMetaProvider.ts:86-89`、`doubanMetaProvider.ts:203-206`）判为查无——它们归 `failed`，不写库。

### 2.4 三种 outcome 与写库语义

| outcome | 触发 | 生产库动作 | 进度 |
|---|---|---|---|
| `matched` | 有通过守卫的书籍命中 | 事务内写 `share.tmdbMeta/metaMatchStatus/updatedAt` + 主绑定 item/边（见 §3） | `done:true, outcome:'matched'` |
| `not_found` | 所有源均正常响应但无候选过守卫 | **只刷新** `tmdbMeta.retrievedAt`（ISO now），保留 `notFound:true`、source/mediaType/tmdbId 原值；**不写 item/边、不写 status** | `done:true, outcome:'not_found'`（终态，防 7 天内反复空查；`NOT_FOUND_RETRY_MS=7d`，`shareEnums.ts:53`） |
| `failed` | 任一源异常 / 无 query / DB 事务失败 | **零写库**，保留原行 | `done:true, outcome:'failed'`，可用 `--retry-failed` 重新纳入 |

单条内若"一个源异常但另一个源命中"→ 判 `matched`，report 里记录 partial 错误。

---

## 3. 逐条写回字段（生产库，全部 mysql2）

### 3.1 `share` 主行

```sql
UPDATE share
   SET tmdbMeta = ?, metaMatchStatus = ?, updatedAt = ?
 WHERE id = ?
   AND title = ?                                  -- 读时快照，防并发改标题后旧结果覆盖
   AND JSON_UNQUOTE(JSON_EXTRACT(tmdbMeta,'$.notFound')) = 'true';
```

- `tmdbMeta`：命中 = provider 返回的完整 `TmdbMetaColumn`（直接落，不重组字段）；未命中 = 原 JSON 深拷贝后**仅覆盖 `retrievedAt`**。
- `metaMatchStatus`：`metaMatchStatusOf(meta)`（`schema/share/Share.ts:133-137`，唯一派生口径）——命中为 `matched`，未命中为 `not_found`；**优先 import 该函数**，若 tsx 导入 ORM 模型触发 `emitDecoratorMetadata` 问题（交接文档坑 4），脚本内以同语义实现并加单测断言对齐真源。
- `affected !== 1` → 整条 rollback，记 `conflict`，不落"成功"进度。
- **绝不动** `status / aiReviewStatus / aiReviewResult / manualMatch / aiReviewedAt / deletedAt`（与既有重审脚本安全边界一致）。

### 3.2 `share_item` 主绑定镜像（命中时必做）

原因：C 端作品聚合已切 item 口径（`ShareService/worksAggregate.ts:105-127`：`ShareItem` + `share_item_map` 边），只改 `tmdbMeta` 只修详情封面，首页作品卡仍缺。`MetaEnrichService.writeBack:306-310` 与 `TmdbMetaService:459/462` 的语义是"双写 tmdbMeta + `syncShareItems(id, meta, [])`"，但 sequelize 版本会写本地库，故**用 mysql2 在同一事务内镜像该语义**：

1. 由命中 meta 构造 ItemBase：
   - `title = String(meta.title).slice(0,200)`；`kind = meta.mediaType`（`book`）；`seasonNumber = 0`；
   - `externalId = String(meta.tmdbId)`（正数哈希）；`externalSource = 'googlebooks' | 'douban'`（原样）；
   - `groupKey = itemGroupKey({title, kind, seasonNumber, externalSource, externalId})`（`Share/shared/itemGroupKey`，复用既有重审脚本 `review-unrecognized.mts:28,137` 的用法）→ 产生 `e:` 键；
   - `matchStatus='matched'`、`matchConfidence=0.9`（对齐 `ItemService.upsertPrimaryItem:267-287`）、`status=0`，`evidence=NULL` 的镜像边。
2. `INSERT INTO share_item (...) VALUES (...) ON DUPLICATE KEY UPDATE`：元数据只补空、`matchStatus` 只升不降、`matchConfidence` 取高（与 `ItemService.resolveItem:159-179` / `review-unrecognized.mts:109-129` 的 itemUpsertSql 同款）。
3. `INSERT INTO share_item_map (id,itemId,shareId,evidence NULL,contentConfidence NULL,status 0,createdAt,updatedAt) ... ON DUPLICATE KEY UPDATE updatedAt=VALUES(updatedAt)`。
4. 重绑语义（`ItemService/index.ts:288-313`）：同一 share 的旧 `evidence IS NULL` 且 `itemId<>新 itemId` 的镜像边删除；删后无任何边的旧 item 连带硬删（`ShareItem.paranoid=false`）。带证据的边（`evidence` 非空）不动。
5. 事务：上述 1~4 与 §3.1 的 `share` 更新**同一 `beginTransaction`/`commit`**，任一失败 `rollback`，不落进度。
6. 缓存：脚本进程不调 `invalidateWorksCache`（本地进程缓存对生产无效）；生产后端 works 聚合缓存有 TTL，**上线后需运维确认是否重启/等待 TTL 失效**（列为待确认项）。

### 3.3 未命中（not_found）分支

仅执行 §3.1 的 `retrievedAt` 刷新，**不调用** `syncShareItems`，不创建 `t:` 标题别名 item（否则会新增 pending 垃圾条目并污染主绑定）。

---

## 4. 安全与进度（沿用 `.temp/ai-name-recognition/review-unrecognized.mts` 模式）

### 4.1 连接边界（最高优先级）

- 生产库：**独立 `mysql2/promise`**，参数只从 `backend/apps/crossPlatformBackend/.env.development` 读取（`DATABASE_HOST=122.51.117.18:23303/admin_project`），参考 `review-unrecognized.mts:34-51`，密码不打印。
- 本地库：`initDatabase()`（`.env` 注入，127.0.0.1:3306）**只为 provider 配置 / metaCache / FNV 缓存服务**；显式设 `process.env.DB_DROP_UNREGISTERED='false'`（`:208-211`）。
- **严禁**让 `initDatabase()` 指向生产库：它会 `sequelize.sync()` + 清理未注册表 + 灌基础数据。
- 启动自检：打印两个连接的 host/port/database（不含密码），断言本地 ≠ 生产；不一致立即退出。

### 4.2 CLI 与文件

```
在 backend/apps/crossPlatformBackend 下：
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/fix-notfound.mts --dry-run --limit=20
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/fix-notfound.mts --force --limit=200
npx cross-env NODE_ENV=test dotenv -e .env -- tsx ../../../.temp/ai-name-recognition/fix-notfound.mts --force          # 断点续跑
可选：--only=id1,id2  --retry-failed  --interval-ms=800  --book-only（默认开）
```

- 必须显式给 `--dry-run` 或 `--force` 之一，否则 `exit(2)`。
- 四类文件放 `.temp/ai-name-recognition/`，dry-run 带 `.dryrun` 后缀隔离：
  - `fix-notfound.progress.jsonl`（每行 `{id, done, outcome, detail, at}`，断点依据；失败也落行，避免死循环）
  - `fix-notfound.report.jsonl`（逐条明细：清洗后 query、命中源、候选标题、相似度、错误）
  - `fix-notfound.live.log`（`tail -f` 实时）
  - `fix-notfound.summary.txt`（进度/成功/查无/失败/耗时/ETA，一秒可见）
- `--retry-failed` 时把 `outcome='failed'` 的 id 重新纳入（不重跑 matched/not_found）。
- readme 同目录，写清命令、安全边界、断点语义、实测记录。

### 4.3 限流与失败隔离

- 逐条串行 + 条间默认 `800ms`（`MetaEnrichService.intervalMs=800`，`:119-120`），可用 `--interval-ms` 调整；provider 自带熔断（googlebooks `BREAKER_COOLDOWN_MS`、douban 10min）不要绕过。
- 单条异常只记 failed 并继续下一条；连续失败 N 条（建议 10）自动暂停并输出提示，防源整体封禁时继续空转。
- 每条事务独立；`beginTransaction → 写 → commit → markDone`，异常路径 `rollback → markDone(failed)`。
- 生产网络当前不通（team-lead 确认），**先别启动正式任务**；待连通后先 dry-run。

---

## 5. 验证方案

1. **连通与配置探针（零写库）**：本地 `initDatabase` 后分别 `getMetaProvider('googlebooks').search('三体','multi',1)` 与 `douban.search(...)`，确认本地 cron_config 有 gbooks key/反代可用、豆瓣 suggest 可达（豆瓣免 key）；provider 搜索会写本地缓存表，属预期。
2. **dry-run N=20**：`--dry-run --limit=20`，抽查控制台/报告：清洗后 query 是否正确去《》与后缀簇、候选是否 `mediaType='book'`、相似度分数、outcome 分布；`dry-run` 进度文件与正式隔离。
3. **单条真实写回**：`--force --only=<dry-run 中一条 matched>`，执行前后只读 SQL 对比：
   ```sql
   SELECT id,title,tmdbMeta,metaMatchStatus,status,aiReviewStatus,updatedAt
     FROM share WHERE id=?;
   SELECT si.id,si.groupKey,si.externalSource,si.externalId,si.matchStatus,sim.evidence
     FROM share_item_map sim JOIN share_item si ON si.id=sim.itemId
    WHERE sim.shareId=? AND sim.evidence IS NULL;
   ```
   断言：tmdbMeta 变书籍 meta、`metaMatchStatus=matched`、`status/aiReviewStatus/aiReviewResult` 未变、主绑定边指向 `e:` 新 item；备份可回滚。
4. **备份**：正式跑前用 `mysqldump --where="id IN (...)"` 或 `SELECT ... INTO OUTFILE`（按权限选）导出目标行到 `.temp/ai-name-recognition/backup/`，记录行数与校验和；每次 `--limit` 批次前可重复导出。
5. **回归 SQL**（跑批后）：
   ```sql
   -- 剩余书类 notFound（应随批次递减）
   SELECT COUNT(*) FROM share s, JSON_TABLE(s.tmdbMeta,'$' COLUMNS (m JSON PATH '$')) jt
    WHERE s.deletedAt IS NULL AND CAST(jt.m->>'$.notFound' AS CHAR)='true'
      AND CAST(jt.m->>'$.tmdbId' AS UNSIGNED)=0
      AND s.title REGEXP '《[^》]+》';
   -- 状态零影响（应恒为 0）
   SELECT COUNT(*) FROM share WHERE id IN (本批 ids) AND metaMatchStatus='matched'
     AND tmdbMeta IS NOT NULL AND JSON_EXTRACT(tmdbMeta,'$.notFound')=true;
   -- 悬空写检查（应恒为 0）：matched 但没有主绑定镜像边
   -- 用脚本 report 导出 ids 后按 shareId 反查 evidence IS NULL 边
   ```
6. **灰度**：先 `--limit=200` 单批，观察 24h（C 端封面/作品卡、无异常告警），再放量；全程断点续跑，随时可停。

---

## 6. 风险与待确认项

| 风险/问题 | 等级 | 应对 |
|---|---|---|
| 多源不可用 | P1 | 源异常归 `failed`，**不写库、不算查无、绝不改 matched**；连续失败自动暂停；恢复后 `--retry-failed` |
| 错配书籍（同名/再版） | P1 | 书籍 source + 正 ID + 相似度守卫 + 最多 5 候选；命中候选标题写 report 供人工抽查 |
| 本地/生产库混连 | P0 | 双连接启动自检 + 显式 `DB_DROP_UNREGISTERED=false`；`initDatabase` 永不指生产 |
| 生产 works 缓存未失效 | P2 | 批量完成后运维重启后端或等 TTL（待确认 TTL 与窗口） |
| 12k 条耗时/配额 | P1 | 公式：`T ≈ N × (interval 0.8s + 源延迟 0.5~2s + DB ~0.05s)` → N=8000 约 3~6 小时（命中越早越快）；建议每批 ≤200~500，限夜间低峰；googlebooks 配额/豆瓣风控需实测 |
| 本地 cron_config 与生产不一致（gbooks key） | P2 | 先跑 §5.1 探针；googlebooks 无 key 也能走反代，但命中率可能下降 |
| 生产网络当前不通 | P0 | 脚本只出规格；连通前不跑 dry-run/正式任务 |

**待用户/工程师确认**：
1. ~~software-engineer 治本改动最终导出的书籍判定/query 清洗 helper 名称与路径~~ **已最终对齐（commit 16b54bf9）**：`isBookLikeTitle(title)` / `cleanBookQuery(title)`，路径 `@/service/Share/MetaEnrichService/bookTitle`（新模块 `backend/apps/crossPlatformBackend/src/service/Share/MetaEnrichService/bookTitle.ts`）；旧名 `inferBookByTitle` / `cleanBookQueryTitle` 保留为同一实现的别名（`bookTitle.ts:24/43`、`index.ts:31` 均重导出，单测断言同一引用，非重复正则）。**旧名别名可用，存量脚本用新名**。另 `enrichForIngest` 存量脚本不得调用。
2. 影视 notFound 是否确认本期不纳入（推荐不纳入，理由见 §1.1）。
3. `aiReviewStatus='offline_illegal'` / `sourceType<>'crawl'` 是否确认排除（推荐排除）。
4. 每批上限与执行时间窗（推荐 200~500 条/批、低峰时段），以及 12k 全量是否分多天。
5. 生产 works 聚合缓存 TTL/是否允许批量后重启后端。
6. 备份保留位置与周期；dry-run 抽检条数与通过标准（建议 20 条、人工抽查 5 条）。

> 本文档仅规格；截至写作时未写脚本、未改业务代码、未连接生产库。
