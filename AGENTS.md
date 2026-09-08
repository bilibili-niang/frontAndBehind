# AGENTS.md

> 所有 AI 工具/CLI/IDE 的项目入口规则文件。详细规范在 `skills/` 目录。
> **每次任务开始前必读 `skills/INDEX.md`**，匹配当前任务加载对应 skill。

---

## 0. 快速总览

- 仓库分三块独立工作区：`backend/`、`frontApps/`、`mini-app/`；优先在对应工作区目录执行命令。
- 每次任务开始先读 `skills/INDEX.md`，再按任务加载对应的 `SKILL.md`。
- 常用命令：`pnpm adminBackend:dev`、`pnpm adminFront:dev`、`pnpm fileManagerBackend:dev`、`pnpm fileManagerFront:dev`。
- 前端业务代码只从 `@pkg/ui` 导入，禁止直接引入 `ant-design-vue`。
- 样式禁止行内样式；写 `.scss/.css` 前先加载 `style-writing` 和 `css-variable-reference`。
- 新测试放 `.test/` 目录，不要散落在源码里。

---

## 1. 测试账号（AI 调试用）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 管理员，拥有所有权限 |
| 本地开发 | `guest` | `123456` | 测试访客，仅只读权限 |

AI 调试前端页面、验证权限、测试登录流程时直接使用，无需询问用户。

---

## 2. 项目定位（C 端）

- **面向 C 端消费者**（求职者/最终用户），非企业后台
- **视觉吸引力 > 工程严谨**（C 端用户体验优先于代码完美度）
- 移动端优先，但桌面端不能破
- 动效丰富（hover/transition/animation 0.2~0.3s，**不要突变**）
- 暗色模式一等公民，不能事后补丁
- **禁止套 B 端思维**：避免表格密集/冷灰底/纯键盘操作/功能完整>体验流畅
- 可参考风格：Notion / Linear / Raycast / 飞书 / 微信读书 / 小红书
- **冲突判定**：skill 规范与 C 端体验冲突时，以 C 端体验为准

---

## 3. AI 工作流（必读）

1. **每次任务开始前**：读 `skills/INDEX.md`，根据任务加载对应 `SKILL.md`
2. **无匹配 skill**：必须**先问用户**确认意图，不要自行编造规则
3. **遇到不存在的规则**：先问用户 → 确认后输出新规则 → 继续任务
4. **执行中遇到分歧**：以 AGENTS.md + `skills/` 为权威，AGENTS.md 未覆盖的问用户
5. **加载规则时必须告知**：每次读取 skill 时输出其中文名称

---

## 4. 语言与边界

- 默认**中文**输出
- 仓库包含三块**独立工作区**（各自有 `pnpm-workspace.yaml`，不是统一根 workspace）：

| 工作区 | 说明 | 入口 |
|--------|------|------|
| `backend/` | Koa 后端 Monorepo | `apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`） |
| `frontApps/` | Vue 3 前端 Monorepo | `apps/admin/`（Vite，端口 3300） |
| `mini-app/` | Taro 小程序 Monorepo | `apps/admin/`（H5/微信端） |

- **优先在各自工作区目录执行命令**，不要在根目录 `cd` 后执行
- 文件管理前端：`frontApps/apps/file-manager/`（端口 5174，Electron 可选）
- 文件管理后端：`backend/apps/fileManagerServer/`（端口 **30999**，可被 `.env` 中 `PORT` 覆盖）

**环境要求**：Node.js >= 18，pnpm@10.13.1（`packageManager` 字段锁定），MySQL >= 8.0（Admin 后端需要）。

---

## 5. 常用命令

### 根目录快捷命令
```bash
pnpm adminBackend:dev        # Admin 后端（Koa，端口 30033，以 .env 实际为准）
pnpm adminFront:dev          # Admin 前端（Vite，端口 3300）
pnpm adminMini:build:h5      # 小程序 H5 构建
pnpm adminMini:build:weapp   # 小程序微信端构建
pnpm fileManagerBackend:dev   # 文件管理后端
pnpm fileManagerFront:dev     # 文件管理前端
```

