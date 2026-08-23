# CLAUDE.md

> Claude Code 专属速查。**权威来源**：`AGENTS.md`（所有项目规则）、`skills/INDEX.md`（28 个项目 skill 入口）、`README.md`（愿景/技术栈/启动）、`.claude/PROJECT_RULES.md`（**file-manager 旧项目，勿混 admin 项目**）。
>
> 本文件不重复 AGENTS.md。仅记录 Claude Code 特有的加载规则、Hooks 上下文、当前快照与已知陷阱。

---

## 0. 强制行为准则（最高优先级）

| 用户说 | 必须做 |
|--------|--------|
| 任何代码任务 | 任务**前**先读 `skills/INDEX.md`，匹配 skill 并加载 `SKILL.md` |
| `检查` / `审查` / `review` / `排查` | **只报告问题、不改代码**，等用户确认 |
| `生成` / `commit` | 检查代码变动，**只输出 commit 信息**，不执行 `git commit` / `git restore` |
| `接口文档` / `.docs/` | 输出到 `.docs/<年-月-日>/`，文件中文名、**无空格/下划线/括号** |
| `日报` | 按 AGENTS.md 第九节格式：O1 → krN → 其它 |
| `团队启动` / `启动团队` / `开发新功能` / `修复 bug` / `重构` / `继续开发` | 走 `.claude/skills/superutils-orchestrator` 编排器 |
| `/bmad-*` | 启动对应 BMAD agent（`.claude/skills/bmad-*/SKILL.md`） |

🚫 **绝对不提交代码**（除非用户明确"现在帮我 commit"），只能给 commit 信息。

---

## 0.1 测试账号（AI 调试用，不需询问）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 全权限 |
| 本地开发 | `guest` | `123456` | 只读 |

---

## 1. 顶层速查

| 目录 | 用途 |
|------|------|
| `backend/` | 后端 Monorepo（`apps/crossPlatformBackend` + `apps/fileManagerServer`） |
| `frontApps/` | 前端 Monorepo（admin + file-manager + 12 个 `@pkg/*`） |
| `mini-app/` | Taro 小程序 Monorepo（与 frontApps **不共享 node_modules**） |
| `skills/` | **28 个**项目 skill（`INDEX.md` 全景表） |
| `.claude/skills/bmad-*/` | **12 个** BMAD agent（master / analyst / pm / architect / dev / quinn / sm / ux-designer / tech-writer / quick-flow-solo-dev / help / bmad） |
| `.claude/PROJECT_RULES.md` | ⚠️ 描述 **file-manager 旧项目**（Electron + Vuetify 3 + Express + SQLite）。**不要用于 admin 项目** |
| `_bmad/` | BMAD v6.0.0-Beta.5 框架本体 |
| `_workspace/` | superutils-orchestrator 任务存档 |
| `.docs/<年-月-日>/` | 开发文档产出 |
| `deployee/` | 部署脚本（nginx/certbot） |
| `example/` | ⚠️ 示例项目，**不可修改** |

> 三个独立 workspace（各自 `pnpm-workspace.yaml`，**非统一根 workspace**）：
> - `backend/pnpm-workspace.yaml` → `packages/*, apps/*`
> - `frontApps/pnpm-workspace.yaml` → `packages/*, apps/*, docs`
> - `mini-app/pnpm-workspace.yaml` → `packages/*, apps/*, shared/*`
> **优先在各自工作区执行命令**。

---

## 2. 命令速查

详细命令见 AGENTS.md §4。**最常用 6 个**：

```bash
pnpm install                                       # 装依赖（pnpm@10.13.1 锁定）
pnpm adminBackend:dev                              # Koa 后端
pnpm adminFront:dev                                # Vite 前端（端口 3300）
pnpm fileManagerBackend:dev                        # 文件管理后端
pnpm fileManagerFront:dev                          # 文件管理前端（端口 5174）
pnpm api:test:all                                  # 全 API 冒烟
```

**单文件测试**：

```bash
# Admin 后端（Node test runner + tsx）
cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <路径>

# 文件管理后端（注意 glob 不可用单文件）
cd backend/apps/fileManagerServer && node --test <完整路径>
```

---

## 3. 访问地址（实测端口）

