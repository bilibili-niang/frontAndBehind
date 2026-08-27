# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## 0. 权威来源指针（必读顺序）

| 文件 | 内容 | 何时读 |
|------|------|--------|
| `AGENTS.md` | 所有项目规则、命令、规范、约束 | **每次任务前** |
| `README.md` | 项目愿景、技术栈、路线图 | 需要背景时 |
| `skills/INDEX.md` | 29 个项目 skill（INDEX.md 当前仅列 27，缺 ai-development-requirement / component-development-guide） | 编码/调试前匹配 skill |
| `.claude/skills/bmad-*/SKILL.md` | 12 个 BMAD agent（master/analyst/pm/architect/dev/quinn/sm/ux-designer/tech-writer/quick-flow-solo-dev/help/bmad） | 需求/设计/PM |

⚠️ **不要参考 `.claude/PROJECT_RULES.md`**：描述 file-manager 旧项目（Electron + Vuetify 3 + Express + SQLite），与当前 admin/fileManagerServer（Koa + MySQL）架构不符。

---

## 1. 强制行为准则（Claude Code 触发词）

| 用户说 | 必须做 |
|--------|--------|
| 任何代码任务 | 任务**前**先读 `skills/INDEX.md`，匹配 skill 并加载 `SKILL.md` |
| `检查` / `审查` / `review` / `排查` | **只报告问题、不改代码**，等用户确认 |
| `生成` / `commit` | 检查代码变动，**只输出 commit 信息**，不执行 `git commit` / `git restore` |
| `接口文档` / `.docs/` | 输出到 `.docs/<年-月-日>/`，文件中文名、**无空格/下划线/括号** |
| `日报` | 按 AGENTS.md §9 格式：O1 → krN → 其它 |
| `团队启动` / `启动团队` / `开发新功能` / `修复 bug` / `重构` / `继续开发` | 走 `.claude/skills/superutils-orchestrator` |
| `/bmad-*` | 启动对应 BMAD agent |

🚫 **绝对不提交代码**（除非用户明确"现在帮我 commit"），只能给 commit 信息。

---

## 2. AI 测试账号（调试用，不需询问）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 全权限 |
| 本地开发 | `guest` | `123456` | 只读 |

---

## 3. 关键架构速览（其他见 AGENTS.md §7）

### 3.1 后端双应用（同构！都是 Koa + MySQL + koa-swagger-decorator）

| 应用 | 包名 | 端口 | 入口 |
|------|------|------|------|
| `crossPlatformBackend` | `@pkg/koa-api` | **30033**（`.env`，非 3000） | `apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`） |
| `fileManagerServer` | `@pkg/file-manager-server` | **30999** | `apps/fileManagerServer/src/main.ts` |

- 分层：`controller/ → service/ → repository/`（crossPlatformBackend）；fileManagerServer 严格 `Router → Controller → Service → Repository`，**Router/Controller 禁写 SQL**
- 双 Token：`Authorization`（`Bearer JWT`，兼容老 Basic）+ `Blade-Auth`（纯 JWT，**主校验**）。前端 `apps/admin/src/api/request.ts` 自动注入；401 → 重试 1 次
- 响应契约：`{ code, success, msg, data }`（实现于 `@behind/utils/src/response.ts` 的 `ctxBody`）；列表 `data.records/total/current/size`
- 真正 401 校验在 `crossPlatformBackend/src/middleware/jwtMiddleware.ts:33-63` 的 `jwtMust`（**不是** `@behind/utils/src/jwt.ts`）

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
- file-manager dev：`concurrently` 跑后端 + vite + electron，`wait-on http://localhost:30999/api/health http://localhost:5174` 做启动顺序同步

### 3.3 mini-app（完全独立 Taro 体系）

- 包体系：`@pkg/core / @pkg/ui / @pkg/styles / @pkg/utils / @pkg/config` + 独有 `@pkg/deck / @pkg/survey / @pkg/shared`（与 frontApps **同名不同代码**，**不共享 node_modules**）
- 入口 `mini-app/apps/admin/src/app.ts:15-60`：`createApp` + Taro `onLaunch` 强制 `reLaunch('pages/launch')`
- `mini-app/packages/core/lib.ts` 有自己的 Taro-based `commonRequest`（**不是 axios**）

---

## 4. 单文件测试命令

```bash
# Admin 后端（Node test runner + tsx）
cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <路径>

# 文件管理后端（glob 不可用单文件）
cd backend/apps/fileManagerServer && node --test <完整路径>
```

