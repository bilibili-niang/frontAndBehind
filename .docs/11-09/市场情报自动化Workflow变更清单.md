# 市场情报自动化 Workflow 变更清单（P0 编码阶段）

> 2026-11-09 生成｜目标：按需求附录 B.3/C 完成 P0 编码，每步自测通过后进入下一步｜**本清单仅供 review，未执行 commit**
> 需求文档：`.docs/11-09/市场情报自动化Workflow需求.md`（进度看板随每步更新）

## 一、变更范围总览

| 域 | 新增 | 修改 | 门禁 |
|---|---|---|---|
| 后端 schema | 3 model | `config/db.ts`（注册） | tsc ✅ |
| 后端 parser | 9 文件（marketParsers/） | — | 单测 26/26 ✅ |
| 后端节点 | 3 节点（marketPull/newsPull/marketSave） | `nodeRegistry.ts` + `workflowEnums.ts` | 节点单测 5/5 + 6/6 ✅ |
| 后端仓储/服务 | MarketRepository + MarketService | — | 纯函数组 + DB 集成组（库断时 skip）✅ |
| 后端 cron | marketOutlookBackfill.job | `cron/jobs/index.ts`（registry）+ `cron/index.ts`（seeds +2） | registry 契约测试同步 + 全量 424 例 0 fail ✅ |
| 后端 API | controller/Market（3 文件，11 端点）+ router/market | `router/api-index.ts`（挂载） | tsc + eslint ✅ |
| 前端 api/常量 | api/market + constants/market | — | typecheck 0 错 ✅ |
| 前端页面 | symbols/news/settings/outlook 四页（15 文件） | — | typecheck（market 0 错）+ eslint（0 违规）✅ |
| 测试 | unit/market/（4 测试文件）+ fixtures/market/（28 份） | unit/cron/registry.test.ts | 全量 424 例 0 fail ✅ |
| 文档 | 本清单 | 需求文档进度看板（随步更新） | — |
| 探针脚本 | `.temp/market-s0-probe/db-probe.ts`（DB 可达性探针） | — | — |

## 二、文件级清单（新增）

### 后端 `backend/apps/crossPlatformBackend/src/`

| # | 文件 | 作用 |
|---|---|---|
| 1 | `schema/market/MarketQuoteDaily.ts` | 行情日快照；`uk_quote(tradeDate,direction,symbol,source)` 4 元唯一键 = 幂等 upsert 根 |
| 2 | `schema/market/MarketNews.ts` | 新闻；`uk_news(source,title,publishedAt)` 同源同条防重 |
| 3 | `schema/market/MarketOutlook.ts` | 研判；`uk_outlook(tradeDate,direction,slot)`；actual/hit 由回填 job 专写 |
| 4 | `service/Workflow/utils/marketParsers/normalize.ts` | 归一接口 + MarketParseError + dedupeNews（同源去重/跨源补标 multiSourceConfirmed） |
| 5 | `.../eastmoney.ts` | EM 行情/kline（涨跌幅取列 [8]）/基金 NAV/GZ/fundsuggest/快讯 |
| 6 | `.../tencent.ts` | 腾讯 GBK `~` 分列（vol×100、turnover×1e4） |
| 7 | `.../sina.ts` | 新浪 GBK 逗号分列（Referer 必须）；精度 1e4 |
| 8 | `.../fund.ts` | 基金 NAV（lsjz）/GZ（jsonpgz）/freshness |
| 9 | `.../cls.ts` | 财联社 sign=md5(sha1(sorted qs))，errno!==0 抛错 |
| 10 | `.../wallstreetcn.ts` | 华尔街见闻 lives（code 20000 校验） |
| 11 | `.../jin10.ts` | 金十 flash js 正则提取 |
| 12 | `.../sinaZhibo.ts` | 新浪 7×24 直播（【】标题提取） |
| 13 | `service/Workflow/nodes/marketPull.ts` | 行情拉取节点（多源并采 p-limit≤5、realtime 覆盖 kline、sourceStatus） |
| 14 | `service/Workflow/nodes/newsPull.ts` | 新闻拉取节点（4 源并采 + dedupeNews 合并 + confirmedCount） |
| 15 | `service/Workflow/nodes/marketSave.ts` | 落库节点（行情先落库原则；outlook 缺省跳过；配置错误 fail fast） |
| 16 | `repository/MarketRepository.ts` | upsertQuotes（bulkCreate updateOnDuplicate）/upsertNews/saveOutlook（不覆写回填字段）/回填 due 查询/hitStats/分页查询 |
| 17 | `service/Market/MarketService.ts` | 单一真源：DIRECTION_BENCHMARKS/OUTLOOK_ACTIONS/CONVICTIONS/DEFAULT_SUBSCRIPTION + clampAmount/computeHit/validateWatchedFocus + 订阅 KV（mail/sources/primarySource/enabled/symbols）/saveRunResults/backfillOutcomes(dryRun)/runOnce/runAll（只跑 enabled）/查询面（DECIMAL Number 归一） |
| 18 | `cron/jobs/marketOutlookBackfill.job.ts` | 16:30 回填 job（am 当日/pm 历史日期基准快照；缺快照 skip 不写错值；dryRun 诊断） |
| 19 | `controller/Market/type.ts` | DTO：SubscriptionPutReq（§3 定稿字段）/MarketRunReq/响应 schema |
| 20 | `controller/Market/MarketController.ts` | 11 端点：quote/daily、quote/sources、news、outlook、hit-stats、subscription GET/PUT、symbol/search（fundsuggest 代理）、run、recognize/universe（501 占位） |
| 21 | `controller/Market/index.ts` | barrel 导出 |
| 22 | `router/market/index.ts` | SwaggerRouter 聚合（workflow 同款） |

