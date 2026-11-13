# SEO推送零效与日志断更修复改动记录

> 日期：2026-11-13
> 作者：ZCode（AI）
> 关联需求：[SEO推送零效与日志断更修复需求.md](./SEO推送零效与日志断更修复需求.md)
> 关联审计：`.temp/seo-push-log-check/`（生产库只读审计脚本，commit 70e9e610 已随附）

## 1. 背景

11-13 生产库审计发现每日 SEO 推送为零效（工作流 #23 只推已废弃 google ping 且 ok=0 仍判 success），
且 `seo_push_log` 因 `urlList` 超 TEXT 64KB 断更 22 天——按需求文档完成代码修复、生产数据变更与端到端验证。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/.../src/service/SeoCronService/index.ts` | 修改 | urlList 截断 100 条；引擎 message/errors 透传 errorMsg；静态页改用共用 STATIC_PATHS |
| `backend/.../src/service/Share/SeoSitemapService.ts` | 修改 | STATIC_PATHS 扩 7 条（+landing/welcome）并 export |
| `backend/.../src/schema/SeoPushLog/index.ts` | 修改 | engine ENUM 补 `baidu` |
| `backend/.../src/utils/seo/rateLimiter.ts` | 修改 | ENGINE_CONFIGS 补 baidu 令牌桶（capacity 5 / refill 1） |
| `backend/.../src/service/Workflow/nodes/seoPushEngines.ts` | 修改 | `sum(ok)=0` 抛 NodeRunError（run 判 failed） |
| `backend/.../src/cron/jobs/seoPush.job.ts` | 修改 | `success = totalOk>0`，失败 message 带引擎明细 |
| `backend/.test/.../unit/utils/seoTools.test.ts` | 修改 | 5 引擎契约 + acquireSlot('baidu') 覆盖（10/10 过） |
| `backend/.../src/migrations/2026-11-13-002-seo-push-log-engine-baidu.ts` | 新增 | ENUM 补 baidu 手写迁移（sync 不改列，项目惯例），已在生产执行 |
| `.docs/11-13/SEO推送零效与日志断更修复需求.md` | 新增 | 需求文档（评审通过） |
| `.docs/11-13/SEO推送修复改动记录.md` | 新增 | 本文件 |
| `.temp/seo-push-log-check/` | 新增 | 审计/验证/数据变更脚本 11 个 + readme |

**生产数据变更（非文件）**：
- `workflow_definition` id=23：`seoPushEngines.engines` `google_sitemap → indexnow`（原值备份 `workflow23-nodes-backup-20261113.json`）
- `workflow_definition` id=23：补 `settings.onFailureNotifyUserId=icestone`（此前 NULL，失败站内信静默）
- `seo_push_log.engine` 列 ENUM 增值（迁移 2026-11-13-002 执行）

## 3. 关键代码位置

### 3.1 urlList 截断（断更根因修复）

- 文件：[SeoCronService/index.ts](file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts#L268-L274)
- 改动前：`urlList: urls.join('\n')`（全量 18k 条 ≈1.3MB → strict 模式 Data too long → catch 吞掉，日志断更）
- 改动后：`urlList: urls.slice(0, 100).join('\n')`（对齐 schema 列注释「最多 100 条」；全量计数看 urlCount）

### 3.2 全引擎失败判失败（不再「成功地失败」）

- 文件：[seoPushEngines.ts](file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Workflow/nodes/seoPushEngines.ts#L54-L62)
- 改动后：`sum(ok)=0` 时抛 `NodeRunError('全部引擎推送失败（共 N 条）：<engine明细>')` → run failed → RunEngine `watchFailure` 投站内信

### 3.3 引擎失败原因透传

- 文件：[SeoCronService/index.ts](file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/SeoCronService/index.ts#L196-L212)
- 改动后：归一化 `result.message`（indexnow/baidu）或 `errors[]` 前 3 条（bing/yandex）→ `EnginePushResult.error` → `seo_push_log.errorMsg`

### 3.4 baidu 双缺口补齐

- 文件：[rateLimiter.ts](file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/utils/seo/rateLimiter.ts#L33-L36)、[SeoPushLog/index.ts](file:///P:/frontAndBehind/backend/apps/crossPlatformBackend/src/schema/SeoPushLog/index.ts#L52)
- 改动前：`acquireSlot('baidu')` 直接 reject + ENUM 无 baidu（日志行必失败）
- 改动后：桶配置与枚举均含 baidu，凭证到位即可推送

## 4. 改动作用

1. **日志恢复**：`seo_push_log` 从 22 天断更恢复每日落库（urlList 截断后稳定 <64KB）
2. **失败可见**：全挂 → run failed + 3 秒内站内信（补配通知人后实测）；引擎原因进 errorMsg
3. **每日推送真实有效**：#23 改推 indexnow（生产唯一有凭证引擎），18011 条实测全成功
4. **百度通道代码就绪**：限流 + ENUM + 日志链路通，等 `BAIDU_PUSH_TOKEN` 凭证
5. **口径统一**：sitemap 与推送共用 7 条静态页常量，改一处两边生效

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| ENUM ALTER 列变更 | P1 | seo_push_log 表 | 迁移幂等（describeTable 预检），生产执行成功，SHOW COLUMNS 验证含 baidu |
| #23 数据变更 | P0 | 每日推送任务 | 每次变更前时间戳备份 nodes JSON（4 份），读回校验，原值可写回 |
| 全挂判失败 | P1 | 工作流告警口径 | indexnow 抖动也会告警——即真实故障信号；withRetry 已 3 次退避 |
| 失败通知人 | P2 | 站内信发给 icestone | 仅 #23 定义 settings，不影响其他工作流 |

## 6. 验证方式（2026-11-13 生产实测全过）

- [x] 运行命令：`pnpm adminBackend:typecheck` → 0 错误
- [x] 运行命令：`pnpm exec tsx --test .test/.../seoTools.test.ts` → 10/10（含新增 baidu 两例）
- [x] 运行命令：`pnpm exec tsx --test .test/.../WorkflowNodes.test.ts` → 15/15 无回归
- [x] 部署：push 70e9e610 → webhook → health 200，容器 dist 含新代码，启动零错误
- [x] 成功轮：触发 #23 → run #7300 success，`indexnow ok=18011 fail=0`，seo_push_log id=18 落库（urlList=100 行/7235B、errorMsg=`2 batches`）
- [x] 失败轮：临时 engines=google_sitemap → run #7293/#7299 failed（error 明细完整），`userMessage` 收到 `wf-run:7299` error 站内信；已切回 indexnow
- [x] ENUM：`SHOW COLUMNS` engine 含 baidu；静态 7 条：`curl /api/sitemap.xml` 前 7 条与 collectUrls preview 一致
- [x] 回归：`/api/health` 200；每日定时触发链路（cron_log）正常

## 7. 备注

- **遗留**：dbLog 丢失 `[seo]` warn 的次级谜题（console 有 app_log 无，不影响主线）；sitemap 资源 limit 5000 vs 推送 50000 口径差异（受 sitemap 协议 5 万 URL 上限约束，需分片方案，属独立需求）；Bing/Yandex/百度凭证申请（用户侧）
- **回滚**：代码 `git revert 70e9e610`；#23 配置用 `.temp/seo-push-log-check/workflow23-nodes-backup-*.json` 写回；通知人删 settings 键即可
- 每日定时：#23 由 workflowTrigger 拉动（下一次自动触发按任务调度），无需人工干预
