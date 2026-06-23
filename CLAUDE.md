# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **权威来源**：`AGENTS.md`（所有规则）、`skills/INDEX.md`（任务匹配）。本文件仅保留独有速查内容。

---

## 1. 项目定位

**全栈 Monorepo**：智能简历制作平台（front-and-behind），含 `backend/`（Koa+Express）、`frontApps/`（Vue 3）、`mini-app/`（Taro）三大工作区。

**C 端优先**（非 B 端）：视觉吸引力 > 工程严谨，移动端优先，动效丰富，暗色模式一等公民。当 skill 规范与 C 端体验冲突时，**以 C 端为准**。

### 顶层目录

| 目录 | 用途 |
|------|------|
| `backend/` | 后端 Monorepo（`apps/crossPlatformBackend` + `apps/fileManagerServer`） |
| `frontApps/` | 管理后台 + 文件管理器前端 Monorepo |
| `mini-app/` | 微信小程序 Monorepo |
| `skills/` | AI 编码规范（19 个 skill） |
| `AGENTS.md` | AI 入口规则（权威） |
| `.docs/<月-日>/` | 开发文档产出目录 |
| `.test/<工作区>/` | 测试文件专用目录 |
| `_bmad/`、`_workspace/`、`deployee/`、`example/` | AI/部署/示例辅助目录，按需查阅 |

---

## 2. AI 工作流（每次任务必走）

1. **读 `skills/INDEX.md`** → 匹配当前任务到对应 skill 的 `SKILL.md`
2. **找不到匹配** → 先问用户，不要自行编造规则
3. **AGENTS.md 未说清** → 问用户后输出新规则再继续
4. **加载规则时输出中文名称**，让用户明确依据

---

## 3. 常用命令

### 根目录一键入口

```bash
pnpm adminBackend:dev / :prod / :test      # Admin 后端
pnpm adminFront:dev / :build:test / :build:prod  # Admin 前端
pnpm fileManagerBackend:dev / fileManagerFront:dev  # 文件管理
pnpm adminMini:build:h5 / :build:weapp      # 小程序
pnpm api:test:all                           # API 冒烟测试
```

### 独立工作区

```bash
cd backend && pnpm adminBackend:dev / lint / typecheck
cd frontApps/apps/admin && pnpm dev / build / type-check / lint
cd mini-app/apps/admin && pnpm dev:h5 / dev:weapp
```

**环境**：Node.js >= 18，pnpm@10.13.1

---

## 4. 架构速查（admin 核心）

### 后端双应用（独立）

| 应用 | 路径 | 技术栈 |
|------|------|--------|
| Admin 后端 | `backend/apps/crossPlatformBackend` | Koa 2.x + Sequelize（`koa-swagger-decorator` 装饰器路由） |
| 文件管理后端 | `backend/apps/fileManagerServer` | Express + Sequelize（4 层架构） |

**分层（crossPlatformBackend）**：`controller/ → service/ → repository/`，Schema 在 `schema/`，中间件 12 个链见源码 `app/index.ts`。

**分层（fileManagerServer）**：**严格** `Router → Controller → Service → Repository`，禁止在 Router/Controller 写 SQL，`services/databaseService.ts` 禁止新增业务逻辑。

### 前端包结构（frontApps）

```
apps/{admin,file-manager}            # 主应用
packages/{core,ui,styles,utils,config}  # 公共基础
packages/{jsf,resume,decoration,file-utils,debug,markdown}  # 业务
```

- **`@pkg/core`**：`useSearchTable` / `useTableAction` / `useModal` / 路由注册 / 权限指令
- **`@pkg/ui`**：ICE UI，**CSS 前缀 `ice-`**，**禁用 `ant-` 前缀**
- **`@pkg/decoration`**：装修系统，`main.ts` 调用 `registerDecorationActions()`

### 双 Token 机制（admin）

| Header | 格式 | 用途 |
|--------|------|------|
| `Authorization` | Basic + `Bearer JWT` | 主认证（兼容老 Basic Auth） |
| `Blade-Auth` | 纯 JWT（无前缀） | 核心 Token，`jwtMiddleware` 主校验 |

前端 `api/request.ts` 自动注入两者；401 → `openLoginModal()` + 重试 1 次。

### admin 后端业务域（17 个 Controller）

用户体系（User/UserProfile/AuthWeapp）/ 权限体系（Role/Permission/Menu/DataPermission）/ 业务功能（Resume/Shop/Navigation/SystemPage/Decorate）/ 工具（Tool/Upload/Icons/FakeApi/WeatherForGaode）/ 日志（Log）。

---

## 5. 关键开发约定（强约束）

### 5.1 组件分类与抽离决策

| 级别 | 位置 | 阈值 |
|------|------|------|
| 基础 UI（无业务） | `packages/ui/src/components/` | 2+ 项目使用 |
| 业务通用 | `packages/core/src/components/` | 3+ 页面使用 |
| 页面私有 | `apps/xxx/src/views/xxx/components/<PascalName>/` | 不抽离 |

**强制规则**：
- 组件名 PascalCase，**禁止** kebab-case 标签
- 单文件 > 1000 行必须抽离
- **从公共包导入**：`import { Button } from '@pkg/ui'`（**禁止** `@pkg/ui/src/...` 深路径）
- 优先 TSX 写法（`.tsx`），`.vue` 的 `<script setup>` 不支持 JSX

### 5.2 样式（强约束）

- 样式独立 `.scss`，**禁止** Vue `<style>` 内联
- 文件结构：`<PascalName>/index.tsx` + `<PascalName>/index.scss`
- **CSS 变量优先 `--ice-color-*`**，禁止 `--tw-*`、禁止自造 `--my-custom-color`
- **禁止行内样式**：`style="..."`、`:style="..."`、JSX `style={{...}}`、组件 `bodyStyle`/`headerStyle` 等
- **禁止 ant- 前缀**（Ant Design 风格），统一 ice-

### 5.3 API 请求与响应

```typescript
// ✅ 成功不提示
reqToast({ showSuccess: false, errorMsg: '操作失败' })
// ✅ 成功提示
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })
// ❌ 禁止 successMsg: ''（空字符串让 || 继续执行，会显示响应 msg）
```

- `useSearchTable` **必须用 `requestURL`**，禁止 `customRequest` 包装
- 响应统一 `{ code, success, msg, data }`；列表 `data` 必须含 `records/total/current/size`

### 5.4 测试与数据库

- 测试文件**统一放 `.test/<工作区>/<测试类型>/`**，**禁止**散落在源码
- `backend/apps/fileManagerServer/src/data/superutils.db` 本地 SQLite **禁止提交**

### 5.5 调试输出

静态分析无法定位时，可临时 `console.log` / `logger.info` / `/tmp/debug.log`。**排查完必须移除**，不要提交。

---

## 6. SuperUtils Agent 团队

通过 `superutils-orchestrator` 编排器启动 `backend-dev` + `frontend-dev` 双代理协作。触发词：「团队启动 / 帮我建团队 / 启动开发 / 修复 bug / 重构」等。

---

## 7. 文档与提交

- **文档**：`.docs/<月-日>/`（如 `.docs/06-23/`），用 `skills/docs-convention/SKILL.md` 模板
- **提交格式**：`type(scope): description`（feat/fix/docs/style/refactor/perf/test/build/ci/chore），正文 `- ` 列表
- **Skills 全景**：需求 / 审查 / 实现 / 组件 / 样式 / 列表 / 接口 / Controller / Service / Swagger / 包开发 / 代码审查 / commit / bug 调查 等 19 个