| 应用 | 地址 |
|------|------|
| Admin 后端 API | http://localhost:**30033**（`.env` 默认值）/ 3279（`.env.development`）/ 3000（AGENTS.md 描述值，以 `.env` 实际为准） |
| Admin 后端 Swagger | http://localhost:30033/swagger-html |
| Admin 前端（Vite） | http://localhost:**3300** |
| 文件管理后端 | http://localhost:**30999**（`.env` 默认，可被 `PORT` 覆盖） |
| 文件管理前端 | http://localhost:**5174** |
| 文件管理后端健康检查 | http://localhost:30999/api/health（Electron dev 启动顺序依赖此端点） |

> Admin 前端 `/api/*` + `/upload/*` + `/fakeApi/*` 走 Vite proxy → `VITE_APP_PROXY_TARGET`。
> AGENTS.md §3 第 106 行 写"3000"是基于历史默认值，与 `.env` 实际 `PORT=30033` 不一致；**以 `.env` 为准**。

---

## 4. 高层架构（big picture）

### 4.1 后端双应用（同构！都是 Koa + SwaggerRouter 装饰器 + MySQL）

| 应用 | 路由 | 数据库 | 端口 | 入口 |
|------|------|--------|------|------|
| `crossPlatformBackend` (`@pkg/koa-api`) | `koa-swagger-decorator` | MySQL | 30033 | `src/main.ts`（先 `initDatabase()`） |
| `fileManagerServer` (`@pkg/file-manager-server`) | **也是** `koa-swagger-decorator`（不是 koa-router） | **MySQL**（`FM_DB_*`，**不是 SQLite/sql.js**） | 30999 | `src/main.ts` |

- 分层：`controller/ → service/ → repository/`（crossPlatformBackend）；fileManagerServer 严格 `Router → Controller → Service → Repository`，**Router/Controller 禁写 SQL**
- 双 Token：`Authorization`（`Bearer JWT`，兼容老 Basic）+ `Blade-Auth`（纯 JWT，**主校验**）。前端 `apps/admin/src/api/request.ts:47-55` 自动注入两者；401 → `openLoginModal()` 重试 1 次
- 响应契约：`{ code, success, msg, data }`（**真正实现在 `@behind/utils/src/response.ts` 的 `ctxBody`**）；列表 `data.records/total/current/size`
- 业务域（**Admin 后端 23 个 controller**）：AuthWeapp / DataPermission / Decorate / FakeApi / Icons / Log / Menu / Navigation / Permission / Resume / Role / SeoController / SeoProtocolController / **Share（5 个：ShareController / ShareInteractionController / ShareCategoryController / ShareTagController / ScrapeController）** / SystemPage / Test / Tool / Upload / User / UserProfile / WeatherForGaode / common
- 文件管理后端 8 controller：file-index / file-content-search / history / tools / api-docs-mock / app-config / notifications / file-share

### 4.2 前端双应用（异构）

| 应用 | 渲染范式 | UI | 端口 | 入口 |
|------|---------|-----|------|------|
| admin（`@pkg/admin`） | Vue 3 **TSX** + Vite 5 + SSG | `@pkg/ui`（ICE UI，前缀 `ice-`） | 3300 | `apps/admin/src/main.ts`（`App` 是 `.tsx`） |
| file-manager（`@pkg/file-manager`） | Vue 3 **`.vue`** + Vite + **Electron** | `@pkg/ui`（ICE UI） | 5174 | `apps/file-manager/src/main.ts`（`App.vue`） |

- **三层 UI 架构**（强约束，AGENTS.md §6.1）：
  ```
  业务代码 → @pkg/ui（封装层） → packages/ant-design-vue/（本地 fork 4.2.6）
  ```
  - 业务代码**必须** `import { Button, Modal } from '@pkg/ui'`，**禁止**直接 `import 'ant-design-vue'`、禁止 `ant-` 前缀
  - **`packages/ant-design-vue/` 不可删**（pnpm `workspace:*` 镜像，5 个包依赖它）
- **核心 hooks**（`@pkg/core`）：`useSearchTable` / `useTabSearchTable` / `useTableAction` / `useCrud` / `useModal` / `useDetailView` / `router` / `registerRoutes`
- **admin 自身 views（13 个）**：`admin / car3d / decoration / error / holiday / home / landing / permission / setting / share / test / weather / welcome`
- **file-manager 特殊点**：`apps/file-manager/server/` 是 `backend/apps/fileManagerServer` 的**镜像**（同名同 script），专门给 Electron 打包用（`build.extraResources` 把 `server/` 打进 release）。dev 模式 `concurrently` 跑后端 + vite + electron，用 `wait-on http://localhost:30999/api/health http://localhost:5174` 做启动顺序同步

### 4.3 mini-app（完全独立 Taro 体系）

