# 市场情报自动化 Workflow 需求

> 日期：2026-11-09
> 作者：张嘉凯（BMAD 派对模式多人讨论产出，参与：Mary/John/Winston/Amelia/Sally）
> 状态：已批准（2026-11-09 细节讨论已收口：截图识别/关注机制/分层标的结构/持仓后续均已并入正文；唯一待办=契约包改名独立任务——用户已定方向「不含 zandian」，见附录 B.4，不阻塞后端主体）
> 关联：`.docs/10-19/LLM编排工作流低代码平台需求.md`（Workflow 平台本体）、`.docs/10-20/工作流自动化扩展需求.md`（cron/webhook 触发）

## 0. 结论先行

每日 09:00 / 21:00 由 Workflow 编排自动执行：**全源并采**行情与新闻 → 落库 → LLM 研判（涨跌预测 + 买入/抛出 + 金额档位，**对关注标的逐个重点结论**）→ 邮件推送；admin 后台新增行情图表页（多源切换、日历热力图、命中曲线）与**标的池管理**（联想搜索 + 星标关注 + **截图识别添加**）。仅支持「科技」「国债&红利低波」两个方向，方向做成**配置数据**，工作流做成**模板**，新增方向零代码。

**标的分三层**：层1 基准指数锚（研判命中基准）→ 层2 采集池（精选标的，进采集/邮件/研判/图表）→ 层3 成分浏览（给方向看全部相关基金/成分股清单，按需查详情**不自动采集**）。

**实施前置硬门槛（S0 探针验证）**：所有爬取源必须先通过真实请求探针验证并留存样本，才允许进入编码；探针不通过的源延后接入，不阻塞其余部分。

## 1. 背景

用户以小额本金（单笔几百~几千元）跟踪两个投资方向（科技、国债&红利低波），每天人工查新闻、看行情、做判断，重复且易漏。项目已有成熟的 Workflow 编排平台（55 节点、cron/webhook 触发、LLM/HTTP/邮件节点齐备）与定时任务体系，具备将此流程自动化的全部基础设施；缺的只是行情/新闻域的采集节点、落库表与展示页。

## 2. 目标

1. 每日 09:00 / 21:00 自动完成「采集 → 落库 → 研判 → 邮件」全链路，全程无人工干预，失败可观测（run/step 落库 + 站内信）。
2. admin 后台可回看任意日期区间的每日涨跌（多源可切换），图表呈现（对比折线、日历热力图、命中曲线）。
3. LLM 研判产出结构化操作建议（方向 + 金额档位 + 理由 + 引用新闻），并持续记录「研判 vs 实际」命中率供校准信任度。

## 3. 范围

**包含**

- 新增 Workflow 节点 3 个：`marketPull`（行情全源并采+解析）、`newsPull`（新闻采集）、`marketSave`（行情/新闻/研判落库）
- 复用现有节点：`llm`（研判+邮件正文 HTML）、`jsonExtract`（输出结构化）、`mailSend`（邮件）、`workflowTrigger`（定时）
- 新增表 3 张：`market_quote_daily`、`market_news`、`market_outlook`；订阅配置存 `cron_config`
- admin 新增 views 域：行情图表页、研判页、新闻页、标的池管理页、成分浏览页；ECharts 按需注册
- 邮件：主源数据 + 各源对比小字 + 新闻摘要 + 研判结论（含关注标的重点段）+ 免责声明
- **标的池管理**（P0）：手动输入 + fundsuggest 联想下拉（已实测：搜"科创50"返回 9+ 只相关基金族）；标的**星标关注**（watched）
- **关注重点研判**（研判阶段生效）：prompt 注入关注清单，要求逐标的结论（watchedFocus）
- **截图识别添加标的**（P2）：上传蚂蚁财富截图 → LLM 视觉识别 → 联想确认入池；依赖 llmClient 视觉扩展（当前纯文本，待 provider 确认，见 §10.4/§9.6）
- **成分浏览页**（P2，接口待补探）：方向 → 指数成分股/相关基金全量清单，只浏览不采集

**不包含**

- 实盘交易对接（只建议，不下单）
- 仓位管理/持仓上下文自动推算（用户明确不做）
- 时钟语义区分（早/晚两轮跑同一条流水线，内容差异由当时可采集的数据自然形成）
- 个股级 K 线历史回补（仅日频快照）

**后续（防 scope creep）**

- **持仓模块**（定稿：后续独立小需求）：`market_holding` 表 + 手动录入 + 支付宝账单导出 Excel 解析导入（exceljs 已有依赖）+ 收益曲线；接入时以真实导出文件做 fixture 再写解析器
- 新方向订阅（医药/红利主动等）= 配置一行 + 复制画布改参数
- 源清单扩展（注册新 parser）
- 研判命中率统计的维度细化（按方向/按时点）

## 4. 用户故事

```
作为 投资者（管理员本人）
我想要 每天早晚自动收到两个方向的市场新闻与行情邮件
以便 不用人工刷新网站也能掌握盘前/盘后动态

作为 投资者
我想要 LLM 基于多源新闻给出今日涨跌预判和买入/抛出的金额档位建议
以便 快速形成决策参考（自主决策，AI 仅供参考）

作为 投资者
我想要 在后台图表里回看每日涨跌历史与研判命中率
以便 校准对 AI 建议的信任度、复盘自己的操作节奏

作为 投资者
我想要 把我实际持有/特别在意的标的设为"关注"
以便 研判结论对我真正拿着的仓位重点展开

作为 投资者
我想要 通过联想搜索或上传蚂蚁财富截图把新标的加进跟踪池
以便 看到想跟踪的标的时一键纳入

作为 投资者
我想要 给一个方向浏览该方向全部相关基金/成分股清单
以便 从全量中挑选真正想关注的标的
```

## 5. 总体方案

```
                 ┌─ cron seed「0 9,21 * * *」单 seed 双时点（mailReport 既有先例；BUILTIN_JOB_SEEDS 按 type+name 幂等）
workflow_definition（一份模板）◄──── workflowTrigger ──── 互斥：同定义 running → skipped
                 └─ 21:00 为同一 seed 的第二时点 ─┘

start → marketPull(全源并采,输出 sourceStatus) → newsPull(多源新闻)
      → llm(研判:注入低频准则/前日复盘/多源加权/关注标的清单；并生成邮件正文HTML) → jsonExtract(结构化校验+金额clamp)
      → marketSave(行情/新闻/研判幂等落库) → mailSend(htmlVar模式 {{llmX.html}}；图片仅限自有CDN白名单)
      → output

（P2 独立于画布）marketOutlookBackfill.job 每日 16:30：基准收盘涨跌 → 回填 outlook.actual/hit
```

- 方向 = 数据：`cron_config` 中订阅配置（directionKey → 标的池、源清单、邮件接收人、maxAmount、enabled）
- 工作流 = 模板：run 时 input 传 `directionKey`；当前两方向可各建一条定义（复制画布），将来多方向亦然
- 单源失败不拖垮整轮：失败记入 `sourceStatus` 结构化输出 + step 日志，落库只写成功源
- **标的分层**（定稿）：层1 基准指数锚（`1.000688` / `2.H30269`，研判命中基准）｜层2 采集池（精选 4~6 标的，`watched` 星标关注）｜层3 成分浏览（全量清单按需查，不自动采集）

## 6. UI/UX（admin 后台）

新 views 域 `views/admin/market/**`（**实施已确认**：路径 `/admin/market/*`，与定时任务、share 等后台管理页同域，routeMeta 含 SEO 三件套 + requiresAuth + `role: 'admin'`；auto.ts 自动注册，无需改路由代码）。

| 页面 | 内容 |
|------|------|
| 行情图表页 | 方向 Tab × 源 Segmented 双维切换（`universalTransition` 平滑形变）；对比折线/面积图；日历热力图（红涨绿跌，命中实心/偏差空心）；蜡烛图 + 成交量副轴；多源对比条形（数值不一致高亮差异徽标） |
| 研判页 | 研判卡片：操作大标签（买入/持有/减持/观望）+ 金额档位 chip（建议档高亮）+ 置信度色点 + 理由折叠（引用新闻源 badge 可溯源）+ **关注标的逐标的结论区**；「研判 vs 实际」双列时间线 + 30 天命中曲线 |
| 新闻页 | 按方向/源过滤的新闻列表，多源均报道标记 |
| **标的池管理** | 采集池增删改：**fundsuggest 联想下拉**（输入基金名/代码实时候选，已实测）+ **星标关注** toggle（watched）+ **截图上传识别**（P2：上传蚂蚁财富截图 → 视觉识别候选 → 确认入池）；每标的显示类型（etf/fund/stock/rate）与基准标记 |
| **成分浏览**（P2） | 方向 → 指数成分股/相关基金全量清单（表格 + 搜索过滤）；条目可"加入采集池/设为关注"；成分股接口待补探（§9.6） |

