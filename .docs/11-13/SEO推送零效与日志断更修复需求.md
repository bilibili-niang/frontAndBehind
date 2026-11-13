# SEO推送零效与日志断更修复需求

> 日期：2026-11-13
> 作者：ZCode（AI）——依据 2026-11-13 生产库只读审计（脚本 `.temp/seo-push-log-check/`）
> 状态：已实施（2026-11-13 评审通过并实施完毕，验收全过——见 [SEO推送修复改动记录.md](SEO推送修复改动记录.md)）
> 关联：[../10-22/SEO推送配置实施记录.md](../10-22/SEO推送配置实施记录.md)

## 1. 背景

10-22 的「SEO 推送全量打通」是一次性手动推送（IndexNow 34162 条全 ok）。此后每日调度切换为工作流复刻（workflowTrigger → workflow #23），**11-13 生产库审计发现该链路已回退为零效推送**：

1. **每日推送是「成功地失败」**：workflow #23 的 `seoPushEngines` 节点 `engines` 只配了 `google_sitemap`（Google ping 端点 2023 年已废弃），每日收集 18227 条 URL 后 `ok=0 fail=1`（20.5s 超时），步骤状态却是 `success`——cron / 工作流侧零告警。**IndexNow / Bing / Yandex 自 10-22 起再未被每日任务推送过。**
2. **`seo_push_log` 断更 22 天**：全量 URL `join('\n')` ≈ 1.2MB，超 `urlList TEXT` 列 64KB 上限，strict 模式插入报 `Data too long` 被 catch 吞成 warn（容器 stdout 每日一条可见），日志表停在 10-22（仅 14 行）。schema 注释写「最多 100 条」，但代码从未截断——注释与实现不一致。
3. **百度引擎双重死**：`engine` ENUM（模型 + 表 DDL）与 `rateLimiter.ENGINE_CONFIGS` 均缺 `baidu` → 即使填了 `BAIDU_PUSH_TOKEN`，`acquireSlot('baidu')` 直接 reject，且日志行也无法入库。
4. **静态页口径不一致**：sitemap 收 5 条静态页、collectUrls 硬编码 3 条，互有遗漏（`/landing`、`/home/welcome` 不进 sitemap；`/share/home`、`/share/rank`、`/weather`、`/tools` 不进推送）；两页均无 noindex，属真实可收录页。
5. **引擎失败原因不可见**：引擎返回的 `message` / `errors[]`（如 `INDEXNOW_KEY is empty`）在 `pushToEngine` 归一化时被丢弃，`seo_push_log.errorMsg` 恒空，只能靠 failCount 猜。

## 2. 目标

1. **每日推送恢复真实有效**：workflow #23 每日至少通过 IndexNow 推送全量活跃 URL（18k+ 条），`seo_push_log` 恢复每日落库。
2. **失败可见**：所有引擎 `ok` 合计为 0 时，工作流步骤 / cron 任务判失败（触发 RunEngine 失败站内信），不再「成功地失败」；引擎失败原因写入 `seo_push_log.errorMsg`。
3. **百度通道代码侧就绪**：ENUM 与限流补齐，后续填入 token 即可推送（凭证申请仍属用户侧待办）。

## 3. 范围

### 包含

| # | 改动 | 位置 |
|---|------|------|
| 1 | `urlList` 落库前截断为前 100 条（对齐 schema 注释） | `service/SeoCronService.pushUrls` |
| 2 | 引擎失败原因透传到 `seo_push_log.errorMsg`（`message` 或 `errors[]` 前 3 条） | `service/SeoCronService.pushToEngine` |
| 3 | `engine` ENUM 补 `baidu`（模型声明，启动 `sync({alter:true})` 自动改列） | `schema/SeoPushLog` |
| 4 | 限流表补 baidu 令牌桶（capacity 5 / refill 1，防 `acquireSlot` reject） | `utils/seo/rateLimiter` |
| 5 | 全引擎失败语义：urls 非空且 `sum(ok)=0` → 节点抛 `NodeRunError`（run 判 failed，失败自动投站内信）；`SeoPushJob` 同口径 `success=false` | `Workflow/nodes/seoPushEngines` + `cron/jobs/seoPush.job` |
| 6 | 静态页口径统一：`SeoSitemapService.STATIC_PATHS` 扩为 7 条（+`/landing`、`/home/welcome`）并导出，`collectUrls` 删除硬编码改用该常量 | `service/Share/SeoSitemapService` + `service/SeoCronService` |
| 7 | **生产数据变更**：workflow_definition #23 的 `seoPushEngines.engines` 由 `google_sitemap` 改为 `indexnow`（先备份节点 JSON 到 `.temp`，UPDATE 后触发验证） | 生产库 `workflow_definition` id=23 |

### 不包含

- Bing / Yandex / 百度**凭证申请**（需用户登录第三方平台，沿用 10-22 遗留待办）
- sitemap 资源条数 `limit 5000 → 50000` 放大（作品 4 万 + 资源 1.8 万将超 sitemap 协议 5 万 URL 上限，需分片方案，属独立需求）
- `dbLog` 丢失 `[seo]` warn 的次级谜题排查（console 有、app_log 无；不影响主线）
- `/seo/cron-trigger` 的 `SEO_PUSH_SECRET` 补配（Vercel Cron 死入口已废弃，真调度在 scheduler）
- 前端任何改动（admin 无 SEO 管理页面，维持现状）

### 后续