- Vue 3 + Taro 3，多端：H5 / 微信 / 支付宝 / 百度 / 抖音 / QQ / RN / 快应用
- 入口 `mini-app/apps/admin/src/app.ts:15-60`：`createApp` + Taro `onLaunch` 强制 `reLaunch('pages/launch')`
- 包体系：`@pkg/core / @pkg/ui / @pkg/styles / @pkg/utils / @pkg/config` + 独有 `@pkg/deck / @pkg/survey / @pkg/shared`（**与 frontApps 同名不同代码**，**不共享 node_modules**）
- `mini-app/packages/core/lib.ts` 有自己的 Taro-based `commonRequest`（**不是 axios**）

### 4.4 共享包

- `backend/packages/`：`@behind/common`（路径/分页/文件 IO/环境工具，含 `ensureMySqlDatabaseExists`）、`@behind/utils`（**全局错误处理 + JWT 加密/解密 + 端口管理 + 响应契约 `ctxBody`**）
- **JWT 实际校验分两处**：`@behind/utils/src/jwt.ts` 仅做 `jwtEncryption/jwtDecrypt/getTokenFromHeader`；**真正的 401 校验**在 `crossPlatformBackend/src/middleware/jwtMiddleware.ts:33-63` 的 `jwtMust`

---

## 5. Claude Code 专属工作流

### 5.1 BMAD Agent 编排（需求/设计/PM）

`.claude/skills/bmad-*/` 集成 BMAD v6.0.0-Beta.5。**直接激活**：`/bmad-master` 启动；`/bmad-analyst` 调研；`/bmad-pm` 做 PRD；`/bmad-architect` 架构；`/bmad-dev` 按 story 实现；`/bmad-quinn` QA；`/bmad-sm` Sprint 规划；`/bmad-ux-designer` UX；`/bmad-tech-writer` 文档；`/bmad-quick-flow-solo-dev` 快速单人原型。

**Party Mode**：`/bmad-master` 菜单选 PM 启动多 agent 群聊。

### 5.2 SuperUtils 编排器（编码执行）

通过 `.claude/skills/superutils-orchestrator` 启动 `backend-dev` + `frontend-dev` 双代理协作。

**触发词**：团队启动 / 启动团队 / 帮我建一个团队 / 开始开发 / 开发新功能 / 修复 bug / 重构 / 继续之前的工作 / 继续开发 / 重新执行 / 修改后继续 / 结果修改 / 部分重做 / 重新执行 / 功能更新 / 代码优化 / bug 修复 / 大小功能迭代。

### 5.3 Skills 体系（**28 个**项目 skill）

读 `skills/INDEX.md` → 找到对应 skill → 加载 `SKILL.md`。

**最常用**（按使用频率）：

| Skill | 触发场景 |
|-------|---------|
| `implementation-guide` | 编码前的强制 7 步流程（**任何开发任务必读**） |
| `vue-component-dev` | 创建/抽离 `.tsx` 组件 |
| `style-writing` / `css-variable-reference` | 样式规范 / 查 CSS 变量 |
| `use-search-table-modal` | 列表查询 + 弹层 |
| `backend-controller-dev` / `backend-service-dev` / `backend-dto-dev` / `backend-response-contract` | 后端 4 层 + 响应契约 |
| `code-review-checklist` / `commit-message` | 提交前自检、生成 commit 信息 |
| `docs-convention` | 写 `.docs/` 文档 |
| `requirement-writing` / `requirement-review` | 写需求 / 需求评审 |
| `component-extract` | 决定是否抽组件的决策树 |
| `package-development` | `@pkg/*` 包开发 |
| `bug-investigation` / `systematic-debugging` | 复杂 bug 调查 |
| `glassmorphism-dev` | 毛玻璃/磨砂 |
| `ui-style-guide` | 板报/画报风格 UI 约束 |
| `monorepo-manager` / `security-audit` / `api-tester` / `sql-optimizer` | 依赖 / 安全 / API / SQL |
| `ide-compatibility` | Trae / Claude Code / OpenCode 工具配置 |

> 项目级 `skills/` 与 Claude Code 集成 `.claude/skills/` **完全不同**：
> - `skills/` —— 28 个项目编码规范，AGENTS.md 强制必读
> - `.claude/skills/bmad-*/` —— BMAD v6.0.0-Beta.5，12 个 agent

---

## 6. 文档与提交约定