视觉纪律：红涨绿跌（A 股习惯，与美股相反，**勿做反**）；暗色模式对齐 admin 既有 token；768 断点移动端适配；`dataZoom` 小屏换内置缩放；免责声明常驻页脚。图表库 **ECharts**，`echarts/core` 按需注册（不整包 import）——**仓库当前未引入，需在 admin 新增 `echarts` 依赖（实施已确认）**。

> 评审定稿：本需求接受文字规格，不另出线框图；开发阶段按 `page-design` skill 细化视觉与交互。

## 7. API 契约

统一 `{ code, success, msg, data }`，列表 `data.records/total/current/size`；HTTP 侧 `jwtMust + roleMust('admin')`。

```
GET  /api/market/quote/daily     行情列表（direction/symbol/source/dateFrom/dateTo + 分页）
GET  /api/market/quote/sources   已接入源清单（sourceKey/名称/字段能力集/状态）
GET  /api/market/news            新闻列表（direction/source/dateRange + 分页）
GET  /api/market/outlook         研判列表（direction/dateRange + 分页，含 hit/actual + watchedFocus）
GET  /api/market/hit-stats       命中率统计（近 N 天命中曲线数据）
GET  /api/market/subscription    订阅配置读取（cron_config KV）
PUT  /api/market/subscription    订阅配置更新（整对象覆盖）
GET  /api/market/symbol/search   标的联想搜索（?keyword= → fundsuggest 代理；返回 code/name/type 候选）
POST /api/market/symbol/recognize 截图识别（P2；multipart 图片 → LLM 视觉 → 候选 → 前端联想确认入池）
GET  /api/market/universe        成分浏览（P2；?direction= → 指数成分股/相关基金全量清单）
POST /api/market/run             立即触发一轮采集+研判；body { directionKey? }（缺省=全部 enabled 方向逐方向各起一轮）；manual source 不受互斥限制
```

**错误码**：沿用全局契约，不另设私有错误码——400 参数错误（zod 校验明细）、401 未登录 / 403 非 admin（`jwtMust`/`roleMust` 既有语义）、404 资源不存在（方向/记录不存在）、500 服务端错误；业务错误 `BusinessError` msg 直出。

## 8. 数据模型

```sql
-- 行情日快照：唯一键 = date + direction + symbol + source（幂等 upsert 的根）
CREATE TABLE market_quote_daily (
  id INT AUTO_INCREMENT PRIMARY KEY,
  trade_date DATE NOT NULL,              -- 以数据源返回的实际交易日为准（非抓取日）
  direction VARCHAR(32) NOT NULL,        -- tech | bond_dividend_lowvol
  symbol VARCHAR(32) NOT NULL,
  symbol_name VARCHAR(64) NOT NULL,
  source VARCHAR(32) NOT NULL,           -- eastmoney | tencent | sina | fundeastmoney
  open DECIMAL(12,4), high DECIMAL(12,4), low DECIMAL(12,4), close DECIMAL(12,4),
  prev_close DECIMAL(12,4),
  change_pct DECIMAL(8,4),               -- 涨跌幅 %
  volume BIGINT, turnover DECIMAL(16,2), -- 成交量/成交额
  extra JSON,                            -- 各源扩展字段（换手率/PE/PB/净值等，按源能力）
  fetched_at DATETIME NOT NULL,
  UNIQUE KEY uk_quote (trade_date, direction, symbol, source),
  INDEX idx_quote_dir_date (direction, trade_date)
);

-- 新闻：多源并存
CREATE TABLE market_news (
  id INT AUTO_INCREMENT PRIMARY KEY,
  direction VARCHAR(32) NOT NULL,
  source VARCHAR(32) NOT NULL,           -- cls | wallstreetcn | jin10 | sina7x24 | eastmoney
  title VARCHAR(255) NOT NULL,
  summary TEXT,
  published_at DATETIME,
  url VARCHAR(500),
  multi_source_confirmed BOOLEAN DEFAULT FALSE,  -- 多源均报道加权标记
  fetched_at DATETIME NOT NULL,
  UNIQUE KEY uk_news (direction, source, title, published_at),
  INDEX idx_news_dir_date (direction, published_at)
);

-- 研判
CREATE TABLE market_outlook (
  id INT AUTO_INCREMENT PRIMARY KEY,
  trade_date DATE NOT NULL,
  direction VARCHAR(32) NOT NULL,
  slot VARCHAR(4) NOT NULL,              -- 'am'（盘前预测）| 'pm'（晚间复盘+次日展望）
  benchmark_symbol VARCHAR(32) NOT NULL, -- 命中基准：科技=1.000688（科创50指数）；债&红利=2.H30269（红利低波指数）
  run_id INT NOT NULL,                   -- 关联 workflow_run
  action VARCHAR(16) NOT NULL,           -- buy | hold | reduce | wait（枚举硬校验）
  amount_suggestion INT,                 -- 建议金额（元，百元档；已 clamp 至 maxAmount）
  conviction VARCHAR(8),                 -- strong | medium | weak
  reasons TEXT, news_refs JSON, risk_notes TEXT,
  actual_change_pct DECIMAL(8,4),        -- 收盘后由回填 job 写入（am 行=当日实际；pm 行=次日对展望的实际）
  hit BOOLEAN,                           -- 回填 job 计算：预测方向与基准实际涨跌同向=命中
  created_at DATETIME,
  UNIQUE KEY uk_outlook (trade_date, direction, slot),
  INDEX idx_outlook_dir (direction, trade_date)
);
```

订阅配置（`cron_config` KV，照 `providerConfigService` 先例，单一数据源不兜底）：

```json
{
  "directions": {
    "tech": { "name": "科技", "benchmark": {"code": "1.000688", "name": "科创50指数"}, "symbols": [{"code":"588000","name":"科创50ETF","type":"etf","watched":true}, {"code":"513100","name":"纳指ETF","type":"etf","watched":false}], "enabled": true },
    "bond_dividend_lowvol": { "name": "国债&红利低波", "benchmark": {"code": "2.H30269", "name": "红利低波指数"}, "symbols": [{"code":"512890","name":"红利低波ETF","type":"etf","watched":true}, {"code":"511260","name":"十年国债ETF","type":"etf","watched":false}, {"code":"171.CN10Y","name":"中国10年期国债收益率","type":"rate","watched":false}], "enabled": true }
  },
  "sources": ["eastmoney", "tencent", "sina", "fundeastmoney", "chinabond"],
  "primarySource": "eastmoney",
  "mail": { "to": ["<用户邮箱>"] },
  "llm": { "maxAmount": 3000, "amountSteps": [500, 1000, 2000, 3000] }
}
```

（标的代码以接入核实为准；清单配置化可随时增删；`watched=true` 即"关注"，研判 prompt 注入重点。）

> **落地方式（实施修正，2026-11-09）**：仓库惯例为 `sequelize.sync()` **只建缺失新表**（`database-check.ts` L29-34 注释实证），改旧表才写 `src/migrations/` 手写迁移——本需求 3 张均为新表，**走 schema model + sync 自动建表，不写迁移文件**；⚠️ 新 model 必须在 `config/db.ts` import + 注册，否则触发「未注册表清理」安全阀被 DROP。
> **枚举归属**：`action/conviction/source/slot` 等前后端共享枚举入契约包（现有实际包名 `@zandian/contracts`，**包命名待用户决策，见附录 B.4**；RUN_STATUS/STEP_STATUS 先例）。
> **数据保留**：行情永久保留；新闻保留 180 天（后续在 dataClean 体系加清理规则，P2 后迭代）。

## 9. 爬取逻辑详设与测试计划（重点章节）

> ⚠️ 本节是全需求最高风险区，采用「探针先行、样本先行、fixture 先行」三先原则；任何一步卡住即停下决策，不带病开工。

### 9.1 S0 探针验证（编码前置门槛）

> **✅ 已执行（2026-11-09）**：33 项探针（首轮 16 + 二轮 11 + 评审补探 6），**26 项通过，关键源全部打通**；交易日期字段双路径定稿（`stock/get` 带 `ut` 的 `f86` 时间戳 / `kline` 末根自带日期）。真实样本 26 份留存 `backend/.test/crossPlatformBackend/fixtures/market/`；完整结论见文末 **附录 A**。