### 各工作区内命令（按脚本实际所在层级，2026-08 实测）
```bash
# backend/（工作区根）
pnpm adminBackend:dev / :prod / :start / :build / :lint / :typecheck / :test
pnpm fileManagerBackend:dev / :start / :build / :test:api

# backend/apps/crossPlatformBackend/（app 级才有）
pnpm adminBackend:db:migrate / :db:seed

# backend/apps/fileManagerServer/（app 级才有）
pnpm fileManagerBackend:typecheck

# frontApps/（工作区根）
pnpm adminFront:dev / :build:prod / :build:test   # build:prod 为 --filter 转发别名

# frontApps/apps/admin（app 级才有）
pnpm adminFront:dev / :build / :build:test / :typecheck / :lint
# lint 自带 --fix，会直接修改文件

# frontApps/apps/file-manager
pnpm fileManagerFront:dev / :build / :typecheck / :lint
pnpm fileManagerFront:dev:electron / :build:electron  # Electron 模式

# mini-app/apps/admin
pnpm adminMini:dev:h5 / :dev:weapp / :build:h5 / :build:weapp
```

### 运行单个测试文件

```bash
# Admin 后端（Node 内置 test runner + tsx）
cd backend/apps/crossPlatformBackend && cross-env NODE_ENV=test dotenv -e .env -- tsx --test <测试文件路径>

# 文件管理后端
cd backend/apps/fileManagerServer && node --test <测试文件路径>
```

### 访问地址

| 应用 | 地址 |
|------|------|
| Admin 后端 API | http://localhost:30033（`.env` 默认；`.env.development` = 3279） |
| Admin 后端 Swagger | http://localhost:30033/swagger-html |
| Admin 前端（Vite） | http://localhost:3300 |
| 文件管理后端 | http://localhost:**30999**（默认） |
| 文件管理前端 | http://localhost:5174 |

---

## 6. CI 与部署

- **GitHub Actions**：`.github/workflows/backend-deploy.yml`（push `main` → scp `backend/` 到服务器 `122.51.117.18` → 服务器 `pnpm install` → 重启容器；**无后端测试 CI**，原 backend-test.yml 已删除）、`frontend-build.yml`（前端构建，Node 18.20.5）
- 前端构建 CI 需设置 `TAILWIND_DISABLE_OXIDE=1`
- **Vercel** 已配置部署：`buildCommand: pnpm --filter @pkg/admin adminFront:build`，`outputDirectory: "dist"`（`vercel.json` 实测；无 root 字段，靠 buildCommand 定位 frontApps）
- `.env*` 文件禁止提交（`.gitignore` 已排除，`!.env.example` 除外）

### 5.1 生产 API 入口（Cloudflare Tunnel，绕开 Vercel 代理）

浏览器 → 后端默认走 **Cloudflare Tunnel** 直连，不经 Vercel 函数中转：

```
浏览器 → https://api.fight4beauty.com  (CF 边缘 / 免费证书)
       → cloudflared 长连接 (腾讯云 systemd 守护，/etc/cloudflared/config.yml)
       → 127.0.0.1:30033 (admin-prod 容器)
```

- **前端开关**：`frontApps/apps/admin/.env.production` 的 `VITE_APP_BASE_API`
  - `https://api.fight4beauty.com` → 直连 tunnel（当前默认，commit `cc97b92`）
  - 留空 → 走 Vercel `[...path].js` 兜底转发 `122.51.117.18:30033`（fallback）
- **WS 实时推送**：`realtimeClient.ts:26-28` 自动跟随 env 拼 `wss://api.fight4beauty.com/ws/realtime`
- **为什么**：Vercel 函数 30s 超时 + 冷启动 + 多一跳；Tunnel 零函数、全程 HTTPS，支持 WebSocket
- **ping 不通≠ tunnel 不通**：CF 边缘默认屏蔽 ICMP，验链路必须用 HTTP/WS 端到端
- **重装/迁移服务器**：必须保留 `/etc/cloudflared/config.yml` 与凭据 JSON，否则 tunnel 失效
- **历史**：`64e8ea7 fix(deploy): route Vercel API through Cloudflare Tunnel`

---

## 7. 前端核心规则（强约束）

### 6.1 组件三层架构

```
业务代码（apps/） → @pkg/ui（ICE UI，CSS 前缀 ice-） → packages/ant-design-vue/（本地 fork）
```

- ✅ 业务代码**必须从 `@pkg/ui` 导入**：`import { Button, Modal } from '@pkg/ui'`
- ✅ CSS 前缀统一 `ice-`（`BaseApp` 中 `<ConfigProvider prefixCls="ice-">`）
- ⛔ **禁止**直接 `import 'ant-design-vue'`（绕过封装层）
- ⛔ **禁止** `ant-` 前缀
- ⛔ **`packages/ant-design-vue/` 不可删除**（本地 fork 源码，二次封装依赖）

