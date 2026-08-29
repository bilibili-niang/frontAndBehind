# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## 0. 权威来源指针（必读顺序）

| 文件 | 内容 | 何时读 |
|------|------|--------|
| `AGENTS.md` | 所有项目规则、命令、规范、约束 | **每次任务前** |
| `README.md` | 项目愿景、技术栈、路线图 | 需要背景时 |
| `skills/INDEX.md` | 30 个项目 skill 总目录 | 编码/调试前匹配 skill |

⚠️ BMAD 体系（`.claude/skills/bmad-*`、`_bmad/`、`.claude/PROJECT_RULES.md`）**已从仓库删除**；README/旧文档仍引用，勿按其指引去找。历史遗留描述（file-manager 旧项目 Electron + Vuetify 3 + Express + SQLite）与当前 admin/fileManagerServer（Koa + MySQL）架构不符，勿参考。

---

## 1. 强制行为准则（Claude Code 触发词）

| 用户说 | 必须做 |
|--------|--------|
| 任何代码任务 | 任务**前**先读 `skills/INDEX.md`，匹配 skill 并加载 `SKILL.md`，加载时告知 skill 中文名称 |
| `检查` / `审查` / `review` / `排查` | **只报告问题、不改代码**，等用户确认 |
| `生成` / `commit` | 检查代码变动，**只输出 commit 信息**，不执行 `git commit` / `git restore` |
| `接口文档` / `.docs/` | 输出到 `.docs/<年-月-日>/`，文件中文名、**无空格/下划线/括号** |
| `日报` | 用全局 skill `日报生成`（`.zcode/skills/`，O/KR 格式：O1 → krN → 其它）。AGENTS.md **无**日报格式（§9 是开发调试约定），勿去那找 |
| `团队启动` / `启动团队` / `开发新功能` / `修复 bug` / `重构` / `继续开发` | 走 `superutils-orchestrator` |

🚫 **绝对不提交代码**（除非用户明确"现在帮我 commit"），只能给 commit 信息。

**AI 执行偏好**（AGENTS.md §14）：完成代码修改后默认**不**主动运行构建/测试/typecheck（含 `vue-tsc`、`tsc`），除非用户明确要求；可做静态检查与文件级校验，并如实报告未执行的验证。

---

## 2. AI 测试账号（调试用，不需询问）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 全权限 |
| 本地开发 | `guest` | `123456` | 只读 |

**产品定位（AGENTS.md §1）**：面向 C 端求职者，视觉吸引力 > 工程严谨；移动端优先、暗色模式一等公民、动效 0.2~0.3s；skill 规范与 C 端体验冲突时以体验为准。

---

## 3. 关键架构速览（后端规则 → AGENTS.md §7，前端规则 → §6）

### 3.1 后端双应用（同构！都是 Koa + MySQL + koa-swagger-decorator）

| 应用 | 包名 | 端口 | 入口 |
|------|------|------|------|
| `crossPlatformBackend` | `@pkg/koa-api` | **30033**（`.env`）/ 3279（`.env.development`） | `apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`） |
| `fileManagerServer` | `@pkg/file-manager-server` | **30999** | `apps/fileManagerServer/src/main.ts` |

- 分层：`controller/ → service/ → repository/`（crossPlatformBackend）；fileManagerServer 严格 `Router → Controller → Service → Repository`，**Router/Controller 禁写 SQL**
- ⚠️ crossPlatformBackend src 下 `service/`（真实业务）与 `services/`（**空遗留目录**）并存，新增代码一律进 `service/`
- 路由用 `koa-swagger-decorator` 装饰器（**不是** koa-router），Swagger 在 `/swagger-html`
- 双 Token：`Authorization`（`Bearer JWT`，兼容老 Basic）+ `Blade-Auth`（纯 JWT，**主校验**）。前端 `apps/admin/src/api/request.ts` 自动注入；401 → 重试 1 次
- 响应契约：`{ code, success, msg, data }`（`ctxBody` 实现于 `@behind/utils/src/error.ts`，经 `index.ts` re-export）；列表 `data.records/total/current/size`
- 真正 401 校验在 `crossPlatformBackend/src/middleware/jwtMiddleware.ts` 的 `jwtMust`（**不是** `@behind/utils/src/jwt.ts`）；dev 环境 + 本地访问自动放行（按 `isAdmin=1` 查用户，适配 prod 用户名非 admin）；PanCrawl 路由权限统一 `share:manage`
- 登录密码**明文传输**（AGENTS.md §15）：前端**禁止** md5 加密；后端 `/api/user/login` 按库内格式自适应校验（bcrypt `$2...` / md5 32 位）——**勿"修复"回前端 md5**