- 文档目录：`.docs/<年-月-日>/`（中文文件名，无空格/下划线/括号），用 `skills/docs-convention/SKILL.md` 模板
- 提交格式：`type(scope): description`，正文 `- ` 列表
- type：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `build` / `ci` / `chore`

### 6.1 环境变量

| 文件 | 必需 | 关键变量 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/.env` | 是 | `PORT=30033`、`DATABASE_*`、`ADMIN_USER_*`、`WEAPP_*` |
| `backend/apps/fileManagerServer/.env` | 是 | `PORT=30999`、`FM_DB_*`（MySQL） |
| `frontApps/apps/admin/.env` | 可选 | `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY` |
| `mini-app/apps/admin/.env` | 可选 | `TARO_APP_REQUEST_PROXY_TARGET` |

`.env*` 禁止提交（`.gitignore` 已排除，`.env.example` 除外）。

### 6.2 CI 与部署

- `.github/workflows/backend-test.yml`（后端测试，Node 20）、`frontend-build.yml`（前端构建，**Node 18.20.5**，必设 `TAILWIND_DISABLE_OXIDE=1`）
- `vercel.json`：`buildCommand` 走 `frontApps/`，`outputDirectory: frontApps/apps/admin/dist`，cron 跑线上 `/api/cron/seo-push?type=all` 每天 02:00
- 本地 SQLite 文件已不存在（fileManagerServer 已迁 MySQL）；`backend/apps/fileManagerServer/src/data/superutils.db` 路径已无意义

---

## 7. 必备约束速查（易违反点）

> 详细说明见 AGENTS.md 对应章节。本节只列**易违反 / 易忽略**：

| 约束 | 来源 | 易违反点 |
|------|------|---------|
| 🚫 绝对不能提交代码 | AGENTS.md + 全局规则 | 用 `git restore` / `git commit` 时要拒绝；只能给 commit 信息 |
| 🚫 禁止 `successMsg: ''` | AGENTS.md §6.7 | 用 `{ showSuccess: false }` |
| 🚫 禁止 `ant-` 前缀 | AGENTS.md §6.1 | 业务代码统一 `import { Button, Modal } from '@pkg/ui'` |
| 🚫 禁止行内样式 | AGENTS.md §6.3 | 全部走 `.scss` + class（含 `bodyStyle`/`headerStyle` 等 props） |
| 🚫 禁止 `--tw-*` / 自造 CSS 变量 | AGENTS.md §6.3 | 优先 `--ice-color-*` |
| 🚫 透明度必须 `color-mix()` | style-writing §4.1 | `rgba(var(--xxx), α)` 写法无效，整条规则被浏览器丢弃 |
| 🚫 禁止 `&__xxx` / `&-xxx` 类名缩写 | style-writing §10 | 完整书写类名，便于全局搜索 |
| 🚫 SCSS 嵌套 ≤ DOM 嵌套层级 | style-writing §11 | 跨层扁平嵌套 = 借嵌套做命名空间 = 违规 |
| 🚫 禁止直接 `import 'ant-design-vue'` | AGENTS.md §6.1 | 业务代码统一 `@pkg/ui` |
| 🚫 `packages/ant-design-vue/` 不可删 | AGENTS.md §6.1 | 本地 fork 4.2.6，5 个包依赖 |
| 🚫 `example/` 目录不可修改 | PROJECT_RULES §8.7 | 示例/参考项目 |
| 🚫 fileManagerServer Router/Controller 禁写 SQL | AGENTS.md §7.2 | 严格 `Router → Controller → Service → Repository` |
| 🚫 调试代码必须清理 | AGENTS.md §9.2 | `console.log` / `logger.info` 排查完删干净 |
| 📏 单文件 >1000 行需抽离 | AGENTS.md §6.5 | 抽到 `当前页面/components/XXX/index.tsx` |
| 🚫 `useSearchTableMultiple` 未顶层导出 | @pkg/core/lib.ts | 只 export default，需 `import '@pkg/core/src/hooks/useSearchTableMultiple'` |

---

## 8. 当前快照（2026-07-21 复核）

### 8.1 admin 真实架构（与 AGENTS.md 描述的差异）

| 项 | AGENTS.md 描述 | 实际状态 |
|----|--------------|---------|
| Admin 后端端口 | 3000 | 30033（`.env`）/ 3279（`.env.development`） |
| Admin 业务域 controller | "20 个" | **23 个**（含 Share 域 5 controller） |
| fileManagerServer 路由 | 隐含 koa-router | **koa-swagger-decorator**（与 crossPlatformBackend 同构） |
| fileManagerServer 数据库 | "SQLite（sql.js）" | **MySQL**（`config/sequelize.ts:37` `dialect: 'mysql'`，`FM_DB_*`） |
| Share 域（2026-07 新增） | 未提及 | 5 controller + 8 service（含 TmdbService）+ 7 repository + 8 表（含 ShareScrapedData） |
| admin views 数量 | 未列 | 13 个（admin / car3d / decoration / error / holiday / home / landing / permission / setting / share / test / weather / welcome） |
| skills 总数 | "26 个" | **28 个**（新增 `component-development-guide`、`ai-development-requirement` 未列入 INDEX.md） |
| `useSearchTableMultiple` | 未提及 | **只在 `useSearchTableMultiple.tsx` export default**，`lib.ts` 顶层未导出 |
| `@pkg/core/hooks/usePagination` | 未提及 | 同病，目录存在但 `lib.ts` 未 re-export |
| 前端双 Token 机制 | 概要 | 实际：`apps/admin/src/api/request.ts` 自动注入；`@pkg/core/src/api/request.ts` 是**另一独立实例**（没有 401 重试与双 Token 注入），仅 admin 真理 |

### 8.2 当前在用的关键技术

- **Admin 后端**：Koa 2.x + Sequelize 6 + MySQL，包名 `@pkg/koa-api`，`koa-swagger-decorator` 装饰器
- **Admin 前端**：Vue 3.4 + Vite 5 + TypeScript 5.3 + Pinia 2.1，包名 `@pkg/admin`，端口 3300
- **文件管理后端**：Koa 2.x + Sequelize + MySQL，包名 `@pkg/file-manager-server`，端口 30999
- **文件管理前端**：Vue 3 + Electron + Vite，包名 `@pkg/file-manager`，端口 5174

### 8.3 进行中的工作（2026-07）

- **Share 业务域**（2026-07 新增）：后台管理（`/admin/share/category` + `/admin/share/tag`）+ 前台网盘分享（`/share/home`）+ 后端 7 Service / 7 Repository / 8 表
- **RequestLog 全量请求日志系统**：schema + `RequestLogRepository.ts` 已落地，**中间件接入待实施**
- **SEO 后端化迁移**：✅ 已落地（`SeoController` + `SeoProtocolController` + `SeoCronService`），Vercel cron 每天 02:00 推 `/api/cron/seo-push?type=all`
- **BMAD 集成**：✅ 已落地（`.claude/skills/bmad-*/` 12 个 skill）

### 8.4 已废弃的「Patterns」（不要在新代码中使用）

| 废弃项 | 真实归属 | 替代方案 |
|--------|---------|---------|
| ❌ `v-data-table` / `Vuetify 3` / `--v-theme-*` | file-manager 旧项目 | admin 用 `@pkg/ui`（前缀 `ice-`） |
| ❌ `SuperTable` | file-manager 旧项目（admin 0 处） | admin 用 `@pkg/core/SearchTable` 或手写 `.tsx` |
| ❌ `Express` + `sql.js` / `better-sqlite3` | file-manager 旧项目 | admin + fileManagerServer 都用 **Koa + Sequelize + MySQL** |
| ❌ `ClipboardHistory` / `FileCategory` / `PaginationTable` 旧实现 | file-manager 旧页面 | 当前 file-manager 已重写，无对应 admin 页面 |
| ❌ `successMsg: ''` | admin 全栈 | 改 `{ showSuccess: false }` |
| ❌ `&__xxx` SCSS 缩写 | admin 全栈 | 完整类名书写 |

### 8.5 团队模式（仍然适用）

- **build-agent 团队模式**：通过 `.claude/skills/superutils-orchestrator` 启动 `backend-dev` + `frontend-dev` 并行执行
- 触发词、AGENTS.md 行为准则不变

---

## 9. 参考索引

| 需求 | 看哪里 |
|------|--------|
| 项目所有规则（**最权威**） | `AGENTS.md` |
| 项目愿景 / 技术栈 / 路线图 | `README.md` |
| 任务匹配 / skill 列表 | `skills/INDEX.md` |
| BMAD agent 使用 | `.claude/skills/bmad-master/SKILL.md` |
| 历史决策 / 实施记录 | `.docs/<历史日期>/` |
| 部署脚本 / nginx / certbot | `deployee/` 目录 |

> ⚠️ 不要参考 `.claude/PROJECT_RULES.md`：描述的是 file-manager 旧项目（Electron + Vuetify 3 + Express + SQLite），与 admin 项目当前架构不符。
