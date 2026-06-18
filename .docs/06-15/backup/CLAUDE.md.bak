# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

本仓库是 **front-and-behind** 多端 Monorepo 项目，包含前端管理后台、后端服务、小程序三个独立工作区。

**三端架构**：
- **admin/**：Vue 3 Monorepo（管理后台 + 文件管理应用）
- **backend/**：Node.js Monorepo（Koa API + File Manager Server）
- **mini-app/**：Taro Monorepo（微信小程序）

**技术栈**：
- 前端：Vue 3 + Vite + TypeScript + Pinia + Vuetify + Ant Design Vue
- 后端：Koa / Express + Sequelize + MySQL / SQLite
- 小程序：Taro

## 常用命令

```bash
# 根目录快捷命令
pnpm backend:dev              # 启动 Koa 后端 (koa-api)
pnpm backend:prod             # 生产环境后端
pnpm admin:dev                # 启动管理后台 (apps/admin)
pnpm admin:build:test         # 构建测试版本
pnpm admin:build:prod         # 构建生产版本
pnpm file-manager:dev        # 启动文件管理应用
pnpm file-manager:build       # 构建文件管理

# 各工作区详细命令
cd backend/apps/koa-api && pnpm dev|lint|typecheck|test|build|db:migrate|db:seed
cd backend/apps/file-manager-server && pnpm dev|build|test:api
cd admin/apps/admin && pnpm dev|build|type-check|test:unit|lint
cd admin/apps/file-manager && pnpm dev|build
cd mini-app/apps/yesong && pnpm dev:weapp|dev:h5
```

## 目录结构

```
apiTemp/
├── admin/                         # Vue Monorepo（前端）
│   ├── apps/
│   │   ├── admin/                 # 主应用（@pkg/admin）
│   │   └── file-manager/          # 文件管理子应用（@pkg/file-manager）
│   ├── packages/                  # 共享包
│   │   ├── @pkg/core/            # 核心功能包（useSearchTable/useTableAction）
│   │   ├── @pkg/ui/              # UI 组件包
│   │   ├── @pkg/config/          # 配置包
│   │   └── ...
│   └── pnpm-workspace.yaml
├── backend/                        # Node.js Monorepo（后端）
│   ├── apps/
│   │   ├── koa-api/              # Koa 主后端（Sequelize + MySQL）
│   │   └── file-manager-server/  # 文件管理本地服务端（sql.js SQLite）
│   ├── packages/
│   │   ├── @behind/common/       # 路径、分页、文件 IO、环境工具
│   │   ├── @behind/db-core/      # 连接池、query/execute/transaction
│   │   └── @behind/db-query-kit/ # where 构建、分页 helper
│   └── pnpm-workspace.yaml
├── mini-app/                       # Taro Monorepo（小程序）
│   └── apps/yesong/
├── .docs/                          # 文档输出目录
└── tools/                           # 工具脚本
```

## 核心架构

### 后端分层（file-manager-server）

**必须遵循**：`Router -> Controller -> Service -> Repository`

| 层级 | 职责 |
|------|------|
| Router | 路由声明、参数提取、调用 Controller |
| Controller | 参数校验、调用 Service、统一响应 |
| Service | 业务编排与事务边界，不依赖 req/res |
| Repository | 数据访问（SQL/分页/统计） |

**禁止**：Router/Controller 写 SQL，`services/databaseService.ts` 新增业务逻辑。

### 业务域拆分（file-manager-server）

| 域 | 说明 |
|---|------|
| `file-index` | 文件索引、分类查询、统计、清理 |
| `file-content-search` | 内容索引、全文检索 |
| `history` | 搜索历史、调试日志、开发错误日志、访问历史 |
| `tools` | 计算器、二维码、倒计时 |
| `api-docs-mock` | API 文档与 mock 路由 |
| `app-config` | window_state、app_config、file_open_config |

### 数据库

- **koa-api**：MySQL + Sequelize（`backend/apps/koa-api`）
- **file-manager-server**：sql.js SQLite（`backend/apps/file-manager-server/src/data/superutils.db`，禁止提交）
- 分页结构统一：`total/page/pageSize/totalPages/currentPage`

## 前端开发规范

### 接口开发规范

接口应该封装在 api/业务名/index.ts中,ts类型放在api/业务名/types.ts中

### SearchTable 列表接口规范

`useSearchTable` 的列表接口**统一使用 `requestURL`**，响应格式必须满足：

```typescript
{
  success: true,
  data: {
    records: T[],     // 数据列表
    total: number,   // 总数
    current: number,  // 当前页
    size: number     // 每页大小
  }
}
```

**禁止**使用 `customRequest` 包装 `api.getList()`，直接用 `requestURL` 即可。

### SearchTable 操作列规范

- 操作列表统一使用 `useTableAction`，按钮样式：`icon + 文字` 或仅 `icon`
- 禁止使用 emoji 作为操作按钮图标
- 请求地址一般使用 `requestURL`，特殊情况才使用自定义请求

### 组件规范

- 页面/单个组件放在页面目录：`components/<PascalName>/index.tsx`
- 前端支持 TSX 写法，可在组件中使用 JSX
- 组件中常量、方法都需要完整的文档注释,这个一定要用
- 需要调用方法时，先检查是否有公共可用方法（项目中 + `admin/packages` 中）
- 如果没有，再考虑该逻辑是否需要抽离解耦
- 单个文件超过一千行就要抽离,可以抽离在 当前页面/components/XXX/index.tsx 中

### JSX 在 .vue 中的限制

**.vue 文件的 `<script setup>` 中不支持 JSX**，即使项目已配置 `@vitejs/plugin-vue-jsx`。vue-jsx 插件只对 `.tsx` 文件生效。

**解决方案**：JSX 配置必须抽到独立的 `.tsx` 文件

```
src/views/ClipboardHistory/
├── index.vue           # 页面入口，导入 TSX 组件
├── index.scss
└── ClipboardTable.tsx   # SuperTable JSX 配置
```

### 样式规范

- **禁止行内样式**：`style="..."`、`:style`、JSX `style={{...}}`
- 统一使用 `class + scss/less`
- 组件样式写在 `index.scss`，不写在 Vue 的 `<style>` 标签里
- 样式绝不能 var(--ice-heading-color, rgba(0, 0, 0, 0.85)) 这样写, 不要考虑兜底变量,变量都是存在的,不确定的就在项目中搜索样式变量来使用
- 样式连接符不能使用 _ ,写样式时不能使用缩写,例如 &.btn 这样是不对的,可读性不好
### API 请求规范

使用 `reqResolve` + `reqToast` 处理所有 API 请求：

```typescript
// ✅ 成功不提示（正确）
reqToast({ showSuccess: false, errorMsg: '操作失败' })

// ✅ 成功提示（正确）
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })

// ❌ 错误写法（不要用）
reqToast({ successMsg: '', errorMsg: '...' })
```

> 注意：空字符串会让 `||` 继续执行，反而显示响应 msg

## 环境变量

### backend/apps/koa-api/.env（必需）
```
PORT, DATABASE_NAME, DATABASE_HOST, DATABASE_PORT, USER_NAME, DATABASE_PASSWORD
ADMIN_USER_NAME, ADMIN_USER_PASSWORD, WEAPP_APPID, WEAPP_SECRET
```

### admin/apps/admin/.env（可选）
```
VITE_APP_NAME, VITE_APP_PROXY_TARGET, VITE_TENCENT_MAP_KEY
VITE_TINYMCE_API_KEY, VITE_APP_SCENE, VITE_APP_REQUEST_BASE_URL
```

## 文档约定

- 文档放在项目根目录：`.docs/<月>-<日>/`（如 `.docs/05-30/`）
- 文档文件名使用中文
- 需写明：需求、改动文件、关键代码位置、改动作用、风险与验证方式

## 提交前验证

- 涉及接口时，至少进行一次冒烟验证
- 按 workspace 就近执行命令，避免跨工作区混跑

## Git 提交规范

使用 conventional commits 格式：

```
type(scope): description

- 变更内容1
- 变更内容2
```

### type 类型

| type | 说明 |
|------|------|
| feat | 新功能 |
| fix | bug 修复 |
| docs | 文档变更 |
| style | 代码格式 |
| refactor | 重构 |
| perf | 性能优化 |
| test | 测试相关 |
| build | 构建相关 |
| ci | CI 配置 |
| chore | 其他变更 |

### 前后端开发规范

- 接口的开发和调用都必须遵循restfulAPI规范
