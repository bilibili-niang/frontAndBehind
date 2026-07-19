# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **权威来源**：
> - `AGENTS.md` —— 所有项目规则（C 端定位、组件、API、测试、提交规范等）
> - `skills/INDEX.md` —— **26 个项目 skill 的入口**（编码规范，含两个并列编号位；以 INDEX.md 全景表为准）
> - `README.md` —— 项目愿景、技术栈、目录结构、快速开始
> - `.claude/PROJECT_RULES.md` —— **描述的是 file-manager 旧项目状态，不要与 admin 项目混淆**
>
> **本文仅保留「Claude Code 专属速查」内容**。其他规则请直接参考上述文件，不要在此重复。

---

## 0. 强制行为准则（最高优先级）

| 用户说 | AI 必须做 |
|--------|----------|
| （无前缀）任何代码任务 | 任务**前**先读 `skills/INDEX.md`，找到对应 skill 并加载 `SKILL.md` |
| `检查` / `审查` / `review` / `排查` | **只报告问题、不修改代码**，等用户确认后再改 |
| `生成` | 检查代码变动，**只输出 commit 信息，不执行 `git commit`** |
| `接口文档` / `.docs/` | 输出到 `.docs/<年-月-日>/`，文件命名中文、不带空格/下划线/括号 |
| `日报` | 按 `PROJECT_RULES.md` 第九节格式：O1 → krN → 其它 |
| `团队启动` / `启动团队` / `开发新功能` / `修复 bug` / `重构` | 走 `superutils-orchestrator` 编排器（见 §5.2） |
| `/bmad-*` | 启动对应 BMAD agent（见 §5.1） |

**🚫 绝对不能提交代码**（除非用户明确说"现在帮我 commit"），只能给出 commit 信息。误用 `git commit` / `git restore` 必须立即拒绝。

### 0.1 测试账号（AI 调试用，不需询问）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 管理员，拥有所有权限 |
| 本地开发 | `guest` | `123456` | 测试访客，仅只读权限 |

AI 调试前端页面、验证权限、测试登录流程时直接使用。来源：`AGENTS.md` §0。

---

## 1. 顶层目录速查

| 目录 | 用途 |
|------|------|
| `backend/` | 后端 Monorepo（`apps/crossPlatformBackend` + `apps/fileManagerServer`） |
| `frontApps/` | 管理后台 + 文件管理器前端 Monorepo |
| `mini-app/` | 微信小程序 Monorepo（Taro） |
| `skills/` | 项目 AI 编码规范（**26 个** skill，以 INDEX.md 全景表为准） |
| `AGENTS.md` | **AI 入口规则（权威）** |
| `README.md` | 项目愿景、技术栈、路线图 |
| `.claude/PROJECT_RULES.md` | 当前任务、已确认 patterns、强制规则 |
| `.claude/skills/bmad-*/` | BMAD agent 集成（**11 个** skill：master / analyst / pm / architect / dev / quinn / sm / ux-designer / tech-writer / quick-flow-solo-dev / help） |
| `_bmad/` | BMAD 框架（v6.0.0-Beta.5） |
| `_workspace/` | superutils-orchestrator 任务存储 |
| `.docs/<年-月-日>/` | 开发文档产出目录 |
| `.github/workflows/` | CI 配置（`backend-test.yml` + `frontend-build.yml`） |
| `deployee/`、`example/` | 部署 / 示例辅助目录（`example/` **不可修改**） |

> **三个独立 workspace**（不是统一根 workspace）：
> - `backend/pnpm-workspace.yaml` —— `packages: [packages/*, apps/*]`
> - `frontApps/pnpm-workspace.yaml` —— `packages: [packages/*, apps/*, docs]`
> - `mini-app/pnpm-workspace.yaml` —— `packages: [packages/*, apps/*, shared/*]`
> **优先在各自目录执行命令**。

---

## 2. 项目定位（C 端）