| 步骤 | 内容 | 通过标准 |
|------|------|---------|
| 1 | 用脚本（undici/curl）对下表每个端点发**真实请求**（工作时段与非交易时段各一次） | HTTP 200 + 响应体可解析 |
| 2 | 核对响应字段是否覆盖该源的「必备字段」映射表（见 9.3） | 字段全有值（休市日允许行情为上一交易日） |
| 3 | 将真实响应样本存入 `.test/crossPlatformBackend/unit/market/fixtures/<source>.json` | 每源至少 1 份开盘样本 + 1 份休市样本 |
| 4 | 记录限频表现（连续 20 次请求是否触发封禁/验证码） | 无封禁 |
| 5 | 产出《探针结论》附于本文档后 | 逐源标注：通过 / 降级 / 弃用 |

**探针不通过的源：延后接入，页面源下拉按已接入源动态渲染，不阻塞整体。**

### 9.2 数据源清单与接入要点

| 源 | sourceKey | 用途 | 接入要点 | 已知风险 | S0 实测 |
|----|-----------|------|---------|---------|---------|
| 东方财富 push2 | `eastmoney` | 主展示源：股票/ETF/**指数/利率** | JSON 接口（push2 实时 + push2his 历史），免鉴权，字段最全；**利率锚与指数锚也走此端点**（附录 A.1：secid `171.CN5Y/CN10Y/CN30Y/US10Y`、`2.H30269` 等） | 接口为非官方，可能改版（高发风险） | ✅ |
| 天天基金 | `fundeastmoney` | 基金净值/估值 | f10/lsjz 历史净值（需 Referer）；估值接口盘后无字段 | 同属东财体系，改版联动风险 | ✅（估值待盘中复测） |
| 腾讯行情 | `tencent` | 行情备源（全量并采之一） | `qt.gtimg.cn` 纯文本 GBK，`~` 分割解析 | 字段少（基础六件套）；响应偏慢（实测 3.2s） | ✅ |
| 新浪行情 | `sina` | 行情备源（全量并采之一） | `hq.sinajs.cn` **必须带 Referer 头** | 无 Referer 实测直接 403；字段少 | ✅ |
| 财联社电报 | `cls` | 科技方向新闻主力 | **端点定稿：`GET /v1/roll/get_roll_list`**，签名 = md5(sha1(按 key 排序的 query 串)) | 签名算法变更即失效（已验证可用，降为常规维护项） | ✅ |
| 华尔街见闻 | `wallstreetcn` | 债券/宏观新闻主力 | `api-one-wscn.awtmt.com/apiv1/content/lives` | 反爬中等 | ✅ |
| 金十数据 / 新浪 7×24 / 东财快讯 | `jin10` 等 | 新闻兜底聚合 | 常规抓取 | 噪音多，靠 LLM 过滤 | ✅ |
| 东财基金联想 | `fundsuggest` | 标的搜索/基金族浏览 | `FundSearchAPI.ashx?key=` → code/name/公司/经理 | 搜索接口非行情，改版影响录入体验 | ✅ |
| ~~中债官网~~ | ~~`chinabond`~~ | ~~国债收益率曲线~~ | **弃用**（实测 404）；利率锚改用东财 171.CNxx 族 | — | ❌ 弃用 |
| ~~中证指数官网~~ | ~~`csindex`~~ | ~~指数点位/权重~~ | **弃用**（接口参数不可用）；指数锚改用东财 secid `2.H30269`/`2.930955`/`1.000922` | — | ❌ 弃用 |

**明确不接**：雪球（cookie 维护成本）、同花顺（反爬强）、支付宝/蚂蚁财富抓取（风控+条款风险，持仓走官方账单导出解析，见"后续"）。

### 9.3 解析归一设计

- **一个源一个 parser**：`service/Workflow/utils/marketParsers/<source>.ts`，格式差异（JSON/文本分割/Referer 头）全部封装在 parser 内。
- 输出统一归一：**核心字段**（open/high/low/close/prevClose/change_pct/volume/turnover，所有源必备）+ **扩展字段**（按源能力进 `extra` JSON，不强归一）。
- `marketPull` 节点：config 接收 `sources[]`，p-limit 并发 2~3，礼貌 UA、请求间隔；输出 `{ quotes: [...], sourceStatus: { eastmoney: 'ok' | 'failed:原因', ... } }`。
- 交易日正确性：`trade_date` 取**数据源返回的交易日期**而非抓取日期（早 9 点抓到的收盘价是上一交易日的，必须归位）。S0 已验证双路径：`stock/get` 带 `ut` 参数的 `f86` unix 时间戳；`kline` 末根自带日期（利率/指数 secid 均支持）——**parser 统一走 kline 末根**（一次拿日期+OHLC+量额），stock/get 作盘中实时参考。
- 新闻归一：`{ source, title, summary, publishedAt, url }`，跨源标题相似度去重 + `multi_source_confirmed` 标记。

### 9.4 测试策略

| 层 | 内容 | 位置 |
|----|------|------|
| parser 单测 | 每源 fixture 驱动（S0 留存的真实样本），断言核心字段归一结果；另备「改版征兆」用例：字段缺失/格式漂移时 parser 抛出**可读错误**而非静默错值 | `.test/crossPlatformBackend/unit/market/` |
| 节点单测 | `marketPull`：mock fetch，验证并发聚合、sourceStatus 降级、单源失败不抛整轮异常；`marketSave`：唯一键冲突 upsert 幂等、action/金额 clamp | 同上 |
| http 冒烟 | test 环境（`NODE_ENV=test`）真请求一轮 S0 通过的源，可跳过标记（`--test-only`），CI 外人工定期跑 | `.test/crossPlatformBackend/http/` |
| 引擎联调 | 手动 `POST /api/market/run` 触发全链路，run-detail 时间线核对每节点 I/O | 人工 + 截图留档 |

### 9.5 「卡住」预案（风险分级响应）

| 信号 | 判定 | 动作 |
|------|------|------|
| S0 某源探针失败 | 接入风险 | 该源延后；主链路用已通过源继续 |
| 上线后某源字段漂移 | parser 单测红 | 修复 parser；期间该源 sourceStatus=failed，页面自动隐藏该源 |
| 接口改版无法快速修复 | 不可控 | 弃用该源（配置摘除），评估替代源；**数据连续性靠多源并采天然兜底** |
| 全部源失败 | 极端 | 该轮 run 落 failed + 站内信告警（`watchFailure` 既有机制），邮件不发 |
| 合规顾虑 | 政策 | 仅低频（2 次/天）抓取公开数据、无登录态、UA 可识别、不存个人信息；如仍有顾虑暂停对应源 |

### 9.6 待补探清单（不阻塞 P0）

| 项 | 用途 | 现状 | 补探方式 |
|----|------|------|---------|
| 东财板块/指数成分接口 | 层3 成分浏览（成分股清单） | `fs=b:BK1036` 探测返回空 | 调参（补 `ut`/换 clist 变体/查板块代码字典）；不通过则成分浏览先只上"基金族"（fundsuggest 已实测） |
| fundgz 估值字段 | 基金盘中估值 | 盘后为空 | 交易时段（9:30–15:00）复测；失败不影响主链路（lsjz 净值可用） |
| `171.CN1Y` | 短端利率（可选） | 无数据 | 试 `171.CN1YEAR` 等变体；非必需 |
| LLM 视觉 provider | 截图识别（§10.4） | llmClient 当前纯文本 | 确认现有 provider 是否支持 image 输入（OpenAI 兼容 content image_url 形态）；支持→小扩展，不支持→评估新增视觉通道 |

## 10. LLM 研判设计

**输入**（prompt 注入）：当日多源新闻（`multi_source_confirmed` 加权）+ 全源行情快照 + 利率数据 + **前一日研判与实际涨跌的复盘**（让模型知道自己昨天对错）+ **关注标的清单**（`watched=true`，置于输入首位并要求逐标的重点结论）。

**行为准则**（写死进 prompt）：小额本金（单笔几百~几千）、默认低频操作、无强信号倾向观望/持有、金额档位化输出（500/1000/2000/3000）、看方向与趋势不纠结精确数字、**对关注标的逐个给出独立结论**。

**输出 schema**（`jsonExtract` 节点硬校验）：

```json
{
  "action": "buy | hold | reduce | wait",
  "amountSuggestion": 1000,
  "conviction": "strong | medium | weak",
  "watchedFocus": [{ "symbol": "588000", "name": "科创50ETF", "action": "hold", "note": "…" }],
  "reasons": "…",
  "newsRefs": ["…"],
  "riskNotes": "…"
}
```

**校验与 clamp**：action 必须在枚举内；`amountSuggestion` 四舍五入到百元档且强制 clamp 至 `maxAmount`（默认 3000），越界记 `riskNotes: "建议幅度超限，已截断"`；`watchedFocus` 仅校验数组形状（symbol 必须属于关注清单；**2026-11-10 口径修订：白名单为全方向 watched 并集**——移动端市场自选引入全局关注语义，跨方向标的结论不再被拒，实现见 MarketService.getWatchedSymbols）；缺字段重试一次，再失败落 step 错误。**落库数据必须是合法形状**。

**命中基准与复盘回填（已定稿）**：

- **基准指标**：科技 → 科创50 指数（东财 secid `1.000688`，S0 实测 1256.96）；国债&红利低波 → 红利低波指数（东财 secid `2.H30269`，S0 实测 11345.80）。"涨跌预测"的命中以基准指数当日涨跌幅判定。
- **回填机制**：**独立小 job `marketOutlookBackfill`（第 20 个 cron job）**，每日 16:30 执行——读当日/前日 outlook 行 → 取基准指数收盘涨跌 → 写回 `actual_change_pct` + `hit`。纯读库写库、可单测，画布保持单一职责（评审定稿，弃用"画布前置步骤"方案）。
- **回填规则**：am 行（盘前预测）当日 16:30 回填当日实际；pm 行（复盘+次日展望）次日 16:30 回填展望命中。

### 10.4 截图识别添加标的（P2）

- **流程**：标的池管理页上传蚂蚁财富页面截图 → `POST /api/market/symbol/recognize` → llmClient 视觉调用提取图中基金名/代码 → 返回候选列表 → 前端走 fundsuggest 联想确认 → 入池（watched 默认 true——用户截图的多半是想关注的）。
- **前提**：llmClient 视觉扩展（当前纯文本）。OpenAI 兼容接口形态为 messages content 数组含 `image_url`；**实施前先确认现有 provider 支持度**（§9.6 待补探），不支持则评估新增视觉通道或延后。
- **降级**：识别失败/低置信 → 明确提示"识别失败，请手动输入"，走联想下拉兜底；不静默猜测。
- **边界**：图片 ≤5MB；仅用于提取基金名/代码，截图不落库（即传即用）。

## 11. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 某源抓取失败 | sourceStatus 记录，落库写成功源，页面隐藏该源，邮件对比行标注"无数据" |
| 全部源失败 | run=failed + 站内信，邮件不发 |
| 节假日/休市 | 行情 trade_date 归位为上一交易日；研判标注"休市，参考意义有限"；邮件正常发（内容自然稀薄） |
| 重复触发（同定义 running） | 引擎互斥自动 skip，cron job 记日志不报错 |
| LLM 输出非法 | 重试一次 → 仍非法则该轮研判缺失，落 step 错误，邮件不含研判段 |
| 关注标的当日无行情 | watchedFocus 该标的标注"今日无行情数据"，不缺省编造 |
| 截图识别失败/低置信 | 提示手动输入，走联想下拉兜底；不静默猜测 |
| 邮件发送失败 | 落库数据不受影响，step 记错误，重跑该轮仅补发 |
| 页面无数据/加载失败 | 空态占位 + 错误重试；源切换记住上次选择（localStorage） |
| 非 admin 访问 /api/market/* | `jwtMust`/`roleMust('admin')` 既有语义：401 未登录 / 403 无权；前端隐藏入口 |
| 订阅配置并发 PUT | 整对象覆盖（last-write-wins），单人使用无实际冲突，不做行级锁 |

## 12. 风险与应对

| 风险 | 等级 | 应对 |
|------|------|------|
| 爬取源接口改版（非官方接口共性） | **P0·高** | S0 探针门槛 + fixture 单测即时发现 + 多源并采天然冗余 + 配置化摘除 |
| LLM 研判质量不稳定 | **P1·中** | 结构化输出硬校验 + 命中率回看校准信任 + 免责声明 + prompt 低频准则 |
| 新闻源签名/反爬变更 | **P1·中** | cls 签名算法 **S0 已验证可用**（`/v1/roll/get_roll_list`）；失效则靠兜底聚合源 |
| 视觉 provider 缺失/识别质量差（截图识别） | **P2·中** | 前置确认 provider 支持度（§9.6）；失败降级手输联想；不做强依赖 |
| 免责/合规 | **P2·中** | 仅公开数据低频抓取；产品全链路「AI 参考建议，非投资建议」定位 |
| ECharts 包体 | **P2·低** | echarts/core 按需注册 |

## 13. 验收标准

> 2026-11-09 C.10 代码侧终检勾检（勾=代码/单测已验证；注记=需运行时联调或属 P1/P2 范围）

- [x] S0 探针：全部拟接入源产出结论附档，fixtures ≥ 每源 2 份（**28 份留存** `backend/.test/crossPlatformBackend/fixtures/market/`）
- [ ] 09:00 / 21:00 定时触发各成功一轮（run=success），同定义互斥生效（代码侧就绪：seed 已建 enabled:false 待 workflow 定义回填 definitionId 后启用——C.11；互斥为 RunEngine 既有能力；**运行验证待联调**）
- [x] `market_quote_daily` 按 4 元唯一键幂等：同日重跑不产生重复行（真库集成单测验证：重跑 1 行 close 覆盖）
- [x] 单源失败不中断整轮：sourceStatus 可见（节点单测验证；sourceStatus 出参供页面/邮件消费；「该源隐藏」属邮件模板细节 P1）
- [ ] 邮件含：主源行情 + 各源对比小字 + 新闻摘要 + 研判（含免责声明 + 关注标的重点段）（**P1 范围**：mailSend htmlVar 节点在 workflow 定义编排，代码侧链路现成）
- [x] 研判输出经 schema 校验，金额越界被 clamp 且留痕；watchedFocus 逐标的结论落库并展示（marketSaveNode 单测 + outlook 页 watchedFocus 段）
- [x] 后台图表：方向/源切换、日历热力图、命中曲线渲染正确，暗色与红涨绿跌无误（QuoteChart/CalendarHeatmap/HitCurve 已建挂载；echarts 色板显式红绿；**暗色/首屏待运行时人工目检**）
- [x] 标的池管理：联想搜索出候选、增删改生效、星标关注后下一轮研判 watchedFocus 包含该标的（联想代理实测；watched→白名单派生链路单测；「下一轮研判」运行验证随 C.11 联调）
- [ ] 截图识别（P2）：上传截图返回候选并可入池；识别失败降级手输提示（**P2 未实施**，501 占位已挂；降级路径=联想搜索+手输兜底已可用）
- [x] parser 单测全绿（fixture 驱动）；节点单测覆盖幂等与降级（26/26 + 11 例；全量 424/424 含 DB 集成组真库跑通）
- [x] 手动触发接口可用且鉴权（jwtMust + admin）（POST /api/market/run，11 端点全鉴权）
- [x] 回填 job 16:30 自动执行：am 行当日回填实际涨跌与 hit，pm 行次日回填展望命中（job+seed+真库单测验证 am 当日/pm 历史日期两路径；调度自动触发随 seed 启用联调）
- [ ] 性能：单轮采集+研判 ≤90s（腾讯源 3.2s/标的实测基准）；后台行情/研判列表接口 P95 ≤500ms；图表首屏渲染 ≤1s；联想搜索 P95 ≤300ms（**需运行时压测**；联想防抖 300ms 已按验收口径实现）

## 14. 实施排期建议

| 阶段 | 内容 | 备注 |
|------|------|------|
| S0 | 探针验证 + fixtures（已完成 ✅） | 硬门槛已过；§9.6 待补探项不阻塞 |
| P0 | 3 节点 + 3 表 + 2 方向 workflow 定义 + cron seeds + 后台图表页 + **标的池管理页（联想搜索 + 星标关注）** | 确定性功能 |
| P1 | 邮件推送（A 方案模板） | 链路现成 |
| P2 | LLM 研判（含 watchedFocus）+ jsonExtract 校验 + 独立回填 job（第 20 个）+ 命中曲线 + **截图识别（llmClient 视觉扩展）** + 成分浏览页（待补探） | 唯一不确定项，预期管理到位 |

## 15. 后续行动

1. [x] 执行 S0 探针验证，产出《探针结论》回填本文档 §9.1（**2026-11-09 完成，见附录 A**）
2. [x] 需求评审（`requirement-review`）：**有条件通过**；4 项必改 + 9 项建议优化已全部落入本文档（2026-11-09）
3. [x] 影响面确认（implementation-guide Step 2/4）：勘察结论与文件清单落档附录 B，4 项实施前提获用户确认（2026-11-09）
4. [x] 需求细节讨论收口（2026-11-09 第三轮）：回填=独立小 job；持仓模块=后续（路径 1）；标的录入=手动+联想先行；分层标的结构确认；**截图识别进正稿（P2）**；**关注机制进正稿（watched + watchedFocus）**——均已并入正文
5. [ ] **契约包改名**（用户已定方向：不含 zandian → 方案 a 全仓改名，独立小任务与本需求解耦先行，见附录 B.4）——阻塞 contracts 枚举编码，不阻塞后端其余部分
6. [ ] 按 `implementation-guide` 七步流程进入开发（编码顺序见附录 B.3）

## 附录 A：S0 探针结论（2026-11-09 执行）

> 执行脚本：`.temp/market-s0-probe/` 下 s0-probe（首轮 16）+ s0-round2（11）+ s0-round3/3b/3c（评审驱动补探 6）+ s0-round4-rawtext（parser 原始文本 3 项 + cls 签名复算 1 项），并发 3、礼貌 UA、超时 15s。
> **总结论：37 项探针、30 项通过，关键源全部打通，S0 门槛已过，可进入编码。** 真实样本 28 份留存于 `backend/.test/crossPlatformBackend/fixtures/market/`（含腾讯/新浪原始 GBK 文本与 fundsuggest 响应）。

### A.1 定稿端点与实测证据

| 域 | 定稿端点 | 实测证据 |
|----|---------|---------|
| 行情主源 | `push2.eastmoney.com/api/qt/stock/get`（secid `1.588000` 等） | 科创50ETF华夏 最新 1.327、涨跌 0.08%，必备字段（OHLC/昨收/量额/涨跌幅）齐全 |
| 行情历史 | `push2his.eastmoney.com/api/qt/stock/kline/get`（`klt=101` 日线） | 5 根 K 线（日期,O,H,L,C,量,额,…） |
| 行情备源1 | `qt.gtimg.cn/q=sh588000,sh513100,sh512890,sh511260`（GBK，`~` 分割） | 4 标的齐全（响应 3.2s，偏慢但可用） |
| 行情备源2 | `hq.sinajs.cn/list=...`（GBK，**必须 Referer: finance.sina.com.cn**） | 4 标的齐全；负面对照：无 Referer 实测 403 |
| 基金净值 | `api.fund.eastmoney.com/f10/lsjz`（需 Referer） | 110022 单位净值 2026-11-06: 3.0050 |
| 基金估值 | `fundgz.1234567.com.cn/js/<code>.js` | 接口可达，盘后估值字段为空 → **交易时段复测**（非阻塞） |
| 利率锚 | `push2.eastmoney.com` secid **`171.CN5Y` / `171.CN10Y` / `171.CN30Y` / `171.US10Y`** | 5Y=1.3048、10Y=1.5929、30Y=2.0699、US10Y=4.8492 |
| 指数锚 | `push2.eastmoney.com` secid **`2.H30269`（红利低波）/ `2.930955`（红利低波100）/ `1.000922`（中证红利）** | 全部返回点位（11345.8 / 11761.08 / 5561.92） |
| 命中基准·科技 | secid **`1.000688`（科创50指数）** | 实测 1256.96（涨跌 +0.3%） |
| 标的搜索/基金族 | `fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?key=` | 搜"科创50ETF华夏"返回 588000 全名/公司/经理；搜"科创50"返回 9+ 只相关基金（ETF+联接 A/C 族） |
| 交易日字段 | `stock/get` 带 `ut=fa5fd1943c7b386f172d6893dbfba10b` 时 **`f86` 即 unix 时间戳**；`kline` 末根自带日期 | ✅ 双路径验证：CN10Y kline 末根 2026-11-09 收=1.5929、H30269 kline 末根 2026-11-09 收=11345.80 |
| 新闻主力·科技向 | **财联社 `GET https://www.cls.cn/v1/roll/get_roll_list`**，参数 `app=CailianpressWeb&category=&last_time=<s>&os=web&refresh_type=1&rn=20&sv=7.8.3&sign=md5(sha1(排序query串))` | 20 条电报 |
| 新闻主力·债向 | `api-one-wscn.awtmt.com/apiv1/content/lives?channel=a-stock-channel&client=pc&limit=20` | 20 条快讯 |
| 新闻兜底 | 金十 `jin10.com/flash_newest.js`；新浪 `zhibo.sina.com.cn/api/zhibo/feed?zhibo_id=152`；东财 `np-listapi.eastmoney.com/comm/web/getFastNewsList` | 三源各 20 条 |

### A.2 弃用与遗留

| 项 | 结论 |
|----|------|
| 中债官网 `yield.chinabond.com.cn/cbweb-mnu/yc/searchZjryc` | HTTP 404，**弃用**；利率锚由东财 171.CNxx 族完整覆盖 |
| csindex 官网 POST 接口（两种参数形态） | 结构不符 / `Parameter Errors`，**弃用**；指数锚由东财 secid 覆盖 |
| `171.CN1Y` | 无数据；短端利率非必需（5Y/10Y/30Y 已足够），后续可试 `171.CN1YEAR` 等变体 |
| 财联社 `nodeapi/telegraphList`、`nodeapi/updateTelegraphList`、`api/telegraph/list` | 均 404；定稿端点为 `/v1/roll/get_roll_list` |
| `f86`/`f124`（stock/get **不带** ut） | 均不返回；**带 `ut` 后 f86 即 unix 时间戳**——trade_date 双路径：kline 末根优先，f86 兜底 |
| fundgz 估值字段 | 待交易时段（9:30–15:00）盘中复测；净值接口（f10/lsjz）已可用，非阻塞 |
| 东财板块成分 `fs=b:BK1036` | 返回空 → 成分浏览的成分股清单**待调参补探**（§9.6）；基金族浏览不受影响（fundsuggest 已实测） |

### A.3 对正文的影响

- §9.2 源清单已按实测更新（利率/指数源并入东财 push2，财联社端点定稿）
- §10 命中基准（`1.000688` / `2.H30269`）与独立回填 job 定稿；§8 outlook 唯一键改 `(trade_date, direction, slot)`（评审必改落档）
- §12 风险表：财联社签名风险由「S0 重点验证项」降为常规维护项
- S0 硬门槛已过，**§14 排期 P0 阶段（3 节点 + 3 表 + workflow 定义 + 后台图表页）可开工**
- 2026-11-09 收口轮新增（已并入正文）：截图识别（§10.4）、关注机制（watchedFocus）、分层标的结构、fundsuggest 实测、持仓模块列"后续"

## 附录 B：实施影响面基线（2026-11-09，implementation-guide Step 2/4 产出）

> **收口更新（2026-11-09 第三轮）**：细节讨论已收口（§15.4），本清单按收口结论更新完毕；任何范围变化先回填本附录。

### B.1 勘察结论（全部实证）

| 事项 | 结论 | 证据 |
|------|------|------|
| 后端接口范式 | `@routeConfig + @middlewares([jwtMust, roleMust('admin')]) + zod type.ts + ctxBody` | `controller/Workflow/WorkflowController.ts` |
| 路由挂载 | `router/market/index.ts` → `api-index.ts` import + 注册一行（workflowRouter 同款） | `router/api-index.ts` L28/L61 |
| 新表落地 | `sequelize.sync()` 只建缺失新表；改旧表才写迁移 | `utils/database-check.ts` L29-34 |
| 模型注册安全阀 | 新 model 必须 `config/db.ts` import+注册，否则「未注册表清理」DROP | `database-check.ts` L62-70 |
| contracts 模式 | `as const` 枚举对象 + type 导出 | `contracts/src/workflow.ts` |
| cron seed | `BUILTIN_JOB_SEEDS`；`0 9,21 * * *` 双时点有 mailReport 先例 | `cron/index.ts` L83-90 |
| 前端列表范式 | `useSearchTable/useTableAction + @pkg/ui + routeMeta 导出 + ResponseChain.getData()` | `views/admin/cron/index.tsx` |
| 前端路由 | `views/**/index.tsx` 自动注册 + routeMeta eager，无需改 auto.ts | `router/auto.ts` L15-33 |
| ECharts | 仓库不存在，需 admin 新增依赖 | grep 无命中 |

### B.2 文件清单

**后端**（`backend/apps/crossPlatformBackend/src/`，12 处）：新增 `schema/market/`（MarketQuoteDaily/MarketNews/MarketOutlook）、`service/Workflow/utils/marketParsers/`（eastmoney/tencent/sina/fund）、`service/Workflow/nodes/`（marketPull/newsPull/marketSave）、`cron/jobs/marketOutlookBackfill.job.ts`、`repository/MarketRepository.ts`、`service/Market/MarketService.ts`、`controller/Market/`（含 type.ts）、`router/market/index.ts`；修改 `nodeRegistry.ts`（+3）、`cron/jobs/index.ts`（+1）、`cron/index.ts`（seeds +2）、`config/db.ts`（注册 3 model）、`router/api-index.ts`（+1）

**跨包**（`backend/packages/contracts/`，2 处）：新增 `src/market.ts`（MARKET_DIRECTION/OUTLOOK_ACTION/CONVICTION/QUOTE_SOURCE/SLOT），修改 `src/index.ts`（re-export）——**受 B.4 命名决策阻塞**

**前端**（`frontApps/apps/admin/`，12+ 处）：修改 `package.json`（+echarts）；新增 `src/api/market/index.ts`、`src/constants/market.ts`（展示 META：文案+颜色，前端专属）、`src/views/admin/market/{quotes,outlook,news,symbols,settings,universe}/index.tsx` + 图表组件（QuoteChart/CalendarHeatmap/SourceCompare/HitCurve）+ scss（symbols 页含联想搜索/星标/截图上传，P2 起用；settings 页管邮件接收人/maxAmount/enabled）

**测试**：`.test/`（backend）parser fixture 单测（fixtures 已留存 26 份）+ 节点单测；前端随现有 vitest 体系

### B.3 编码顺序（收口后执行，行级落点与自测门禁见 **附录 C**；contracts 因 B.4 后置）

contracts → schema 3 model + `config/db.ts` 注册 → marketParsers（fixture 单测先行）→ 3 个 workflow 节点 + nodeRegistry → cron（backfill job + seeds）→ MarketRepository/Service → Controller + router 挂载 → 前端 api 封装 → 标的池管理页（联想+星标，P0）→ 图表/研判/新闻页 → 成分浏览 + 截图识别（P2）→ 自测（`pnpm adminBackend:typecheck` / `pnpm adminFront:typecheck` / `tsx --test`）

### B.4 待决事项

1. **契约包改名**（阻塞 B.2 跨包项；**用户已定方向：包名不含 zandian**）：现有契约包实际名为 `@zandian/contracts`（`backend/packages/contracts`，前端以 link 方式引用，workflowEnums/constants 已在用）。按用户偏好执行方案 a：
   - **a) 全仓改名**（如 `@pkg/contracts`）：改 package.json name + 全仓 import 路径 + link 引用，独立小任务，建议与本需求解耦先行
   - ~~b) 保持现名~~（与用户方向不符，弃）
   - **改名完成前 contracts 枚举不动工**（枚举可后置到前端阶段前，不阻塞后端 schema/parser/节点）
2. ~~其余需求细节~~ 已收口（2026-11-09，见 §15.4）

### B.5 已确认的实施前提（2026-11-09 用户确认）

- [x] 跨包新增 contracts `market.ts`（命名待 B.4）
- [x] admin 新增 `echarts` 依赖（按需引入）
- [x] 新表走 schema + sync 自动建表，不写迁移文件（§8 已同步修正）
- [x] 页面归属 `views/admin/market/**`（§6 已同步修正）

## 附录 C：分步实施细案（行级，2026-11-09 定稿）

> **门禁规则**：每步完成 → 跑该步「自测」命令 → 通过才进下一步；不通过则修复重跑，不得跳步。contracts 枚举按 B.4 后置（契约包改名完成后补）。用户明确要求每步自测（覆盖 CLAUDE.md §15 默认不跑测试偏好）。
>
> **进度看板**：C.1 ✅ 数据模型层｜C.2 ✅ 解析器层（26/26）｜C.3 ✅ 拉取节点层（5/5）｜C.5 ✅ 仓库/服务层（全量 418/418 含真库集成）｜**C.3b ✅ marketSave 落库节点**（2026-11-09：节点 +6 用例：全量落库/金额档位/outlook 缺省跳过/非法 action fail fast（行情已落库先落原则）/slot 与 quotesRef 配置错误/缺必填；tsc + eslint）｜**C.4 ✅ cron 层**（2026-11-09：marketOutlookBackfill.job（dryRun 支持）+ jobRegistry + BUILTIN_JOB_SEEDS +2——市场情报研判触发 `0 9,21 * * *` enabled:false（definitionId 回填后启用，C.11）+ 命中回填 `30 16 * * *` enabled:true；cron/registry.test.ts 契约同步（类型 19→20、seeds 18→20、seed 唯一类型 18→19——workflowTrigger 两条内置 seed）；tsc + eslint + **全量单测 424 例 0 fail**）｜**C.6 ✅ controller/router 层**（2026-11-09：MarketController 11 端点（§7 全量：quote/daily + quote/sources 静态 META + news + outlook + hit-stats（聚合+近 N 天时间线）+ subscription GET/PUT + symbol/search fundsuggest 代理 + run（单方向/全方向、slot 缺省按北京 15 点界）+ recognize/universe 字面 501 占位）；controller/Market/type.ts DTO（SubscriptionPutReq/MarketRunReq）；router/market/index.ts + api-index 挂载；MarketService 扩查询面（listQuotes 分页+DECIMAL Number 归一/listNews/listOutlooks/hitOverview/runAll）；tsc + eslint + 424 例 0 fail）｜**C.7a ✅ 前端 api + 展示常量**（2026-11-09：api/market/index.ts（9 接口封装，reqResolve+reqToast 范式对齐 api/cron；§7 订阅 symbols 对象数组类型）+ constants/market.ts（红涨绿跌 POSITIVE=#f5222d/NEGATIVE=#52c41a、金额档位 [500,1000,2000,3000]、方向/研判/源 META）；**C.7b ✅ echarts**（2026-11-09 19:15 网络恢复，`pnpm --filter @pkg/admin add echarts` 25.9s 装成 **^6.1.0**（latest；echarts/core 按需入口与 5.x 兼容，tsc 通过；渲染细节人工目检注记）；阻塞解除）；typecheck 门禁 = market 文件 0 错（packages/* 预存在 5+ 处债务留档：rootClassName/implicit any/@zandian contracts TS2307）｜**C.8 ✅ 标的池管理页**（2026-11-09：views/admin/market/symbols/ 三件套；方向 Tab + 星标 Switch/代码/名称/类型 Tag/基准标记/删除（commonDelete 高危防线，保存时整对象 PUT）+ SymbolAddModal（Select 远程联想防抖 300ms + Enter 手输兜底 + 类型手选，新标的默认 watched）；**订阅 schema 对齐文档定稿**：directions[].watched: string[] → symbols: [{code,name,type,watched}]（MarketService interface/DEFAULT_SUBSCRIPTION 按 §7 示例预置/setSubscription 校验/getWatchedSymbols 派生 + controller zod + 前端类型同步；后端 tsc + 424 例 0 fail 回归）；typecheck + lint market 0 错）｜**C.9a ✅ 新闻/订阅设置/研判卡片页**（2026-11-09：news/（方向 Tab+源过滤+分页列表+多源确认徽标）、settings/（maxAmount 档位提示+邮件接收人 tags+8 源 Switch 开关+主源+方向 enabled；**订阅 schema 补齐 §3 定稿字段**：mail.to/sources/primarySource/方向级 enabled——DEFAULT_SUBSCRIPTION/setSubscription 校验/runAll 只跑 enabled 方向/runOnce 拒停用方向/controller zod/前端类型同步，后端回归 tsc+424 例 0 fail）、outlook/（命中统计行+双列时间线卡片：action 红买绿减大标签+金额档 chip+置信色点+理由折叠+watchedFocus 逐标的段+回填结果红涨绿跌）；**C.9b ✅ 图表组件**（2026-11-09：quotes 页主体（方向 Tab+源过滤+分页行情表红涨绿跌+**SourceCompare 跨源对比表**）+ **QuoteChart** 收盘多线折线（symbol 分组≤8、tooltip 红涨绿跌着色）+ **CalendarHeatmap** 日历热力（当日均值 visualMap 红正绿负）+ **HitCurve** 命中曲线（单轮基准涨跌柱红涨绿跌+滚动命中率 10 轮窗口线）——echarts/core 按需注册+universalTransition，挂载 quotes/outlook 两页；tsc market 0 错 + eslint 0 违规）；typecheck（market 0 错）+ eslint（market 目录 0 违规；注意：全局 `adminFront:lint` 键因 eslint 引擎级问题崩溃，预存在，与本次文件无关）｜**C.10 ✅ 全量终检**（2026-11-09 19:2x：DB 恢复后全量单测 **424/424 含 DB 集成组真库跑通 0 skip**；后端 tsc+eslint 净、前端 tsc market 0 错+eslint market 0 违规；§13 验收 13 项勾检入档——勾 8 项代码侧验证/注记 5 项（C.11 联调、P1 邮件编排、P2 截图识别、性能压测、暗色目检）；变更清单定稿 `.docs/11-09/市场情报自动化Workflow变更清单.md`；**未 commit，commit message 草稿在清单 §七**）｜**P0 编码完结**——遗留 C.11：workflow 定义×2（画布）+ definitionId 回填启用 seed、contracts B.4 后置、P1 邮件编排、P2 截图识别｜**C.11 🔄 定义落地（2026-11-09 20:1x）**：定义×2 **#40 科技 / #41 国债&红利低波**（7 节点画布 start→pull→news→saveBase→llm→save→output；`.temp/market-c11/create-market-workflow-definitions.ts` 幂等创建）+ 定时 job×2 回填 definitionId 并 **enabled**（`0 9,21 * * *`，下一轮自动触发；旧孤儿 seed 行清理）+ 订阅 KV 补默认源（科技 quote3/news4、国债红利 quote3/news3）+ marketSave **slot 自动判定**（缺省北京 15 点界 am/pm，`resolveSlot` 纯函数+单测；seed 拆条 1→2，契约 21 seeds 同步）+ 画布插入 **saveBase**（行情+新闻先落，LLM 失败不丢数据——§11 行情先落库原则画布级落实，run 5326 实锤：LLM 401 失败但三源行情 10 行已先落）+ 冒烟 run 5315/5316 验证 pull/news 采集与引用插值全通（4.6s 到 LLM）；**测试竞态修复**：marketSaveNode 组改 bond 方向 + 两文件 outlook 清理按 direction 收窄，全量 **425/425，0 fail 0 skip**；**⏸ LLM 研判未闭环**——GLM key 401（`AI_REVIEW_GLM_KEY` 失效，5326 确认持续）/stepfun 无 key/内网 m3（172.21.103.57:4000）不可达，解阻任一通道（换 key 或 VPN 回公司网用 m3 免费）即全链路闭环；C.11 详见变更清单 §七
>
> ⚠️ **C.4 复跑注记**：终检时远端开发库（122.51.117.18:23303，.env.development 指向）出现 EHOSTUNREACH 瞬断，DB 集成组按设计自动 skip（纯函数组与注册表契约组全绿、0 fail）；C.10 全量终检时若库恢复将复跑确认（此前 17:20 同库 418/418 含集成组真实跑通）。
>
> **依赖序调整（实施中发现）**：`marketSave` 节点与 `marketOutlookBackfill` job 均依赖 C.5 的 `MarketService`——实际执行序调整为：C.3 拉取节点 ✅ → C.5 仓库/服务 ✅ → **marketSave 节点补注册（下一步）** → C.4 cron → C.6 起 tail 不变。C.3 表中 marketSave 行随之顺延。
>
> **实施定稿补充**：① 幂等写入不用 `Model.upsert`（仓内零先例），quotes 用 `bulkCreate + updateOnDuplicate`（MySQL ON DUPLICATE KEY UPDATE）、news 用 `(source,title)` 先查后写（绕开 publishedAt NULL 使唯一索引失效）、outlook 用 find-then-update 且回填字段永不覆写；② action 枚举定稿 `buy|reduce|hold`、conviction `high|medium|low`（contracts 后置，此为后端单一真源）；③ publishedAt 缺失以抓取时刻兜底并标 `extra.timeIsFetchTime`；④ 集成测试约定：连不上开发库自动 skip，测试数据用 `__TEST__` 标记 + createdAt ≥ 启动时刻清理。

### C.1 数据模型层：3 个 model + db.ts 注册

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/schema/market/MarketQuoteDaily.ts`（约 75 行） | L1 `sequelize-typescript` imports；L3-20 Attributes 接口；L22-32 `@Table`（tableName=`market_quote_daily`，timestamps=true，indexes：`uk_quote(tradeDate,direction,symbol,source)` unique + `idx_quote_dir(direction,tradeDate)`）；L34 起字段列：id(INT 自增 PK)/tradeDate(DATEONLY)/direction(STRING 32)/symbol(STRING 32)/symbolName(STRING 64)/source(STRING 32)/open·high·low·close·prevClose(DECIMAL 18,4)/changePct(DECIMAL 10,4)/volume(BIGINT)/turnover(DECIMAL 20,4)/extra(JSON)/createdAt/updatedAt | 行情日快照；4 元唯一键=幂等 upsert 的根；sync 自动建表（§8 落地方式修正） |
| 2 | 新建 `src/schema/market/MarketNews.ts`（约 55 行） | 同构；`uk_news(source,title,publishedAt)` unique；title STRING 255（超长截断进 extra）、summary TEXT、url STRING 512、publishedAt DATE、extra JSON | 新闻域；唯一键防同源同条重复 |
| 3 | 新建 `src/schema/market/MarketOutlook.ts`（约 80 行） | 同构；`uk_outlook(tradeDate,direction,slot)` unique；slot STRING 4（am/pm）、benchmarkSymbol STRING 32、runId INT、action STRING 16、amountSuggestion INT、conviction STRING 16、watchedFocus JSON、reasons TEXT、newsRefs JSON、riskNotes TEXT、actualChangePct DECIMAL(10,4) 可空、hit BOOLEAN 可空 | 研判域；slot 解决早晚双轮覆盖（评审必改 #1）；actual/hit 由回填 job 写 |
| 4 | 修改 `src/config/db.ts` | L44（`import WorkflowEmailTemplate…` 行）后插 3 行 import；L125（models 数组 `WorkflowEmailTemplate,` 后）插 3 行注册 | ⚠️ 不注册会触发「未注册表清理」DROP（database-check.ts L62-70 安全阀） |

**自测**：`pnpm adminBackend:typecheck` → 退出码 0、无新增错误。

### C.2 解析器层：marketParsers + fixture 单测（fixture 先行）

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/service/Workflow/utils/marketParsers/normalize.ts`（约 90 行） | L1-10 类型：`NormalizedQuote`（核心 9 字段+extra）/`NormalizedNews`；L12 `MarketParseError extends Error`；L20+ `normalizeQuoteRaw`（字段齐全性校验，缺→抛可读错误）/`normalizeNewsRaw`/`dedupeNews`（跨源标题相似度→multi_source_confirmed） | 改版征兆即时暴露：格式漂移抛错而非静默错值（§9.4） |
| 2 | 新建 `eastmoney.ts` / `tencent.ts` / `sina.ts` / `fund.ts`（各 60-90 行） | 每 parser = fetch 函数（礼貌 UA+超时）+ parse 函数（纯函数，吃文本吐归一对象）；eastmoney 含 kline 末根主路径（L20+）+ stock/get f86 兜底 + 171.CNxx/指数 secid/fundsuggest 四个入口；tencent 用 `TextDecoder('gbk')`+`~` split；sina 强制 Referer 头；fund 用 f10/lsjz（Referer） | 格式差异全部封装 parser 内（§9.3 一源一 parser） |
| 3 | 新建 `backend/.test/crossPlatformBackend/unit/market/marketParsers.test.ts` | node:test+assert；逐 fixture（`fixtures/market/*.json` 26 份）驱动 parse 断言核心字段；另备改版用例：砍字段→断言抛 `MarketParseError` | fixture 先行三原则（§9.4） |

**自测**：`cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/market/marketParsers.test.ts` → 0 failed。

### C.3 Workflow 节点层：3 节点 + 注册表

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/service/Workflow/nodes/marketPull.ts` | L1-8 types imports（NodeExecutor/NodeRunError/requireConfig）；L10-25 configSchema（sources[]、direction、symbols[]、timeoutMs）；L27+ run：p-limit(2) 全源并发→parser→单源 try/catch 进 `sourceStatus`（失败不抛）；output `{ quotes, sourceStatus }` | 全源并采+单源降级（§5/§11） |
| 2 | 新建 `src/service/Workflow/nodes/newsPull.ts` | 同构；output `{ news, sourceStatus }` | 多源新闻 |
| 3 | 新建 `src/service/Workflow/nodes/marketSave.ts` | run：插值取上游 `{quotes,news,outlook}`→调 `MarketService.saveRunResults`→output 计数 | 落库层与画布解耦 |
| 4 | 修改 `src/service/Workflow/nodeRegistry.ts` | L62（最后一个 import 行）后加 3 行 import；`NODE_EXECUTORS` 数组（L64 起）尾部加 3 项 | 物料栏/node-types 接口/引擎分发自动跟随（唯一扩展点） |

**自测**：`pnpm adminBackend:typecheck` + `tsx --test …/unit/market/marketPullNode.test.ts`（mock fetch：并发聚合、单源失败降级、sourceStatus 形状）。

### C.4 cron：回填 job + 注册 + seeds

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/cron/jobs/marketOutlookBackfill.job.ts`（约 60 行） | extends BaseJob；`type='marketOutlookBackfill'`；execute→`MarketService.backfillOutcomes()`（am 行当日 16:30 回填、pm 行次日回填；基准指数涨跌比对→actual/hit） | 第 20 个 job；纯读库写库可单测（评审必改 #3） |
| 2 | 修改 `src/cron/jobs/index.ts` | L28（`WorkflowTriggerJob` import）后加 1 行 import；L33 `jobRegistry` 尾部加 `marketOutlookBackfill: MarketOutlookBackfillJob` | job 注册（新增任务三步之 1-2） |
| 3 | 修改 `src/cron/index.ts` | `BUILTIN_JOB_SEEDS`（L36 起）尾部加 2 个 seed：① workflowTrigger「市场情报采集（内置）」`0 9,21 * * *` 单 seed 双时点（mailReport L83-90 先例），`enabled:false` 起步（definitionId 待画布建完定义回填后管理员启用）；② marketOutlookBackfill `30 16 * * *` `enabled:true` | seed 幂等落 cron_job 表（type+name 判重） |

**自测**：`pnpm adminBackend:typecheck`；（人工）后续起 dev 时核对 scheduler 启动日志两条 seed 均被识别。

### C.5 MarketRepository + MarketService

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/repository/MarketRepository.ts`（约 120 行） | extends `BaseRepository` 模式（CronConfigRepository 范式）；方法组：upsertQuote/upsertNews/upsertOutlook（model.upsert 走唯一键）/listQuotes/listNews/listOutlook（分页+方向/源/日期过滤）/hitStats（近 N 天 hit 曲线聚合）/watched 增删（订阅 KV 内标的池维护）/subscription get/set（复用 `CronConfigRepository.getJson/setJson`，key=`market_subscription`） | Controller 不写 SQL（分层铁律） |
| 2 | 新建 `src/service/Market/MarketService.ts`（约 200 行） | `saveRunResults`（marketSave 节点调用：quotes/news 幂等落库+outlook clamp 后落库）/`backfillOutcomes`（job 调用）/查询透传/`runOnce(directionKey?)`（手动触发：复用 WorkflowService.run，source=manual）/watchedFocus 校验（symbol ∈ 关注清单） | 业务逻辑层 |

**自测**：`pnpm adminBackend:typecheck` + `tsx --test …/unit/market/marketService.test.ts`（连 test 库：同键 upsert 不产重复行、金额 clamp 百元档+上限、backfill am/pm 规则）。

### C.6 Controller + 路由挂载（9 端点）

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/controller/Market/type.ts` | zod schemas：列表查询（direction/source/dateFrom/dateTo/current/size）、subscription PUT body、run body `{directionKey?}`、suggest query `{key}`；@responses 定义 | backend-dto-dev 规范 |
| 2 | 新建 `src/controller/Market/MarketController.ts`（约 220 行） | 9 端点全 `@middlewares([jwtMust, roleMust('admin')])`：§7 的 8 个 + **`GET /api/market/symbol/suggest`**（后端代理 fundsuggest——避免前端直连跨域+反爬，C.8 依赖）+ 预留 `POST /api/market/symbol/recognize`（P2 截图识别，本阶段 501 占位） | WorkflowController 范式复刻 |
| 3 | 新建 `src/router/market/index.ts` | 聚合导出（router/workflow/index.ts 同款，写前先读该文件对齐） | 路由聚合 |
| 4 | 修改 `src/router/api-index.ts` | L28（`import workflowRouter…`）后加 1 行 import；L61（数组 `workflowRouter,`）后加 `marketRouter,` | 挂载到 /api 前缀 |

**自测**：`pnpm adminBackend:typecheck`；（可选 api-tester）冒烟 9 端点鉴权语义（401/403）。

### C.7 前端 api + 展示常量 + echarts 依赖

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | `frontApps/` 执行 `pnpm --filter @pkg/admin add echarts` | package.json dependencies +1 | 图表库（B.5 已确认） |
| 2 | 新建 `frontApps/apps/admin/src/api/market/index.ts` | 9 接口封装（request 双 token/ResponseChain 范式，对齐 api/cron.ts；reqToast successMsg 静默防双弹） | 页面数据层 |
| 3 | 新建 `frontApps/apps/admin/src/constants/market.ts` | 方向/源/action/conviction 的文案+色板 META；**红涨绿跌常量**（POSITIVE=红 #f5222d 系、NEGATIVE=绿，勿反）；金额档位 [500,1000,2000,3000] | 展示层单一来源 |

**自测**：`pnpm adminFront:typecheck` → 0 error。

### C.8 标的池管理页（P0）

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `src/views/admin/market/symbols/index.tsx` | `export const routeMeta = { title:'标的池', requiresAuth:true, role:'admin', … }`；方向 Tab + 标的表格（星标列 watched/代码/名称/来源/操作）+ 增删 | B.2 六页之一；auto.ts 自动注册 |
| 2 | 新建同目录 `components/SymbolAddModal.tsx` | antd Select 远程搜索（防抖 300ms）→ `GET /api/market/symbol/suggest`；选中回填代码/名称；支持手输兜底 | 联想搜索（fundsuggest 已实测）；P95≤300ms 验收 |
| 3 | 新建同目录 `index.scss` | style-writing 规范：完整类名、无行内样式、无 `&__xxx` 缩写 | 视觉纪律 |

**自测**：`pnpm adminFront:typecheck` + `pnpm adminFront:lint`。

### C.9 图表/研判/新闻/订阅设置页

| # | 文件 | 行级落点 | 作用 |
|---|------|---------|------|
| 1 | 新建 `views/admin/market/quotes/`（index.tsx + components/{QuoteChart,CalendarHeatmap,SourceCompare}.tsx + index.scss） | 方向 Tab × 源 Segmented；`echarts/core` 按需注册 LineChart/CalendarChart/BarChart + `universalTransition`；红涨绿跌；暗色 token；768 断点 | 行情图表页（§6） |
| 2 | 新建 `views/admin/market/outlook/`（index.tsx + components/HitCurve.tsx + scss） | 研判卡片（action 大标签+金额档 chip+置信色点+理由折叠+watchedFocus 段）+ 双列时间线 + 命中曲线 | 研判页 |
| 3 | 新建 `views/admin/market/news/`（index.tsx + scss） | 方向/源过滤列表 + multi_source_confirmed 徽标 | 新闻页 |
| 4 | 新建 `views/admin/market/settings/`（index.tsx + scss） | 订阅配置表单（邮件接收人/maxAmount/enabled + 源开关），PUT subscription | 订阅设置页 |

**自测**：`pnpm adminFront:typecheck` + `pnpm adminFront:lint`；（人工）`pnpm adminFront:dev` 目检图表渲染与暗色。

### C.10 终检门禁（全部完成后）

后端 typecheck、前端 typecheck+lint、全部单测重跑 → 对照 §13 验收清单逐项勾检（代码可达项）→ 产出完整变更文件清单 + `commit-message` 生成提交信息 → **交用户 review，不自动 commit**。

### C.11 后置项（本轮不做）

contracts `market.ts`（等 B.4 改名任务）｜workflow 定义×2 + 邮件模板（画布/后台数据）｜成分浏览 universe 页 + 截图识别 recognize 实现（P2，§9.6 补探后）｜fundgz 交易时段复测