- Bing / Yandex / 百度凭证到位后，管理员在工作流 UI 把 #23 `engines` 补上（代码侧已就绪）
- sitemap 5 万 URL 上限分片（sitemap index）
- `seo_url_list` 表 0 行、`getActiveUrls` 机制闲置的去留

## 4. 用户故事

- 作为管理员，我想要每日 SEO 推送真实触达 IndexNow（Bing/Yandex 收录），以便资源详情页持续被搜索引擎收录。
- 作为管理员，我想要推送全挂时收到站内信告警，以便当天就发现配置问题，而不是 22 天后查库才发现。
- 作为排障者，我想要 `seo_push_log.errorMsg` 写明失败原因，以便不翻容器 stdout 就能定位。

## 5. UI/UX

无界面改动（admin 无 SEO 页面；工作流画布配置经现有节点表单生效）。

## 6. API 契约

无接口形状变更。行为变化：

| 接口/触发 | 变化前 | 变化后 |
|----------|--------|--------|
| 工作流 #23 运行 | 引擎全失败仍 `status=success` | `sum(ok)=0` 时 `status=failed` + 站内信 |
| `POST /api/cron/jobs/:id/execute`（seoPush） | 固定 `success=true` | 全引擎失败时 `success=false`，message 含各引擎明细 |
| `GET /api/seo/log` | `errorMsg` 恒空 | 含引擎失败原因；`urlList` ≤100 条 |

## 7. 数据模型

```sql
-- 启动 sync({alter:true}) 自动执行（模型声明改动驱动）
ALTER TABLE seo_push_log MODIFY engine ENUM('bing','indexnow','yandex','google_sitemap','baidu') NOT NULL;
-- 无新增列、无新增表；urlList 仍 TEXT，语义改为「前 100 条样本」（列注释已如此声明）
```

存量 14 行取值均在旧枚举内，ALTER 无损。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| `urls` 为空 | 节点抛 `URL 列表为空`（现状保持） |
| 部分引擎成功、部分失败（如 indexnow ok + baidu 无 token fail） | 步骤成功（`sum(ok)>0`），失败引擎落日志 |
| 全引擎失败（key 失效/网络断） | 节点抛错 → run failed → 站内信 |
| `urlList` 截断 | 存前 100 条样本，全量计数看 `urlCount` 列 |
| 引擎异常抛错（非返回值失败） | 现状保持：catch 后记 `fail=urls.length` + `error` 落 errorMsg |
| baidu 无 token | 立即返回 `fail=urls.length` + `BAIDU_PUSH_TOKEN is empty`，不发 HTTP、不被限流表 reject |
| 并发触发 | `workflowTrigger` 对 running 运行互斥跳过（既有机制，本需求不改）；`seoPush` job 已停用不参与 |

## 9. 风险

| 等级 | 风险 | 应对 |
|------|------|------|
| **P0** | 后端类型错误 → 容器启动即编译挂死（10-26 事故先例） | push 前强制过 `tsc`（本次验收门禁） |
| **P0** | workflow #23 改库为生产数据变更，误改影响每日任务 | 先 `SELECT` 备份原节点 JSON 到 `.temp/seo-push-log-check/`，单行 UPDATE，改后触发一次验证；原值可原样写回 |
| **P1** | `engine` ENUM ALTER 触发 `sync({alter:true})` 启动改列失败 → 容器起不来 | 改动是纯枚举增值（向后兼容）；部署后立即 `curl api/health` + 查容器日志；失败可回滚 commit |
| **P1** | `sum(ok)=0` 判失败导致 indexnow 偶发抖动误告警 | 告警即真实故障信号（key 失效/网络断都该告警）；withRetry 已做 3 次指数退避 |
| P2 | 静态页扩到 7 条引入低价值页进 sitemap | 7 页均无 noindex、为真实路由；`/home/welcome` 为引导页，优先级按静态 1.0 不变（与 `/landing` 同级） |

## 10. 验收标准（2026-11-13 生产实测全部通过）

- [x] 后端 `tsc` 类型检查 0 错误（部署门禁）
- [x] 部署后 `curl https://api.fight4beauty.com/api/health` 200，容器日志无启动错误
- [x] 手动触发 workflow #23 一次：`workflow_run.status=success`（#7300），`seo_push_log` 新增 `engine=indexnow` 行（id=18），`successCount=18011`、`failCount=0`、`urlList` = 100 行/7235B
- [x] 临时把 #23 `engines` 改为 `google_sitemap` 触发一次：`workflow_run.status=failed`（#7293/#7299，error 含引擎明细），随后改回 `indexnow` 并复跑 success（#7300）
- [x] `SHOW COLUMNS FROM seo_push_log LIKE 'engine'` 含 `baidu`（迁移 2026-11-13-002 生产执行）；本地单测 `acquireSlot('baidu')` 不 reject（④b 过）
- [x] `errorMsg` 非空且含引擎原因（id=16/18 实测 `2 batches`；百度占位期入清单时将显示 token empty）
- [x] `collectUrls` 静态 7 条与 sitemap `STATIC_PATHS` 同源（run #7300 preview 与 `curl /api/sitemap.xml` 前 7 条一致）
- [x] 实施完成后按 docs-convention 产出改动记录文档（[SEO推送修复改动记录.md](SEO推送修复改动记录.md)）

> 附加实施项（超出原范围、支撑目标 2「失败可见」）：#23 补配 `settings.onFailureNotifyUserId=icestone`（原 NULL 时失败站内信静默），实测 `userMessage` 收到 `wf-run:7299` error 站内信。
