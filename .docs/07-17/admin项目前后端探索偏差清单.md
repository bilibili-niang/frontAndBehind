# admin 项目前后端探索偏差清单与 Shop 处理方案

> **日期**：2026-07-17
> **状态**：草稿
> **触发**：用户 `/init` 后要求"帮我探索 admin 项目的前后端"，2 个 Explore agent 并发调研后汇总
> **范围**：admin 后端（`backend/apps/crossPlatformBackend/`）+ admin 前端（`frontApps/apps/admin/`），含 `@pkg/core` 等共享包

---

## 1. 背景与结论

CLAUDE.md §8（"当前进行中的关键工作"）最近一次更新是 2026-07-16（`.docs/07-16/CLAUDE.md与README文档改进记录.md`）。本轮调研发现 **§8.1 / §8.2 / §8.3 与实际代码仍存在 9 处偏差**，且发现 **2 处疑似 bug / 1 处概念混淆（Shop）**。

**核心结论**：

1. **Shop 在 admin 项目根本不存在**——后端 controller/service/repository/schema/router 全部 0 处；前端 admin 应用 0 处；仅 mini-app（小程序）有 Shop 业务。**CLAUDE.md §8.1 业务域清单误列 Shop**，需移除。
2. **CLAUDE.md §4 关于 ant-design-vue fork 的描述错误**——并非 alias，而是 pnpm `workspace:*` 镜像。
3. **CLAUDE.md §8.3 关于 `reqResolve`/`reqToast` 使用率统计错**——admin 自身仅 1 文件 / 4 出现（CLAUDE.md 写 6 处 / 2 文件）。
4. **新发现 bug**：`store/schoolDictionary.ts` 与 `store/auth.ts` 内容重复（文件名误导）；`schema/baseModal/` typo 目录与 `schema/baseModel/` 并存。

---

## 2. 后端（crossPlatformBackend）偏差

### 2.1 分层数量偏差

| 层 | CLAUDE.md §8.1 写 | 实际 | 偏差 |
|---|---|---|---|
| Controller 业务域 | 21（含 Shop） | **20**（无 Shop） | ❌ Shop 不存在 |
| Schema model | 22 | **23**（含 typo `baseModal/`） | ❌ 多 typo 目录 |
| Repository | 21 | **20**（不含 BaseRepository.ts） | ❌ |
| Service | 21 | **17**（缺 Icons/Menu/Role/SeoProtocol/Test） | ⚠️ 5 业务域无 service |
| Router | — | **20 子目录**（index.ts 20 个 + api-index.ts 19 个，无 seo-protocol） | ℹ️ 新发现 |

### 2.2 入口与启动

- `src/main.ts:1-85` 启动顺序硬约束：**先 `initDatabase()` 失败即 `process.exit(1)`**
- `src/app/index.ts:37-205` 中间件链 **12 段**：koaBody → logger → CORS → jwt → 静态×3 → 路由 mount×3 → 业务路由×2 + SPA fallback + global error
- 端口：`.env PORT=30033`，`.env.development PORT=3279`（**CLAUDE.md §3 未写端口**）

### 2.3 双 Token 校验位置偏差

- CLAUDE.md §8.1 写"jwtMiddleware 主校验"
- **实际**：`@behind/utils/src/jwt.ts:56-78` 才是双 Token 校验逻辑（Authorization Bearer 优先，Blade-Auth 兜底）；`src/middleware/jwtMiddleware.ts` 只是把解出来的 user 挂到 ctx.user 上
- **影响**：要改 Token 逻辑得改 `@behind/utils`，不是本仓 middleware

### 2.4 中间件 barrel 不全

- `src/middleware/index.ts` barrel **只导出 5 个**：jwtMiddleware / loggerMiddleware / userMiddleware / errorHandler / rateLimit
- permission + seoCronAuth 不在 barrel 内，**由 controller 通过 `@/middleware/permission` 直引**

### 2.5 业务域清单（CLAUDE.md §8.1 修正版）

