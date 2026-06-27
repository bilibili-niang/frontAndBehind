# AGENTS.md

> 所有 AI 工具/CLI/IDE 的项目入口规则文件。详细规范在 `skills/` 目录。
> **每次任务开始前必读 `skills/INDEX.md`**，匹配当前任务加载对应 skill。

---

## 0. 测试账号（AI 调试用）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 管理员，拥有所有权限 |
| 本地开发 | `guest` | `123456` | 测试访客，仅只读权限 |

AI 调试前端页面、验证权限、测试登录流程时直接使用，无需询问用户。

---

## 1. 项目定位（C 端）

- **面向 C 端消费者**（求职者/最终用户），非企业后台
- **视觉吸引力 > 工程严谨**（C 端用户体验优先于代码完美度）
- 移动端优先，但桌面端不能破
- 动效丰富（hover/transition/animation 0.2~0.3s，**不要突变**）
- 暗色模式一等公民，不能事后补丁
- **禁止套 B 端思维**：避免表格密集/冷灰底/纯键盘操作/功能完整>体验流畅
- 可参考风格：Notion / Linear / Raycast / 飞书 / 微信读书 / 小红书
- **冲突判定**：skill 规范与 C 端体验冲突时，以 C 端体验为准

---

## 2. AI 工作流（必读）

1. **每次任务开始前**：读 `skills/INDEX.md`，根据任务加载对应 `SKILL.md`
2. **无匹配 skill**：必须**先问用户**确认意图，不要自行编造规则
3. **遇到不存在的规则**：先问用户 → 确认后输出新规则 → 继续任务
4. **执行中遇到分歧**：以 AGENTS.md + `skills/` 为权威，AGENTS.md 未覆盖的问用户
5. **加载规则时必须告知**：每次读取 skill 时输出其中文名称

---

## 3. 语言与边界

- 默认**中文**输出
- 仓库包含三块**独立工作区**（各自有 `pnpm-workspace.yaml`）：

| 工作区 | 说明 | 入口 |
|--------|------|------|
| `backend/` | Koa 后端 Monorepo | `apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`） |
| `frontApps/` | Vue 3 前端 Monorepo | `apps/admin/`（Vite，端口 3300） |
| `mini-app/` | Taro 小程序 Monorepo | `apps/admin/`（H5/微信端） |

- **优先在各自工作区目录执行命令**，不要在根目录 `cd` 后执行
- 文件管理前端：`frontApps/apps/file-manager/`（端口 5174）
- 文件管理后端：`backend/apps/fileManagerServer/`（端口 3001）

---

## 4. 常用命令

### 根目录快捷命令
```bash
pnpm adminBackend:dev        # Admin 后端（Koa，端口 3000）
pnpm adminFront:dev          # Admin 前端（Vite，端口 3300）
pnpm adminMini:build:h5      # 小程序 H5 构建
pnpm adminMini:build:weapp   # 小程序微信端构建
pnpm fileManagerBackend:dev   # 文件管理后端
pnpm fileManagerFront:dev     # 文件管理前端
pnpm api:test:all             # 全部 API 冒烟测试
```

### 各工作区内命令
```bash
# backend/
pnpm adminBackend:dev / :lint / :typecheck / :test
pnpm fileManagerBackend:dev

# frontApps/apps/admin
pnpm dev / build / build-test / type-check / lint
# lint 自带 --fix，会直接修改文件

# mini-app/apps/admin
pnpm dev:h5 / dev:weapp
```

### CI 测试命令
```bash
# Admin 后端测试（Node 内置 test runner）
cd backend && pnpm adminBackend:test
# Swagger E2E 测试
cd backend && pnpm adminBackend:test:e2e
# 文件管理后端测试
cd backend && pnpm fileManagerBackend:test
```

---

## 5. CI 与部署

- **GitHub Actions**：`.github/workflows/backend-test.yml`（后端测试，Node 20）、`frontend-build.yml`（前端构建，Node 18.20.5）
- 前端构建 CI 需设置 `TAILWIND_DISABLE_OXIDE=1`
- **Vercel** 已配置部署：`frontApps/` 为根目录，构建命令 `pnpm admin:build:prod`，输出 `dist/@pkg/admin`
- `backend/apps/fileManagerServer/src/data/superutils.db` 为本地数据库，**禁止提交**
- `.env*` 文件禁止提交（`.gitignore` 已排除，`!.env.example` 除外）

---

## 6. 前端核心规则（强约束）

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
- **CSS 变量**：严禁硬编码，优先 `--ice-color-*`，禁止 `--tw-*` 或自造变量
- 详细变量清单见 `skills/css-variable-reference/SKILL.md`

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