### 6.2 组件抽离

| 级别 | 存放位置 | 抽离阈值 |
|------|---------|---------|
| 基础 UI（无业务） | `frontApps/packages/ui/src/components/` | 2+ 项目使用 |
| 业务通用 | `frontApps/packages/core/src/components/` | 3+ 页面使用 |
| 页面组件 | `apps/xxx/src/views/xxx/components/` | 不抽离 |

### 6.3 样式约束

- **禁止行内样式**（零容忍）：`style="..."` / `:style` / `style={{...}}` / `bodyStyle` / `listStyle` 等
- 统一 `class + scss/less`，样式写在 `index.scss`
- **CSS 变量**：严禁硬编码，禁止 `--tw-*` 或自造变量
- **变量体系选择**：
  - 通用管理后台 → 优先 `--ice-color-*`
  - 手绘涂鸦风格 → 使用 `--doodle-*`（完整设计系统见 `.docs/style.md`）
  - 不确定时 → 先问用户
- **样式开发必须遵循技能**：
  - `style-writing` — 样式书写规范（含手绘涂鸦风指南）
  - `css-variable-reference` — CSS 变量速查（含 `--doodle-*` 变量）
  - 编写任何 `.scss/.css` 文件前，必须加载对应技能

### 6.4 TSX/JSX

- **支持 TSX** 写法，**禁止** `h()` 函数渲染 DOM
- `.vue` 文件 `<script setup>` 中**不支持 JSX**（vue-jsx 仅对 `.tsx` 生效）
- JSX 配置必须抽到独立 `.tsx` 文件

### 6.5 文件结构

- 单文件 > 1000 行需抽离到 `当前页面/components/XXX/index.tsx`
- 页面私有组件：`components/<PascalName>/index.tsx`

### 6.6 SearchTable 列表接口

- `useSearchTable` 统一使用 `requestURL`，**禁止** `customRequest` 包装 `api.getList()`
- 响应格式：`{ success, data: { records: T[], total, current, size } }`
- 操作列统一 `useTableAction`，按钮 `icon + 文字` 或仅 `icon`，**禁止 emoji**

### 6.7 API 请求

使用 `reqResolve` + `reqToast`（`@pkg/utils/src/requestResponseProcess.ts`）：
```typescript
reqToast({ showSuccess: false, errorMsg: '操作失败' })  // 成功不提示
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })  // 成功提示
// ❌ 禁止 successMsg: ''（空字符串会让 || 继续执行，反而显示响应 msg）
```

---

## 8. 后端核心规则

### 8.1 Admin 后端（crossPlatformBackend）

- Koa 2.x + Sequelize 6 + MySQL，包名 `@pkg/koa-api`
- 路由：`koa-swagger-decorator` 装饰器（**不是** koa-router）
- 入口：`backend/apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`）
- 分层：`controller/ → service/ → repository/`；`app/index.ts` 链 14 个 `.use()`（`src/middleware/` 下 7 个中间件单元 + 路由/SPA 回退/404 等）
- **双 Token 机制**：`Authorization`（Basic + JWT）+ `Blade-Auth`（纯 JWT）
- 业务域：24 域（含 Share 3 controller：ShareController / ShareCategoryController / ShareLinkCheckController，另 PanCrawl / Cron / AuthWeapp / DataPermission / Decorate / FakeApi / Icons / Log / Menu / Navigation / Permission / Resume / Role / SeoController / SeoProtocolController / SystemPage / Test / Tool / Upload / User / UserProfile / WeatherForGaode / common）
- 测试现状：`backend/` 全树当前**无任何** `*.test.ts`（历史 `.test/` 目录已随清理提交删除）；新测试按 §9.1 放 `.test/`

### 8.2 文件管理后端（fileManagerServer）

- **Koa 2.x** + Sequelize + **MySQL**（`FM_DB_*`，**不是 SQLite/sql.js**），包名 `@pkg/file-manager-server`
- 路由：`koa-swagger-decorator`（**与 crossPlatformBackend 同构**，不是 koa-router）
- **严格分层**：Router → Controller → Service → Repository
- 禁止在 Router/Controller 写 SQL
- `services/databaseInit.ts`（原 databaseService.ts 已删除重构）禁止新增业务逻辑
- 测试现状：老冒烟/测试 npm 键（`api:test:all`、`adminBackend:test*`、`fileManagerBackend:test*`）已于 2026-09-04 移除；实际跑法只有 `tsx --test` / `node --test` 指定真实路径；新测试按 §9.1 放 `.test/`