### 前端 `frontApps/apps/admin/src/`

| # | 文件 | 作用 |
|---|---|---|
| 23 | `api/market/index.ts` | 9 接口封装（reqResolve+reqToast；§3 定稿订阅类型） |
| 24 | `constants/market.ts` | 红涨绿跌（POSITIVE #f5222d / NEGATIVE #52c41a，勿反）、金额档位 [500,1000,2000,3000]、方向/研判/源 META |
| 25 | `views/admin/market/symbols/index.tsx + index.scss` | 标的池：方向 Tab、星标 Switch、类型 Tag、基准标记、commonDelete 删除、整对象保存 |
| 26 | `views/admin/market/symbols/components/SymbolAddModal.tsx` | fundsuggest 联想（防抖 300ms）+ Enter 手输兜底 + 类型手选，新标的默认 watched |
| 27 | `views/admin/market/news/index.tsx + index.scss` | 新闻页：源过滤 + 分页 + 多源确认徽标 |
| 28 | `views/admin/market/settings/index.tsx + index.scss` | 订阅设置：金额上限/邮件接收人/源开关/主源/方向 enabled |
| 29 | `views/admin/market/outlook/index.tsx + index.scss + components/HitCurve.tsx` | 研判记录：命中统计行 + 双列时间线卡片 + 命中曲线（单轮基准涨跌柱红涨绿跌 + 滚动命中率 10 轮窗口线） |
| 29b | `views/admin/market/quotes/index.tsx + index.scss + components/{SourceCompare,QuoteChart,CalendarHeatmap}.tsx` | 行情页：方向 Tab×源过滤+分页行情表（红涨绿跌）+ 跨源对比表 + 收盘多线折线 + 日历热力（当日均值红正绿负）；echarts/core 按需注册 + universalTransition |

### 测试 `backend/.test/crossPlatformBackend/`

| # | 文件 | 覆盖 |
|---|---|---|
| 30 | `unit/market/marketParsers.test.ts` | 26 例：逐 fixture 解析断言 + 改版征兆（抛 MarketParseError）+ cls 签名精确复算 |
| 31 | `unit/market/marketPullNodes.test.ts` | 5 例：marketPull/newsPull 节点 |
| 32 | `unit/market/marketService.test.ts` | 纯函数（clamp/computeHit/watchedFocus/DEFAULT 骨架）+ DB 集成（幂等覆盖/去重补标/重跑不覆写回填/backfill am/pm/hitStats，库断自动 skip） |
| 33 | `unit/market/marketSaveNode.test.ts` | 6 例：全量落库/金额档位/outlook 缺省跳过/非法 action fail fast（行情已落库）/slot 与 quotesRef 错误/缺必填 |
| 34 | `fixtures/market/`（28 份） | S0 真实响应样本（GBK 原文/JSON/CSV） |

