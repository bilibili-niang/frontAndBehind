# gold-quote-check

远程生产库（122.51.117.18:23303 / admin_project）黄金行情数据核查与盘中细粒度（M5）自测脚本集合。连接凭据取自 `backend/.env.development` 的 `DATABASE_*`。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `query.cjs` | 核查 market_gold_quote 日级数据：行数/按源聚合/pullTime 是否一天多条（M5 立项证据） |
| `workflow-check.cjs` | 核查生产库工作流定义清单、运行状态分布、goldPull 运行记录、gold/market 相关 cron_config |
| `workflow-schedule-check.cjs` | 查工作流 #42/#43 节点构成与全部 workflowTrigger 定时任务排期 |
| `kline-probe.cjs` | 探测东财 push2his K 线接口：上金所 m:118 品种小时线(klt=60)/分钟线(klt=1)可用性与回补深度 |
| `intraday-verify.cjs` | 验证 market_gold_quote_intraday 表结构与 hour/minute 入库聚合、抽样行 |
| `retention-test.cjs` | 分钟线保留清理实测：retention=0 → pull → minute 应清空/hour 保留 → 恢复 90 并回补 |
| `cron-config-describe.cjs` | 查 cron_config 表结构（id 为 char(32) 手填，INSERT 需显式 id） |
| `orchestration-verify.cjs` | 验证编排落地：工作流 #45 定义 + trigger 任务 + 运行记录 |
| `trigger-job-check.cjs` | 按名称/REGEXP 查 definitionId=45 的 workflowTrigger 任务 |
| `history-depth-probe.cjs` | M6 源端回补深度探针：六档 klt（101/60/30/15/5/1）拉通性与历史深度实测（日线全历史 2004 起 5565 根 / min5 约 13 天 / minute 约 2 天） |
| `free-source-depth-probe.cjs` | 免费/低价源小时级历史深度横向探针（2026-11-18）：新浪期货 AU0 t=60 约 5 个月（1023 根）/t=240 约 15 个月/日级 2008 起 4592 根；东财期货主连 klt=60 仅 13 天；腾讯 ifzq 接口不认期货/现货码；新浪 gds_ 上金所现货只有实时无 K 线。结论支撑 M7 期货源接入（.docs/11-18/黄金期货行情源接入需求.md） |
| `m6-verify.cjs` | M6 自测：登录 → 手动 pull → bars 端点 day/min5/非法 granularity 断言（token 用后即删） |

## 运行方式

```bash
node .temp/gold-quote-check/<脚本>.cjs
```

- 脚本在 `.temp/` 下解析不到 pnpm 依赖，统一 `createRequire` 指向 `backend/package.json`（AGENTS §17.14）。
- `retention-test.cjs` 依赖本地 dev 后端（3279）在跑与 `token.txt`；token 由登录接口获取后临时写入，**不入库**（用后即删）。
- 真实 K 线响应 fixture 存于 `backend/.test/crossPlatformBackend/fixtures/market/em-gold-kline-{day,hour,minute}-au9999*.json`（配套单测 `unit/market/goldKline.test.ts`；day 为全量响应截存前 300 根）。
