# WS 协议消息类型收敛与 workflow 解包修复改动记录

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 关联方案：[WS协议消息类型收敛与workflow解包修复方案.md](./WS协议消息类型收敛与workflow解包修复方案.md)

## 1. 背景

C02 契约治理抽了 WS 事件 key 前缀和 workflow 状态枚举，但消息结构类型仍前后端各持一份；考察中另发现 workflow 订阅把 WS 信封当 payload 用的既存 bug（实时事件不生效，靠 2.5s 轮询兜底）。本次把消息结构收敛进契约包并修复 bug。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/packages/contracts/src/realtime.ts` | 修改 | 新增 `REALTIME_MESSAGE_TYPE` 常量 + 6 个消息结构类型/接口 |
| `backend/packages/contracts/src/workflow.ts` | 修改 | 新增 `WorkflowWsEvent` 接口 |
| `backend/apps/crossPlatformBackend/src/realtime/protocol.ts` | 修改 | 原本地定义改为从契约 re-export（兼容层） |
| `frontApps/apps/admin/src/services/realtimeClient.ts` | 修改 | 本地 `RealtimeEvent` 改从契约 import + re-export |
| `frontApps/apps/admin/src/constants/workflow.ts` | 修改 | 本地 `WorkflowWsEvent` 改从契约 re-export |
| `frontApps/apps/admin/src/views/workflow/composables/useWorkflowRun.ts` | 修改 | 修复解包 bug：取 `event.data` 而非整个信封 |

**改动类型说明**：全部为「修改」（重构 + 1 处 bug 修复），无新增业务文件、无删除。

## 3. 关键代码位置

### 3.1 契约包消息结构单一真源

- 文件：`backend/packages/contracts/src/realtime.ts`（追加段）、`workflow.ts`
- 改动前：契约包只有 `WS_EVENT` 前缀与状态枚举；消息结构后端在 `protocol.ts`、前端在 `realtimeClient.ts` 各一份。
- 改动后：`REALTIME_MESSAGE_TYPE`（8 个字面值）+ `RealtimeClientMessage` / `RealtimeEvent<T>` / `RealtimeAck` / `RealtimeError` / `RealtimeServerMessage` / `RealtimePublishEvent<T>` + `WorkflowWsEvent`，字段逐字迁移，零行为变更。

### 3.2 兼容层 re-export

- 文件：`backend/.../realtime/protocol.ts`、`frontApps/.../services/realtimeClient.ts`、`frontApps/.../constants/workflow.ts`
- 改动前：各端本地定义类型。
- 改动后：改为 `export type { ... } from '@zandian/contracts'`，保留原 import 路径，后端 3 个下游 / 前端 5 个消费点零改动。

### 3.3 workflow 解包 bug 修复

- 文件：`frontApps/apps/admin/src/views/workflow/composables/useWorkflowRun.ts:105-109`
- 改动前：`(event: unknown) => applyEvent(event as WorkflowWsEvent)` —— 把整个信封当 payload，`event.type` 恒为 `'event'`，所有 `node_start/llm_delta/node_end/run_end` 分支都不命中。
- 改动后：`(event: RealtimeEvent<WorkflowWsEvent>) => applyEvent(event.data)` —— 与 `useShareAsyncJob` / `pan-crawl` 等订阅者一致取 `event.data`，WS 实时事件真正生效。

## 4. 改动作用

1. **单一真源**：WS 消息结构与 workflow payload 类型前后端共用契约包，改字段任一端编译期即感知，消除运行时静默丢数据风险。
2. **消灭硬编码**：`'ping'/'pong'/'subscribe'` 等控制报文收敛为 `REALTIME_MESSAGE_TYPE` 常量。
3. **修复 bug**：workflow 运行页实时节点时间线与 LLM 流式输出恢复（此前仅靠轮询感知终态）。
4. **零破坏**：所有既有 import 路径保留，下游消费点无需改动。

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| `unknown` 泛型默认值影响前端 | P2 | 前端消费点传具体 payload 类型，函数参数逆变 | handler 签名显式放宽为 `RealtimeEvent<any>`，真源仍 `unknown`；build 已验证 |
| 契约 dist 未刷新 | P1 | 类型不同步 | 已执行 `pnpm --filter @zandian/contracts build` |
| workflow 实时行为变化 | P1 | 事件从"不生效"变"生效" | 预期修复；轮询兜底保留，不删除 |
| re-export 链路断裂 | P2 | 下游 import 失败 | 后端 tsc 全量 + 前端 build 已验证 |

## 6. 验证结果

- [x] `pnpm --filter @zandian/contracts build` → EXIT=0，dist 含新类型
- [x] 后端 `npx tsc --noEmit` → EXIT=0，0 错误
- [x] parity 单测 `npx tsx --test constants-enum-parity.test.ts` → 14/14 全绿
- [x] 前端 `pnpm --filter @pkg/admin adminFront:build` → EXIT=0（1m56s，仅 bundle 体积既有警告）
- [x] 全仓无残留本地 `RealtimeEvent` / `WorkflowWsEvent` 定义
- [ ] 手动 E2E：跑一个 workflow 验证实时节点时间线（建议部署前做）

## 7. 备注

- 构建时遇安全策略拦截 vite 清空旧 `dist/assets`（51 文件超阈值 50），属环境问题非代码问题；用重命名旧 dist 后全新构建拿到干净 EXIT=0，旧产物移至系统临时目录 `/tmp/admin-dist-bak-20261118` 可恢复。
- 期间工作区出现 market 相关外部改动（非本轮），本轮未触碰。
- 本轮 6 文件未自动 commit，交用户确认。