- **面向 C 端消费者**（求职者/最终用户），非企业后台
- **视觉吸引力 > 工程严谨**；移动端优先；暗色模式一等公民
- 禁止套 B 端思维（密集表格 / 冷灰底 / 纯键盘操作）
- 详细设计原则与冲突判定见 `AGENTS.md` 第 0 节

---

## 3. 一键启动命令

### 根目录快捷命令

```bash
pnpm install                                    # 首次运行：装依赖（pnpm@10.13.1 锁定）
pnpm adminBackend:dev                           # Admin 后端（Koa，crossPlatformBackend）
pnpm adminFront:dev                             # Admin 前端（Vite，端口 3300）
pnpm fileManagerBackend:dev                     # 文件管理后端（Koa，fileManagerServer）
pnpm fileManagerFront:dev                       # 文件管理前端（Vite，端口 5174）
pnpm adminMini:build:h5 / :build:weapp          # 小程序 H5 / 微信端构建

# 启动别名
pnpm start:admin:backend / start:admin:front / start:admin:mini
pnpm start:fileManager:backend / start:fileManager:front

# 测试
pnpm api:test:all             # 全部 API 冒烟测试
```

### 独立工作区

```bash
# backend/
cd backend && pnpm adminBackend:dev / :build / :lint / :typecheck / :test / :test:e2e / :test:smoke
cd backend && pnpm fileManagerBackend:dev / :dev:quiet / :dev:debug / :build / :test / :test:api / :test:everything / :test:metadata / :test:fileService / :test:integration / :typecheck

# frontApps/apps/admin
cd frontApps/apps/admin && pnpm adminFront:dev / :build / :build:test / :build:prod / :typecheck / :lint

# frontApps/apps/file-manager
cd frontApps/apps/file-manager && pnpm fileManagerFront:dev / :build / :typecheck / :lint
# Electron 模式（同时启动 backend + vite + electron）
cd frontApps/apps/file-manager && pnpm fileManagerFront:dev:electron / :build:electron

# mini-app/apps/admin
cd mini-app/apps/admin && pnpm adminMini:dev:h5 / :dev:weapp / :build:h5 / :build:weapp
```

### 测试命令速查

| 工作区 | 命令 | 说明 |
|--------|------|------|
| Admin 后端 | `pnpm adminBackend:test` | Node.js 内置 test runner（`tsx --test`）|
| Admin 后端 | `pnpm adminBackend:test:e2e` | Swagger E2E（`scripts/swagger-e2e.ts`）|
| Admin 后端 | `pnpm adminBackend:test:smoke` | Swagger 冒烟（`scripts/swagger-smoke-test.ts`）|
| 文件管理后端 | `pnpm fileManagerBackend:test` | `node --test src/services/.test/*.test.ts` |
| 文件管理后端 | `pnpm fileManagerBackend:test:watch` | 监听模式单测 |
| 文件管理后端 | `pnpm fileManagerBackend:test:api` | API 集成测试（`src/test/runTests.ts`）|
| 文件管理后端 | `pnpm fileManagerBackend:test:everything` | Everything 服务测试（`src/.test/everything/everythingService.test.ts`）|
| Admin 前端 | `pnpm adminFront:lint` | ESLint --fix |
| Admin 前端 | `pnpm adminFront:typecheck` | `vue-tsc --build --force` |

**单文件测试**：

```bash
# Admin 后端（Node 内置 test runner + tsx）
cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <测试文件路径>

# 文件管理后端
cd backend/apps/fileManagerServer && node --test <测试文件路径>
```

### 访问地址

| 应用 | 地址 |
|------|------|
| Admin 后端 API | http://localhost:30033（`.env`）/ 3279（`.env.development`） |
| Admin 后端 Swagger | http://localhost:30033/swagger-html |
| **Admin 前端（Vite）** | **http://localhost:3300** |
| 文件管理后端 | http://localhost:**30999**（默认，可被 `.env` 中 `PORT` 覆盖） |
| 文件管理前端 | http://localhost:5174 |

**环境**：Node.js >= 18，pnpm@10.13.1，MySQL >= 8.0（Admin 后端需要），Redis 可选。

