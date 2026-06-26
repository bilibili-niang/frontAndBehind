# AGENTS.md

> 本文件是**所有 AI 工具/CLI/IDE 读取的项目入口规则文件**。
> 详细规范在 `skills/` 目录下，**遇到任务前先读 `skills/INDEX.md` 找到对应 skill**。

---

## 0. 测试账号（AI 调试用）

| 环境 | 账号 | 密码 | 用途 |
|------|------|------|------|
| 本地开发 | `admin` | `123456` | 管理员，拥有所有权限 |
| 本地开发 | `guest` | `123456` | 测试访客，仅只读权限 |

**使用场景**：AI 调试前端页面、验证权限、测试登录流程时使用。无需询问用户，直接使用上述账号登录。

---

## 1. 项目定位（C 端）

- **面向 C 端（Consumer-facing）**：本项目所有前端界面均面向**最终消费者**（非企业/管理员/运营人员）
- **设计原则**：
  - 视觉吸引力 > 工程严谨（C 端用户体验优先于代码完美度）
  - 移动端优先（mobile-first），但桌面端也不能破
  - 动效丰富（hover / transition / animation 重要，**不要"突变"效果**）
  - 品牌一致性（色彩 / 字体 / 圆角 / 阴影 / 动效曲线统一）
- **不要套 B 端规则**：
  - 避免"表格密集、键盘操作优先"等企业后台思维
  - 避免"冷色调、灰底、低对比度"等企业风格
  - 避免"功能完整 > 体验流畅"的取舍
- **可参考风格**：现代 C 端 SaaS 消费产品（Notion / Linear / Raycast / 飞书 / 微信读书 / 小红书等）
- **技术影响**：
  - 所有交互元素必须有 hover / focus / active 过渡（0.2~0.3s 区间）
  - 视觉细节优先级高：圆角 6~8px、阴影柔和、主色光晕
  - Loading / 空状态 / 错误状态都要友好（文案 + 视觉双维度）
  - 暗色模式需作为一等公民设计，不能事后补丁
- **冲突判定**：当 skill 规范与 C 端体验冲突时，**以 C 端体验为准**（例：B 端可接受纯灰文字，C 端需要更柔和的 secondary 文本）

---

## 1. AI 工作流（必读）

1. **每次任务开始前**：读 `skills/INDEX.md`，根据当前任务加载对应 skill 的 `SKILL.md`
2. **如果当前任务没有匹配 skill**：必须**先问用户**确认意图，**不要自行编造规则**
3. **遇到不存在的规则**（项目没有强制要求但当前任务需要）：先**问用户**→ 用户确认后**输出新规则**→ 继续任务
4. **执行过程中遇到分歧**：以 AGENTS.md + `skills/` 体系为权威，AGENTS.md 没说清的，**问用户**
5. **加载规则时必须告知**：每次读取/加载了 AGENTS.md 某节或某个 skill 的 `SKILL.md` 时，**输出该规则/skill 的中文名称**，让用户明确知道当前正在依据哪些规则执行任务

---

## 2. 语言与边界

- 默认**中文**输出
- 本仓库包含三块独立工作区：`backend/`（后端）、`frontApps/`（Vue monorepo）、`mini-app/`（Taro monorepo）
- `frontApps/` 与 `mini-app/` 各自有 `pnpm-workspace.yaml`，**优先在各自目录执行命令**

---

## 3. 项目入口

| 工作区 | 主应用 | 入口 |
|--------|--------|------|
| Admin 后端 | `backend/apps/crossPlatformBackend`（`@pkg/koa-api`） | `src/main.ts`（先 `initDatabase()`） |
| 文件管理后端 | `backend/apps/fileManagerServer`（`@pkg/file-manager-server`） | - |
| 管理后台前端 | `frontApps/apps/admin`（`@pkg/admin`） | Vite dev |
| 文件管理前端 | `frontApps/apps/file-manager`（`@pkg/file-manager`） | Vite dev |
| 小程序 | `mini-app/apps/admin`（`@pkg/admin`） | Taro dev |

---

## 4. 常用命令