### 3.2 前端双应用（异构）+ 小程序

| 应用 | 渲染范式 | UI | 端口 |
|------|---------|-----|------|
| admin（`@pkg/admin`） | Vue 3 **TSX** + Vite 5 + SSG | `@pkg/ui`（ICE UI，前缀 `ice-`） | **3300** |
| file-manager（`@pkg/file-manager`） | Vue 3 `.vue` + Vite + **Electron** | `@pkg/ui` | 5174 |
| mini-app | Taro 3 + Vue 3 | 独立 `@pkg/*` | 多端 |

- **三层 UI 架构**（强约束）：
  ```
  业务代码 → @pkg/ui（封装层） → packages/ant-design-vue/（本地 fork 4.2.6，不可删）
  ```
  业务代码**必须** `import { Button, Modal } from '@pkg/ui'`，**禁止**直接 `import 'ant-design-vue'`、禁止 `ant-` 前缀
- **核心 hooks**（`@pkg/core`）：`useSearchTable` / `useTabSearchTable` / `useTableAction` / `useCrud` / `useModal` / `useDetailView` / `router` / `registerRoutes`
- **TSX 规则**：支持 TSX 禁 `h()`；`.vue` 的 `<script setup>` 不支持 JSX，JSX 配置须抽独立 `.tsx` 文件
- **样式零容忍**：禁止行内样式（`style` / `:style` / `bodyStyle`）、禁 `&__xxx` SCSS 缩写、禁硬编码 CSS 变量；管理后台用 `--ice-color-*`，手绘风用 `--doodle-*`（写 `.scss` 前先加载 `style-writing` / `css-variable-reference` skill）
- file-manager dev：`concurrently` 跑后端 + vite + electron，`wait-on http://localhost:30999/api/health http://localhost:5174` 做启动顺序同步

### 3.3 mini-app（完全独立 Taro 体系）

- 包体系：`@pkg/core / @pkg/ui / @pkg/styles / @pkg/utils / @pkg/config` + 独有 `@pkg/deck / @pkg/survey / @pkg/shared`（与 frontApps **同名不同代码**，**不共享 node_modules**）
- 入口 `mini-app/apps/admin/src/app.ts:15-60`：`createApp` + Taro `onLaunch` 强制 `reLaunch('pages/launch')`
- `mini-app/packages/core/lib.ts` 有自己的 Taro-based `commonRequest`（**不是 axios**）

---

## 4. 常用命令与脚本分层

根目录快捷命令（`package.json`）：`adminBackend:dev` / `adminFront:dev` / `adminMini:build:h5|weapp` / `fileManagerBackend:dev` / `fileManagerFront:dev`。

⚠️ 根 `package.json` 仍含 `api:test:all` 键，但指向的 `tools/api/run-all-api-smoke.mjs` 已删除，**勿使用**（AGENTS.md §4 已标记）。

⚠️ **脚本分层**（workspace 根只有子集，完整脚本在 app 级）：
- `backend/` 根可用：`adminBackend:dev/prod/start/build/lint/typecheck/test` + `fileManagerBackend:dev/start/build/test:api`
- 仅 `backend/apps/crossPlatformBackend/`：`adminBackend:test:e2e / :test:smoke / :db:migrate / :db:seed / :dev:debug`
- `adminFront:typecheck / :lint`（lint 自带 `--fix` 会改文件）/ `ssg:local / ssg:build` → 只在 `frontApps/apps/admin/`
- `fileManagerFront:dev:electron / :typecheck / :lint` → 只在 `frontApps/apps/file-manager/`
- `frontApps/` workspace 根**无** lint/typecheck

