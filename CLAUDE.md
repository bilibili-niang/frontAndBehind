# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

智能简历制作平台（front-and-behind），一个基于 Vue 3 + Koa 的全栈 Monorepo，包含三大工作区：

| 工作区 | 路径 | 技术栈 | 包命名空间 |
|--------|------|--------|-----------|
| 后端 | `backend/` | Koa + Express + Sequelize + MySQL + Redis | `@behind/*` / `@pkg/*` |
| 管理后台 | `frontApps/` | Vue 3 + Vite + TypeScript + Pinia + Vuetify + Tailwind CSS | `@pkg/*` |
| 小程序 | `mini-app/` | Taro + Vue 3（微信小程序/H5） | `@pkg/*` |

**重要**：`skills/` 是 AI 编码规范的核心入口，每次任务前必须先读 `skills/INDEX.md` 匹配对应 skill。`AGENTS.md` 是所有规则的权威来源。

### C 端定位（核心原则）

本项目所有前端界面**面向 C 端消费者**（非企业/管理员/运营）。设计与技术决策须遵循：

- 视觉吸引力 > 工程严谨（用户体验优先于代码完美度）
- 移动端优先（mobile-first），桌面端也不能破
- 动效丰富（hover / transition / animation 重要，**不要突变效果**）
- 品牌一致性（色彩 / 字体 / 圆角 / 阴影 / 动效曲线统一）
- **避免 B 端思维**：表格密集、键盘优先、冷色调、灰底低对比度
- 所有交互元素必须有 hover / focus / active 过渡（0.2~0.3s）
- 暗色模式需作为一等公民设计，不能事后补丁
- **冲突判定**：当 skill 规范与 C 端体验冲突时，**以 C 端体验为准**

---

## AI 工作流（每次任务开始）

1. **必读** `skills/INDEX.md`，根据当前任务加载对应 skill 的 `SKILL.md`
2. **找不到匹配的 skill**：必须**先问用户**确认意图，**不要自行编造规则**
3. **遇到分歧**：以 `AGENTS.md` + `skills/` 体系为权威，AGENTS.md 没说清的，**问用户**
4. **加载规则时告知**：每次读取规则后，**输出该规则/skill 的中文名称**，让用户明确知道依据

---

## 常用命令

### 根目录（Monorepo 统一入口）
```bash
# 后端服务
pnpm adminBackend:dev        # Admin 管理后台后端（Koa API）
pnpm adminBackend:prod       # 生产构建
pnpm fileManagerBackend:dev  # 文件管理器后端（Express）

# 前端服务
pnpm adminFront:dev         # Admin 管理后台前端
pnpm adminFront:build:test  # Admin 测试环境构建
pnpm adminFront:build:prod  # Admin 生产构建
pnpm fileManagerFront:dev   # 文件管理器前端
pnpm adminMini:build:h5     # 小程序 H5 构建
pnpm adminMini:build:weapp  # 小程序微信端构建

# 工具
pnpm api:test:all           # API 冒烟测试
```

### 独立工作区命令
```bash
# 后端 apps
cd backend && pnpm adminBackend:dev              # Admin 后端
cd backend && pnpm fileManagerBackend:dev         # 文件管理后端
cd backend/apps/crossPlatformBackend && pnpm adminBackend:dev  # 直接进入

# 前端 apps
cd frontApps/apps/admin && pnpm dev              # Admin 前端
cd frontApps/apps/file-manager && pnpm dev       # 文件管理器前端
cd mini-app/apps/admin && pnpm dev:h5            # 小程序 H5

# 测试
cd backend && pnpm adminBackend:typecheck        # 后端类型检查
cd frontApps/apps/admin && pnpm type-check       # 前端类型检查
```

### 环境要求
- Node.js >= 18
- pnpm >= 8（使用 `pnpm@10.13.1`）

---

## 架构概览

### 后端应用结构

本项目后端有**两个完全独立**的应用，各自有独立技术栈和分层：

| 应用 | 路径 | 技术栈 | 入口 |
|------|------|--------|------|
| Admin 后端 | `backend/apps/crossPlatformBackend` | Koa 2.x + Sequelize | `src/main.ts`（先 `initDatabase()`） |
| 文件管理后端 | `backend/apps/fileManagerServer` | Express + Sequelize | - |

### 后端分层（Koa - crossPlatformBackend）
```
backend/apps/crossPlatformBackend/src/
├── controller/    # 控制器（参数校验 + 调 Service + 统一响应）
├── service/        # 业务逻辑（不依赖 req/res）
├── repository/     # 数据访问（SQL/分页/统计）
├── schema/         # Sequelize 模型
├── middleware/     # 中间件
├── router/         # 路由
├── types/dto/      # 类型定义 + 数据传输对象
└── main.ts         # 入口（先 initDatabase()）
```