### 根目录
```bash
# Admin 项目
pnpm adminBackend:dev        # Admin 后端（Koa API）
pnpm adminBackend:prod       # Admin 后端生产构建
pnpm adminFront:dev          # Admin 前端
pnpm adminFront:build:test   # Admin 前端测试环境构建
pnpm adminFront:build:prod   # Admin 前端生产构建
pnpm adminMini:build:h5      # 小程序 H5 构建
pnpm adminMini:build:weapp   # 小程序微信端构建

# FileManager 项目
pnpm fileManagerBackend:dev   # 文件管理后端
pnpm fileManagerFront:dev     # 文件管理前端
pnpm fileManagerFront:build   # 文件管理前端构建

# 工具
pnpm api:test:all             # 全部 API 冒烟测试
```

### backend/
```bash
pnpm adminBackend:dev         # Admin 后端开发
pnpm adminBackend:lint        # Admin 后端 lint
pnpm adminBackend:typecheck   # Admin 后端类型检查
pnpm fileManagerBackend:dev   # 文件管理后端开发
```

### frontApps/apps/admin
```bash
pnpm dev          # 开发
pnpm build        # 构建
pnpm build-test   # 测试环境构建
pnpm type-check   # 类型检查
pnpm lint         # lint（自带 --fix，会直接修改文件）
```

### mini-app/apps/admin
```bash
pnpm dev:h5       # H5 开发
pnpm dev:weapp    # 微信小程序开发
```

---

## 5. CI 与部署注意

- 当前仓库**未统一配置根级 GitHub Actions**
- `frontApps/` 有 `.gitlab-ci.yml`，CI 使用 Node 18.20.5，需设置 `TAILWIND_DISABLE_OXIDE=1`
- `backend/apps/fileManagerServer/src/data/superutils.db` 为本地数据库，**禁止提交**

---

## 6. 前端核心规则（强约束）

### 6.1 组件分类与抽离

| 级别 | 存放位置 | 抽离阈值 |
|------|---------|---------|
| 基础 UI 组件（无业务） | `frontApps/packages/ui/src/components/` | 2+ 项目使用 |
| 业务通用组件 | `frontApps/packages/core/src/components/` | 3+ 页面使用 |
| 页面组件 | `apps/xxx/src/views/xxx/components/` | 不抽离 |

详细决策树见 `skills/component-extract/SKILL.md`。

### 6.2 组件库使用（三层架构）

**项目 UI 采用「底层 antd + 封装 ICE UI + 业务组件」三层架构**：

```
┌──────────────────────────────────────────────────────────┐
│  apps/admin/src/、apps/file-manager/src/    ← 业务代码    │
│  仅 import { Button } from '@pkg/ui'                     │
└──────────────────────────────────────────────────────────┘
                          ↓
┌──────────────────────────────────────────────────────────┐
│  @pkg/ui（ICE UI，二次封装层） ← 30+ 组件封装            │
│  CSS 前缀 ice-（通过 ConfigProvider 注入）                │
│  业务代码可见，禁止直接引用路径                           │
└──────────────────────────────────────────────────────────┘
                          ↓
┌──────────────────────────────────────────────────────────┐
│  packages/ant-design-vue/ ← 本地 fork 源码 ⛔ 不可删除   │
│  pnpm workspace 镜像机制，所有 import 解析到本地源码       │
│  仅 @pkg/ui 可引用，业务代码严禁直接 import               │
└──────────────────────────────────────────────────────────┘
```

**关键约定**：

- ✅ **业务代码必须从 `@pkg/ui` 导入**：`import { Button, Modal } from '@pkg/ui'`
- ✅ **CSS 前缀统一 `ice-`**：在 `BaseApp` 中通过 `<ConfigProvider prefixCls="ice-">` 全局注入
- ⛔ **禁止**业务代码直接 `import 'ant-design-vue'`（绕过封装层）
- ⛔ **禁止** `ant-` 前缀（底层 antd 残留，会破坏 ice- 前缀一致性）
- ⛔ **`packages/ant-design-vue/` 不可删除**：本地 fork 源码，二次封装依赖。删除会导致所有 `@pkg/ui` 组件构建失败

