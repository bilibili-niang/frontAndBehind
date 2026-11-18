# mini-app 响应信封类型清理方案

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 状态：已批准
> 关联：抽取接口考察（2026-11-18）P1「响应信封类型重复」

## 1. 背景与范围决策

抽取接口考察把"响应信封类型（ResponseBody/ResponseData/PaginationData 等）"列为 P1 重复项。深入探查后，发现它与前三项（枚举/事件值漂移）**性质不同**：

- 枚举/事件值双端不一致 → **运行时静默故障**（订阅被白名单拒绝、Tab 漏项）。
- 响应信封是**纯 TypeScript 类型**：不一致只会导致编译错误，不会静默产生错误行为；无任何运行时开销。

同时，mini-app **完全未接入** `@zandian/contracts`（frontApps 已接入），完整下沉要给 Taro webpack5 首次加 link + alias + tsconfig paths，风险与收益不对称。据此经用户确认，**范围收窄为：只清理 mini-app 内部确定安全的死代码，不接契约包，不动其余重复定义**。

## 2. 探查结论（四份响应信封类型）

| # | 位置 | 引用状态 | 处置 |
|---|------|---------|------|
| 1 | `packages/core/src/api/request.ts:5-34`（5 类型） | 大量，经 `@pkg/core` 与 lib.ts:12-20 导出 | **保留**（活跃真源） |
| 2 | `packages/core/src/api/types.ts:1-26`（Pagination/ResponseBody/ResponsePaginationData） | **零引用**（全仓无 `api/types` import；几条 `./types` 均属其他目录同名文件） | **删除整个文件** |
| 3 | `packages/core/src/api/index.ts:4-17`（ResponseData/ResponsePaginationData） | 仅本文件 mock `$getBizDict` 用；且结构不同：`data:{list,total}`、`msg?` 可选 | **保留**（mock 专用，语义不同非重复） |
| 4 | `apps/admin/src/api/request.ts:8-38`（5 类型） | 被 order/shop 等从 `../request` 导入；`RequestPagination` 带 `[key:string]:any` 索引签名且无默认值，与 core 版语义有差异 | **保留**（不同包消费方 + 语义差异，合并风险大于收益） |

> 附：`frontApps/apps/admin/src/api/request.ts:16-45` 是 frontApps workspace 的第五份，与本次 mini-app 无关，且它与 core 版逐字一致、仅服务 frontApps，不动。

## 3. 改动

仅一项：删除 `mini-app/packages/core/src/api/types.ts`（26 行，3 个零引用类型）。

## 4. 影响面与风险

- **影响**：无。该文件零 import、零导出链（core/lib.ts 未导出它），删除后无任何消费点受影响。
- **风险**：P3（极低）。唯一风险是"看似零引用实为动态引用"，但 TypeScript 类型无动态引用可能；build 验证兜底。
- **回滚**：git revert 恢复文件。

## 5. 验证

- [ ] mini-app H5 构建通过（`pnpm adminMini:build:h5`）
- [ ] 全仓 grep 确认 `api/types` 无残留引用
- [ ] 不改任何活跃代码，git diff 仅删 1 文件 + 文档

## 6. 备注

其余四份信封类型的重复**有意保留**，理由见 §2。若未来 frontApps 与 mini-app 需要统一（例如 mini-app 因其他需求接入契约包），可再评估完整下沉，届时本文件记录的前置探查可直接复用。
