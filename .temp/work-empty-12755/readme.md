# work-empty-12755 排查台账(两案)

2026-10-11 排查「首页点作品进 `/share/work/<key>` 无网盘资源」问题。两案:

## 案一:e:tmdb:12755(死键,无bug)

`e:tmdb:12755` 全库五处无痕迹(share_item / share_item_map / share.tmdbMeta / share_film / app_log),作品页 404 空态是正确行为。库中真实存在的是前缀相似的《三叉戟》`e:tmdb:1275536:0`(健康,1 条有效 ALIYUN 资源)与 `e:tmdb:104416`。首页点卡实测跳 1275536/104416 均正常。入口最可能是浏览器历史旧链接或手输。

逐项排除:列表无 versionCount=0 死卡(前 400 条);首页快照 TTL 仅 10 分钟;`%3A` 编码冒号无路由 bug(Git Bash curl 的 MSYS 参数转换产生「这里是无人之境」假象,node fetch 复核正常进业务 404)。

## 案二:e:tmdb:1209359(Border 卡,SWR 陈旧窗口,真问题)

**现象**:首页列表 Border 卡(vc=1、12.92GB、10.0 分)点进作品页 404「作品不存在或暂无资源」。

**数据**:share_item 无 groupKey 含 1209359 的条目、无 externalId=1209359——条目已被删,但列表仍出卡。

**根因**:首页列表读 `worksCache`(SWR,TTL 5 分钟,**惰性触发**——请求来了才检查过期、先返旧值、后台重算);作品页 versions 是实时查询。窗口期内两边不一致:

- 本地 dev 后端(ts-node 直启,非 nodemon)13:11 启动构建后无人访问,缓存撑到晚上首访;首访者(用户)必然拿到旧聚合(含 Border),后台重算本地跨网约 1~4 分钟,期间点卡必 404
- 实测闭环:触发重算完成后本地列表 keyword=Border 从 5 条变 4 条,生产同步 5→4,自愈确认
- 生产窗口较短(容器重启冷构建 10s + TTL 5min),dev 窗口分钟级

**修复方向(未实施,等拍板)**:写路径主动失效——条目删除/合并/改键、边删除、资源下架/软删等操作后置 `worksCache` 失效(暴露 `invalidateWorksCache()` 给 ItemService/Share 写路径调),SWR 保留为次要防线。治标替代:缩短 TTL / 定时预热重算。

## 修复实施(2026-10-11,未提交/未重启验证)

写时失效已实施——读路径零改动,挂点全在删除/隐藏/移动类写路径:

- **新增 `service/Share/shared/worksCache.ts`**:worksCacheState(缓存状态下沉自 ShareService 私有字段)+ invalidateWorksCache(置 at=0 + rebuild 钩子)+ registerWorksRebuild(ShareService 构造器注册,避免 service↔service 循环依赖)
- **ShareService 8 挂点**:adminSetStatus / adminRemove / adminBatchRemove / adminRestore / adminBatchRestore / adminHardDelete / adminBatchHardDelete / adminBatchSetStatus
- **ItemService 7 挂点**:deleteItem / removeEdge / mergeItem / setItemStatus / updateAdminItem / purgeForeignWorkEdges / cleanupPrimaryMirrorEdges
- 不挂新增/富化类(upsert/adoptExternalMatch/syncShareItems)——它们不产生死卡
- 已知边界:失效撞上重算进行中时被完成回调覆盖,该删除最迟 TTL 5 分钟收敛(SWR 兜底)
- 行为验证:.temp/work-empty-12755/invalidate-behavior.test.mts(4 用例全过,纯逻辑不连库)
- **生效条件**:重启 dev 后端(ts-node 非 nodemon 不热载);生产走 push main webhook 部署

### 2026-10-11 下午 逻辑复审+端到端自测(用户重启 dev 后端后,全部通过)

静态 4 项:cache 无置空路径(仅 building 在冷启动 catch 清理,非空断言安全);main.ts 启动预热必经 `await import(ShareService)` → 构造器注册重建钩子,失效调用时机必有钩子(且钩子未注册时可选调用优雅降级为仅置过期);启动预热 listItems 与新结构兼容;无旧测试引用私有字段。

端到端(真实进程 38032 + 生产库):POST `/admin/share/items/a31f44b1.../status {status:0}`(三叉戟条目,0→0 幂等无数据变化)→ 接口 200 零阻塞;**80 秒后 app_log 落新「影片聚合缓存已刷新」(14:52:11Z)**= 失效→SWR 旧值→后台重算→新缓存覆盖全链路真实发生;写后列表/条目数据完好。

### 2026-10-11 晚 改绑孔子案复审(用户实测反馈)

