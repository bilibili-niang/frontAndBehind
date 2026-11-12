# market-etf-import — 全市场 ETF Top 500 收录脚本

2026-11-10 扩收录需求（用户拍板：全市场主流 ETF Top N + 分层研判）：新增 `pan_market` 全景采集方向，
Top 500 ETF 按成交额批量收录，仅采集入库不进 LLM 研判/邮件（与科技/红利两方向精选池分层）。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| fetch-etf-list.mjs | 后端代发拉 eastmoney clist 全市场 ETF（fs=b:MK0021~24，按 f6 成交额降序）Top N，翻页（单页 100 上限），落盘 etf-list.json |
| import-pan-market.ts | 一站式导入：订阅配置加 pan_market 方向（500 只 watched:false + tencent/sina 60 个/组分批 quoteSources）→ 建「全市场ETF采集（pan_market）」工作流（start→pull→save→output，无 LLM/新闻/邮件）→ 建 workflowTrigger cron 任务（10 9,21 * * * 错峰）并启用。幂等（方向按 key、工作流/任务按 name 查重） |
| wire-breadth-node.ts | 工作流 40/41 接入 marketBreadth 节点（saveBase→breadth→llm）+ llm prompt 追加 {{breadth.stats}} 市场概览引用。幂等 |
| update-system-prompt.ts | 40/41 llm system prompt 加约束：邮件正文禁止客套称呼（「尊敬的投资者」等），开头直接研判内容 |
| upgrade-intraday.ts | 盘中加密采集改造（2026-11-10）：工作流 42 扩三方向串行链（tech→bond→pan 各段 pull+save），cron `10 9,21 * * *` → `0 10,11,14,21 * * 1-5`（10:00/11:00/14:00 盘中 + 21:00 收盘轮，去掉 09:10 盘前冗余轮）。幂等 |
| wire-anomaly-node.ts | 工作流 42 尾部接入 marketAnomalyMonitor 异动监控节点（save→anomaly→output）。幂等 |
| wire-news-chain.ts | 42 接入盘中事件链：pan_market 补新闻源（cls/wallstreetcn/jin10/sina7x24）+ save_pan→pull_news→save_news(纯新闻落库)→event_analysis→anomaly。幂等 |

## 历史回填（2026-11-10 观察样本积累）

- backfill-kline.ts：行情 K 线回填——全部收录标的（506 只）拉 eastmoney 日 K 70 个交易日幂等落库
  （已执行：2026-07-28 ~ 11-10，pan 35756 行/tech 87/bond 150，历史段 eastmoney 单源）
- backfill-events.ts：事件影响历史回填——库内新闻按日（北京时间 DATE_FORMAT 口径）+ 当日行情概览
  逐日 LLM 关联分析落 market_event_impact（已有记录的日期幂等跳过；cls 软限流期间的历史新闻
  待解封后用 fetchClsNews lastTime 游标回溯补采，mode 待实施）
- backfill-news-history.ts：历史新闻回溯采集（2026-11-10 晚补上，cls 已解封实测可用）——
  参数传本次回溯天数（如 120），last_time 游标翻页到下限即停；direction 统一 pan_market、
  限速 3.5s/页 + 失败退避 15s、INSERT IGNORE 幂等（uk: source+title+publishedAt）；
  绝对下限 2026-07-28（行情最早日）。与 backfill-events.ts 组合完成「新闻补采 → 逐日归因」链路
- 注意：mysql2 对 DATE/DATEONLY 有 8 小时对象化假象，SQL 层一律 DATE_FORMAT 出字符串（当日实测坑）

## 盘中事件关联分析（2026-11-10 增强批次）

- 节点 `marketEventAnalysis.ts`：save_news 落库产出「本轮新建新闻」（upsertNews newTitles 真增量口径），
  LLM 关联分析（事件→板块/关注标的→利好利空→影响级别 high/medium/low），**仅 high 即时发邮件**（用户拍板门槛）
- marketSave quotesRef 可选化（纯新闻落库合法）；upsertNews 返回 { saved, newTitles }
- 事件按标题当日去重（cron_config `market_event_alerts:{tradeDate}`）；451 审查重试同款
- 首轮实测：39 条新事件 → 5 组影响判定 → 2 项高影响发信（软银亏损压制纳指/地缘风险利好国债）
- LLM 分析口径：低影响事件合并归 low 不发，medium 落 run step 供 21:00 研判轮历史查证

## 盘中异动即时邮件（2026-11-10 增强批次）