**正确的导入方式**：

```typescript
// ✅ 从封装层导入（推荐）
import { Button, Modal, message } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'

// ❌ 禁止直接引用 @pkg/ui 内部路径
import Button from '@pkg/ui/src/components/button/index.tsx'

// ❌ 禁止绕过封装层直接引用底层 antd
import { Button } from 'ant-design-vue'
```

**为什么有这个三层架构？**：
- **底层 antd（`packages/ant-design-vue/`）**：作为本地 fork 源码，方便二次封装时直接修改组件默认行为 / 样式 / API
- **封装层（`@pkg/ui`）**：统一前缀（`ice-`）、统一 API 风格、统一默认配置，业务代码与 antd 解耦
- **业务代码**：只面对封装层，未来 antd 升级只需更新封装层，业务代码零改动

详细规范见 `skills/vue-component-dev/SKILL.md`。

### 6.3 TSX/JSX 限制

- **支持 TSX** 写法，**禁止** `h()` 函数渲染 DOM
- **`.vue` 文件 `<script setup>` 中不支持 JSX**，vue-jsx 插件仅对 `.tsx` 生效
- JSX 配置必须抽到独立 `.tsx` 文件

### 6.4 文件结构

- 单文件 > 1000 行需抽离到 `当前页面/components/XXX/index.tsx`
- 页面私有组件：`components/<PascalName>/index.tsx`
- **禁止行内样式**（零容忍）：
  - DOM 属性：`style="..."`、Vue `:style`、JSX `style={{...}}`
  - 组件 API 样式属性同样禁止：`bodyStyle`、`listStyle`、`labelStyle`、`headerStyle` 等
  - 替代方式：用 `class` + `:deep()` 在 `.scss` 中控制子组件内部样式
- 统一 `class + scss/less`，样式写在 `index.scss`，不写在 Vue `<style>` 标签里

### 6.5 CSS 变量（强约束）

| 约束 | 说明 |
|------|------|
| **严禁硬编码** | 颜色/阴影/圆角/间距/字号 全部用 CSS 变量 |
| **优先 `--ice-color-*`** | 项目主变量体系 |
| **禁止** `--tw-*` | Tailwind 内部变量 |
| **禁止自行发明** | 如 `--my-custom-color` |
| **跨包 SCSS** | `$xxx` Sass 变量可能不可用，**优先** `var(--xxx)` |

**详细变量清单**与各场景推荐变量见 `skills/css-variable-reference/SKILL.md`、`skills/style-writing/SKILL.md`。

### 6.6 SearchTable 列表接口

- `useSearchTable` 列表接口**统一使用 `requestURL`**，**禁止** `customRequest` 包装 `api.getList()`
- 响应格式必须为：`{ success, data: { records: T[], total, current, size } }`
- 操作列统一使用 `useTableAction`，按钮样式 `icon + 文字` 或仅 `icon`，**禁止 emoji**

详见 `skills/use-search-table-modal/SKILL.md`。

### 6.7 API 请求处理

使用 `reqResolve` + `reqToast`：

```typescript
// 成功不提示
reqToast({ showSuccess: false, errorMsg: '操作失败' })

// 成功提示
reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })

// ❌ 禁止 successMsg: ''（空字符串会让 || 继续执行，反而显示响应 msg）
```

RESTful API 规范。详见 `skills/backend-response-contract/SKILL.md`。

---

## 7. 后端核心规则

### 7.1 分层（fileManagerServer）

```
Router → Controller → Service → Repository
```

- Router：仅路由声明、参数提取、调 Controller
- Controller：参数校验、调 Service、统一响应
- Service：业务编排、事务边界，**不依赖** `req/res`
- Repository：数据访问（SQL/分页/统计）
- **禁止在 Router/Controller 写 SQL**
- `services/databaseService.ts` **禁止新增业务逻辑**

### 7.2 响应契约

统一 `{ code, success, msg, data }`，列表接口 `data` 必须含 `records/total/current/size`，缺一不可。详见 `skills/backend-response-contract/SKILL.md`。

### 7.3 业务域（fileManagerServer）