> ⚠️ README.md 的访问地址表已过期（Admin 前端写 5173，实际 3300；fileManagerServer 写 Express，实际 Koa；以本表为准）

---

## 4. admin 核心架构速查

### 后端双应用（都是 Koa 2.x + Sequelize，**不是 Express**）

| 应用 | 路径 | 包名 | 路由方式 | 入口 |
|------|------|------|---------|------|
| Admin 后端 | `backend/apps/crossPlatformBackend` | `@pkg/koa-api` | `koa-swagger-decorator` 装饰器 | `src/main.ts`（先 `initDatabase()`） |
| 文件管理后端 | `backend/apps/fileManagerServer` | `@pkg/file-manager-server` | `koa-router` | `src/main.ts` |

- **分层（crossPlatformBackend）**：`controller/ → service/ → repository/`，Schema 在 `schema/`，中间件 12 个链见源码 `app/index.ts`
- **分层（fileManagerServer）**：**严格** `Router → Controller → Service → Repository`，禁止在 Router/Controller 写 SQL，`services/databaseService.ts` 禁止新增业务逻辑

### 前端包结构（frontApps）

```
apps/{admin, file-manager}            # 主应用（admin = Vite 3300，file-manager = Electron + Vite 5174）
packages/                             # 12 个 workspace 包
  core/                               # useSearchTable / useTableAction / useModal / 路由 / 权限指令
  ui/                                 # ICE UI 组件库（@pkg/ui，CSS 前缀 ice-）
  styles/                             # 公共样式（SCSS 变量、全局样式）
  utils/                              # 工具函数（gsap/precision/file formatters/reqResolve+reqToast）
  config/                             # 通用常量配置
  jsf/                                # JSON Schema Form
  resume/                             # 简历相关功能
  decoration/                         # 装修系统（封装 vant，main.ts 调用 registerDecorationActions()）
  file-utils/                         # 文件管理通用组件和工具
  markdown/                           # Markdown 解析（依赖 marked）
  debug/                              # 调试工具
  ant-design-vue/                     # ⚠️ 本地 fork 源码（4.2.6，不可删除！二次封装依赖）
```

- **`@pkg/core`**：`useSearchTable` / `useTableAction` / `useModal` / 路由注册 / 权限指令（`packages/core/lib.ts` 导出）
- **`@pkg/ui`**：ICE UI，**CSS 前缀 `ice-`**，**禁用 `ant-` 前缀**；业务代码只能 `import { Button, Modal } from '@pkg/ui'`
- **`@pkg/utils`**：`reqResolve` + `reqToast`（`packages/utils/src/requestResponseProcess.ts`，支持链式）
- **`@pkg/decoration`**：装修系统，`main.ts` 调用 `registerDecorationActions()`
- **`packages/ant-design-vue/`**：本地 fork 源码（`name: "ant-design-vue", version: "4.2.6"`，与 npm 同名发布），通过 pnpm `workspace:*` 镜像让 admin/core/ui/jsf/file-manager 5 个包的 `ant-design-vue` 依赖都解析到 `frontApps/packages/ant-design-vue/`（**不是 alias，无 vite alias 配置**），**专门用于二次封装**到 `@pkg/ui`，**禁止删除**

### 小程序包结构（mini-app）

```
apps/admin/                            # 小程序主应用（Taro，H5/微信端）
packages/                              # workspace 包
  core/  ui/  styles/  utils/  config/ # 与 frontApps 同名包（独立版本）
  deck/                                # 卡片相关
  survey/                              # 问卷相关
  shared/                              # 共享代码（跨包复用）
```

- mini-app 是**独立 workspace**（`mini-app/pnpm-workspace.yaml`），与 frontApps **不共享 node_modules**
- Taro 3 多端：H5 / 微信小程序 / 其他端

### 双 Token 机制（admin）

| Header | 格式 | 用途 |
|--------|------|------|
| `Authorization` | Basic + `Bearer JWT` | 主认证（兼容老 Basic Auth） |
| `Blade-Auth` | 纯 JWT（无前缀） | 核心 Token，`jwtMiddleware` 主校验 |