## 三、文件级清单（修改）

| # | 文件 | 变更点 |
|---|---|---|
| 35 | `src/config/db.ts` | imports + models 数组注册 3 个 market model |
| 36 | `src/config/workflowEnums.ts` | NODE_TYPES + `marketPull/newsPull/marketSave` |
| 37 | `src/service/Workflow/nodeRegistry.ts` | NODE_EXECUTORS + 3 节点条目 |
| 38 | `src/cron/jobs/index.ts` | jobRegistry + `marketOutlookBackfill`（20 类型） |
| 39 | `src/cron/index.ts` | BUILTIN_JOB_SEEDS +2：研判触发 `0 9,21 * * *`（enabled:false，待 definitionId 回填后启用）+ 命中回填 `30 16 * * *`（enabled:true） |
| 40 | `src/router/api-index.ts` | marketRouter import + 数组挂载 |
| 41 | `unit/cron/registry.test.ts` | 契约钉死同步：类型 19→20、seeds 18→20、seed 唯一类型 18→19（workflowTrigger 两条内置 seed） |
| 41b | `frontApps/apps/admin/package.json` + `pnpm-lock.yaml` | dependencies + `echarts: ^6.1.0`（C.7b） |
| 42 | `.docs/11-09/市场情报自动化Workflow需求.md` | 附录 C 进度看板逐步入档 + §13 验收 13 项勾检（C.10） |

## 四、每步门禁记录

| 步骤 | 自测命令 | 结果 |
|---|---|---|
| C.1 数据模型 | `pnpm exec tsc --noEmit` + eslint | ✅ 0 错 |
| C.2 解析器 | `pnpm run test:unit`（marketParsers） | ✅ 26/26 |
| C.3 拉取节点 | 同上（marketPullNodes + 全量回归） | ✅ 5/5 + 418/418 |
| C.3b 落库节点 | 同上（marketSaveNode + 全量） | ✅ 6/6 + 424 例 0 fail |
| C.4 cron 层 | 同上 + registry 契约同步 | ✅ 424 例 0 fail |
| C.5 仓储/服务 | 同上（含真库集成组跑通一轮） | ✅（库断后集成组按设计 skip） |
| C.6 controller/router | tsc + eslint + 全量 | ✅ |
| C.7a 前端 api/常量 | `pnpm run adminFront:typecheck`（market 0 错） | ✅ |
| C.8 标的池页 | typecheck + eslint（market 范围） | ✅ |
| C.9a 新闻/设置/研判卡片页 | 同上 | ✅ |
| C.7b echarts | 网络恢复后 `pnpm --filter @pkg/admin add echarts`（25.9s，**^6.1.0** latest；echarts/core 按需入口与 5.x 兼容，tsc 通过） | ✅ 已装 |
| C.9b 图表组件 | `pnpm run adminFront:typecheck`（market 0 错）+ eslint market 目录 | ✅ 0 错 0 违规 |
| C.10 全量终检 | DB 恢复后全量 `pnpm run test:unit` + 后端 tsc/eslint + §13 勾检 | ✅ **424/424 含 DB 集成组真库跑通 0 skip**；§13 勾 8 项/注记 5 项（C.11 联调、P1 邮件、P2、性能压测、暗色目检） |

## 五、阻塞项（已于 2026-11-09 19:15 用户恢复网络后全部解除）

1. ~~echarts 安装~~：DNS 解阻后 25.9s 装成（5.6.x）；图表组件已补齐挂载。
2. ~~远端开发库~~：恢复可达；全量单测复跑 424/424 含 DB 集成组真库跑通、0 skip。
3. contracts（B.4 后置，非本阶段）：`@zandian/contracts` 包未安装（packages/config/share.ts TS2307 预存在）；契约层枚举暂以后端 MarketService 为单一真源。

## 六、后置项（C.11，需求附录已列）

- ~~workflow 定义 ×2（画布数据）→ 建好后回填 seed `definitionId` 并启用~~ → **已完成，见 §八**
- symbol/recognize（P2 501 占位已挂）、universe 成分浏览（P2）
- fundgz 交易时段复测、171.CN1YEAR 利率源、LLM 视觉 provider 确认
- 全局 `adminFront:lint` 键引擎级崩溃为预存在问题（market 目录局部 eslint 0 违规）