### 后端分层（file-manager-server，4 层架构）

严格遵循 `Router → Controller → Service → Repository`，**禁止在 Router/Controller 写 SQL**：

- **Router**：仅路由声明、参数提取、调 Controller
- **Controller**：参数校验、调 Service、统一响应
- **Service**：业务编排、事务边界，**不依赖** `req/res`
- **Repository**：数据访问（SQL/分页/统计）
- `services/databaseService.ts` **禁止新增业务逻辑**

### file-manager-server 业务域

- `file-index` — 文件索引、分类查询、统计、清理
- `file-content-search` — 内容索引、全文检索
- `history` — 搜索历史、调试日志、开发错误日志、访问历史
- `tools` — 计算器、二维码、倒计时
- `api-docs-mock` — API 文档与 mock 路由
- `app-config` — `window_state` / `app_config` / `file_open_config`

### 前端包结构（frontApps Monorepo）
```
frontApps/
├── apps/
│   ├── admin/         # 管理后台主应用 (@pkg/admin)
│   └── file-manager/  # 文件管理器应用 (@pkg/file-manager)
└── packages/
    ├── core/          # useSearchTable / useTableAction / useModal
    ├── ui/            # UI 组件包（ICE UI，CSS 前缀 ice-）
    ├── styles/         # 样式系统
    ├── config/        # 配置
    ├── utils/         # 工具
    ├── jsf/           # JSON Schema Form
    ├── resume/        # 简历组件
    ├── decoration/    # 装饰组件
    ├── file-utils/    # 文件工具
    ├── debug/         # 调试工具
    └── markdown/      # Markdown 处理
```

### 后端包结构（backend Monorepo）
```
backend/
├── apps/
│   ├── crossPlatformBackend/  # Admin 后端 (@pkg/koa-api)
│   └── fileManagerServer/     # 文件管理后端 (@pkg/file-manager-server)
└── packages/
    ├── common/  # 路径、分页、文件 IO、环境工具
    └── utils/   # 全局错误处理等工具
```

### 小程序包结构
```
mini-app/
├── apps/admin/    # 小程序主应用
└── packages/
    ├── core/ / ui/ / styles / utils / config /
    ├── deck/         # 幻灯片
    ├── survey/       # 问卷
    └── shared/       # 跨端共享
```

---

## 前后端架构关键节点速查（admin）

### 前端入口链
`src/main.ts` → `App.tsx`（TSX 写法）→ `router/index.ts`（注册根路由到 `@pkg/core`）→ `MainLayout` → `router/auto.ts` 自动生成的子路由

- 路由注入：`@pkg/core` 暴露 `router` + `registerRoutes`，本地 router 仅挂载 `/` 根 + 业务 children
- 测试路由隔离：`/test` 在生产环境重定向到首页（`router.beforeEach`）
- 权限指令：`@pkg/core` 的 `setupPermissionDirectives(app)` 全局注册
- 装修系统：`@pkg/decoration` 的 `registerDecorationActions()` 在 main.ts 调用，避免循环依赖

### 后端中间件链（app/index.ts，按顺序共 12 个）
1. 请求日志（打印 [REQ]/[RES] + 耗时）
2. `koaBody`（支持 multipart/form-data 上传）
3. `loggerMiddleware`（请求日志持久化）
4. CORS（允许 `Blade-Auth` 自定义头 + OPTIONS 预检返回 204）
5. `jwtMiddleware`（解析 Token 挂到 ctx）
6-9. `staticFiles` × 3 + `mount('/upload')`（HTML 模板 / 图标 / 日志 / 上传文件）
10-11. `/video` + `/mini-app` 静态资源挂载
12. `indexRouter.routes()` + `apiIndexRouter.routes()`
- 后续：`SPA fallback`（mini-app 优先，/yesong-admin 兜底）→ 404（返回「这里是无人之境」）
- 启动自愈：`main.ts` 端口占用时自动 `fuser -k` 强杀 + 重试 1 次

### 双 Token 机制
| Header | 来源 | 用途 |
|--------|------|------|
| `Authorization` | Basic + JWT（`Bearer` 前缀） | 主认证，兼容老 Basic Auth |
| `Blade-Auth` | 纯 JWT（无前缀） | 核心 Token，`jwtMiddleware` 主校验 |

- 前端 `api/request.ts` 自动注入两者，401 触发 `openLoginModal()` + 重试 1 次
- 后端 CORS 白名单必须放行 `Authorization` + `Blade-Auth`