### 8.3 响应契约

统一 `{ code, success, msg, data }`，列表接口 `data` 必须含 `records/total/current/size`。
详见 `skills/backend-response-contract/SKILL.md`。

### 8.4 分页字段映射

后端 `total/page/pageSize/totalPages/currentPage` ↔ 前端 `records/total/current/size`

---

## 9. 公共包

### backend/packages
- `@behind/common`：路径、分页、文件 IO、环境工具
- `@behind/utils`：全局错误处理等工具
- 业务语义代码（qrcode/countdown/mock）**禁止**进入通用包，**禁止**循环依赖

### frontApps/packages
- `@pkg/core`：useSearchTable / useTableAction / useModal / 路由注册 / 权限指令
- `@pkg/ui`：ICE UI 组件库（CSS 前缀 `ice-`）
- `@pkg/styles` / `@pkg/config` / `@pkg/utils`：样式/配置/工具
- `@pkg/jsf` / `@pkg/resume` / `@pkg/debug` / `@pkg/file-utils` / `@pkg/decoration` / `@pkg/markdown`

### mini-app/packages
- `@pkg/core` / `@pkg/ui` / `@pkg/styles` / `@pkg/utils` / `@pkg/config` / `@pkg/deck` / `@pkg/survey` / `@pkg/shared`

---

## 10. 开发调试约定

### 10.1 测试文件

- **所有测试文件必须放在 `.test/` 目录**，禁止散落在源码目录
- 目录结构：`.test/<工作区或模块>/<测试类型>/`
- 例：`.test/frontApps/unit/xxx.test.ts`、`.test/backend/e2e/xxx.spec.ts`
- ⚠️ 现状（2026-08 实测）：backend 各 `.test/` 目录已全部删除，全仓仅 3 个测试文件散落在 `frontApps/apps/file-manager/src/` 源码内（历史遗留，待迁移）；新测试一律按上述规范新建 `.test/`

### 10.2 调试输出

运行时行为异常/复杂 bug 可临时用 `console.log` / `logger.info` 或写日志文件。
**排查完成后必须移除调试代码**，不要提交到仓库。

---

## 11. 文档产出约定

- 文档放项目根：`.docs/<月>-<日>/`（如 `.docs/05-30/`）
- 文件名中文，**禁止**空格/下划线/括号
- **必须**用对应模板，详见 `skills/docs-convention/SKILL.md`

---

## 12. Skills 体系

**本项目所有 AI 编码/审查/调试指引存放于 `skills/` 目录**。每次任务前读 `skills/INDEX.md` 找到对应 skill 并加载 `SKILL.md`。

### 最常用 Skills