- `file-index`：文件索引、分类查询、统计、清理
- `file-content-search`：内容索引、全文检索
- `history`：搜索历史、调试日志、开发错误日志、访问历史
- `tools`：计算器、二维码、倒计时
- `api-docs-mock`：API 文档与 mock 路由
- `app-config`：`window_state` / `app_config` / `file_open_config`

### 7.4 crossPlatformBackend（Admin 后端）

- 技术栈：Koa 2.x + Sequelize + MySQL
- 使用 `koa-swagger-decorator` 装饰器路由
- 中间件链顺序固定，详见 `CLAUDE.md` 的"后端中间件链"
- 双 Token 机制：`Authorization`（Basic + JWT）+ `Blade-Auth`（纯 JWT），前端自动注入

---

## 8. 公共包拆分

### backend/packages
- `@behind/common`：路径、分页、文件 IO、环境工具
- `@behind/utils`：全局错误处理等工具
- 业务语义代码（qrcode/countdown/mock）**禁止**进入通用包，**禁止**循环依赖

### frontApps/packages
- `@pkg/core`：useSearchTable / useTableAction / useModal / 路由注册 / 权限指令
- `@pkg/ui`：UI 组件包（ICE UI） / `@pkg/styles`：样式系统 / `@pkg/config`：配置 / `@pkg/utils`：工具
- `@pkg/jsf`：JSON Schema Form / `@pkg/resume`：简历 / `@pkg/debug`：调试 / `@pkg/file-utils`：文件工具
- `@pkg/decoration`：装修系统 / `@pkg/markdown`：Markdown 处理

### mini-app/packages
- `@pkg/core` / `@pkg/ui` / `@pkg/styles` / `@pkg/utils` / `@pkg/config` / `@pkg/deck` / `@pkg/survey` / `@pkg/shared`

详见 `skills/package-development/SKILL.md`。

---

## 9. 分页与字段兼容

- 分页结构：后端 `total/page/pageSize/totalPages/currentPage` ↔ 前端 `records/total/current/size`
- 文件实体字段保持一致：`id/name/path/extension/size/created_time/modified_time/accessed_time/hash/is_hidden/is_readonly/is_system/attributes`
- bool/time/json 序列化格式保持一致，**禁止同字段多格式输出**

---

## 10. 开发调试约定

### 10.1 测试文件存放

- **所有测试文件必须放在 `.test/` 目录下**，禁止散落在源码目录
- 目录结构：`.test/<工作区或模块>/<测试类型>/`
- 例：`.test/frontApps/unit/xxx.test.ts`、`.test/backend/e2e/xxx.spec.ts`
- **禁止**在 `src/`、`components/`、`views/` 等业务目录中放置测试文件

### 10.2 调试输出

当遇到以下情况时，可通过临时控制台输出 / 日志文件辅助排查：

- 运行时行为不符合预期（数据结构不确定、状态异常）
- 复杂 bug 静态分析无法定位根因
- 第三方库返回值格式不明确

**操作方式**：
1. 在关键位置添加 `console.log` / `logger.info` 输出变量值或结构
2. 或将调试信息写入临时日志文件（如项目根 `/tmp/debug.log`）
3. 执行后读取输出/日志，分析问题
4. **排查完成后必须移除调试代码**，不要提交到仓库

---

## 11. 环境变量

### backend/apps/crossPlatformBackend/.env（必需）
- `PORT`、`DATABASE_*`、`ADMIN_USER_*`、`WEAPP_*`

### frontApps/apps/admin/.env（可选）
- `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY`、`VITE_TINYMCE_API_KEY`、`VITE_APP_SCENE`、`VITE_APP_REQUEST_BASE_URL`

### mini-app/apps/admin/.env（可选）
- `TARO_APP_REQUEST_PROXY_TARGET`

---

## 12. 文档产出约定

- 文档放项目根：`.docs/<月>-<日>/`（如 `.docs/05-30/`）
- 文件名中文，**禁止**空格/下划线/括号
- **必须**用对应模板（见下方类型表）
- 详细写作指引与模板见 `skills/docs-convention/SKILL.md`