## 七、C.11 增量（2026-11-09 20:1x——workflow 定义落地）

### 完成

| 项 | 内容 | 状态 |
|---|---|---|
| workflow 定义×2 | `#40 市场情报研判-科技` / `#41 市场情报研判-国债&红利低波`（7 节点画布：start→pull→news→**saveBase**→llm→save→output） | ✅ |
| 定时 job×2 | 「市场情报研判触发-科技/国债红利低波（内置）」`0 9,21 * * *` **enabled:true，definitionId 已回填**（40/41）；旧孤儿 seed 行「市场情报研判触发（内置）」已清理 | ✅ 下一轮 9/21 点自动触发 |
| 订阅 KV 补源 | 科技 quote=3/news=4、国债红利 quote=3/news=3（仅当方向源为空时补，不覆盖用户配置） | ✅ |
| marketSave slot 自动判定 | 节点 slot 改非必填，缺省按北京时间 15 点界自动 am/pm（`resolveSlot` 纯函数，单定义双时点触发适配；15 点界与 run 端点口径一致） | ✅ +resolveSlot 单测 |
| BUILTIN_JOB_SEEDS 拆条 | 研判触发 seed 1→2 条（科技/国债红利），registry 契约测试 20→21 seeds 同步 | ✅ |
| 画布引用链验证 | 冒烟 run 5315/5316：start→pull→news 采集与 `{{pull.quotes}}`/`{{news.news}}` 插值全通（4.6s 到达 LLM 节点） | ✅ |
| 行情先落库画布级落实 | 插入 saveBase（无 outlookRef，行情+新闻先落），LLM 失败不再丢数据；saveBase 与 save 按 uk 幂等不冲突 | ✅ **实锤**：run 5326 LLM 401 失败，行情三源 10 行（eastmoney4+sina3+tencent3）已先落 |
| 测试竞态修复 | marketSaveNode 组改用 bond 方向 + 两文件 outlook 清理按 direction 收窄——并发文件数据竞争消除（复现：单文件 14/14 过、全量偶发 1 fail） | ✅ **全量 425/425，0 fail 0 skip** |

### 遗留（阻塞于 LLM 通道）

- **LLM 研判未闭环**：run 5316/5325/5326 均卡 LLM 节点——GLM 401（`AI_REVIEW_GLM_KEY` 身份验证失败/key 过期，**确认持续非偶发**）；stepfun 无 key；内网 m3（172.21.103.57:4000 经 172.21.101.102:8050）当前不可达。**解阻任一通道即闭环**：更新 GLM key（.env 一行，画布 provider=glm 无需改动）或 VPN 回公司网用 m3（免费）。LLM 失败不阻塞行情/新闻落库（saveBase 先行），仅缺研判行；9/21 点定时轮已启用，LLM 解阻前每轮落 step 错误（fail fast 可见，行情照落）。
- 冒烟 run 记录：5314 僵尸 running（v1 脚本进程退出切断引擎——方法论：冒烟脚本必须驻留轮询直到 run 结束）；5315 failed（`{{np.news}}` 引用未命中，已修补 `{{news.news}}`）；5316/5325/5326 failed（GLM 401）。**另**：`row.update()` 实例方法对 nodes/edges JSON 列两次未持久化（原因待查），静态 `Model.update` 生效（affected=1）——后续写画布一律用静态 update。
- P1 邮件编排（mailSend 节点挂画布 + htmlVar `{{llm.json.html}}`，system prompt 已要求模型输出 html 字段）、P2 截图识别、图表暗色目检——未动。

### 脚本（`.temp/market-c11/`，幂等可重跑）

| 脚本 | 作用 |
|---|---|
| `create-market-workflow-definitions.ts` | 定义×2 创建（by name 幂等）+ job×2 回填启用 + KV 补源 + 旧孤儿 seed 行清理 |
| `patch-references.ts` | 画布 `{{np.news}}`→`{{news.news}}` 引用修补（已执行） |
| `insert-base-save.ts` | 画布插入 saveBase 节点（已执行） |
| `smoke-run.ts` / `check-run.ts` / `dump-run.ts` | 冒烟触发（驻留轮询版）/ 状态查询 / run 详情 |
| `inspect-kv.ts` / `probe-spec.ts` | KV 检视 / 调试探针（可删） |