| Skill | 触发场景                                                                                                                                          |
|-------|-----------------------------------------------------------------------------------------------------------------------------------------------|
| `docs-convention` | 写/改 .docs/ 文档                                                                                                                                 |
| `requirement-writing` | 写需求/PRD                                                                                                                                       |
| `requirement-review` | 审查需求                                                                                                                                          |
| `implementation-guide` | 编码前强制流程                                                                                                                                       |
| `vue-component-dev` | 创建/抽离 .tsx 组件                                                                                                                                 |
| `style-writing` / `css-variable-reference` | 样式规范（含手绘涂鸦风） / 查 CSS 变量（含 `--doodle-*`）                                                                                                       |
| `use-search-table-modal` | 列表查询 + 弹层                                                                                                                                     |
| `use-crud-form` | useCrud + SchemaForm + toolbar + 操作列                                                                                                          |
| `backend-response-contract` | API 响应格式                                                                                                                                      |
| `backend-dto-dev` | 后端 DTO 定义与验证                                                                                                                                  |
| `backend-controller-dev` / `backend-service-dev` | 后端 Controller / Service                                                                                                                       |
| `backend-swagger-doc` | Swagger 接口文档                                                                                                                                  |
| `component-extract` | 决定是否抽公共组件                                                                                                                                     |
| `package-development` | 建包/修改 @pkg                                                                                                                                    |
| `code-review-checklist` / `commit-message` | 提交前自检 / 生成 commit 信息                                                                                                                          |
| `bug-investigation` / `systematic-debugging` | 复杂 bug 调查 / 系统化调试                                                                                                                             |
| `ui-style-guide` | 板报/画报风格 UI 约束                                                                                                                                 |
| `stylized-card-interaction` | 风格化卡片主题色、hover 背景、内容切换与过渡动画                                                                                                                   |
| `sql-optimizer` | MySQL 查询优化                                                                                                                                    |
| `api-tester` | REST 端点测试                                                                                                                                     |
| `monorepo-manager` | pnpm workspace 依赖管理                                                                                                                           |
| `security-audit` | 代码安全扫描、OWASP 审查、依赖 CVE 检查                                                                                                                     |
| `ide-compatibility` | AI 工具/平台问题                                                                                                                                    |
| `temp-scripts` | 临时脚本存放规范（必须放 `.temp/<脚本语义化名称>` 目录下,且也是要提交的,每个脚本单独的目录下要写readme.md,说清楚该脚本是干什么的,且要根据代码实时更新）                                                      |
| `ai-development-requirement` | AI 辅助需求开发                                                                                                                                     |
| `component-development-guide` | 组件开发最佳实践                                                                                                                                      |
| `page-design` | 页面设计/改版（"页面丑"/"交互不合理"/"重构页面"时触发）                                                                                                              |
| `frontend-design` | 视觉设计创作（Anthropic 官方技能，与 page-design 配合使用）                                                                                                     |
| BMAD 系列（`.claude/skills/bmad-*`，29 个） | BMAD-METHOD v6.12.0 多 agent 协作框架（brainstorming/PRD/arch/sprint/build 等），入口 `bmad-help`。**与本项目开发 skill 并存，互不替代**——开发规范走本项目 `skills/`，方法论走 BMAD |

---

## 13. 环境变量

| 文件 | 必需 | 关键变量 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/.env` | 是 | `PORT`、`DATABASE_*`、`ADMIN_USER_*`、`WEAPP_*` |
| `frontApps/apps/admin/.env` | 可选 | `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY` |
| `mini-app/apps/admin/.env` | 可选 | `TARO_APP_REQUEST_PROXY_TARGET` |

---

## 14. 其他注意事项

### 13.1 其他目录（AGENTS.md 未详述，改动前先看内容）

- `rust/`：Rust 子项目（Cargo，含 `src/`），与 Node 工作区完全独立，勿混用 pnpm 命令
- `games/`：独立小游戏目录（`ai-adventure`、`survival-explorer`），不属于任何 pnpm workspace
- `scripts/`：零散临时脚本（中文命名），非常驻工程代码
- `CLAUDE.md`：仅是权威指针文件，指向本文件 + `skills/INDEX.md`，两者冲突时以本文件为准
- `example/`、`games/`、`rust/` 均非当前交付重点，未经用户确认不要主动重构或删除

---

- `example/` 目录为示例/参考项目，**不可修改**
- 服务器部署脚本在 `.github/workflows/backend-deploy.yml`（原 `deployee/` 目录已删除）
- 项目用 pnpm workspace，**不用** npm/yarn；根 `package.json` 的 `packageManager: pnpm@10.13.1` 锁定版本
- `.gitignore` 排除了 `.env*`、`superutils.db`、上传目录、`node_modules/`、`dist/` 等

---

## 15. AI 执行偏好

- 完成代码修改后，默认不主动运行构建命令或代码构建验证；除非用户明确要求。
- 默认不执行 TypeScript 类型检查（包括 `typecheck`、`vue-tsc`、`tsc`）；除非用户明确要求。
- 可进行静态检查、差异检查和必要的文件级校验，并如实报告未执行的构建验证。

---

## 16. 登录密码加密流程（重要）

> 前端登录**禁止**对密码做 md5 加密，必须发送**明文**给后端。

- 后端 `/api/user/login` 接收明文密码，根据数据库存储格式自动校验：
  - **bcrypt**（`$2...` 开头）→ `bcrypt.compare(明文, hash)`
  - **md5**（32 位十六进制）→ `md5(明文) === hash`
- 远程生产数据库当前仅有 `icestone` 一个用户，密码为 md5 格式。
- 本地测试账号：`admin` / `123456`、`guest` / `123456`（§0）。
- 历史注意：commit `df70d07` 曾误删前端 `md5` 加密，经核实后端已改为统一接收明文，**该删除是正确的**，不要恢复前端 md5。
