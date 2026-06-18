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
cd mini-app/apps/yesong && pnpm dev:h5          # 小程序 H5

# 测试
pnpm api:test:all        # API 冒烟测试
cd backend && pnpm adminBackend:typecheck  # 后端类型检查
cd frontApps/apps/admin && pnpm type-check # 前端类型检查
```

### 环境要求
- Node.js >= 18
- pnpm >= 8（使用 `pnpm@10.13.1`）

---

## 架构概览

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
├── apps/yesong/    # 小程序主应用 (@pkg/yesong)
└── packages/
    ├── core/ / ui/ / styles / utils / config /
    ├── deck/         # 幻灯片
    ├── survey/       # 问卷
    └── shared/       # 跨端共享
```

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

---

## 文档与规范

- **Skills 规范**：`skills/INDEX.md` — 所有 AI 编码规范索引
- **Agent 规则**：`AGENTS.md` — 项目入口规则，权威规范来源
- **提交规范**：格式 `type(scope): description`，type 为 feat/fix/docs/style/refactor/perf/test/build/ci/chore
- **文档产出**：放 `.docs/<月>-<日>/`（如 `.docs/06-15/`），使用 `skills/docs-convention/SKILL.md` 中的模板
