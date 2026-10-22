# 「夸克 Cookie 保活」定时任务 1:1 工作流复刻（2026-10-22）

用户需求：业务节点抽象为方法（参数静态/动态可配、输出传下游），用工作流 1:1 复刻目前最简单的定时任务。
选定对象：`QuarkKeepAliveJob`（最简定时任务 = 单一方法调用 `keepAliveCookie()` + 每日 interval 1440 分钟调度）。

## 交付物（已落库，dev 环境）

- 新节点 `service/Workflow/nodes/quarkKeepAlive.ts`（方法式：无入参，输出 `{ ok, memberType }`，失败不 throw 对齐 job 返回语义）
- 工作流定义 #18「夸克 Cookie 保活（工作流 1:1 复刻）」：start → quarkKeepAlive → output（映射 ok/memberType）
- 定时任务「夸克保活工作流定时触发」（type=workflowTrigger，interval 1440 分钟，config.definitionId=18，已启用）

## 脚本

- `verify.ts`：全流程构建+验证（登录 → 节点注册断言 → 定义幂等创建/复用 → 触发 run → 轮询终态断言步骤输出 → 原任务立即执行比对语义 → 挂定时调度）。**幂等可重复跑**（定义与定时任务按名复用）。
- `check-logs.ts`：查看原任务最近 5 条执行日志（对齐验证辅助）。

运行：`cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/workflow-replicate-keepalive/verify.ts`

## 验证结论（2026-10-22 全部 PASS）

工作流 run 终态 success，方法节点输出 `{ ok: true, memberType: 'SUPER_VIP' }`；原 job 立即执行日志「保活成功（SUPER_VIP）」——两者语义 1:1 对齐。

## 备注

- output 节点映射走插值字符串契约：布尔 `true` 映射后为 `"true"`（下游 condition 节点 `asComparable` 兼容）；需要保对象语义时 output 节点留空 mapping 透传全部 vars。
- 原生 job 与工作流版并存（均为每日一次轻量调用，幂等无副作用冲突）；确认稳定后可停用原 job（/cron/jobs/:id/stop）。
