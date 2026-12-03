# platforms 慢接口根因排查与修复记录

> 日期：2026-12-03
> 触发：用户截图反馈正式环境 `/api/share/platforms` 耗时 10.52 秒（响应仅 0.5 kB），质疑"是否每次请求都重新去获取"。

## 1. 结论先行

**是的——每次请求都在现场重算。** 但根因不在接口本身，而在一条断掉的缓存刷新链路：

| 环节 | 事实 |
|------|------|
| 接口实现 | `platforms` → `shareService.listPlatforms()` → `landingSummary()` |
| 设计意图（2026-11-20） | `landingSummary` 只读 `cron_config` 的 `landing_summary_snapshot` 物化快照，由 dataClean 定时任务刷新，接口毫秒级 |
| **实际生产状态** | dataClean **内置** job 已于 2026-10-22 停用；生产跑的是"工作流 1:1 复刻"版（工作流 #19），而 #19 的 6 个节点里**没有刷新快照节点** |
| 结果 | 快照 `landing_summary_snapshot` 恒缺失 → `readLandingSnapshot()` 每次返回 null → 每次 `computeLandingSummary()` 现场跑 `countPlatformGroups()` 全表扫描（生产实测 ~8s） |

`platforms` 只是受害者。同链路的 `landing-summary`、`stats` 同样慢（实测 8–10s）。

## 2. 排查过程与证据

### 2.1 复现与对照（单连接复用，剥掉 TLS 握手噪声）

```
health-1    1.94s（含握手）   health-2  0.39s    health-3  0.38s   ← 纯网络往返
platforms-1 7.89s            platforms-2 8.17s                    ← 稳定 8s，非冷启动
landing-summary 9.64s        stats 10.19s                          ← 同链路一起慢
swagger-html 1.62s                                                 ← 不查库就快
```

结论：慢在服务端数据库查询，且每次都慢（不是首次冷启动）。

### 2.2 调用链静态分析

- `SharePublicController.platforms()` → `shareService.listPlatforms()`
- `listPlatforms()` → `landingSummary()` → `readLandingSnapshot()`
- `readLandingSnapshot()` 的 `catch` 把任何异常吞成 `null`，快照缺失即回落 `computeLandingSummary()`
- `computeLandingSummary()` = `Promise.all([shareRepo.stats(), shareRepo.countPlatformGroups()])`，后者带 `fileTree` JSON 判定、吃不到索引，生产 2.7w 行全表扫描

### 2.3 定时任务状态（生产管理 API 只读查询）

20+ 个任务的第 3 页找到关键两条：

```
数据清理（dataClean）（工作流 1:1 复刻）  enabled=true   lastRun=2026-12-03T08:02:46Z  success
执行日志清理（内置）[type=dataClean]      enabled=false  lastRun=2026-10-22              paused
```

工作流 #19 定义详情（6 节点）：

```
start → dataCleanCronLogs → dataCleanAppLog → dataCleanReadMessages
      → dataCleanPurgeDeadNoTree → output
（无 refreshLandingSnapshot / refreshSitemapSnapshot）
```

而内置版 `dataClean.job.ts` 的 `execute()` 明确有 `await refreshLandingSnapshot()`。
时间线闭环：内置 job 10-22 停用 → 11-20 快照改造只补进内置 job（已停用）→ 生产跑的工作流版从未刷新快照 → 快照恒缺失。

## 3. 修复方案（两层）

### 3.1 代码层自愈（本次提交，push 即生效）

`landingSummary()` 快照读不到时，不再每次同步现场算，改用进程内 SWR 兜底缓存：

- 新增纯逻辑模块 `service/Share/shared/landingCache.ts`（时钟可注入、零 DB/网络，便于单测）
- 语义与项目 `worksCache.ts` 同款：TTL 5 分钟内直返；过期后台重算、先返旧值；冷启动 N 个并发请求共享同一次计算
- 效果：即使快照机制继续失效，`platforms` 也从"每次 8s"退化为"冷启动/每 5 分钟最多一次 8s"，其余请求毫秒级

### 3.2 配置层治本（本次提交代码节点，需运维在生产工作流补一步）