前端 `api/request.ts` 自动注入两者；401 → `openLoginModal()` + 重试 1 次。

### admin 后端业务域（**21 个 Controller**，2026-06-24 实测）

**业务域清单**：User / UserProfile / AuthWeapp / Role / Permission / Menu / DataPermission / Resume / Navigation / SystemPage / Decorate / Tool / Upload / Icons / FakeApi / WeatherForGaode / Log / SeoController / SeoProtocolController。

**辅助模块**（不计入业务域）：`controller/common/`（公共类型 / queryType / responseType）、`controller/Test/TestController.ts`（测试用）。

实际 controller 文件共 25 个（业务域 21 + 辅助 6 + 嵌套 common 子目录）。详细清单见 `.docs/06-24/admin项目前后端完备性检查.md`。

---

## 5. Claude Code 专属工作流

### 5.1 BMAD Agent 编排（需求/设计/流程）

`.claude/skills/bmad-*/` 集成 BMAD v6.0.0-Beta.5 框架。**直接激活**：`/bmad-master` 启动；`/bmad-analyst` 市场调研；`/bmad-pm` 做 PRD；`/bmad-architect` 架构设计；`/bmad-dev` 按 story 实现；`/bmad-quinn` QA / 测试；`/bmad-sm` Sprint 规划；`/bmad-ux-designer` UX 设计；`/bmad-tech-writer` 技术文档；`/bmad-quick-flow-solo-dev` 快速单人原型。

**Party Mode**：在 `/bmad-master` 菜单里选 PM 启动多 agent 群聊。

BMAD 适合：需求分析、架构设计、PRD、Stories、Sprint 编排。**与项目 skills 互补**：项目 skills 聚焦编码规范，BMAD 聚焦角色 + 工作流编排。

### 5.2 SuperUtils Agent 团队（编码执行）

通过 `superutils-orchestrator` 编排器启动 `backend-dev` + `frontend-dev` 双代理协作。

**触发词**：团队启动 / 启动团队 / 帮我建一个团队 / 开始开发 / 开发新功能 / 修复 bug / 重构 / 继续之前的工作 / 继续开发 / 重新执行 / 修改后继续 / 结果修改 / 部分重做 / 功能更新 / 代码优化 / bug 修复 / 大小功能迭代。

适合：前后端编码任务的并行执行。**与 BMAD 互补**：BMAD 做规划，superutils-orchestrator 做执行。

### 5.3 项目 Skills 体系（编码规范，**26 个**）

读 `skills/INDEX.md` → 找到对应 skill → 加载 `SKILL.md`。

**最常用 skill**（按使用频率排序）：

| Skill | 触发场景 |
|-------|---------|
| `implementation-guide` | 编码前的强制 7 步流程（**任何开发任务必读**）|
| `vue-component-dev` | 创建/抽离组件、组件分级 |
| `style-writing` / `css-variable-reference` | 样式规范、查 CSS 变量（130+ 变量 P0/P1/P2）|
| `use-search-table-modal` | 列表查询 + 弹层（useSearchTable + useModal）|
| `backend-controller-dev` / `backend-service-dev` / `backend-dto-dev` / `backend-response-contract` | 后端 4 层 + 响应契约 |
| `code-review-checklist` / `commit-message` | 提交前自检、生成 commit 信息 |
| `docs-convention` | 写 `.docs/` 文档（**AGENTS.md §11 强制**）|
| `requirement-writing` / `requirement-review` | 写需求 / 需求评审 |
| `component-extract` | 决定是否抽组件的决策树 |
| `package-development` | `@pkg/*` 包开发规范 |
| `bug-investigation` | 复杂 bug 调查流程（假设→插桩→复现→分析→修复→验证）|
| `glassmorphism-dev` | 毛玻璃/磨砂/backdrop-filter 效果 |
| `ide-compatibility` | Trae / Claude Code / OpenCode 工具配置对照 |
| `ai-development-requirement` | AI 可执行的需求文档（精确到文件/行号）|

