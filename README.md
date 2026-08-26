# 🚀 智能简历制作平台 | Resume Builder (SuperUtils)

> 面向 C 端求职者的全栈简历制作 Monorepo（**front-and-behind**）。
>
> 视觉吸引力 > 工程严谨 · 移动端优先 · 暗色模式一等公民

[![Vue 3](https://img.shields.io/badge/Vue-3.3+-green.svg)](https://vuejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-orange.svg)](https://nodejs.org/)
[![Koa](https://img.shields.io/badge/Koa-2.x-red.svg)](https://koajs.com/)
[![pnpm](https://img.shields.io/badge/pnpm-10.13.1-yellow.svg)](https://pnpm.io/)

---

## 📖 项目简介

SuperUtils 是一个面向 C 端求职者的全栈简历制作平台，包含三块独立工作区：

- **`backend/`** —— Koa + Sequelize 全栈后端（双应用，均 Koa 2.x）
- **`frontApps/`** —— Vue 3 + Vite + Pinia 管理后台（Monorepo）
- **`mini-app/`** —— Taro 微信小程序

**项目愿景**：打造一个简洁高效、视觉吸引力强的简历制作工具，帮助求职者快速创建专业简历。

---

## ✨ 当前功能

| 功能模块 | 状态 | 说明 |
|---------|------|------|
| 在线简历编辑 | ✅ 已完成 | 支持多模块内容编辑 |
| 模板系统 | ✅ 已完成 | 多种简历模板可选 |
| 用户系统 | ✅ 已完成 | 注册、登录、JWT 认证 |
| 权限管理 | ✅ 已完成 | RBAC 角色权限控制 |
| 数据持久化 | ✅ 已完成 | 云端保存简历数据 |
| PDF/图片导出 | 🚧 开发中 | 简历导出 |
| 微信小程序 | 🚧 开发中 | 移动端简历编辑 |
| AI 简历优化 | 📋 规划中 | 智能简历优化建议 |

---

## 🛠 技术栈

### 后端
- **运行环境**：Node.js >= 18
- **Admin 后端**（`backend/apps/crossPlatformBackend`）：Koa 2.x + Sequelize + MySQL
- **文件管理后端**（`backend/apps/fileManagerServer`）：Koa 2.x + **koa-swagger-decorator** + Sequelize + **MySQL**（`FM_DB_*`，不是 SQLite/sql.js）
- **缓存**：Redis（可选）
- **日志**：log4js
- **API 文档**：Swagger / OpenAPI（`/swagger-html`）

### 前端（`frontApps/`）
- **框架**：Vue 3 + TypeScript + Composition API
- **构建工具**：Vite 5
- **UI 组件库**：**ICE UI**（`@pkg/ui`，CSS 前缀 `ice-`）
- **样式**：SCSS + CSS 变量体系
- **状态管理**：Pinia
- **路由**：Vue Router 4
- **包管理**：pnpm workspace

### 小程序（`mini-app/`）
- **框架**：Taro 3（多端统一）
- **目标**：微信小程序 / H5

---

## 📁 项目结构

```
front-and-behind/
├── AGENTS.md                   # ⭐ AI 入口规则（权威）
├── CLAUDE.md                   # Claude Code 速查
├── README.md                   # 本文件
├── package.json                # 根 package.json + 快捷命令
├── backend/                    # 后端 Monorepo
│   ├── apps/
│   │   ├── crossPlatformBackend/   # Admin 后端（Koa + 装饰器路由）
│   │   └── fileManagerServer/      # 文件管理后端（Koa + koa-swagger-decorator + MySQL + 严格分层）
│   └── packages/
│       ├── shared/                  # 通用工具
│       └── utils/                   # 全局错误处理等
├── frontApps/                  # 前端 Monorepo
│   ├── apps/
│   │   ├── admin/                   # 管理后台主应用
│   │   └── file-manager/            # 文件管理前端
│   └── packages/
│       ├── core/                    # useSearchTable / useTableAction / useModal
│       ├── ui/                      # ICE UI 组件库（@pkg/ui）
│       ├── styles/                  # 样式系统
│       ├── utils/                   # 工具函数
│       ├── config/                  # 通用配置
│       ├── jsf/                     # JSON Schema Form
│       ├── resume/                  # 简历相关组件
│       ├── decoration/              # 装修系统
│       ├── file-utils/              # 文件工具
│       ├── debug/                   # 调试工具
│       └── markdown/                # Markdown 处理
├── mini-app/                   # 小程序 Monorepo
│   ├── apps/admin/                  # 小程序主应用
│   └── packages/
│       ├── core/  ui/  styles/  utils/  config/
│       ├── deck/                    # 卡片相关
│       ├── survey/                  # 问卷相关
│       └── shared/                  # 共享代码
├── skills/                     # 项目级 AI skills（29 个，INDEX.md 已落后 2 个）
│   └── INDEX.md                    # skills 总目录
├── .claude/                    # Claude Code 项目配置
│   ├── PROJECT_RULES.md
│   └── skills/bmad-*/              # BMAD agent 集成（12 个 skill）
├── _bmad/                      # BMAD 框架（v6.0.0-Beta.5）
├── .docs/                      # 项目文档（按日期分组）
├── .test/                      # 测试文件（按工作区分组）
└── example/                    # 示例/参考项目（不可修改）
```

---

## 🚀 快速开始

### 环境要求

- **Node.js** >= 18
- **pnpm** >= 10.13.1（项目强制）
- **MySQL** >= 8.0（Admin 后端需要）
- **Redis**（可选）

### 1. 安装依赖

```bash
pnpm install
```

### 2. 启动开发服务

#### 启动 Admin 后端 + 前端 + 小程序（最常用）

```bash
# 根目录快捷命令
pnpm start:admin:backend   # 启动 Admin 后端（Koa）
pnpm start:admin:front     # 启动 Admin 前端（Vite dev）
pnpm start:admin:mini      # 启动小程序 H5 构建
pnpm start:fileManager:backend  # 启动文件管理后端
pnpm start:fileManager:front    # 启动文件管理前端
```

#### 详细命令（按工作区）

```bash
# Admin 后端（Koa）
pnpm adminBackend:dev

# Admin 前端
pnpm adminFront:dev

# 文件管理后端（Koa）
pnpm fileManagerBackend:dev

# 文件管理前端
pnpm fileManagerFront:dev

# 小程序 H5 构建
pnpm adminMini:build:h5

# 小程序微信端构建
pnpm adminMini:build:weapp
```

### 3. 访问应用

| 应用 | 地址 |
|------|------|
| Admin 后端 API | http://localhost:30033（`.env` 默认） |
| Admin 后端 Swagger | http://localhost:30033/swagger-html |
| **Admin 前端** | **http://localhost:3300** |
| 文件管理后端 | http://localhost:**30999**（默认，可被 `.env` 中 `PORT` 覆盖） |
| 文件管理前端 | http://localhost:5174（默认） |

### 4. API 冒烟测试

```bash
pnpm api:test:all
```

---

## 📚 文档体系

### 项目内文档

| 路径 | 说明 |
|------|------|
| `AGENTS.md` | ⭐ **权威**：AI 入口规则、所有开发规范 |
| `CLAUDE.md` | Claude Code 速查子集 |
| `.docs/<月-日>/` | 按日期的开发文档 |
| `skills/INDEX.md` | 29 个项目 skills 总目录（INDEX.md 当前仅列 27，缺 ai-development-requirement / component-development-guide） |
| `.claude/PROJECT_RULES.md` | SuperUtils 详细规则 |
| `_bmad/` | BMAD 框架（10 个 agent + 26 个 workflow） |

### AI 工作流

**编码前**：
1. 读 `AGENTS.md`（必读）
2. 读 `skills/INDEX.md` 找到对应 skill
3. 加载对应 `SKILL.md`

**需求分析 / 架构设计**：
- 使用 BMAD agents（`.claude/skills/bmad-*`）
- 如 `/bmad-pm`、`/bmad-architect`

---

## 🎨 设计原则（C 端）

> 详见 `AGENTS.md` 第 0 节

- **视觉吸引力 > 工程严谨**（C 端用户体验优先）
- **移动端优先**（mobile-first），但桌面端不能破
- **动效丰富**：hover / transition / animation（0.2~0.3s 过渡，不要突变）
- **暗色模式一等公民**（不能事后补丁）
- **品牌一致性**：色彩 / 字体 / 圆角 / 阴影 / 动效曲线统一
- **禁止 Tailwind**：项目用 ICE UI + CSS 变量 + SCSS

---

## 🧪 测试与质量

```bash
# API 冒烟测试
pnpm api:test:all

# 测试文件位置
.test/backend/crossPlatformBackend/    # 后端测试
.test/frontApps/unit/                  # 前端单元测试
```

**禁止**：测试文件散落在源码目录（`src/`、`components/`、`views/` 等）。

---

## 📝 开发规范

### 提交信息格式（conventional commits）

```
type(scope1,scope2): description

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

### 分支管理

- `master` —— 主分支
- `feature-*` —— 功能分支
- `fix-*` —— 修复分支

---

## 🗓 开发路线图

### 第一阶段：基础功能 ✅
- [x] 简历编辑器
- [x] 用户系统
- [x] 模板系统
- [x] 数据持久化

### 第二阶段：权限系统 ✅
- [x] RBAC 权限控制
- [x] 角色管理
- [x] 菜单权限
- [x] 数据权限

### 第三阶段：导出功能 🚧
- [ ] PDF 导出
- [ ] 图片导出
- [ ] Word 导出

### 第四阶段：多端适配 🚧
- [x] 微信小程序（基础）
- [ ] 移动端适配完善

### 第五阶段：高级功能 📋
- [ ] AI 简历优化建议
- [ ] 简历评分系统
- [ ] 模板市场

---

## 🤝 贡献指南

1. 创建你的功能分支（`git checkout -b feature/AmazingFeature`）
2. 按 `AGENTS.md` + `skills/` 体系开发
3. 写测试（统一放 `.test/` 目录）
4. 生成 commit 信息（**不直接提交**）
5. 发起 Pull Request

---

## 📄 许可证

本项目基于 ISC 许可证开源。

---

## 🙏 致谢

感谢所有为本项目做出贡献的开发者！

---

**维护者**：Icestone
**最后更新**：2026-06-24