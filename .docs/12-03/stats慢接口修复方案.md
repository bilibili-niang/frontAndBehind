# stats 慢接口修复方案

> 日期：2026-12-03
> 触发：platforms 修复上线后只读复测发现 `/api/share/stats` 仍 6.15~9.52s，未随快照/SWR 链路改善。

## 1. 根因

| 项 | 事实 |
|----|------|
| 调用链 | `SharePublicController.stats()` → `ShareService.stats()` → `ShareRepository.stats()` |
| SQL | 3 个并发 `COUNT`：上架总数、`COUNT(DISTINCT platform)`、`tmdbMeta IS NOT NULL`；生产 4.2w 行胖表，无缓存 |
| 与 platforms 的关系 | **不同链路**。platforms 走 `landingSummary()` → 快照/SWR；stats 直接打库，因此上一轮修复不覆盖它 |
| 可复用点 | `landingSummary.computeLandingSummary()` 已经调用过同一个 `shareRepo.stats()`，只是把 `platformCount` 丢掉了 |
| 附带发现 | `readLandingSnapshot()` 对 `repo.getJson()` 的返回值又做了一次 `JSON.parse`——而 `getJson` 内部已解析。**快照从来没被读到过**，2026-11-20 的快照方案实际一直失效，全靠 SWR 兜底；这也解释了为什么 platforms 修完后 stats 仍慢 |

## 2. 修复思路（零新增慢查询）

把 `platformCount` 纳入已有的 `landing_summary_snapshot` 快照，让 `stats()` 直接复用 `landingSummary()`：

1. `computeLandingSummary()` 保留 `stats.platformCount`（不新增 DB 查询，仍是原来那次 `shareRepo.stats()`）。
2. 新增纯函数 `parseLandingSnapshot(raw)`：兼容「已解析对象」与「历史 JSON 字符串」两种形态，修复双重解析导致快照恒缺失的 bug；同时校验 schema，`platformCount` 非数字视为旧快照 → 返回 null → 走 SWR 重算并写回新快照（上线后最多一次 8s 冷启动）。
3. `ShareService.stats()` 改为从 `landingSummary()` 派生 `{ totalShares, platformCount, movieCount }`，**字段与语义完全不变**。
4. `SharePublicController.landingSummary()` 出参显式剥掉 `platformCount`，保持 `/api/share/landing-summary` 响应结构不变（前端 `ShareLandingSummary.stats` 仍只有两个字段，且前端「覆盖网盘平台」按 `platforms.length` 取值，与 `stats.platformCount` 的不同口径互不干扰）。

## 3. 改动文件

| 文件 | 说明 |
|------|------|
| `src/service/Share/shared/landingCache.ts` | `LandingPayload.stats` 增加 `platformCount: number`；新增 `parseLandingSnapshot()` 修复双重解析并校验 schema |
| `src/service/Share/ShareService/index.ts` | 快照写入含 `platformCount`；读取校验旧 schema；`stats()` 复用 `landingSummary()` |
| `src/controller/Share/SharePublicController.ts` | landing-summary 出参剥离 `platformCount`，维持 API 契约 |
| `backend/.test/.../unit/service/LandingCache.test.ts` | payload 工厂补 `platformCount`，原有 5 个 SWR 语义用例保持 |
| `backend/.test/.../unit/service/ShareServiceStats.test.ts` | 新增：stats 从快照派生且不再打库；旧 schema 快照触发重算 |

## 4. 验证口径

- 新单测：stats 复用快照、不再调用 `shareRepo.stats()`；旧 schema 快照被判缺失并触发重算。
- 既有 SWR 5 例全绿；改动文件 eslint 0、typecheck 0 错误。
- 全量单测对比基线，失败集合不增加（HEAD 基线 12 项红）。
- 上线后生产复测：`/api/share/stats` 应降到毫秒级（与 platforms 同源）。

## 5. 风险

| 风险 | 等级 | 说明 |
|------|------|------|
| 快照 schema 变更 | P2 | 旧快照缺 `platformCount` 会被判失效并重算一次；容错已覆盖，不报错 |
| `stats.platformCount` 与 `platforms.length` 口径不同 | P2 | 本次不改变任何字段语义，仅让 stats 复用同一次查询结果；两者仍按既有口径分别输出 |
| 进程重启 | P3 | 与 platforms 一致，快照在 DB 中，重启后仍直接读快照 |

## 6. 验证结果（2026-12-03 22:21）

- 新增/修改单测：**10/10 通过**（SWR 原有 5 例 + 快照解析 2 例 + stats 复用 3 例；其中旧 schema 案例先红后绿）。
- `adminBackend:typecheck`（先 `pnpm build:packages`）：0 错误。
- 本次 3 个后端源码文件 eslint：0 错误；全量 lint 的 2 条错误在 `adminMutate.ts` / `UserService/index.ts`，为 HEAD 既存问题，未混入本次改动。
- 全量 `test:unit`：633 项，621 通过 / 12 失败，失败集合与 HEAD 基线一致（NODE_TYPES 2、dataClean 6、安全契约 1、seoPush 2、页面码 1），零回归。
- 生产复测待部署后执行：`/api/share/stats` 应从 6~9.5s 降到毫秒级，且与 platforms/landing-summary 共用同一份快照。
