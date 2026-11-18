# WS 协议消息类型收敛与 workflow 解包修复方案

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 状态：已批准
> 关联：C02 契约治理（2026-11-04）；`抽取接口考察`（2026-11-18）P1 项

## 1. 背景

2026-11-04 C02 契约治理把 WS 的**事件 key 前缀**（`WS_EVENT` / `buildEventKey`）和 workflow **状态枚举**（`RUN_STATUS` / `STEP_STATUS`）抽进了 `@zandian/contracts`，但**消息结构类型**仍各端自持，且本轮考察新发现一处真实运行时 bug。

### 1.1 三处契约缺口

| # | 缺口 | 后端 | 前端 | 契约包 |
|---|------|------|------|--------|
| 1 | WS 消息信封 | `realtime/protocol.ts` 定义完整 6 类型（`RealtimeEvent<T=unknown>` 等） | `services/realtimeClient.ts:1-8` 自持同构 `RealtimeEvent<T=any>` | `realtime.ts` 只有 key 前缀，无消息结构 |
| 2 | Workflow WS payload | `RunEngine.ts:25` 用 `Record<string, any>` 裸写，无类型 | `constants/workflow.ts:26-40` 自持 `WorkflowWsEvent`（status 联合内 `success` 重复两次） | `workflow.ts` 只有状态枚举 |
| 3 | 控制报文字面量 | `wsGateway.ts` 硬编码 `'subscribe'/'pong'/'ping'` | `realtimeClient.ts:88-89` 硬编码 `'ping'/'pong'` | 无 |

风险：报文结构属双端强耦合，任一端改字段（如 `sequence`→`seq`）另一端编译不报错、运行时静默丢数据，正是 C02 要消除的漂移类型。

### 1.2 新发现的真实 Bug（本次一并修）

前端各订阅者对 WS 报文的解包方式不一致：

- `useShareAsyncJob.ts:103`、`store/pan-crawl.ts:116`、`store/message.ts:55` 均用 **`event.data`** 取 payload —— 正确。
- `views/workflow/composables/useWorkflowRun.ts:105-106` 却把整个**信封**当 payload：
  ```ts
  realtimeClient.subscribe(key, (event: unknown) => { applyEvent(event as WorkflowWsEvent) })
  ```
  而后端 `realtime/eventBus.ts:17-26` 发出的是 `RealtimeEvent` 信封：`{ type: 'event', key, eventId, sequence, timestamp, data }`，payload 在 `data` 里。信封的 `type` 恒为 `'event'`，**永远匹配不到** `applyEvent` 里的 `'node_start'/'llm_delta'/'node_end'/'run_end'` 分支。

**后果**：workflow 运行页的 WS 实时节点时间线 / LLM 流式输出实际不生效，全靠 `useWorkflowRun.ts:109-115` 的 2.5s 轮询兜底感知终态。用户看到"运行完成"是轮询拉库的结果，不是 WS 推送。此项与类型收敛同源（都源于消息结构无单一真源），一并修复。

## 2. 目标

- 消息结构类型进 `@zandian/contracts`，前后端引用同一真源。
- 控制报文字面量收敛为契约常量，消除 `'ping'/'pong'` 硬编码漂移。
- 修复 workflow 解包 bug，让 WS 实时事件真正生效。
- 保持所有现有 import 路径兼容（不破坏 5 个前端消费点、3 个后端消费点）。

## 3. 备选方案

### 方案 A：仅前端补 `event.data`，类型仍各端自持
- 优点：改动最小。
- 缺点：三处类型漂移面未解决，治标不治本。**不采用**。

### 方案 B：类型收敛 + 修 bug（推荐）
- 做法：契约包定义消息结构常量/类型 → 后端 `protocol.ts` 改 re-export → 前端 `realtimeClient.ts` 改为从契约 import 并 re-export 兼容 → 修 `useWorkflowRun` 解包。
- 优点：单一真源 + 修复真实 bug，一次到位，import 路径全兼容。
- 缺点：跨 workspace 改动，需验证 build/test。**选此**。

