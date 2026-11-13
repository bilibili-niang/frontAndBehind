# schema-drift-check — 模型声明列 vs 库实际列 漂移检查

## 背景（2026-11-13）

生产 workflow definition 44「新闻聚合研判（15分钟批）」每 15 分钟失败一次：

```
Unknown column 'promptVersion' in 'field list'
```

根因：`initDatabase()` 的 `sequelize.sync()` **只建新表不加列**（`src/utils/database-check.ts:32-34`
明确注释「结构变更一律走手写迁移」），而 commit `5112bd45`（研判深化 T0/T1/T2）给
`market_event_impact` 模型加了 `promptVersion` / `hitLevel` 两列却没写迁移 → 模型有列、库里没有。

## 脚本

| 脚本 | 作用 |
|------|------|
| `drift.ts` | 遍历 `config/db` 全部已注册模型（48 个），逐表 `describeTable` 对比 `rawAttributes`，输出三段：模型有库没有（会炸）/ 库有模型没有（仅提示）/ 表不存在（sync 会建） |

## 用法

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/schema-drift-check/drift.ts
```

默认连生产库 `122.51.117.18:23303/admin_project`（只读，可被 `DRIFT_DB_*` 环境变量覆盖）。

## 修复方式

发现的缺列一律写手写迁移到 `src/migrations/`（命名 `YYYY-MM-DD-NNN-<语义>.ts`，
带 `up/down` + 手动执行入口，与既有 17 个迁移同惯例），**不要**指望 `sync()` 补列。

## 退役条件

缺列问题修复且迁移跑完后本脚本可删；若要长期保留，建议改成部署后例行自检。
