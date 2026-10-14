# 未审查资源审查管线（2026-10-13）

审查全部未检测资源：判定失效的经第二轮复检确认后硬删除。用户明确授权（「所有未审查的资源……再次确认后硬删除掉」）。

## 集合快照

- 候选：`linkStatus IN (0 未检测, 3 检测异常)` 且未软删，实际快照 1516 条（全部无树）
- 回收站 20 条软删行 linkStatus 均≠2（非失效软删），不纳入本轮

## 执行结果（2026-10-13 23:44 ~ 2026-10-14 01:43，约 2 小时）

| 阶段 | 结果 |
|------|------|
| 首轮检测 1516 条 | 有效 1468 / **失效 17** / 检测异常 31（不确定，保留不动） |
| 二次复检 17 条 | 仍失效 **17/17**（翻白 0） |
| 硬删除 | **物理删除 17 条**（软删→硬删两步，连带清边），终态核验 removed=0 |

终态（全库）：未检测 0 / 有效 31690 / 失效 0 / 异常 32（下轮可再探）。产物：`check-result.json`、`delete-result.json`。

## 脚本

| 脚本 | 作用 |
|------|------|
| `1-check.mts` | 阶段 1：快照候选 → 分批（100/批）跑 ShareLinkCheckService 检测 → 写 `check-result.json`（含首轮判失效 id 清单） |
| `2-confirm-delete.mts` | 阶段 2：对首轮失效行二次复检 → 两次均失效才硬删（batch-delete 软删 → adminBatchHardDelete 物理删，连带清边）→ 写 `delete-result.json` |

## 用法

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/review-unchecked/1-check.mts
npx tsx ../../../.temp/review-unchecked/2-confirm-delete.mts
```

凭据走 `.env.development`（远程 23303 库）。检测锁被占自动等待让路；两次快照判定防混入新增行。

## 状态

- [x] 阶段 1 完成：1516 条全探完，首轮失效 17 条（见 `check-result.json`）
- [x] 阶段 2 完成：17 条两轮确认失效，全部硬删（见 `delete-result.json`）

> ⚠️ 运行器注意：tsx 缺 emitDecoratorMetadata 碰 ORM 模型必炸——**用统一运行器**
> `node scripts/run-temp.mjs review-unchecked/1-check.mts`（2026-10-14 落地，自动复制/换 runner/清理；
> 脚本禁止顶层 await，须包 main()）。手工配方（cp 到 app 根 + ts-node + module-alias + addModels）见脚本头注释。