### 支持的文档类型

| 类型 | 触发场景 | 模板 |
|------|---------|------|
| **需求文档** | 新功能/新页面/大改 | `templates/requirement.md` |
| **设计文档** | 架构/技术选型/复杂逻辑 | `templates/design.md` |
| **改动记录** | 改完代码留痕（最常用） | `templates/change-log.md` |
| **bug 调查** | 复杂 bug 调查过程 | `templates/bug-investigation.md` |
| **实施记录** | 阶段性实施（重构/迁移/上线） | `templates/implementation.md` |
| **方案/调研** | 调研某项技术/库 | `templates/research.md` |

---

## 13. 项目 Skills 体系

**本项目所有 AI 编码/审查/调试指引存放于 `skills/` 目录**。

```
skills/
├── INDEX.md                       # 总目录（AI 每次任务前必读）
├── <skill-name>/
│   ├── SKILL.md                   # YAML frontmatter (name + description) + 中文规则
│   ├── examples/                  # 真实代码案例（好例 + 反例）
│   ├── templates/                 # 模板文件
│   └── references/                # 引用文档
```

### Skills 索引

| Skill | 触发关键词 | 必读任务 |
|-------|-----------|---------|
| `docs-convention` | 写文档/改文档/补文档/.docs/ | 写任何 `.docs/` 文档之前 |
| `requirement-writing` | 写需求/新功能文档/PRD | 写 `.docs/<月-日>/需求.md` 之前 |
| `requirement-review` | 审查需求/需求评审 | 编码前 |
| `implementation-guide` | 开发/实现/做需求 | 编码之前 |
| `vue-component-dev` | 新建组件/抽组件 | 创建/抽离 .tsx 组件 |
| `style-writing` | 写 .scss/.css | 涉及颜色/阴影/圆角时 |
| `css-variable-reference` | 查变量/颜色值/阴影值 | 查具体变量值 |
| `use-search-table-modal` | 列表/弹窗/useSearchTable | 列表查询+弹层 |
| `backend-response-contract` | 接口响应/分页协议 | 新增/修改 API |
| `backend-controller-dev` | 写接口/controller/路由处理 | 后端 Controller 开发 |
| `backend-dto-dev` | 写DTO/定义类型/请求体验证 | 后端 DTO 定义 |
| `backend-service-dev` | 写service/业务逻辑/service层 | 后端 Service 层 |
| `backend-swagger-doc` | swagger/接口文档/tags分组 | Swagger 文档编写 |
| `component-extract` | 抽组件/复用/公共化 | 决定是否抽组件 |
| `package-development` | 建包/修改 @pkg | 创建/修改 packages/* |
| `code-review-checklist` | 审查代码/提交前/review | commit/MR 前自检 |
| `commit-message` | 提交/commit | git commit 前 |
| `bug-investigation` | 这个 bug/复现/为什么报错 | 复杂 bug 调查 |
| `ide-compatibility` | Trae 报错/Claude 报错 | 工具平台问题 |
| `glassmorphism-dev` | 毛玻璃/磨砂/backdrop-filter/Glass | 磨砂玻璃拟态效果开发 |

---

## 14. 工具兼容（Trae / Claude Code）

| AI 工具 | 项目 skills 默认扫描 | 需配置 |
|---------|---------------------|--------|
| **Trae** | `.opencode/skills/`、`.trae/skills/` | **不扫描 `skills/`**，需在 `.trae/settings.json` 配置 |
| **Claude Code CLI** | `.claude/skills/` | **不扫描 `skills/`**，需在 `.claude/settings.json` `additionalDirectories` |
| OpenCode | `.opencode/skills/`、`.agents/skills/` | 自动 |
| GitHub Copilot | `.github/skills/` | 不支持本项目 `skills/` |

**SKILL.md 规范**：
- frontmatter **仅使用 `name` + `description` 两个字段**（其他字段仅 Claude 支持，避免使用）
- `name`：1-64 字符，kebab-case
- `description`：1-200 字符，**必须含 WHAT + WHEN**，AI 据此自动触发

详细见 `skills/ide-compatibility/SKILL.md`。