### 方案 C：新建独立 `@pkg/realtime-protocol` 包
- 缺点：契约包已存在且就是为此设计，另起炉灶违反 C02 约定，过度设计。**不采用**。

## 4. 设计

### 4.1 契约包 `realtime.ts` 新增

- `REALTIME_MESSAGE_TYPE`：`as const` 对象（`EVENT/ACK/ERROR/PING/PONG/SUBSCRIBE/UNSUBSCRIBED/SUBSCRIBED`），消字面量。
- 类型（泛型默认值沿用后端 `unknown`）：`RealtimeClientMessage`、`RealtimeEvent<T=unknown>`、`RealtimeAck`、`RealtimeError`、`RealtimeServerMessage`、`RealtimePublishEvent<T=unknown>` —— 逐字迁移自后端 `protocol.ts`，字段零变更。
- `contracts/workflow.ts` 新增 `WorkflowWsEvent`：逐字迁移自前端，修正 status 联合（`success` 去重，补全 `running`），类型字段用契约已有 `RunStatus`/`StepStatus` 派生避免重复枚举。

### 4.2 兼容性处理（关键）

- 后端 `realtime/protocol.ts`：改为 `export type { ... } from '@zandian/contracts'`。下游 3 文件 `import type from './protocol'` 路径不变。
- 前端 `services/realtimeClient.ts`：`import type { RealtimeEvent } from '@zandian/contracts'` + `export type { RealtimeEvent }`（保留既有导出，5 个消费点零改动）。
- 前端 `constants/workflow.ts`：把本地 `interface WorkflowWsEvent` 改为 `export type { WorkflowWsEvent } from '@zandian/contracts'`。

### 4.3 Bug 修复

`useWorkflowRun.ts`：订阅回调改为 `(event: RealtimeEvent<WorkflowWsEvent>) => applyEvent(event.data)`，与其余订阅者解包方式对齐。

## 5. 影响面

| 类别 | 文件 | 改动 |
|------|------|------|
| 契约 | `contracts/src/realtime.ts`、`workflow.ts` | 新增常量与类型 |
| 后端 | `realtime/protocol.ts` | 改 re-export（逻辑零变） |
| 前端 | `services/realtimeClient.ts` | 改 import+re-export |
| 前端 | `constants/workflow.ts` | 删本地 interface，改 re-export |
| 前端 | `views/workflow/composables/useWorkflowRun.ts` | 修解包 bug |
| 文档 | `.docs/11-18/` 方案 + 改动记录 | 新增 |

**不改**：后端 eventBus/wsGateway/RunEngine 逻辑、任何运行时行为（bug 修复除外）、构建脚本。

## 6. 风险与回滚

| 风险 | 等级 | 应对 |
|------|------|------|
| `unknown` 默认值影响前端 TS | P2 | 前端 admin 无 strict 且 vite 不类型检查；实测 build 通过即可；泛型处均显式传参 |
| 契约包 dist 未更新致类型不同步 | P1 | 改后跑 `pnpm --filter @zandian/contracts build` 刷新 dist |
| re-export 循环依赖 | P2 | 契约包只依赖自身，无循环 |
| 解包修复改变 workflow 实时行为 | P1 | 这是预期修复；轮询逻辑保留作兜底，不删除 |

回滚：git  revert 本轮改动即可；bug 修复可单独回退 `useWorkflowRun.ts` 一处。

## 7. 验证

- [ ] `pnpm --filter @zandian/contracts build` 通过
- [ ] 后端 `tsc --noEmit`（或既有 typecheck）通过
- [ ] 前端 admin 构建通过（vite build）
- [ ] 后端 realtime 相关单测通过（若有）
- [ ] 全仓无残留的重复 `RealtimeEvent` 本地定义 / `interface WorkflowWsEvent`
- [ ] code-review 自检 + 改动记录

## 8. 实施计划

| 阶段 | 任务 |
|------|------|
| Phase 1 | 写本方案 |
| Phase 2 | 契约包新增类型 + 双端改 re-export |
| Phase 3 | 修 `useWorkflowRun` 解包 |
| Phase 4 | build/test 验证 |
| Phase 5 | 改动记录 + code-review 自检 + 日志 |