### 单文件测试

```bash
# Admin 后端（Node test runner + tsx）
cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <路径>

# 文件管理后端（glob 不可用单文件）
cd backend/apps/fileManagerServer && node --test <完整路径>
```

**测试现状（2026-08 实测）**：`backend/.test/` 与根 `.test/` 目录**已整体删除**——`adminBackend:test` 枚举的 12 个测试文件路径均不存在（跑会失败）。`backend/vitest.config.ts` 存在（include `.test/**/*.test.ts`）但 vitest **未安装**于 devDeps、也无运行脚本，实际跑法只有 `tsx --test` / `node --test`。fileManagerServer 仅剩空目录 `src/.test/everything/`。前端实际测试文件在 `frontApps/apps/file-manager/src/` 源码内（3 个 composable 测试）。新测试按 AGENTS.md §9.1 仍应放 `.test/` 目录。

---

## 5. 文档与实际不一致（**以实际为准**）

### 5.1 已核实的文档偏差

| 项 | AGENTS.md / README.md 描述 | 实际状态 |
|----|--------------------------|---------|
| CI 后端 workflow | `backend-test.yml`（Node 20 测试） | **`backend-deploy.yml`**（push main → scp `backend/` 到 `122.51.117.18:/opt/projects/frontAndBehind/` → 服务器 pnpm install → 重启容器；已无后端测试 CI） |
| Vercel 输出目录 | `dist/admin` | **`dist`**（`vercel.json` 实测） |
| fileManagerServer 数据库 | SQLite（sql.js） | **MySQL**（`config/sequelize.ts` `dialect: 'mysql'`，`FM_DB_*`） |
| skills 总数 | 20~29 | **30**（`skills/*/SKILL.md` 实测） |
| `ctxBody` 位置 | `@behind/utils/src/response.ts` | **`error.ts`**（`index.ts` re-export） |
| `useSearchTableMultiple` | hook 之一 | **已从仓库删除**（全仓无匹配） |
| fileManagerServer 测试位置 | `backend/.test/fileManagerServer/unit/` | 目录已不存在，仅剩 `src/.test/everything/`（空） |
| BMAD / `.claude/PROJECT_RULES.md` | README 引用 | **均已删除**，勿找 |
| 测试文件禁散落源码 | AGENTS.md §9.1 | file-manager 现有 3 个测试在源码内（历史遗留） |

### 5.2 Share 业务域（2026-07 新增）

后台管理（`/admin/share/category` + `/admin/share/tag`）+ 前台网盘分享（`/share/home`）。Share 目录下 3 个 controller：`ShareCategoryController` / `ShareController` / `ShareLinkCheckController`。

### 5.3 Share / PanCrawl 协同

`ShareController` 与 `PanCrawl` 数据表已打通，支持按来源类型筛选。C 端首页已加平台筛选。

**PanCrawl Provider 配置迁移（2026-08，进行中⚠️）**：独立表 `pan_crawl_search_provider` 已建模（`schema/panCrawl/PanCrawlSearchProvider.ts` + `PanCrawlSearchProviderRepository`），但 `service/PanCrawl/search/providerConfigService.ts` **仍以 JSON 读写 `cron_config`**（key `pan_crawl_search_providers` / `pan_crawl_default_provider`）——模型先行、service 未切换。动 Provider 读写逻辑前先确认迁移状态。

**cron_job.lastRunAt 同步**：`PanCrawlService.runTask` 开始即写 `status='running' + lastRunAt`（`PanCrawlService.ts:158-165`），收尾 `syncCronJobRunEnd` 再写结果/`lastRunStatus`——接口触发、启动触发都同步 `cron_job`。

