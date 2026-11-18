# META_SOURCES 下沉契约方案

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 状态：已批准
> 关联：C02 契约治理（2026-11-04）；抽取接口考察（2026-11-18）P1；枚举奇偶校验测试恢复（本日）

## 1. 背景

`META_SOURCES`（影视/条目元数据来源清单）在 C02 契约治理时**未被迁入** `@zandian/contracts`，仍前后端各持一份：

- 后端 `backend/apps/crossPlatformBackend/src/config/shareEnums.ts:151`
- 前端 `frontApps/packages/config/src/share.ts:67`

两处注释均声明"镜像 + 由 parity 测试机器校验"。2026-11-18 已恢复的 `constants-enum-parity.test.ts` 校验点 4 正是守这个双端一致，并在实际历史中抓获过漂移（来源清单增删单端漏同步）。

本轮把这份真源也下沉进契约包，与 C02 已迁的 `SHARE_STATUS`/`LINK_STATUS`/`SHARE_PLATFORMS` 对齐——从"文本校验保证一致"升级为"编译期单一真源"。

## 2. 目标

- `META_SOURCES` 及其派生类型 `SearchableMetaSource`/`TmdbMetaSource` 进契约包，成为唯一真源。
- 后端 `shareEnums.ts`、前端 `@pkg/config/share.ts` 改 re-export，保留原 import 路径（下游零改动）。
- parity 测试同步适配新真源结构，保持全绿且防伪能力不降低。

## 3. 备选方案

### 方案 A：维持现状，只靠 parity 测试守双端
- 优点：零改动。
- 缺点：双份字面值仍是漂移隐患，测试是"事后抓获"而非"编译期杜绝"；与 C02 已迁枚举不一致。**不采用**。

### 方案 B：下沉契约 + 双端 re-export（推荐）
- 做法：契约加真源，两端改 re-export，parity 测试从"双端比对"改为"契约真源校验 + re-export 链路校验"。
- 优点：单一真源，编译期保证，与 C02 架构一致。
- 缺点：需同步改测试正则源（一次性成本）。**选此**。

### 方案 C：只前端 re-export 契约，后端保留本地
- 缺点：真源仍分叉，parity 仍要守，没解决根因。**不采用**。

## 4. 设计

### 4.1 契约包 `share.ts` 新增（真源）

```ts
export const META_SOURCES = ['tmdb','anilist','bangumi','game','googlebooks','douban','youku'] as const
export type SearchableMetaSource = (typeof META_SOURCES)[number]
export type TmdbMetaSource = SearchableMetaSource | 'custom'
```
逐字迁移，值/顺序零变更（来源 Tab 顺序依赖数组顺序）。

### 4.2 双端 re-export（兼容层）

- 后端 `config/shareEnums.ts`：删本地 `META_SOURCES`/两类型定义，改
  `export { META_SOURCES } from '@zandian/contracts'` + `export type { SearchableMetaSource, TmdbMetaSource } from '@zandian/contracts'`。
  保留文档注释（说明真源已迁契约）。
- 前端 `@pkg/config/share.ts`：同法（该包已有 `link:` 契约依赖 + admin vite alias，零接入成本）。

### 4.3 parity 测试适配

| 校验点 | 改动前 | 改动后 |
|--------|--------|--------|
| 4 META_SOURCES | 双端 `stringArrayValues(FRONT_CONFIG)` ≡ `stringArrayValues(BACKEND_ENUMS)` | 拆两条：① 契约真源 `stringArrayValues(CONTRACTS_SHARE,'META_SOURCES')` 值集稳定；② 双端 re-export 链路含 `META_SOURCES`（复用 `assertReexportFromContracts`） |
| 5 来源哨兵（3 条） | 从 `BACKEND_ENUMS` 抽 META_SOURCES | 改从 `CONTRACTS_SHARE` 抽（真源迁移后正则失效） |

头注释更新：META_SOURCES 从"未迁契约"移入"已迁契约"。

## 5. 影响面

| 类别 | 文件 | 改动 |
|------|------|------|
| 契约 | `contracts/src/share.ts` | 新增 1 常量 + 2 类型 |
| 后端 | `config/shareEnums.ts` | 删本地定义 → re-export |
| 前端 | `@pkg/config/src/share.ts` | 删本地定义 → re-export |
| 测试 | `constants-enum-parity.test.ts` | 校验点 4 重构 + 校验点 5 改真源 + 注释 |
| 文档 | `.docs/11-18/` 方案 + 改动记录 | 新增 |

**不改**：任何下游消费（后端 Share.ts/ShareItem.ts/MetaProvider/ItemService、前端 constants/share.ts/api share jobs/TmdbManualMatchModal）—— import 路径不变，类型/值不变。

## 6. 风险与回滚

| 风险 | 等级 | 应对 |
|------|------|------|
| 正则抽不到 re-export 后的值 | P1 | 测试改从契约真源抽；逐条实跑验证 |
| re-export 链路断裂 | P2 | 新增链路断言守着；tsc + build 验证 |
| 契约 dist 未刷新 | P1 | 改后跑 contracts build |
| 来源顺序变化影响 Tab | P1 | 逐字迁移，build + 测试校验值集 |

回滚：git revert 本轮改动即可；真源回退到后端 shareEnums.ts 需同步回退测试。

## 7. 验证

- [ ] `pnpm --filter @zandian/contracts build` 通过
- [ ] 后端 `npx tsc --noEmit` 通过
- [ ] parity 测试全绿（用例数从 14 增至 15：校验点 4 拆为 2 条）
- [ ] 前端 admin build 通过
- [ ] 全仓无残留本地 META_SOURCES 定义（仅契约包）

## 8. 实施计划

| 阶段 | 任务 |
|------|------|
| Phase 1 | 写本方案 |
| Phase 2 | 契约新增 + 双端 re-export |
| Phase 3 | parity 测试适配 |
| Phase 4 | build/test 验证 |
| Phase 5 | 改动记录 + 自检 + 日志 |