**20 个业务域 + 1 个 common/**：

```
AuthWeapp          DataPermission     Decorate           FakeApi
Icons              Log                Menu               Navigation
Permission         Resume             Role               SeoController
SeoProtocolController  SystemPage     Test               Tool
Upload             User               UserProfile        WeatherForGaode
common/ (queryType / responseType)
```

### 2.6 数据权限实现位置

- `src/service/DataPermissionService/index.ts:9-15` 定义 DataScope 枚举：`ALL / DEPT / DEPT_AND_CHILD / SELF / CUSTOM`
- `src/controller/DataPermission/index.ts:118` 通过 `dataPermissionService.getUserDataScope(userId, resource)` 拼 SQL where（注入 createByField / deptIdField）

### 2.7 Schema 层 typo bug

- `src/schema/baseModel/`（正确拼写）+ `src/schema/baseModal/`（typo，多了一个 a）**并存**
- 需 grep 哪个实际被引用，删除未被引用的 typo 目录

---

## 3. 前端（apps/admin）偏差

### 3.1 视图数量与清单

| CLAUDE.md §8.2 写 | 实际 | 偏差 |
|---|---|---|
| 9 个 | **11 个** | ❌ |
| 清单：decoration/error/holiday/home/landing/permission/setting/test/trendAnalysis/userAnalyze/welcome | 实际：car3d/decoration/error/holiday/home/landing/permission/setting/test/weather/welcome | ❌ 漏 `car3d` / `weather`；多列已删除的 `trendAnalysis` / `userAnalyze` |

**11 个视图实际清单**：
```
car3d / decoration / error / holiday / home / landing
/ permission / setting / test / weather / welcome
```

### 3.2 UI 三层架构偏差

**ant-design-vue 本地 fork 引用方式——CLAUDE.md §4 描述错误**：

- ❌ CLAUDE.md 写"alias 指向 `@pkg/ui/node_modules/ant-design-vue`"
- ✅ 实际：`vite.config.ts` 无此 alias。引用机制是 **pnpm `workspace:*` 镜像**——admin/core/ui/jsf/file-manager 5 个包的 package.json 都用 `"ant-design-vue": "workspace:*"`，pnpm 解析到 `frontApps/packages/ant-design-vue/`
- 源码证据：`packages/ant-design-vue/package.json:2-3` `name: "ant-design-vue", version: "4.2.6"`（同名发布）
- 业务代码 `import { X } from '@pkg/ui'` 典型例子：25 个文件（setting/profile、MainLayout、holiday、weather、error/403、home/login、components/landing/*、components/auth/LoginModal 等）

### 3.3 @pkg/core 共享视图清单偏差

**CLAUDE.md §8.2 写的清单中 5 项不存在**：

| CLAUDE.md 写 | 实际存在 |
|---|---|
| account / cashier / channel / exception / log / login / open / payee / permission / settings / shop / task / test / user-info-settings / valueCard | account / log / login / permission(menu,permission,role,user-role,data-permission,account) / settings(about,appearance,login-log,operate-log,risk-alert,user,index) / task / test / user-info-settings / valueCard(grant-record,list,physical-card,use-record) + exception |

**删除项**：cashier / channel / open / payee / shop（其中 cashier 在 `packages/core/src/api/open/cashier.ts` 是 API 客户端，不是视图——概念混淆）

### 3.4 admin 业务包依赖偏差

- ❌ CLAUDE.md §8.2 列 `@pkg/decoration / @pkg/resume / @pkg/jsf / @pkg/file-utils / @pkg/markdown / @pkg/debug`
- ✅ `apps/admin/package.json` 实际只引用 `@pkg/core / @pkg/debug / @pkg/decoration / @pkg/resume`
- `@pkg/jsf / @pkg/file-utils / @pkg/markdown` admin **自身未声明**，仅被 `@pkg/decoration` 或 `@pkg/core` 间接依赖

### 3.5 reqResolve / reqToast 统计偏差

| 范围 | CLAUDE.md §8.3 写 | 实际 |
|---|---|---|
| admin 自身（`apps/admin/src`） | 6 处 / 2 文件 | **1 文件 / 4 出现**（仅 `views/setting/profile/index.tsx`） |
| 全 frontApps 工作区 | — | **3 文件 / ~16 出现**（admin profile + core/permission/user-role + core/permission/role/modal-permission） |

### 3.6 useSearchTable 0 引用——CLAUDE.md §8.3 准确

`useSearchTable` / `useTableAction` / `useTableImages` 在 `apps/admin/src/views/` grep **0 引用**。仅 `@pkg/core/src/components/search-table` 定义 + `@pkg/core/lib.ts:30-41` 导出。

### 3.7 新发现 bug：store 文件重复

`apps/admin/src/store/schoolDictionary.ts` 与 `apps/admin/src/store/auth.ts` **文件内容完全重复**：

- 文件名带 `schoolDictionary` 但实际是 auth 实现（仅 `logout` 实现略不同——前者 `await import('@pkg/core')`，后者 static import）
- 疑似历史遗留（早期可能叫 schoolDictionary 后改名 auth，但旧文件未删）

---

## 4. Shop 处理方案

### 4.1 Shop 在 admin 项目真实状态

| 层 | 是否存在 Shop |
|---|---|
| 后端 controller | ❌ |
| 后端 service | ❌ |
| 后端 repository | ❌ |
| 后端 schema | ❌ |
| 后端 router | ❌ |
| 前端 admin app | ❌ |
| mini-app（小程序） | ✅（独立的 Shop 业务） |

**结论：admin 项目无需移除任何 Shop 源码**——Shop 业务根本不存在。**只需清理 CLAUDE.md 中 Shop 的描述**。

### 4.2 Shop 概念混淆源

- mini-app（`mini-app/apps/admin/src/`）有完整的 Shop 业务：`api/shop/`、`components/suitable-shops/`、`components/shop-item/`、`packageMain/cart/` 等
- 后端 `crossPlatformBackend/src/config/defaultPage.ts:10` 有一个 `coffeeWorkShop`（测试用 key，不是 Shop 业务域）
- CLAUDE.md §8.1 把 Shop 误列入 admin 业务域——这是探索者将 mini-app 与 admin 混淆的结果

### 4.3 清理动作

1. **CLAUDE.md §8.1 业务域清单移除 Shop**（→ 20 个）
2. **CLAUDE.md §8.1 Schema/Repository 描述同步**（如果引用 Shop）
3. **AGENTS.md 检查**——是否有相同误列（grep `Shop` 验证）

---

## 5. 其他偏差清单（汇总）

| # | 位置 | CLAUDE.md 写 | 实际 | 严重度 |
|---|---|---|---|---|
| 1 | §8.1 业务域 | 21 含 Shop | 20 无 Shop | 🔴 |
| 2 | §8.1 Schema | 22 | 23（含 typo `baseModal/`） | 🟡 |
| 3 | §8.1 Repository | 21 | 20 | 🟡 |
| 4 | §3 端口 | 未写 | `.env PORT=30033` / `.env.development PORT=3279` | 🟡 |
| 5 | §8.1 jwtMiddleware 描述 | "主校验" | 实际校验在 `@behind/utils/src/jwt.ts` | 🟡 |
| 6 | §8.2 视图数 | 9 | 11 | 🔴 |
| 7 | §8.2 视图清单 | 含 trendAnalysis/userAnalyze 已删；漏 car3d/weather | 11 实际清单 | 🔴 |
| 8 | §4 ant-design-vue 引用 | alias 指向 `@pkg/ui/node_modules/ant-design-vue` | pnpm `workspace:*` 镜像，无 alias | 🔴 |
| 9 | §8.2 core 共享视图 | cashier/channel/open/payee/shop | 这些不存在 | 🟡 |
| 10 | §8.2 admin 业务包依赖 | 含 jsf/file-utils/markdown | 仅 core/debug/decoration/resume | 🟡 |
| 11 | §8.3 reqResolve/reqToast | 6 处 / 2 文件 | 1 文件 / 4 处（admin） | 🟡 |

**新发现 bug（待处理）**：

| # | 位置 | 问题 |
|---|---|---|
| B1 | `apps/admin/src/store/schoolDictionary.ts` | 与 `store/auth.ts` 内容重复，文件名误导 |
| B2 | `backend/apps/crossPlatformBackend/src/schema/baseModal/` | typo 目录与 `baseModel/` 并存，待确认是否被引用 |

---

## 6. 风险与影响面

- **CLAUDE.md §8 偏差影响**：未来 AI 读 CLAUDE.md 会被误导（业务域数、视图数、引用机制、统计数）
- **B1 schoolDictionary.ts 重复**：不影响运行（如果都被 import 会冲突，但 Pinia store 同名 'auth' 第二个会覆盖第一个）；属于技术债
- **B2 baseModal typo**：影响范围待 grep 确认

---

## 7. 后续行动

| # | 动作 | 优先级 | 状态 |
|---|---|---|---|
| 1 | CLAUDE.md §8.1 移除 Shop，修正 Controller / Schema / Repository 数 | P0 | 进行中（task #5） |
| 2 | CLAUDE.md §8.2 视图数 9 → 11，更新清单（漏 car3d/weather，删 trendAnalysis/userAnalyze） | P0 | 待办 |
| 3 | CLAUDE.md §4 ant-design-vue 引用方式修正（alias → workspace 镜像） | P0 | 待办 |
| 4 | CLAUDE.md §8.2 core 共享视图清单修正（删 cashier/channel/open/payee/shop） | P1 | 待办 |
| 5 | CLAUDE.md §8.2 admin 业务包依赖修正（删 jsf/file-utils/markdown） | P1 | 待办 |
| 6 | CLAUDE.md §8.3 reqResolve/reqToast 统计修正（1 文件 / 4 处） | P1 | 待办 |
| 7 | CLAUDE.md §3 补 admin 后端端口（30033 / 3279） | P1 | 待办 |
| 8 | CLAUDE.md §8.1 修正 jwtMiddleware 描述（实为挂 user 到 ctx） | P2 | 待办 |
| 9 | B1 调查 `store/schoolDictionary.ts` 是否被引用，删除冗余文件 | P2 | 待办 |
| 10 | B2 grep `baseModal` 确认是否被引用，删除 typo 目录 | P2 | 待办 |
| 11 | AGENTS.md grep `Shop` 验证是否有相同误列 | P1 | 待办 |

---

## 8. 验证方式

- 每个修正项用 grep / Read 验证实际代码
- Shop 移除后 grep `Shop|shop` 确认 CLAUDE.md / AGENTS.md 无残留
- 偏差修正后建议跑 `pnpm adminBackend:test` + `pnpm adminFront:typecheck` 确认无回归