### 5.4 SEO 后端化（✅ 已落地）

`SeoController` + `SeoProtocolController` + `SeoCronService`，Vercel cron `0 2 * * *` 推 `/api/cron/seo-push?type=all`（`vercel.json` 实测）。

---

## 6. 已废弃 Patterns（不要在新代码中使用）

| 废弃项 | 真实归属 | 替代方案 |
|--------|---------|---------|
| ❌ `v-data-table` / `Vuetify 3` / `--v-theme-*` | file-manager 旧项目 | admin 用 `@pkg/ui`（前缀 `ice-`） |
| ❌ `SuperTable` | file-manager 旧项目 | admin 用 `@pkg/core/SearchTable` 或手写 `.tsx` |
| ❌ `Express` + `sql.js` / `better-sqlite3` | file-manager 旧项目 | 全栈用 **Koa + Sequelize + MySQL** |
| ❌ `successMsg: ''` | admin 全栈 | 改 `{ showSuccess: false }` |
| ❌ `&__xxx` SCSS 缩写 | admin 全栈 | 完整类名书写 |
| ❌ 行内样式（`style` / `:style` / `bodyStyle`） | admin 全栈 | class + scss（AGENTS.md §6.3 零容忍） |
| ❌ `h()` 渲染函数 | admin 全栈 | TSX |
| ❌ Tailwind / `--tw-*` | admin 全栈 | ICE UI + CSS 变量 + SCSS |
| ❌ `useSearchTable` 用 `customRequest` | admin 全栈 | 统一 `requestURL` |

---

## 7. CI / 部署（关键差异）

- `.github/workflows/backend-deploy.yml`：push `main` → scp `backend/` 到阿里云 `122.51.117.18` → `pnpm install --frozen-lockfile=false` → 重启后端容器（Node 进程不重启则部署不生效）
- `.github/workflows/frontend-build.yml`：**Node 18.20.5**，必设 `TAILWIND_DISABLE_OXIDE=1`
- `vercel.json`（root dir = `frontApps/`，Vercel 后台设置）：`buildCommand: pnpm --filter @pkg/admin adminFront:build`，`outputDirectory: "dist"`，rewrites `/api/:path*` → `/api/proxy`，仅 `main` 分支自动部署；含 assets/models/landing/sitemap 分级缓存头配置
- `.env*` 禁提交（`.gitignore` 已排除，`.env.example` 除外）

---

## 8. 三块独立工作区

各自有 `pnpm-workspace.yaml`，**非统一根 workspace**（Node ≥ 18，pnpm@10.13.1 锁定，MySQL ≥ 8.0）：

| 工作区 | 说明 | 关键入口 |
|--------|------|---------|
| `backend/` | 后端 Monorepo | `apps/crossPlatformBackend/` + `apps/fileManagerServer/` + `packages/`（`@behind/common`、`@behind/utils`） |
| `frontApps/` | 前端 Monorepo（admin + file-manager） | `apps/admin/`（端口 3300） |
| `mini-app/` | Taro 小程序 Monorepo | `apps/admin/`（H5/微信） |

**优先在各自工作区目录执行命令**，不要根目录 `cd` 后执行。`example/` 示例项目**不可修改**；临时脚本放 `.temp/`（`temp-scripts` skill）。

---

## 9. 参考索引（一行查询）

| 需求 | 看哪里 |
|------|--------|
| 所有项目规则（最权威） | `AGENTS.md` |
| skill 列表 / 触发词 | `skills/INDEX.md` |
| 项目愿景 / 技术栈 / 路线图 | `README.md` |
| 团队模式 / 后端+前端并行 | `superutils-orchestrator` |
| 历史决策 / 实施记录 | `.docs/<历史日期>/` |
| 部署脚本（CI workflow） | `.github/workflows/`（`backend-deploy.yml` + `frontend-build.yml`） |
| 示例项目（不可修改） | `example/` |
| 样式设计系统（手绘风） | `.docs/style.md` |