- 新增工作流节点 `refreshLandingSnapshot`（`service/Workflow/nodes/refreshLandingSnapshot.ts`），包装已有的 `DataCleanService.refreshLandingSnapshot()/refreshSitemapSnapshot()`
- 注册进 `nodeRegistry.ts` 与 `workflowEnums.ts`，画布物料栏与 `/workflow/node-types` 自动可见
- **待运维操作**：在生产"数据清理（dataClean）"工作流 #19 末尾（`dataCleanPurgeDeadNoTree` 之后、`output` 之前）添加 `refreshLandingSnapshot` 节点并保存。之后快照每天 08:02 随 dataClean 刷新，接口彻底走快照路径。

## 4. 改动文件

| 文件 | 类型 | 说明 |
|------|------|------|
| `src/service/Share/shared/landingCache.ts` | 新增 | landingSummary 快照缺失兜底 SWR 缓存（纯逻辑、可测） |
| `src/service/Share/ShareService/index.ts` | 修改 | `landingSummary()` 快照缺失时接入 SWR 兜底，替代每次现场算 |
| `src/service/Workflow/nodes/refreshLandingSnapshot.ts` | 新增 | 刷新 landing/sitemap 快照的工作流节点 |
| `src/service/Workflow/nodeRegistry.ts` | 修改 | 注册新节点 |
| `src/config/workflowEnums.ts` | 修改 | `NODE_TYPES` 增加 `refreshLandingSnapshot` |
| `backend/.test/.../unit/service/LandingCache.test.ts` | 新增 | 5 个 SWR 语义单元测试（红→绿，零 DB/网络） |

## 5. 验证

- 新增单测：5/5 通过（冷启动去重、TTL 内直返、过期后台重算先返旧值、失败保留旧值、显式失效）
- `adminBackend:typecheck`：0 错误（需先 `pnpm --filter @behind/utils build`，否则 AiQuiz 报旧产物类型错，与本次无关）
- 本次 5 个文件 eslint：0 错误
- 全量 `test:unit`：改动前后失败集合一致（12 项基线失败，均为 HEAD 既存问题：NODE_TYPES 基线 64≠测试期望 66、dataClean/seoPush/页面码等），本次零回归
- 真实生产接口耗时数据见 §2.1（修复后需重新部署并复测，`platforms` 应恢复毫秒级）

## 6. 风险与注意事项

| 风险项 | 等级 | 说明 |
|--------|------|------|
| 内存缓存与多实例 | P2 | 每个后端实例各自缓存，冷启动各慢一次；当前生产单容器，可接受 |
| 数据新鲜度 | P3 | 兜底缓存 TTL 5 分钟，与快照方案"分钟级延迟"口径一致；统计/平台条允许延迟 |
| 配置层未落地 | P1 | 若运维未在流程 #19 补节点，快照仍不刷新，但代码层 SWR 已兜住——性能问题解决，快照机制仍缺位，需跟进 |
| `readLandingSnapshot` 静默吞错 | P3 | 现有实现 catch 无日志，本次未改动其行为；后续可加 warn 便于诊断 |

## 7. 上线后生产复测（2026-12-03 22:14）

代码推送后已对 `https://api.fight4beauty.com` 做只读复测（curl 单连接复用，剥离 TLS 握手噪声）：

| 接口 | 修复前 | 修复后 |
|------|--------|--------|
| `/api/share/platforms` | 7.89~8.17s | 0.22~0.47s（偶发 1.2~2.0s，同期 health 基线 0.94~1.73s，属网络抖动） |
| `/api/share/landing-summary` | 9.64s | 0.22~1.51s |
| `/api/share/stats` | 10.19s | 6.15~9.52s（**未改善**，见下） |

结论：

- `platforms` 慢接口问题**已在生产验证修复**，从稳定 8s 降到毫秒级；首次回落后 `writeLandingSnapshot()` 已把快照写回 `cron_config`，后续请求直接走快照。
- `stats` 仍慢的根因与本次不同：`ShareService.stats()` 直接调 `shareRepo.stats()`，未走 `landingSummary()`/快照链路，因此本次 SWR 不覆盖它。已另立修复，见 `.docs/12-03/stats慢接口修复方案.md`。
- §3.2 的运维节点仍需补：当前快照由首次兜底计算写入，若生产工作流 #19 一直不刷新，快照会停留在首次写入时刻，数据新鲜度无法保证（性能不受影响）。
