# market-s0-probe（S0 探针验证脚本）

需求：`.docs/11-09/市场情报自动化Workflow需求.md` §9.1（2026-11-09 执行）

## 文件

- `db-probe.ts`：开发库可达性探针（tsx 直连 seq.authenticate，编码期 DB 集成组 skip 诊断用；跑法见文件头部）
- `s0-probe.mjs`：首轮 16 项探针（行情 4 源 / 基金 2 / 利率 3 候选 / 新闻 5 / 指数官网）
- `s0-round2.mjs`：二轮 11 项补探（EM 利率族 / 财联社备选端点 / EM 指数 secid / csindex 备选参数）
- `s0-round3.mjs` / `s0-round3b.mjs` / `s0-round3c.mjs`：三轮 6 项（评审驱动）——命中基准 `1.000688` 科创50指数、交易日字段（f86/f124 → 定稿双路径：kline 末根优先 + stock/get 带 ut 的 f86 兜底）
- `s0-round4-rawtext.mjs`：四轮 4 项（parser 单测驱动）——腾讯/新浪原始 GBK 文本、fundsuggest 响应形态、cls 签名算法复算（与 fixture 逐字一致 ✅）
- `probe-report.json` / `probe-report-round2.json`：完整探测记录
- 真实样本留存：`backend/.test/crossPlatformBackend/fixtures/market/`（后续 parser 单测的 fixture 数据源，28 份）

## 运行

```bash
node .temp/market-s0-probe/s0-probe.mjs
node .temp/market-s0-probe/s0-round2.mjs
```

## 结论速览（2026-11-09）

| 域 | 定稿源 | 状态 |
|----|--------|------|
| 行情主源 | eastmoney push2（stock/get + kline） | ✅ 字段齐全 |
| 行情备源 | tencent qt.gtimg / sina hq（需 Referer，无 Referer 实测 403） | ✅ |
| 基金 | api.fund.eastmoney.com f10/lsjz | ✅；fundgz 估值字段需交易时段复测 |
| 利率锚 | **eastmoney secid 171.CN5Y/CN10Y/CN30Y/US10Y**（中债官网 404 弃用） | ✅ |
| 指数 | **eastmoney secid 2.H30269（红利低波）/ 2.930955 / 1.000922**（csindex 官网接口弃用） | ✅ |
| 新闻主力 | **财联社 `GET /v1/roll/get_roll_list`（md5(sha1(sorted qs)) 签名）**、华尔街见闻 lives | ✅ |
| 新闻兜底 | 金十 flash_newest.js / 新浪 7×24 zhibo / 东财 fastNews | ✅ |

遗留：`171.CN1Y` 无数据（短端利率可选，非阻塞）；fundgz 估值字段待交易时段复测；csindex POST 参数仍 400（已由 EM 指数覆盖，弃用）。

评审落档（2026-11-09）：需求文档 §9.1/§9.2/附录 A 已按三轮结果更新；评审结论「有条件通过」的 4 项必改 + 9 项建议优化已全部落入文档，状态已改「已批准」。