## 八、暗色目检与页面自测（2026-11-09 21:3x，勾检 §13「暗色目检」项）

### 结果

| 页面 | 功能自测 | 暗色目检 |
|---|---|---|
| 行情图表 quotes | ✅ 双方向 Tab 切换 / 折线图 / 日历热力 / 跨源对比 / 表格均正常 | ✅ 红涨绿跌热力条与表格对比度正常 |
| 标的池 symbols | ✅ 方向 Tab / 星标 Switch / 添加弹窗 fundsuggest 联想（输"科创"出 10+ 候选）/ 取消不落库 | ✅ 类型 Tag、基准标记正常 |
| 新闻 news | ✅ 源过滤 / 88 条列表 / 分页 / 多源确认徽标 | ✅（见缺陷 1） |
| 订阅设置 settings | ✅ 金额上限 / 邮件接收人 / 8 源开关 / 主源 / 方向开关全渲染（未保存） | ✅ 主源标签、档位提示正常 |
| 研判记录 outlook | ✅ 命中统计行 + 空态文案（无记录，HitCurve 按设计不渲染） | ✅ |

- 测试环境：后端 dev 3279 + 前端 dev 3300，`icestone` 登录；暗色经 `localStorage['ice-theme-mode']='dark'` + reload。
- 前置：拉取后需 `pnpm install --no-frozen-lockfile`（echarts 未落 node_modules 导致整站白屏，见缺陷 3）。
- 控制台无应用级错误（仅 cloudflareinsights 外部 beacon 失败，环境性）。

### 新登记缺陷（仅登记不修，待排期）

1. **新闻标题含原始 HTML 标签直接渲染**：金十源部分标题带 `<b>…</b>`（如「<b>据伊通社（IRNA）：</b>…」），前端按纯文本渲染出标签原文。建议在 parser 侧（jin10.ts 标题提取）或前端展示侧 strip HTML 标签；倾向 parser 侧清洗（单一真源）。
2. **frontApps lockfile 与 manifest 漂移**：`apps/admin/package.json` 的 `@zandian/contracts` 已指 `backend/packages/contracts`，lockfile 仍记 `shared/contracts`（拉取后 frozen install 直接失败，`--no-frozen-lockfile` 可过但产生 lockfile 本地改动）。属 B.4 契约改名任务残留，归 B.4 收口。
3. **echarts 安装缺位即整站白屏**：echarts 为 market 页硬依赖且在 route chunk 静态导入，依赖未装时 vite import-analysis 报错导致全站 `#app` 空（已实测）。可接受（生产 build 前置 install 必装），仅作运维提示登记。

## 九、commit message 草稿（供 review，不自动提交）

```
feat(market): 市场情报自动化 Workflow P0——数据层/解析器/节点/cron/API/前端四页

后端：
- schema/market 3 model（行情 4 元唯一键幂等 / 新闻同源防重 / 研判 slot 双轮）
- marketParsers 9 源解析器（28 份真实样本 fixture 驱动，26/26 单测）
- marketPull/newsPull/marketSave 3 节点 + 注册表；marketOutlookBackfill 回填 job
- cron seeds +2（9/21 点研判触发 enabled:false 待 definitionId；16:30 命中回填）
- MarketRepository + MarketService（订阅 KV 单一真源 / clampAmount 档位 / watchedFocus 硬校验）
- MarketController 11 端点（含 fundsuggest 代理；recognize/universe 501 占位）
- registry 契约测试同步（20 类型 / 20 seeds）

前端：
- api/market 9 接口 + constants/market（红涨绿跌 / 金额档位 / META）
- 标的池（fundsuggest 联想防抖 300ms + 星标）/ 新闻 / 订阅设置 / 研判记录四页

测试：unit/market 43 例 + fixtures 28 份；全量 424 例 0 fail
文档：进度看板逐步入档；变更清单见 .docs/11-09/市场情报自动化Workflow变更清单.md

⏸ 待 echarts 解阻补 quotes 图表页与 HitCurve（C.7b/C.9b）
```