测试文件**必须放 `.test/` 目录**（AGENTS.md §9.1），禁止散落源码目录。

---

## 5. 文档与文档去哪找真相（已知陷阱）

### 5.1 文档与实际不一致（**以实际为准**）

| 项 | AGENTS.md / README.md 描述 | 实际状态 |
|----|--------------------------|---------|
| Admin 后端端口 | 3000 | **30033**（`.env`）/ 3279（`.env.development`） |
| fileManagerServer 路由 | 含 koa-router 暗示 | **koa-swagger-decorator**（与 crossPlatformBackend 同构） |
| fileManagerServer 数据库 | SQLite（sql.js） | **MySQL**（`config/sequelize.ts:37` `dialect: 'mysql'`，`FM_DB_*`） |
| 业务域 controller 数 | 20 | **23**（含 Share 域 5 controller） |
| skills 总数 | 20~27 | **29**（`skills/*/SKILL.md` 实测，INDEX.md 落后 2 个） |
| `useSearchTableMultiple` | 普通 hook | **只在源文件 export default**，`lib.ts` 顶层未导出，需 `import '@pkg/core/src/hooks/useSearchTableMultiple'` |

### 5.2 Share 业务域（2026-07 新增）

后台管理（`/admin/share/category` + `/admin/share/tag`）+ 前台网盘分享（`/share/home`）+ 后端 7 Service / 7 Repository / 8 表（含 `ShareScrapedData`）。

### 5.3 Share / PanCrawl 协同

`ShareController` 与 `PanCrawl` 数据表已打通，支持按来源类型筛选。C 端首页已加平台筛选。

### 5.4 进行中的工作

- **RequestLog 全量请求日志系统**：schema + `RequestLogRepository.ts` 已落地，**中间件接入待实施**
- **SEO 后端化迁移**：✅ 已落地（`SeoController` + `SeoProtocolController` + `SeoCronService`），Vercel cron 每天 02:00 推 `/api/cron/seo-push?type=all`

---

## 6. 已废弃 Patterns（不要在新代码中使用）

| 废弃项 | 真实归属 | 替代方案 |
|--------|---------|---------|
| ❌ `v-data-table` / `Vuetify 3` / `--v-theme-*` | file-manager 旧项目 | admin 用 `@pkg/ui`（前缀 `ice-`） |
| ❌ `SuperTable` | file-manager 旧项目 | admin 用 `@pkg/core/SearchTable` 或手写 `.tsx` |
| ❌ `Express` + `sql.js` / `better-sqlite3` | file-manager 旧项目 | 全栈用 **Koa + Sequelize + MySQL** |
| ❌ `successMsg: ''` | admin 全栈 | 改 `{ showSuccess: false }` |
| ❌ `&__xxx` SCSS 缩写 | admin 全栈 | 完整类名书写 |

---

## 7. CI / 部署（关键差异）

- `.github/workflows/backend-test.yml`：Node 20
- `.github/workflows/frontend-build.yml`：**Node 18.20.5**，必设 `TAILWIND_DISABLE_OXIDE=1`
- `vercel.json`：`buildCommand` 直接使用 `frontApps` workspace 命令，`outputDirectory: apps/admin/dist`
- `.env*` 禁提交（`.gitignore` 已排除，`.env.example` 除外）

---

## 8. 三块独立工作区

各自有 `pnpm-workspace.yaml`，**非统一根 workspace**：

| 工作区 | 说明 | 关键入口 |
|--------|------|---------|
| `backend/` | 后端 Monorepo | `apps/crossPlatformBackend/` + `apps/fileManagerServer/` |
| `frontApps/` | 前端 Monorepo（admin + file-manager） | `apps/admin/`（端口 3300） |
| `mini-app/` | Taro 小程序 Monorepo | `apps/admin/`（H5/微信） |

**优先在各自工作区目录执行命令**，不要根目录 `cd` 后执行。

---

## 9. 参考索引（一行查询）

| 需求 | 看哪里 |
|------|--------|
| 所有项目规则（最权威） | `AGENTS.md` |
| skill 列表 / 触发词 | `skills/INDEX.md` |
| BMAD agent 使用 | `.claude/skills/bmad-master/SKILL.md` |
| 项目愿景 / 技术栈 / 路线图 | `README.md` |
| 团队模式 / 后端+前端并行 | `.claude/skills/superutils-orchestrator` |
| 历史决策 / 实施记录 | `.docs/<历史日期>/` |
| 部署脚本 / nginx / certbot | `deployee/` |
| 示例项目（不可修改） | `example/` |