使用 `reqResolve` + `reqToast`：
```typescript
reqToast({ showSuccess: false, errorMsg: '操作失败' })  // 成功不提示
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })  // 成功提示
// ❌ 禁止 successMsg: ''（空字符串会让 || 继续执行，反而显示响应 msg）
```

---

## 7. 后端核心规则

### 7.1 Admin 后端（crossPlatformBackend）

- Koa 2.x + Sequelize 6 + MySQL，包名 `@pkg/koa-api`
- 路由：`koa-swagger-decorator` 装饰器（**不是** koa-router）
- 入口：`backend/apps/crossPlatformBackend/src/main.ts`（先 `initDatabase()`）
- 分层：`controller/ → service/ → repository/`，中间件 12 个链在 `app/index.ts`
- **双 Token 机制**：`Authorization`（Basic + JWT）+ `Blade-Auth`（纯 JWT）
- 业务域：User / Role / Permission / Menu / DataPermission / Resume / Shop / Navigation / SystemPage / Decorate / Tool / Upload / Icons / SeoController 等 21 个 Controller

### 7.2 文件管理后端（fileManagerServer）

- Express + Sequelize + SQLite（sql.js）
- **严格分层**：Router → Controller → Service → Repository
- 禁止在 Router/Controller 写 SQL
- `services/databaseService.ts` 禁止新增业务逻辑

### 7.3 响应契约

统一 `{ code, success, msg, data }`，列表接口 `data` 必须含 `records/total/current/size`。
详见 `skills/backend-response-contract/SKILL.md`。

### 7.4 分页字段映射

后端 `total/page/pageSize/totalPages/currentPage` ↔ 前端 `records/total/current/size`

---

## 8. 公共包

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

## 9. 开发调试约定

### 9.1 测试文件

- **所有测试文件必须放在 `.test/` 目录**，禁止散落在源码目录
- 目录结构：`.test/<工作区或模块>/<测试类型>/`
- 例：`.test/frontApps/unit/xxx.test.ts`、`.test/backend/e2e/xxx.spec.ts`

### 9.2 调试输出

运行时行为异常/复杂 bug 可临时用 `console.log` / `logger.info` 或写日志文件。
**排查完成后必须移除调试代码**，不要提交到仓库。

---

## 10. 文档产出约定

- 文档放项目根：`.docs/<月>-<日>/`（如 `.docs/05-30/`）
- 文件名中文，**禁止**空格/下划线/括号
- **必须**用对应模板，详见 `skills/docs-convention/SKILL.md`

---

## 11. Skills 体系

**本项目所有 AI 编码/审查/调试指引存放于 `skills/` 目录**。每次任务前读 `skills/INDEX.md` 找到对应 skill 并加载 `SKILL.md`。

### 最常用 Skills

| Skill | 触发场景 |
|-------|---------|
| `implementation-guide` | 编码前的强制流程 |
| `vue-component-dev` | 创建/抽离 .tsx 组件 |
| `style-writing` / `css-variable-reference` | 样式规范 / 查 CSS 变量 |
| `use-search-table-modal` | 列表查询 + 弹层 |
| `backend-controller-dev` / `backend-service-dev` | 后端 Controller / Service |
| `backend-response-contract` | API 响应格式 |
| `code-review-checklist` / `commit-message` | 提交前自检 / 生成 commit 信息 |
| `docs-convention` | 写 `.docs/` 文档 |
| `bug-investigation` | 复杂 bug 调查 |
| `component-extract` | 决定是否抽公共组件 |

---

## 12. 工具兼容

| AI 工具 | skills 扫描目录 | 需配置 |
|---------|----------------|--------|
| Trae | `.opencode/skills/`、`.trae/skills/` | **不扫描 `skills/`**，需 `.trae/settings.json` |
| Claude Code | `.claude/skills/` | 需 `.claude/settings.json` `additionalDirectories` |
| OpenCode | `.opencode/skills/`、`.agents/skills/` | 自动 |
| GitHub Copilot | `.github/skills/` | 不支持本项目 `skills/` |

**SKILL.md 规范**：frontmatter 仅 `name` + `description`（≤200 字符，含 WHAT + WHEN）。
详细见 `skills/ide-compatibility/SKILL.md`。

---

## 13. 环境变量

| 文件 | 必需 | 关键变量 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/.env` | 是 | `PORT`、`DATABASE_*`、`ADMIN_USER_*`、`WEAPP_*` |
| `frontApps/apps/admin/.env` | 可选 | `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY` |
| `mini-app/apps/admin/.env` | 可选 | `TARO_APP_REQUEST_PROXY_TARGET` |
