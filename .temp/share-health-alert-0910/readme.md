# share-health-alert-0910 验证脚本（R11 资源健康度日报 / R12 管线告警）

> 日期：2026-09-10
> 对应需求：`.docs/09-10/攒点工具需求开发文档.md` §3（A1）/ §4（A2）
> 运行姿势：`cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json ../../../.temp/share-health-alert-0910/<脚本>`
> 注意：脚本经 `.env` 连 **admin_project 远程生产库**；勿设 `NODE_ENV=development`。

## 脚本清单

| 脚本 | 对应自测步骤 | 作用 |
|------|-------------|------|
| `create-share-health-table.ts` | S1.1 | 只 `CREATE TABLE IF NOT EXISTS` 建 `share_health_snapshot`（规避 init-db 全表 alter 风险），并断言表/列/唯一索引存在 |
| `verify-share-health.mts` | S1.2 / S1.3 | collectMetrics 口径对拍（total/gaps 三项与手写 SQL 一致、rates 边界、byPlatform 求和自洽）+ takeSnapshot 连跑 2 次幂等（当天仅 1 行） |
| `verify-cron-jobs-0910.mts` | S1.4 / S2.5a | jobRegistry 含 shareHealth/alertCheck，两个 job 的 `execute()` 真跑成功且结果可序列化（快照真实落库） |
| `verify-seed-jobs-0910.mts` | S1.4 补充 / S2.5b | `seedBuiltinJobs()` 首跑落 2 行、复跑幂等不重复 |
| `verify-routes-0910.mts` | S2.5b | 不起 main.ts（避开 bootstrap 生产爬取副作用），静态装载 share/cron 两个 router，断言 4 条新路由已挂进 stack |
| `verify-alert-0910.mts` | S2.1~S2.4 + S1.5 替代 | AlertService 端到端：未配置不抛错/连续失败命中/节流不重发/webhook POST 收包校验；并用 mock ctx 直调 ShareHealthController、CronController 的 4 个新接口 |
| `check-alert-config-0910.mts` | 收尾检查 | 打印生产库 cron_config `alert_config` 当前值，确认测试后恢复干净（webhookUrl 空 + 默认阈值） |
| `webhook-receiver-0910.mjs` | S2.4 辅助 | 本地 HTTP 接收器（127.0.0.1:39099），把收到的 POST 写入 webhook-received JSON |
| `webhook-received-0910.json` | S2.4 证据 | 真实收到的告警报文（"爬取任务连续失败 20 次：UapiProvider apiKey 不能为空"——顺手抓到生产爬取真实故障） |
| `check-uapi-key-0910.mjs` | 排查（非本批自测） | 排查 UAPI provider key 缺失问题的辅助脚本 |
| `kill-main-ts-0910.ps1` | 辅助 | 杀掉误起的 main.ts 进程（bootstrap 会触发生产爬取，本批自测刻意不起完整后端） |

## 自测结论（2026-09-10 全部通过）

- S1.1 ✅ 表 + `uk_share_health_statDate` 唯一索引存在
- S1.2/S1.3 ✅ 口径对拍全绿（total=460，rates：失效率 28.5 / 有码率 40 / 建树率 66.3 / TMDB 60.4），快照幂等
- S1.4 / S2.5 ✅ job 注册 + execute 真跑 + seed 幂等 + 4 条路由挂载
- S2.1~S2.4 ✅ 告警命中/节流/webhook 发送（有收包证据）
- S1.5 以 mock ctx 直调 + 路由静态装载替代起后端 curl（规避 bootstrap 生产爬取副作用）
- 测试后 `alert_config` 已恢复默认干净值（webhookUrl 空 = 只记录不发送）

## 遗留问题（非本批引入）

- 生产爬取连续失败 20 次：`UapiProvider: apiKey 不能为空`——告警系统已正确捕获；需在 cron 配置里补 UAPI key（或切 provider）后爬取才恢复。
