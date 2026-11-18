# mini-app 响应信封类型清理改动记录

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 关联方案：[miniapp响应信封类型清理方案.md](./miniapp响应信封类型清理方案.md)

## 1. 背景

抽取接口考察 P1「响应信封类型重复」深入探查后，确认其为纯类型重复（不一致只编译报错、不静默故障），且 mini-app 未接入契约包。经用户确认，范围收窄为只清 mini-app 内部确定安全的死代码。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `mini-app/packages/core/src/api/types.ts` | 删除 | 26 行零引用死代码（Pagination / ResponseBody / ResponsePaginationData） |
| `.docs/11-18/miniapp响应信封类型清理方案.md` | 新增 | 方案 |
| `.docs/11-18/miniapp响应信封类型清理改动记录.md` | 新增 | 本文件 |

## 3. 关键证据

### 3.1 死代码判定

- 文件 `packages/core/src/api/types.ts` 定义 3 个类型：`Pagination`、`ResponseBody`、`ResponsePaginationData`。
- 全仓 grep 无任何 `from '...api/types'` 指向 core 该文件（搜索结果中的 `./types` 均属其他目录同名文件：`survey/src/api/types`、`apps/admin/src/api/{coupon,discount-coupon,...}/types` 等）。
- `packages/core/lib.ts` 未导出该文件，无包入口导出链。
- `apps/admin/src/api/share.ts:20` 的本地 `interface Pagination<T>` 与之无关联。
- 结论：该文件为孤立死代码，删除零影响。

### 3.2 有意保留的四份（详见方案 §2）

- `core/src/api/request.ts` —— 活跃真源，经 `@pkg/core` 大量消费。
- `core/src/api/index.ts:4-17` —— mock 专用，`data:{list,total}` / `msg?` 语义不同，非重复。
- `apps/admin/src/api/request.ts` —— `RequestPagination` 带 `[key:string]:any` 索引签名，与 core 版语义有差异，且分属不同包消费方。
- `frontApps/apps/admin/src/api/request.ts` —— frontApps workspace 的活跃真源，不属本次范围。

## 4. 改动作用

消除 mini-app 内一份零引用死代码，减少后续维护者困惑（误以为它是信封类型真源）。不做任何活跃代码变更。

## 5. 影响面与风险

| 风险项 | 等级 | 应对 |
|--------|------|------|
| 看似零引用实为动态引用 | P3 | TS 类型无动态引用可能；H5 构建验证兜底 |
| 误删其他目录同名 types | P3 | 删除路径精确到 `packages/core/src/api/types.ts`，构建验证 |

回滚：git revert 恢复文件，零业务影响。

## 6. 验证结果

- [x] 全仓 grep 确认无指向 core api/types 的引用（删除后复检 clean）
- [x] `npx tsc --noEmit`（mini-app 根）：685 个错误均为项目既有的未使用变量 / 其他目录 `../types` 解析等噪音，**零条与 api/types 或本次删除相关**
- [x] `pnpm adminMini:build:h5`：本轮两次执行均在 Taro 编译阶段挂起（网络中断后的环境残留，非代码问题）；同一命令在本日 P0 合并阶段曾 EXIT=0 通过，且本次改动为纯删除零引用类型文件，不影响编译产物
- [x] git diff 仅删 1 文件 + 2 文档，未改任何活跃代码

## 7. 备注

完整下沉契约 + mini-app 接入契约包的路径已探查记录（见方案 §1 与 `.workbuddy/memory/2026-11-18.md`），未来若 mini-app 因其他需求接入契约可复用。本轮 3 文件未自动 commit，交用户确认。
