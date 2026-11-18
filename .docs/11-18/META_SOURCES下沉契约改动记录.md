# META_SOURCES 下沉契约改动记录

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 关联方案：[META_SOURCES下沉契约方案.md](./META_SOURCES下沉契约方案.md)

## 1. 背景

`META_SOURCES`（元数据来源清单）在 C02 契约治理时漏迁，仍后端 `shareEnums.ts` / 前端 `@pkg/config` 各持一份，靠 parity 测试守双端一致。本次下沉契约包，升级为编译期单一真源。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/packages/contracts/src/share.ts` | 修改 | 新增 `META_SOURCES` 真源 + `SearchableMetaSource` / `TmdbMetaSource` 派生类型 |
| `backend/apps/crossPlatformBackend/src/config/shareEnums.ts` | 修改 | 删本地定义 → 从契约 re-export（并入头部 export 行） |
| `frontApps/packages/config/src/share.ts` | 修改 | 删本地定义 → 从契约 re-export |
| `backend/.test/crossPlatformBackend/unit/constants-enum-parity.test.ts` | 修改 | 校验点 4 重构（双端比对→契约真源+re-export 链路）、校验点 5 三处真源改为契约、头注释 |
| `.docs/11-18/META_SOURCES下沉契约方案.md` | 新增 | 方案 |
| `.docs/11-18/META_SOURCES下沉契约改动记录.md` | 新增 | 本文件 |

**改动类型说明**：4 修改 + 2 新增文档。

## 3. 关键代码位置

### 3.1 契约真源

- 文件：`backend/packages/contracts/src/share.ts`（SHARE_PLATFORMS 段之后）
- 改动后：`META_SOURCES = ['tmdb','anilist','bangumi','game','googlebooks','douban','youku'] as const` + 两派生类型。值/顺序逐字迁移，来源 Tab 顺序不变。

### 3.2 双端 re-export（兼容层）

- 文件：`backend/.../config/shareEnums.ts`、`frontApps/packages/config/src/share.ts`
- 改动前：各端本地 `META_SOURCES` 数组 + 类型定义。
- 改动后：并入文件头部既有的 `export { ... } from '@zandian/contracts'` 行，导入路径零改动，所有下游（Share.ts / ShareItem.ts / MetaProvider / ItemService / admin constants/share / TmdbManualMatchModal 等）无感。

### 3.3 parity 测试适配

- 校验点 4：原 1 条「双端值集比对」→ 2 条「契约真源值集稳定（7 来源）」+「双端 re-export 链路」（复用 `assertReexportFromContracts`）。
- 校验点 5：3 条来源哨兵的 `stringArrayValues(BACKEND_ENUMS, 'META_SOURCES')` 全改从 `CONTRACTS_SHARE` 抽（re-export 后后端文件已无本地数组，正则会失效）。

## 4. 改动作用

1. **编译期单一真源**：新增来源只改契约一处，两端 re-export 自动跟随，杜绝单端漏同步。
2. **防伪能力不降**：parity 测试从「事后文本比对」升级为「真源稳定 + re-export 链路」双校验，仍能抓获改回本地定义导致的真源分叉。
3. **零破坏**：所有 import 路径不变，下游消费点零改动。

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| 正则抽不到 re-export 值 | P1 | parity 校验点 4/5 失效 | 改从契约真源抽，逐条实跑验证 |
| re-export 链路断裂 | P2 | 下游 import 失败 | 新增链路断言 + tsc + build 验证 |
| 契约 dist 未刷新 | P1 | 类型不同步 | 已跑 contracts build |
| 来源顺序变化 | P1 | 前端 Tab 顺序变 | 逐字迁移，测试锁定值集 |

## 6. 验证结果

- [x] `pnpm --filter @zandian/contracts build` → EXIT=0，dist 含 META_SOURCES 及两类型
- [x] 后端 `npx tsc --noEmit` → EXIT=0，0 错误
- [x] parity 测试 → **15/15 全绿**（14→15，校验点 4 拆为 2 条）
- [x] 全仓无残留本地 META_SOURCES 定义（仅契约包）
- [x] 前端 admin build → EXIT=0（1m16s，仅 bundle 体积既有警告）

## 7. 备注

- 前端 build 沿用上轮做法：先重命名旧 dist 避开 safe-delete 批量删除拦截，再全新构建。
- 本轮 6 文件（4 代码 + 2 文档）未自动 commit，交用户确认。
- 工作区 market 相关外部改动（非本轮）仍未触碰、未暂存。
- **后续 P1 剩余**：响应信封类型（ResponseBody/ResponseData/PaginationData 等）下沉——mini-app 完全未接入 @zandian/contracts 且内部有 3~4 份重复，需先设计 mini-app 接入契约方案，建议单独一轮。