### Controller 装饰器路由范式
- 使用 `koa-swagger-decorator`，Controller 用 `@Router` / `@Request` 装饰
- router 文件极简（5-15 行），三步走：`new SwaggerRouter` → `router.swagger()` → `router.applyRoute(Controller)`
- `router/index.ts` 显式 import 所有 18 个 router 模块，统一注册
- 导出 `isLegalRoute(method, path)` 用于非法请求拦截（在中间件层调用）

### admin 业务域地图（17 个 Controller）
| 模块 | Controller / Router | Schema | 功能 |
|------|------|--------|------|
| 用户体系 | User / UserProfile / AuthWeapp | user / userProfile / authWeapp | 用户、用户画像、微信登录 |
| 权限体系 | Role / Permission / Menu / DataPermission | role / permission / menu / rolePermission / dataPermission | RBAC |
| 业务功能 | Resume / Shop / Navigation / SystemPage / Decorate | resume / shop / navigation / customPage / systemPage | 简历、商店、导航、装修 |
| 工具类 | Tool / Upload / Icons / FakeApi / WeatherForGaode | - | 计算器/二维码/上传/图标库/Mock API/天气 |
| 日志 | Log | loginLog / operateLog / illegalRequest | 登录/操作/非法请求日志 |

### 前后端对接关键点
| 前端 | 后端 | 说明 |
|------|------|------|
| `api/request.ts` 401 → `openLoginModal()` | `middleware/jwtMiddleware` | JWT 鉴权失败弹登录窗 |
| `views/landing` | `controller/AuthWeapp` | 落地页 + 登录入口 |
| `@pkg/decoration` | `controller/Decorate` + `service/DecorateService` | 装修系统前后端联动 |
| `vite.config.ts` dev 代理 | `router/api-index.ts`（带 /api 前缀） | 前端 dev 走 Vite proxy，生产同源 |
| `composables/authFlow.tsx` | `controller/User` | 自动登录流程（401 重试 + 等待登录） |
| 登录态双轨：`useAuthStore` + `@pkg/core` 的 `useUserStore` | `middleware/jwtMiddleware` | 退出登录必须同步清两边 |

---

## 关键开发约定（必知）

### 1. 组件必须从公共包导入
```typescript
// ✅ 正确
import { Button, Modal } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'

// ❌ 禁止直接引用路径
import Button from '@pkg/ui/src/components/button/index.tsx'
```

### 2. 禁止行内样式
DOM 属性 `style="..."`、Vue `:style`、JSX `style={{...}}` 全部禁止。替代方式：用 `class` + `:deep()` 在 `.scss` 文件中控制。

### 3. CSS 变量（严禁硬编码）
颜色/阴影/圆角/间距/字号 **全部用 CSS 变量**，优先 `--ice-color-*`。禁止 `--tw-*`（Tailwind 内部变量）和自行发明 `--my-custom-color`。

### 4. reqToast API 请求提示
```typescript
// 成功不提示 ✅
reqToast({ showSuccess: false, errorMsg: '操作失败' })

// 成功提示 ✅
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })

// ❌ 禁止空字符串（会让 || 继续执行，显示响应 msg）
reqToast({ successMsg: '', errorMsg: '...' })
```

### 5. useSearchTable 列表接口
- **必须使用 `requestURL`**，**禁止** `customRequest` 包装 `api.getList()`
- 响应格式：`{ success, data: { records: T[], total, current, size } }`

### 6. 后端响应契约
统一 `{ code, success, msg, data }`，列表接口 `data` 必须含 `records/total/current/size`。

### 7. 测试文件存放
**所有测试文件必须放在 `.test/` 目录下**，禁止散落在源码目录。格式：`.test/<工作区>/<测试类型>/`。

### 8. 本地数据库禁止提交
`backend/apps/fileManagerServer/src/data/superutils.db` 为本地 SQLite 数据库，**禁止提交到 Git**。

### 9. 调试输出
当静态分析无法定位根因时，可临时加 `console.log` / `logger.info` 排查。**排查完成后必须移除调试代码**，不要提交到仓库。

---

## 文档与规范

- **Skills 规范**：`skills/INDEX.md` — AI 编码规范索引，覆盖需求 / 审查 / 实现 / 组件 / 样式 / 列表 / 接口 / Controller / Service / Swagger / 包开发 / 代码审查 / commit / bug 调查 等 19 个 skill
- **Agent 规则**：`AGENTS.md` — 项目入口规则，权威规范来源
- **提交规范**：格式 `type(scope): description`，type 为 feat/fix/docs/style/refactor/perf/test/build/ci/chore
- **文档产出**：放 `.docs/<月>-<日>/`（如 `.docs/06-15/`），使用 `skills/docs-convention/SKILL.md` 中的模板