- 节点 `service/Workflow/nodes/marketAnomalyMonitor.ts`：挂 42 尾部，每轮盘中采集后检测当日快照异动，命中即发提醒邮件（无异动静默）
- 规则：①盘中急涨急跌（相对开盘 ±3%）②watched 精选敏感（当日 ±1.5%）③放量大波动（当日 ±2% 且成交额 Top10）；阈值节点 config 可覆盖
- 去重：cron_config `market_anomaly_alerts:{tradeDate}` 存当日已告警 symbol，同标的当日只报一次
- 实测命中（2026-11-10 14 时轮）：影视ETF盘中急涨 +4.95%、通信ETF盘中急跌 -5.50% 等真实盘中异动

## 盘中采集语义（2026-11-10 定稿）

- 行情表 `market_quote_daily` 为**日快照语义**（uk=日期+方向+标的+源）：盘中轮以最新价同键覆盖——
  当日数据点在盘中实时更新、收盘后定格收盘价，不留存盘中历史曲线（当日盘中看最新价够用；
  若未来要盘中历史曲线需改 uk 加时点列，另立任务）
- 触发验证：改造后手动触发 run 全链路 success（三方向 8 步骤全绿）

## 配套节点（2026-11-10 增强批次）

- `service/Workflow/nodes/marketBreadth.ts`：市场宽度统计节点——pan_market 当日快照聚合（涨跌家数/成交额 Top10/涨跌榜/主题关键词均值）输出可读文本，注入研判 prompt；500 条数据聚合后 token 几乎不涨
- `nodes/llm.ts`：StepFun HTTP 451 censorship_blocked（输出侧采样拦截，时拦时不拦）同通道等 2s 重试一次；**不做跨通道 fallback（用户约束：只使用指定默认 AI 供应商）**

## 高频轮询 + 聚合研判（2026-11-10 增强批次，需求 .docs/11-10/市场消息高频轮询需求.md）

- wire-highfreq-polling.ts：一次性接线脚本（幂等）——
  ① 工作流 #43「盘中新闻高频巡检（pan_market）」（start→pull_news→save_news→output，纯采集落库无 LLM）
  ② 工作流 #44「新闻聚合研判（15分钟批）」（start→marketNewsBatchAnalysis→output）
  ③ 两条 workflowTrigger cron：巡检 `*/5 8-22 * * *`（阶段一试探间隔，验证不限流后压 2~3 分钟）+
    聚合 `*/15 8-22 * * *`，均已启用
- 新节点 `service/Workflow/nodes/marketNewsBatchAnalysis.ts`：按「上次成功分析时点」KV
  `market_event_batch_last_time` 滑动窗口读 market_news 增量（与巡检轮次无关）+ 当日标题去重
  `market_event_batch_analyzed:{tradeDate}`（按日分键），攒批喂 LLM 聚合（碎片快讯合并成事件），
  落 market_event_impact（sourceRunId=runId、analyzedAt=实际时点）；high 级即时邮件
  （nonTradingDay 整体降 low 不发）；LLM 失败批次不标记不推进窗口（下批自动扩大重试）；
  无增量静默（零 LLM 调用）
- 与 42 整点 event_analysis 双闸去重互不干扰（42 用 `market_event_alerts:{date}`，聚合批用
  `market_event_batch_analyzed:{date}`）
- 实测：run 5709（巡检全链路 success，88 条落库/60+ 增量）；run 5720（窗口构造覆盖全天：
  500 条 → 5 组判定 → 2 项 high 发信）；run 5721（二次触发 newsCount=0 静默、零 LLM——
  滑动窗口 + 标题去重验证通过）
- check-run-detail.ts：run 详情查询小工具（`tsx check-run-detail.ts <runId>`，默认 5709/5710）
- set-batch-window.ts：验证辅助——把 `market_event_batch_last_time` 重设为今日 00:00 构造增量窗口
- 待办（阶段二）：观察 1 个交易日成功率 ≥95% 后压间隔 `*/3 9-15 * * 1-5`；
  `market_event_batch_analyzed` T-7 旧键清理可在 dataClean 顺手补（当前按日分键增长可控）

## 运行方式

```bash
# 1. 拉清单（外网需可达 eastmoney；公司网让本机代发即可，fetch 直连）
node Z:\frontAndBehind\.temp\market-etf-import\fetch-etf-list.mjs 500

# 2. 导入（要求 dev 后端 3279 在跑，连生产库）
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\import-pan-market.ts
```

## 配套代码改动（同批提交）