用户改绑《孔子》资源后首页旧卡仍显 84.19GB。时间线:15:04:00~04 用户重绑(重绑摘旧主绑定边→upsertManualWorkItems→purgeForeignWorkEdges),失效**正常触发**,15:05:14 重算完成——用户截图为 74 秒重算窗口期画面,已自愈。当前列表两张孔子卡各挂各的资源(e:youku:4031928040=84.19GB 新绑定 / e:tmdb:34182=1.57GB 决战春秋),被摘旧组条目已删,无死卡。

复审捕获**3 个漏挂**(本次已补):
- `upsertPrimaryItem` 摘边分支(重绑摘旧镜像边,「设为主绑定」单独调用时 purge 不兜底)——条件挂:仅 staleMirrors 非空
- `adoptTitleAliasItems`(t: 别名收编硬删旧行,t: 组消失)
- `adoptExternalMatch`(自动匹配收录删 t: 行)

最终 18 挂点:ItemService 10 + ShareService 8,全仓 destroy 操作全覆盖(逐处对照)。行为验证脚本复跑全过。**补挂的 3 处需再重启 dev 后端生效**。

### 2026-10-11 深夜 /share/list 慢查询案(用户反馈「资源列表总查 7 秒」)

实测分层:C 端 /share/list 慢(本地 3.7~5.5s,生产内网也 4.8s)=查询本身慢;管理列表 0.68s / 首页聚合 0.23s 正常。两个根因:

1. **主凶 sort=random**:landing HotResourcesSection 每次打开调 `listShares({sort:'random'})` → ORDER BY RAND() 对公开口径 2.7w 候选 filesort+逐行回表(注释量级停留在 3k 时代)→ 内网 3.8~4.5s。**修复:60s 批次缓存**(randomCache,list 拆薄入口+computeList,landingSummary 同款先例)。
2. **次因 publicScope 默认排序**:优化器对 IN(sourceType)+ORDER BY createdAt 权衡总选 idx_share_status_createdAt(9.4k 行逐行回表撞大 JSON 行页)。库里有完美覆盖索引 idx_share_sourceType_status_hasTree_createdAt_id 却不选,ANALYZE 无效。**修复:listParallel 加 forceIndex 选项,attributes literal 注入 MySQL /*+ INDEX() */ hint**,A/B 交替采样(同窗抗噪)hint 稳定快 22~40%。

坑记录:
- **hint 表名必须用 Sequelize 生成别名**(`FROM \`share\` AS \`Share\``→ hint 写 INDEX(`Share` ...)),写小写表名 MySQL 静默忽略(EXPLAIN key 不变才发现)
- Sequelize TableHints 不含 index hint,只能 attributes literal 注入
- 聚合 findOne 不能带 order(ONLY_FULL_GROUP_BY 报 1140),countOptions 已剥
- MySQL 8:sourceType IN(range)破坏索引序必 filesort;单值等值则无 filesort(extra 无 filesort,rows 3012)
- 远程共享库测耗时噪声大(metaEnrich cron 批同窗),必须 A/B 交替取中位
- 分层:hint 参数 service 传(publicScope 判断)/repo 执行,literal 归 repository

生效:重启 dev 后端;生产 push 部署后内网真实收益待测(远程忙库噪声下无法测准)。

### 2026-10-11 16:15 生产内网实测补录(部署 f8a99da 后,宿主机 curl localhost:30033)