> **项目级 skill（`skills/`）**与 **Claude Code 集成（`.claude/skills/`）**完全不同：
> - `skills/` —— **26 个**项目编码规范（INDEX.md 全景表），AGENTS.md 强制必读
> - `.claude/skills/bmad-*/` —— BMAD v6.0.0-Beta.5 框架，需求/设计/PM 角色

---

## 6. 文档与提交约定

- **文档产出**：`.docs/<年-月-日>/`（如 `.docs/06-24/`），用 `skills/docs-convention/SKILL.md` 模板
- **提交格式**：`type(scope): description`，正文 `- ` 列表

**type 类型**：

| type | 说明 | type | 说明 |
|------|------|------|------|
| `feat` | 新功能 | `docs` | 文档变更 |
| `fix` | bug 修复 | `style` | 代码格式（无逻辑变更）|
| `refactor` | 重构 | `perf` | 性能优化 |
| `test` | 测试相关 | `build` | 构建相关 |
| `ci` | CI 配置 | `chore` | 其他变更 |

### 6.5 环境变量

| 文件 | 必需 | 关键变量 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/.env` | 是 | `PORT`、`DATABASE_*`、`ADMIN_USER_*`、`WEAPP_*` |
| `backend/apps/fileManagerServer/.env` | 是 | `PORT`（默认 30999）、`FM_DB_NAME` |
| `frontApps/apps/admin/.env` | 可选 | `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY` |
| `mini-app/apps/admin/.env` | 可选 | `TARO_APP_REQUEST_PROXY_TARGET` |

`.env*` 禁止提交（`.gitignore` 已排除，`.env.example` 除外）。

### 6.6 CI 与部署

- **GitHub Actions**：`.github/workflows/backend-test.yml`（后端测试，Node 20）、`frontend-build.yml`（前端构建，Node 18.20.5）
- **前端构建 CI 必设**：`TAILWIND_DISABLE_OXIDE=1`
- **Vercel**：根目录 `frontApps/`，输出 `dist/admin`（见 `vercel.json` 的 `outputDirectory`）
- **本地数据库文件**：`backend/apps/fileManagerServer/src/data/superutils.db` 禁止提交
- 部署脚本 / nginx / certbot 在 `deployee/` 目录

---

## 7. 必备约束速查

> 详细说明见 AGENTS.md 对应章节，这里只列**易违反点**

| 约束 | 来源 | 易违反点 |
|------|------|---------|
| 🚫 绝对不能提交代码 | AGENTS.md + 全局规则 | 用 `git restore` / `git commit` 时要拒绝；只能输出 commit 信息 |
| 🚫 禁止 `successMsg: ''` | AGENTS.md 6.7 | 用 `{showSuccess: false}` |
| 🚫 禁止 ant- 前缀 | AGENTS.md 6.2 | 业务代码统一用 `@pkg/ui` |
| 🚫 禁止行内样式 | AGENTS.md 6.4 | 全部走 `.scss` + class（含组件 `bodyStyle`/`headerStyle` 等 props） |
| 🚫 禁止 `--tw-*` / 自造 CSS 变量 | AGENTS.md 6.5 | 优先 `--ice-color-*` |
| 🚫 视图 typo 已修复 | AGENTS.md + P0-2 | `seeting` → `setting`、`userAnalysize` → `userAnalyze` |
| 🚫 tailwindcss 已移除 | P0-3 | 项目用 ICE UI + CSS 变量 + SCSS |
| ⚠️ packages/ant-design-vue 不可删 | P1-1 | 本地 fork 源码，二次封装依赖 |
| ⚠️ `example/` 目录不可修改 | PROJECT_RULES 8.7 | 示例/参考项目，仅供查阅 |
| 🚫 禁止直接 `import 'ant-design-vue'` | AGENTS.md §6.1 | 业务代码统一 `import { Button, Modal } from '@pkg/ui'` |
| 📏 单文件 >1000 行 | AGENTS.md §6.5 | 抽离到 `当前页面/components/XXX/index.tsx` |
| 🚫 fileManagerServer Router/Controller 禁写 SQL | AGENTS.md §7.2 | 严格 `Router → Controller → Service → Repository` 分层 |
| 🚫 调试代码必须清理 | AGENTS.md §9.2 | `console.log` / `logger.info` 排查完删干净，禁止提交 |

---

## 8. 当前进行中的关键工作（admin 项目视角）

> ⚠️ **历史说明**：本节之前错误地复用了 `.claude/PROJECT_RULES.md`（描述的是 file-manager 旧项目：Electron + Vuetify 3 + sql.js + SuperTable + ClipboardHistory/FileCategory 等 v-data-table 替换进度）。本次 2026-06-24 调查已**完全清理**这些不相关内容，**只保留 admin 项目真实情况**。
>
> **PROJECT_RULES.md 不应再作为 admin 项目的依据**——它是 file-manager 旧项目的规则文件。admin 项目以 `AGENTS.md` + `skills/INDEX.md` 为权威（详见 § 0 节）。
>
> **快照日期**：2026-07-17（§8.3 缺口清单与 §8.4 在途决策可能已演进；以最新 `git log` + `.docs/<日期>/` 为准）

### 8.1 admin 后端当前在用的关键技术（crossPlatformBackend）

- **运行时**：Koa 2.x + Sequelize 6 + MySQL，包名 `@pkg/koa-api`
- **路由**：`koa-swagger-decorator` 装饰器（**不是** koa-router）
- **入口**：`backend/apps/crossPlatformBackend/src/main.ts`（启动前先 `initDatabase()`）
- **分层**：`controller/ → service/ → repository/`，中间件 12 个链在 `app/index.ts` 集中装配
- **双 Token**：`Authorization`（Basic + Bearer JWT）+ `Blade-Auth`（纯 JWT）。**校验逻辑实现在 `@behind/utils/src/jwt.ts:56-78`**（Authorization Bearer 优先，Blade-Auth 兜底），本仓 `src/middleware/jwtMiddleware.ts` 只负责把解出来的 user 挂到 `ctx.user`
- **业务域（共 21 个 Controller）**：User / UserProfile / AuthWeapp / Role / Permission / Menu / DataPermission / Resume / Navigation / SystemPage / Decorate / Tool / Upload / Icons / FakeApi / WeatherForGaode / Log / SeoController / SeoProtocolController / Test / **Share**（2026-07 新增，含 7 Service：ShareCategoryService / ShareTagService / ShareService / ShareFavoriteService / ShareLikeService / ShareCommentService / ShareReportService；含 7 Repository；含 7 张表）
- **Schema 层**：30 个 model（user / role / menu / permission / resume / navigation / systemPage / decorate / dataPermission / requestLog / loginLog / loginDevice / operateLog / riskAlert / seoPushLog / seoUrlList / illegalRequest / authWeapp / authority / rolePermission / customPage / baseModel 等 + **2026-07 新增 Share 业务域 7 表** shareCategory / shareTag / share / shareFavorite / shareLike / shareComment / shareReport；含 typo 目录 `baseModal/` 与 `baseModel/` 并存，待清理）
- **Repository 层**：27 个仓储（20 现有 + 7 Share 业务域 ShareCategoryRepository / ShareTagRepository / ShareRepository / ShareFavoriteRepository / ShareLikeRepository / ShareCommentRepository / ShareReportRepository，含 BaseRepository 通用 CRUD）
- **共享包**：`@behind/common`（路径/分页/文件 IO/环境工具）、`@behind/utils`（全局错误处理等）
- **中间件**：errorHandler、jwtMiddleware、loggerMiddleware、permission、rateLimit、seoCronAuth、userMiddleware
- **测试位置**：`backend/apps/crossPlatformBackend/src/main.ts` 的 `adminBackend:test` 命令

### 8.2 admin 前端当前在用的关键技术

- **运行时**：Vue 3.4 + Vite 5 + TypeScript 5.3 + Pinia 2.1，包名 `@pkg/admin`，端口 3300
- **包管理**：pnpm workspace（`frontApps/pnpm-workspace.yaml`）
- **UI 三层架构**（AGENTS.md § 6.2）：
  - **底层**：`packages/ant-design-vue/`（**本地 fork 源码 v4.2.6**，⚠️ 不可删，二次封装依赖）
  - **封装层**：`@pkg/ui`（ICE UI，**CSS 前缀 `ice-`**，~37 个组件）
  - **业务层**：`apps/admin/src` 只 `import { Button, Modal } from '@pkg/ui'`，**禁止 `import 'ant-design-vue'`**
- **核心 hooks**（`@pkg/core/src/hooks/`）：`useSearchTable` / `useTabSearchTable` / `useSearchTableRefresh` / `useSearchTableReload` / `useTableAction` / `useTableLongText` / `useTableImages` / `useTableAddress` / `useModal` / `usePagination` / `useCrud` 等（`packages/core/lib.ts` 导出）
- **核心组件**（`@pkg/core/src/components/`）：`search-table`（搜索表格）/ `context-menu` / `echarts` / `file-uploader` / `image-preview` / `tiny-mce` / `tree-selector` / `g6` / `address-selector` / `import-exel` / `layouts` / `baseApp` / `progress` / `spin` / `card`
- **业务包**（admin 自身 `apps/admin/package.json` 只声明）：`@pkg/core`、`@pkg/debug`、`@pkg/decoration`（装修系统）、`@pkg/resume`（简历）。`@pkg/jsf` / `@pkg/file-utils` / `@pkg/markdown` 被 `@pkg/decoration` 或 `@pkg/core` 间接依赖，admin 自身未声明
- **API 请求**：`@pkg/utils/src/requestResponseProcess.ts` 的 `reqResolve` + `reqToast`（admin 自身仅 `views/setting/profile/index.tsx` 1 文件 / 4 出现；算 `@pkg/core` 共享视图共 3 文件 / ~16 出现，**补全率仍偏低**）
- **页面数量**：admin 自身 `apps/admin/src/views/` 有 11 个（`car3d` / `decoration` / `error` / `holiday`（2026-07 新增，节假日展示页） / `home` / `landing` / `permission` / `setting` / `test` / `weather` / `welcome`），**大量业务页面是从 `@pkg/core/src/views/` 复用**（account / exception / log / login / permission(menu,permission,role,user-role,data-permission,account) / settings(about,appearance,login-log,operate-log,risk-alert,user,index) / task / test / user-info-settings / valueCard(grant-record,list,physical-card,use-record)）
- **本地测试位置**：`apps/admin/src/views/test/{componentsTest,otherTest}`

### 8.3 当前 admin 项目的关键缺口（基于本次 2026-06-24 调查）

> **2026-07-17 复核**：`useSearchTable` / `useTableAction` 在 `apps/admin/src/views/` 仍为 **0 引用**；`reqResolve`/`reqToast` 共 **6 处** / 2 文件（`setting/profile` + `store/auth`）；`_workspace/` 仍仅 1 个 `00_task.md`。三项缺口未演进。

| 缺口 | 详情 |
|------|------|
| **缺 `useSearchTable` 实际应用** | `@pkg/core/lib.ts` 顶层导出 `useSearchTable` / `useTabSearchTable` / `useTableAction`，但 admin 业务代码 `apps/admin/src/views/` 下 grep 引用次数 = **0** |
| **缺 `useSearchTableMultiple` 导出** | `src/hooks/useSearchTableMultiple.tsx` 真实存在（13055 字节），但**只 export default**，`lib.ts` 顶层未导出，业务代码无法直接 `import`（只能 `import useSearchTableMultiple from '@pkg/core/src/hooks/useSearchTableMultiple'`）|
| **缺组件库使用率统计** | 22 个文件从 `@pkg/ui` 导入，但 40+ 个 ui 组件实际被使用率偏低（仅 Button / Modal / Form / Table / Input / Select / message 等基础项被使用） |
| **缺 `reqResolve` / `reqToast` 统一化** | `reqResolve` 5 次 / `reqToast` 2 次，仅 `setting/profile` + `store/auth` 在用，与 21 个 Controller 的业务量不匹配 |
| **缺 `superutils-orchestrator` 真实使用记录** | `_workspace/` 目录中任务存档很稀疏，admin 实际编码未走 superutils-orchestrator 流程 |
| **缺 admin 专属 README** | admin 前后端都没有专门 README 介绍架构/启动/部署（只靠根 `package.json` scripts） |
| **缺 admin 项目工程化清单** | 没有 `.npmrc` 代理说明、ESLint/Prettier/Husky 提交检查、CI 流水线模板（仅 `frontApps/.gitlab-ci.yml` 一份） |

### 8.4 当前 admin 项目的「进行中」技术决策

> **快照日期**：2026-07-17 复核

- **方案 1：全量请求日志系统**：schema + `RequestLogRepository.ts` 已落地（`backend/apps/crossPlatformBackend/src/repository/`），**中间件接入待实施**。设计见 `.docs/06-24/request-log-design.md`
- **方案 2：SEO 后端化迁移**：✅ 已落地（`SeoController` + `SeoProtocolController` + `SeoCronService`）。记录见 `.docs/06-24/seo后端化迁移实施记录.md` + `seo后端化迁移需求.md`
- **方案 3：BMAD 集成到 ClaudeCode**：✅ 已落地（`.claude/skills/bmad-*` 共 **11 个** skill）。记录见 `.docs/06-24/BMAD集成到ClaudeCode.md`

### 8.5 ⛔ 已废弃的「Patterns」（不要在新代码中使用）

> **维护标记**：本节是活的 —— 新代码若触发过时 pattern，应追加到这里。改前先 grep 确认源码实际使用率。

| 废弃项 | 真实归属 | 替代方案 |
|--------|---------|---------|
| ❌ `v-data-table` | file-manager 旧项目（Vuetify 3）| 不在 admin 使用 |
| ❌ `SuperTable` | **file-manager 旧项目，admin 项目源码 0 处存在** | admin 用 `@pkg/core/SearchTable` 或手写 `.tsx` |
| ❌ `Vuetify 3` / `--v-theme-*` | file-manager 旧项目 | admin 用 `ant-design-vue` + `@pkg/ui`（前缀 `ice-`）|
| ❌ `Express` + `sql.js` | file-manager 旧项目 | admin 用 `Koa` + `Sequelize` + `MySQL` |
| ❌ `ClipboardHistory` / `FileCategory` / `PaginationTable` | file-manager 旧页面 | admin 项目无对应页面 |

> 验证依据：grep `SuperTable` 在 frontApps/backend/mini-app 三个工作区源码 **0 处**。
  - ❌ `koa-router`（admin 用 `koa-swagger-decorator`；**fileManagerServer 仍用 koa-router**，保留）
  - ❌ JSX 在 `.vue` 文件 `<script setup>` 内的限制说明（属于 file-manager；admin 大量页面用 `.tsx` 而不是 `.vue`）
  - ❌ fileManagerServer Router/Controller 直写 SQL（admin 与 fileManagerServer 都禁止；走 Service → Repository）

### 8.5 团队模式

- **build-agent 团队模式**（仍然适用）：通过 `superutils-orchestrator` 启动 `backend-dev` + `frontend-dev` 并行执行
- 触发词、AGENTS.md 行为准则不变（详见 § 0）

---

---

## 9. 参考索引

| 需求 | 看哪里 |
|------|--------|
| 项目所有规则（**最权威**） | `AGENTS.md` |
| 项目愿景 / 技术栈 / 路线图 | `README.md` |
| 当前任务 / 已确认 patterns / 强制规则 | `.claude/PROJECT_RULES.md` |
| 任务匹配 / skill 列表 | `skills/INDEX.md` |
| BMAD agent 使用 | `.claude/skills/bmad-master/SKILL.md` |
| 历史决策 / 实施记录 | `.docs/<历史日期>/` |
| 部署脚本 / nginx / certbot | `deployee/` 目录 |