- `MarketService.saveRunResults`：方向校验放行 `pan_market`（无 benchmark、无 outlook）
- `cron/index.ts` BUILTIN_JOB_SEEDS：加「全市场ETF采集触发（pan_market）」seed（占位停用，任务由导入脚本直接建启用版，seed 按 type+name 幂等不冲突）
- 前端 `constants/market.ts`：MARKET_DIRECTIONS/DIRECTION_META 加 pan_market，行情页自动出「全市场ETF」tab

## 状态（2026-11-10）

- [x] fetch-etf-list：Top 500 已落盘（成交额 0.2~196 亿）
- [x] import-pan-market：已执行成功——订阅配置 pan_market 500 只/18 批量组、工作流 #42、cron 任务已回填 definitionId=42 并启用（10 9,21 * * *）
- [x] 验证：手动触发 run 5624 success，market_quote_daily 落库 1000 行（500 标的 × 2 源）；行情页「全市场ETF」tab 渲染正常（走势图/热力图无基准降级）
- 注：期间公司网故障（DNS 全挂 + 服务器 TCP EHOSTUNREACH 约 20 分钟）导致后端进程崩溃重启一次，恢复后流程跑通

### check-pipeline-2days.ts（2026-11-11）
链路核查：指定日期段（缺省 11-10~11-11）五段数据流统计——market_news 新闻采集 / market_event_impact LLM 事件判定 / market_outlook 研判+回填状态 / workflow_run 工作流运行 / cron_config 邮件去重键。
运行：`cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\check-pipeline-2days.ts [.env|.env.development]`
注意：`.env`(127.0.0.1) 是真本地库无市场表，**必须传 .env.development**（122.51.117.18:23303 admin_project=生产库）。
2026-11-11 核查结论：新闻/LLM 判定/时间轴全闭环；命中回填断链——回填找 `1.000688` 但日常采集落 `000688`（代码形态不一致）+ `2.H30269` 红利低波指数从未进采集池 → 两天 0 回填。

### trigger-backfill-now.ts（2026-11-11）
手动触发「市场研判命中回填」job（POST /api/cron/jobs/:id/execute，走本地 dev 后端 3279）并直查 market_outlook 验证落库。
运行：`backend/node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\trigger-backfill-now.ts`
背景：findBenchmarkQuote 形态归一（secid↔裸代码）+ findBackfillDue am 窗口放宽两处修复后，手动补回填验证——「回填 6 条、跳过 0 条」全通。

### wire-mail-render.ts（2026-11-11）
研判邮件重构接线（需求 .docs/11-11/事件后验追踪与邮件体验重构需求.md §2.5）：#40/#41 工作流 llm prompt 删 html 字段要求 + 插入 marketMailRender 渲染节点（id='render'）+ mailSend 引用改 {{render.html}}/{{render.subject}}。幂等可重跑。
运行：`cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-etf-import\wire-mail-render.ts [--dry]`

### check-pipeline-2days.ts 同批（2026-11-11 下午）
B1/B2/C1/C2 + 邮件重构落地验证产物：mail-mobile-375-*.png（邮件移动端 375px 渲染截图）、mail-pc-1280-*.png（PC 渲染）、mail-mobile-tail-*.png（尾部「昨天说对了没」板块）、watch-events-drawer-*.png（自选页事件抽屉）。_mail-preview.html 为 run 6179 研判邮件正文导出预览（模板调参用，可删）。

### 标的区间涨跌悬浮窗（2026-11-11 下午）
需求 .docs/11-11/标的区间涨跌悬浮窗需求.md。截图产物：trend-popover-hover-*.png（时间轴 hover 513100 七档全渲染）、trend-popover-watch-*.png（自选页 click 触发 + 持仓未误开）。接口：GET /api/market/symbol/:code/history-stats（东财日K全历史 → 7 档区间 + 近一年 series；进程缓存 key=code 当日有效 + in-flight 去重）。组件 views/market/components/SymbolTrendPopover（三页复用：时间轴 hover / 研判页 hover / 自选页 click）。

### 盘中聚合研判邮件统一适配（2026-11-12）
marketNewsBatchAnalysis（15分钟批）原 border=1 宽表格不适配移动端（用户截图实锤）→ 接入 renderEventMail 统一模板；renderEventMail 参数化 title/note（默认值保持事件链原行为）。四封市场预测邮件（研判/事件/异动/聚合研判）现同一设计语言。验证：batch-mail-375-*.png（375px 单列无横滚）。subject 保持「盘中聚合研判（date time，高影响 N 项）」原标题识别。