- `share/list?sort=random`:首算 3.82s → 60s 批次缓存命中 **3.5ms**(治理生效)
- `share/list` 默认(publicScope+createdAt):冷 4.47s → 热态 **2.27s**(hint 后基线;IN(range) 破坏索引序必 filesort,结构性剩余)
- `share/items?sort=rating`:**47ms**(works 聚合热缓存,健康)
- dev 侧(跨 WAN 连 23303):random 命中 0.21s、默认热态 2.5~2.9s、items 四排序热态 0.28~0.32s
- dev 后端本次以标准 `pnpm adminBackend:dev`(nodemon,watch src/*.ts)拉起,后续 src 改动热重载,无需再手动重启

### 2026-10-11 晚 覆盖索引补 deletedAt——id 阶段零回表(默认排序残余 2.27s 收口)

hint 上线后端到端仍 2.27s。EXPLAIN ANALYZE 定位:覆盖索引五列不含 deletedAt,软删过滤迫使每候选行回表读胖行(451 行离线子集即 123ms,~102ms 全在回表;27k 在线口径 0.5~2s+)。

- **DDL(带外执行,生产已生效)**:`ALTER TABLE share DROP INDEX idx_share_sourceType_status_hasTree_createdAt_id, ADD INDEX 同名 (sourceType,status,hasTree,createdAt,id,deletedAt)`——不入 schema(hasTree 生成列不在模型,新鲜环境 sync 会炸,带外 DDL 惯例)
- 改后 EXPLAIN ANALYZE:72.7ms 纯 **Covering index range scan**(全谓词索引内求值,零回表)
- 服务端端到端(宿主机 curl localhost:30033):2.27s → **46~63ms**(app_log 清理 + 本索引叠加,清理见 `.temp/applog-cleanup-20261011/`)
- 数据一致性:同一库下 dev(新代码)vs prod(旧代码)records 逐条一致,total 26933 同
- 口径备注:候选 26933 =「status=0 上架+hasTree=1+crawl/import」;landing random 的 2.7w 候选是 buildPublicScopeWhere(含条目边 EXISTS)口径,`SHARE_STATUS.ONLINE=0`(schema 注释 0=上架,别再用 status=1 测)

### 2026-10-11 晚 二轮:快照跨重启 + 慢请求落库 + 边缘缓存声明

- **works 聚合快照落 cron_config**(`share:worksAggregateSnapshot`,gzip+base64,configValue 已扩 MEDIUMTEXT——sync alter 不改既有列类型,带外 DDL):重启后首请求 436ms(原冷构建阻塞 80~104s),载入即按 builtAt 视为过期走 SWR 后台重算。坑两个:①全量载荷 JSON 65.4MB/base64 21.3MB 超 MEDIUMTEXT 且 65MB parse 在 1.9G 主机有 OOM 风险——根因 findWorkShareRowsThin 只剔 fileTree/tmdbMeta,url(2000)/审计 JSON 全在;②改消费字段白名单投影(7 字段)后 23.6MB/5.13MB 落库成功。改拼卡消费面须同步改 WORKS_SNAPSHOT_MEMBER_FIELDS 并 bump 版本号
- **慢请求 >1s warn 落 app_log**(loggerMiddleware):重启后 works 11.4s/landing 5.3s 冷缓存全被抓出,genre 筛选 3.6s 落库验证通过
- **公开聚合接口 s-maxage=300 声明**(landing-summary/items/works;/share/list 不加——random 语义):浏览器不缓存(无 max-age),实际生效需 CF 后台建 Cache Rule(待用户配置)
- **⑦ enrich 洪峰治理(已实施,commit ddccfd4a)**:dbAppender 只写 info 及以上(trace/debug 走 detail.log/控制台),四处纯遥测降 debug——MetaCacheService hit/miss(expired)、MetaEnrichService 逐条进度(批次汇总仍 info)、bangumi/anilistProvider 逐次搜索。保留入库:MetaMatchService warn、ShareItemService 写审计、慢请求 warn。**实测:部署后写入 ~245 行/分 → 10 行/分**(3 分钟窗口仅 ShareFileTree 30 行),日写入估算 1.4w 行 ≈ 5~7MB,远在 40MB 策略线内
- **CF 边缘缓存规则(待用户后台配置)**:Dashboard → fight4beauty.com → Caching → Cache Rules → 新建:Hostname eq api.fight4beauty.com AND URI Path(starts with /api/share/items or /api/share/works or /api/share/landing-summary)→ Eligible for cache + Edge TTL: Use cache-control header(源站已发 s-maxage=300)。配完浏览器访问首页聚合应 <200ms

### 2026-10-11 深夜 百度有码建树案(e:tmdb:3584 海峡)

用户问「百度带提取码链接如何获取文件树」。结论:**能力已存在且实测可用**——baiduProber 完整实现 init→POST /share/verify(pwd=extractCode)→BDCLND cookie→分享页 shareid/uk→/share/list 递归(2026-09-08 移植,backfill 186 条实测),树刷新任务 verifyPanLink 自动透传 share.extractCode(`{extractCode: row.extractCode, fetchTree: true}`)。

**实测**:对《海峡》(bc3900f1,BAIDU linkStatus=1 code=i1nj hasTree=0)POST /share/file-tree/refresh {ids:[id]} → 20s 内建树成功(海峡 1982 完整目录)。

盘子:全库 BAIDU 有码活链无树 **428 条**(无码活链无树 313 条,有码救不了)。批量路径:树刷新任务 scope=noTree + platform=BAIDU(串行防风控,428 条估 2~3h;百度 -20/-62 频控、-21 列表处罚态约 15% 会保留 VALID 不建树),管理端「更新文件树」或直接 startJob 即可,**等用户确认再批量跑**。

调试坑:curl body 里写 `"scope":undefined` 不是合法 JSON(接口 400);百度树探测失败时 fileTree 列只写 `{"noTreeProbedAt"}` 时间戳无 reason,排障不直观(待改进候选)。

### 2026-10-11 深夜 百度有码批量建树任务(用户确认后执行)

执行中发现:427 条**全部带 30 天内新鲜哨兵**(最近几天任务一直在跑且失败,留哨兵防白探)→ 生产 noTree 接口返回 0 是哨兵排除效应,非无队列。失败原因分布(当日日志):「页面缺 shareid/uk」(verify 被百度间歇频控,停留提取码页)大量 +「链接不存在」真死链 + 「递归建树成功」也不少——《海峡》失败后 8 小时重跑即成功,证明频控失败是瞬时的,哨兵 30 天语义对频控失败过保守。

执行:
1. 427 条 id 存档 `baidu-coded-no-tree-ids.json` → UPDATE fileTree=NULL 重置哨兵(精确 where:BAIDU+status=0+linkStatus=1+有码+hasTree=0)
2. 生产触发 `POST /share/file-tree/refresh {scope:'noTree',platform:'BAIDU'}` → jobId fa890f07-7409-4daa-8595-4cb807a5b4f0,total=427
3. 8 分钟采样:已建树 25(~3 条/分钟,串行节流),预计 ~2h 跑完;失败者会再留 30 天哨兵,可择期再重置重跑

盯进度:`npx tsx .temp/work-empty-12755/poll-batch.mts`(已建树/待处理计数+最近 5 条探测日志);管理端「更新文件树」页同数据。

任务实际执行窗 UTC 08:24~09:11(47 分钟,~9 条/分),**终态:273 成功 / 154 失败(成功率 64%)**。失败清单 `baidu-failed-154-ids.json` 已存档。抽样重跑 3 条失败:2 条立即建树成功、1 条仍败 → **失败主因=百度间歇频控,重试可再收割**;建议 3~7 天后重置 154 条哨兵再跑一轮(README 前文同款两步)。

坑:任务日志(启动/游标/完成)未落 app_log(fa890f07 全无,同窗 37 条 cron 波日志正常)——原因未深究,进度监控只能靠 DB 哨兵/hasTree 计数,别依赖日志;monitor 脚本终判不能以 hasTree=0 归零为准(失败条 hasTree 恒 0),要按"哨兵时间不再更新"或任务接口 reused 探针判断结束。

### 2026-10-11 深夜 百度有码批量建树任务(用户确认后执行)

三轮连跑终态(**391/427 = 91.6% 建树成功**):
- 第一轮 fa890f07(427 条,47 分钟):273 成功 / 154 失败
- 第二轮 9ed1d06d(139 条,23 分钟):+84(重置 152,抽样已成功 2)
- 第三轮 b9575575(57 条,~9 分钟):+34
- 剩余 **36 条**三轮反复失败(`baidu-failed-final-36-ids.json`)=硬骨头(码错/死链/-21 处罚态),留 30 天哨兵;过几天可再跑一轮,或人工逐条验码
- 全库 BAIDU 活链建树率:1946/2282 = 85.3%(剩余大头是无码 313 条——抽样 3/3 失败,其中 1 条 URL 带脏字符「。」,不建议盲跑)

失败主因=百度间歇频控(抽样重跑 2/3 即刻成功);轮次间无需长冷却(第二三轮紧挨着跑仍有 60%+ 收益)。
坑(维持前文):任务日志不落 app_log(fa890f07/9ed1d06d/b9575575 全无),进度只能查 DB hasTree/哨兵计数或 reused 探针;monitor 终判别用 hasTree=0 归零(失败条恒 0)。

### 2026-10-11 深夜 36 条硬骨头分类诊断(收尾)

`classify-36.mts` 只读探测(分享页文案→verify 库内码):**36/36 全部「分享已失效」**(verify errno 105/2/4,权威判定)——没有码错/频控/处罚,全是真死链(分享被取消但页面 SEO 壳还在,链接检测的文案判活抓不到,只有 verify 才暴露)。处置选项(待拍板):置 linkStatus=INVALID / 走无树死链复检硬删管线 / 保留。

无码 313 条 URL 卫生侦察:干净 284 / 尾随脏字符 2 / 尾部带中文编码尾巴 27(爬虫把推广文案整段拼进 URL,样例见 check-nocode-url.mts 输出)。干净样本抽测 0/2 成功——无码线性价比低,搁置。

**百度建树行动最终收官:427 有码 → 391 建树(91.6%)+ 36 确认死链;全库 BAIDU 活链建树率 85.3%(1946/2282)。**

## 脚本

check.mts~check4.mts 案一;check5.mts~check11.mts 案二(数据链核查)+ check10.mts 可复看聚合刷新日志。

运行:`cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/work-empty-12755/check<N>.mts`(连 .env.development → 122.51.117.18:23303)。
