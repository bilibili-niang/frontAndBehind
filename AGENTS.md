# AGENTS.md

## 语言与边界
- 默认用中文输出。
- 本仓库包含三块独立工作区：`backend/`（后端）、`admin/`（Vue monorepo）、`mini-app/`（Taro monorepo）。
- `admin/` 与 `mini-app/` 各自有 `pnpm-workspace.yaml`，优先在各自目录执行命令。

## 真实入口
- 后端入口：`backend/apps/koa-api/src/main.ts`。启动先执行 `initDatabase()`，失败会 `process.exit(1)`。
- 管理后台主应用：`admin/apps/admin`（`@pkg/admin`）。
- 文件管理子应用：`admin/apps/file-manager`（`@pkg/file-manager`）。
- 文件管理本地服务端：`backend/apps/file-manager-server`。
- 小程序主应用：`mini-app/apps/yesong`（`@pkg/yesong`）。

## 常用命令
### 根目录快捷命令
- `pnpm backend:dev`
- `pnpm backend:prod`
- `pnpm admin:dev`
- `pnpm admin:build:test`
- `pnpm admin:build:prod`
- `pnpm file-manager:dev`
- `pnpm file-manager:build`
- `pnpm api:test:all` — 运行全部 API 冒烟测试

### backend/apps/koa-api
- `pnpm dev` / `pnpm prod` / `pnpm build` / `pnpm lint` / `pnpm typecheck` / `pnpm test`
- `pnpm db:migrate` / `pnpm db:seed`
- `test:e2e` / `test:smoke` 依赖 `.env` 与已运行服务。

### admin/apps/admin
- `pnpm dev` / `pnpm build` / `pnpm build-test` / `pnpm type-check` / `pnpm test:unit`
- `pnpm lint` 自带 `--fix`，会直接修改文件。

### admin/apps/file-manager
- `pnpm fileManage:dev` / `pnpm fileManage:dev:electron` / `pnpm build`

### backend/apps/file-manager-server
- `pnpm fileManagerDev` / `pnpm build` / `pnpm test:api`

### mini-app
- 根目录仅提供：`build:yesong:h5`、`build:yesong:weapp`。
- 日常开发请在 `mini-app/apps/yesong` 执行：`pnpm dev:weapp` 或 `pnpm dev:h5`。

## CI 与部署注意
- 当前仓库未统一配置根级 GitHub Actions。
- `admin/.gitlab-ci.yml` 仅在 `test` 分支触发，且仅 `apps/admin/**` 或 `packages/**` 变更时执行。
- `admin` 测试构建脚本为 `admin/.gitlab-ci-test.sh`，CI 使用 Node 18.20.5，需设置 `TAILWIND_DISABLE_OXIDE=1`。
- `backend/apps/file-manager-server/src/data/superutils.db` 为本地数据库文件，禁止提交。

## 前端组件与样式约定
- 页面私有组件放在页面目录：`components/<PascalName>/index.tsx`。
- 前端支持 TSX 写法，**禁止**使用 h 函数渲染 DOM。
- `.vue` 文件的 `<script setup>` 中**不支持 JSX**，vue-jsx 插件只对 `.tsx` 生效。JSX 配置必须抽到独立 `.tsx` 文件。
- 单文件超过 1000 行需抽离到 `当前页面/components/XXX/index.tsx`。
- 禁止行内样式：`style="..."`、`:style`、JSX `style={{...}}`。
- 统一使用 `class + scss/less`，组件样式写在 `index.scss`，不写在 Vue `<style>` 标签里。

### CSS 变量使用规范

#### 变量分类与优先级
项目运行时存在多套 CSS 自定义属性，按以下优先级选用：

| 优先级 | 前缀 | 用途 | 示例 |
|--------|------|------|------|
| **P0** | `--color-*` | 文本颜色、边框、基础色板 | `--color-text-base`, `--color-border-base` |
| **P0** | `--ice-color-*` | ICE UI 组件库颜色（背景/主色/危险色） | `--ice-color-bg-200`, `--ice-color-primary` |
| **P1** | `--ui-*` | UI 组件专用（背景/边框/阴影/glass效果） | `--ui-bg`, `--ui-border-color`, `--ui-glass-shadow` |
| **P1** | `--radius-*` | 圆角 | `--radius-sm`, `--radius-lg` |
| **P1** | `--text-*` | 文本尺寸与行高 | `--text-sm`, `--text-base--line-height` |
| **P1** | `--font-*` | 字体族与字重 | `--font-sans`, `--font-weight-medium` |
| **P2** | `--v-color-*` | Vuetify 风格变量（与 `--ice-color-bg-*` 对称） | 仅在已有代码中遇到时兼容，新代码勿用 |
| **禁止** | `--tw-*` | Tailwind CSS 内部变量 | 自动生成，业务代码严禁直接引用 |

#### 各场景推荐变量

**文本颜色（必须使用变量，禁止硬编码 rgba/hex）：**
```scss
// ✅ 正确
color: var(--color-text-base);        // 主文本
color: var(--color-text-secondary);   // 次要文本/说明文字
color: var(--color-text-tertiary);    // 三级文本
color: var(--color-text-disabled);    // 禁用状态
color: var(--ice-color-primary);      // 主色调文本/链接

// ❌ 禁止
color: rgba(0, 0, 0, 0.87);
color: #333;
color: #1890ff;
```

**背景色：**
```scss
// ✅ 正确
background: var(--ice-color-bg-200);   // 页面背景/卡片底层
background: var(--ice-color-bg-300);   // 白色背景（=#fff）
background: var(--ui-bg);              // 组件默认背景
background: var(--ui-bg-hover);        // hover 背景
background: var(--ui-bg-lighten-2);    // 浅灰背景区

// ❌ 禁止
background: #fafafa;
background: #ffffff;
```

**边框：**
```scss
// ✅ 正确
border-color: var(--color-border-base);       // 主边框
border-color: var(--color-border-split);      // 分割线
border-color: var(--ui-border-color);         // UI 组件边框
border-radius: var(--radius-sm);              // 小圆角 4px
border-radius: var(--radius-lg);              // 中圆角 8px
```

**主色调：**
```scss
// ✅ 正确
color: var(--ice-color-primary);              // 主色
color: var(--ice-color-primary-500);          // 主色-500（同 primary）
background: var(--ice-color-primary-50);      // 极浅主色背景
color: var(--ice-color-danger);               // 危险/删除
```

**阴影与 Glass 效果：**
```scss
// ✅ 正确
box-shadow: var(--ui-glass-shadow);           // 卡片阴影
box-shadow: var(--ui-shadow-soft);            // 柔和阴影
backdrop-filter: blur(var(--blur-sm));        // 模糊
```

**过渡动画：**
```scss
// ✅ 正确
transition-duration: var(--default-transition-duration);
transition-timing-function: var(--ease-out);
```

#### Sass 变量 vs CSS 变量
- **CSS 变量** (`var(--xxx)`)：运行时动态解析，支持主题切换和覆盖，优先使用 $color-primary 写法,次级使用 var(--ice-color-primary) 写法。
- **Sass 变量** (`$xxx`)：编译时替换，由 Vite `additionalData` 全局注入。仅 `@pkg/styles/src/variables/index.scss` 中定义的变量可用。
- **跨包 SCSS 中 `$xxx` 变量可能不可用**（Vite additionalData 注入链路问题），优先使用 `var(--css-variable)` 替代。
- 若必须使用 Sass 变量且遇到 `Undefined variable` 编译错误，直接替换为具体值或对应的 `var()` 引用。

#### 禁止事项
- **禁止硬编码颜色值**：所有颜色必须引用 CSS 变量（除纯白 `#fff` 和纯黑 `#000` 可用 `--color-white/--color-black` 替代）。
- **禁止使用不存在的变量名**：编写前先查阅 `.docs/06-09/全局CSS变量清单.md` 或本项目的 CSS Variable Reference Skill。
- **禁止在业务代码中使用 `--tw-*` 变量**。
- **禁止自行发明变量名**（如 `--my-custom-color`），统一使用已有的设计令牌。

## 组件开发规范

### 1. 组件分类与公共库抽离标准

#### 1.1 组件分级机制
| 级别 | 定义 | 存放位置 | 抽离阈值 |
|------|------|---------|---------|
| **基础 UI 组件** | 纯展示型、无业务逻辑、跨项目通用 | `admin/packages/ui/src/components/` | 2+ 项目使用 |
| **业务通用组件** | 包含通用业务逻辑、可跨页面复用 | `admin/packages/core/src/components/` | 3+ 页面使用 |
| **页面组件** | 特定页面专用、强耦合业务逻辑 | `apps/xxx/src/views/xxx/components/` | 不抽离 |

#### 1.2 抽离评估标准
- **通用性评估**：组件是否脱离具体业务仍可独立使用
- **复用频率**：是否在多个项目/页面中出现 3 次以上
- **维护成本**：抽离后维护成本是否低于复制粘贴
- **稳定性**：组件 API 是否已稳定，变更频率低

#### 1.3 公共库组件要求
- 必须提供完整的 TypeScript 类型定义
- 必须包含使用文档（README 或 JSDoc）
- 必须包含单元测试（覆盖率不低于 80%）
- 必须包含使用示例（Storybook 或 Demo 页面）

### 2. 声明式写法应用规范

#### 2.1 适用场景
优先采用声明式 API 设计的情况：
- 组件需要频繁组合使用（如 Form + Input + Select）
- 配置项复杂（超过 5 个独立配置参数）
- 需要提供丰富的插槽（slots）供自定义
- 组件状态管理复杂，需要外部控制

#### 2.2 声明式组件设计原则
```typescript
// ✅ 好的声明式 API 设计
interface MyComponentProps {
  // 明确的数据源
  dataSource: DataItem[]
  // 明确的配置项
  config: {
    showHeader: boolean
    pagination: PaginationConfig
  }
  // 明确的回调
  onChange: (value: DataItem) => void
  // 明确的插槽
  vSlots?: {
    header?: () => VNode
    footer?: () => VNode
  }
}
```

#### 2.3 禁止的写法
```typescript
// ❌ 避免命令式/混杂式写法
// 避免使用 h 函数直接渲染
h('div', { class: 'my-class' }, children)

// ❌ 避免过度灵活的 props
interface BadProps {
  [key: string]: any  // 过于宽泛
}
```

### 3. 组件开发全流程规范

#### 3.1 设计阶段
- **需求分析**：明确组件职责边界，遵循单一职责原则
- **API 设计评审**：
  - 命名规范：使用语义化命名（如 `onSubmit` 而非 `handleClick`）
  - Props 设计：区分受控与非受控属性
  - 事件设计：使用 `onXxx` 命名，参数传递完整上下文
- **视觉稿确认**：与设计师确认交互细节和边界情况

#### 3.2 开发阶段
- **文件结构**：
  ```
  ComponentName/
  ├── index.tsx          # 组件入口
  ├── index.scss         # 组件样式
  ├── types.ts           # 类型定义（复杂时拆分）
  ├── utils.ts           # 组件工具函数
  ├── __tests__/         # 单元测试
  │   └── index.spec.ts
  └── demo/              # 使用示例
      └── basic.vue
  ```
- **编码规范**：
  - 组件名使用 PascalCase
  - Props 使用 camelCase
  - 事件名使用 camelCase（模板中自动转为 kebab-case）
  - 样式类名使用 BEM 规范（`.ice-component__element--modifier`）

#### 3.3 测试要求
- **单元测试覆盖率**：不低于 80%
- **必测场景**：
  - 基础渲染测试
  - Props 变化响应测试
  - 事件触发测试
  - 边界情况测试（空数据、超长内容等）
  - 交互行为测试（点击、聚焦、失焦等）

#### 3.4 文档要求
- **README.md** 必须包含：
  - 组件功能描述
  - 安装/引入方式
  - API 文档（Props、Events、Slots、Methods）
  - 使用示例（至少 3 个典型场景）
  - 版本变更日志

#### 3.5 版本管理
- 遵循 [SemVer](https://semver.org/lang/zh-CN/) 规范
- 版本号格式：`主版本号.次版本号.修订号`
  - 主版本号：不兼容的 API 修改
  - 次版本号：向下兼容的功能新增
  - 修订号：向下兼容的问题修复
- **变更日志**（CHANGELOG.md）：
  - 记录每个版本的变更内容
  - 标注 Breaking Changes
  - 关联 Issue 或 PR 编号

### 4. 组件库使用规范

#### 4.1 样式前缀
- 组件库使用 ICE UI（`@pkg/ui`）
- CSS 类名前缀为 `ice-`（如 `.ice-btn`、`.ice-modal`）
- **禁止**使用 `ant-` 前缀（Ant Design 风格）

#### 4.2 组件引用
```typescript
// ✅ 正确：从公共包导入
import { Button, Modal } from '@pkg/ui'
import { useSearchTable } from '@pkg/core'

// ❌ 错误：直接引用具体路径
import Button from '@pkg/ui/src/components/button/index.tsx'
```

### 5. 质量检查清单

组件提交前必须完成以下检查：
- [ ] TypeScript 类型定义完整
- [ ] 单元测试覆盖率 ≥ 80%
- [ ] 通过 ESLint 检查（无 error）
- [ ] 通过 StyleLint 检查（无 error）
- [ ] 文档和示例已更新
- [ ] 变更日志已记录
- [ ] 代码审查（Code Review）通过

## SearchTable 列表接口规范
- `useSearchTable` 列表接口**统一使用 `requestURL`**，禁止用 `customRequest` 包装 `api.getList()`。
- 响应格式必须为：`{ success, data: { records: T[], total, current, size } }`。
- 操作列统一使用 `useTableAction`，按钮样式 `icon + 文字` 或仅 `icon`，禁止 emoji 图标。

## API 请求规范
- 使用 `reqResolve` + `reqToast` 处理请求：
  - 成功不提示：`reqToast({ showSuccess: false, errorMsg: '操作失败' })`
  - 成功提示：`reqToast({ successMsg: '删除成功', errorMsg: '删除失败' })`
  - 禁止 `successMsg: ''`（空字符串会让 `||` 继续执行，反而显示响应 msg）。
- 接口开发和调用必须遵循 RESTful API 规范。

## 后端分层约定（file-manager-server）
- 必须遵循：`Router -> Controller -> Service -> Repository`。
- Router：只做路由声明、参数提取、调用 Controller。
- Controller：只做参数校验、调用 Service、统一响应。
- Service：只做业务编排与事务边界，不直接依赖 `req/res`。
- Repository：只做数据访问（SQL/分页/统计）。
- 禁止在 Router/Controller 写 SQL。
- `services/databaseService.ts` 禁止新增业务逻辑，仅允许过渡转发。

## 后端响应契约
- 统一响应结构：`{ code, success, msg, data }`。
- 列表接口 data 必须包含 `records/total/current/size`，缺一不可，空数据也返回完整结构。
- 错误走统一出口，禁止每个路由自行拼装不同错误格式。
- 参考实现：`backend/apps/koa-api/src/utils/response.ts`。

## 业务域拆分（file-manager-server）
- `file-index`：文件索引、分类查询、统计、清理。
- `file-content-search`：内容索引、全文检索。
- `history`：搜索历史、调试日志、开发错误日志、访问历史。
- `tools`：计算器、二维码、倒计时。
- `api-docs-mock`：API 文档与 mock 路由。
- `app-config`：`window_state`、`app_config`、`file_open_config`。

## 公共包拆分
### backend/packages
- `@behind/common`（shared）：路径、分页、文件 IO、环境工具等基础能力。
- `@behind/utils`：全局错误处理等工具。
- 业务语义代码（如二维码、倒计时、mock）禁止进入通用包，禁止循环依赖。

### admin/packages
- `@pkg/core`：核心功能（useSearchTable/useTableAction/useModal）。
- `@pkg/ui`：UI 组件包。`@pkg/config`：配置包。`@pkg/styles`：样式系统。`@pkg/utils`：工具函数。
- `@pkg/jsf`：JSON Schema Form。`@pkg/resume`：简历组件。`@pkg/debug`：调试工具。`@pkg/file-utils`：文件工具。

### mini-app/packages
- `@pkg/core` / `@pkg/ui` / `@pkg/styles` / `@pkg/utils` / `@pkg/config` / `@pkg/deck` / `@pkg/survey` / `@pkg/shared`

## 分页与字段兼容
- 分页结构统一：`total/page/pageSize/totalPages/currentPage`（koa-api）或 `records/total/current/size`（SearchTable 前端消费）。
- 文件实体字段保持：`id/name/path/extension/size/created_time/modified_time/accessed_time/hash/is_hidden/is_readonly/is_system/attributes`。
- bool/time/json 序列化格式保持一致，禁止同字段多格式输出。

## 环境变量
### backend/apps/koa-api/.env（必需）
- `PORT`、`DATABASE_NAME`、`DATABASE_HOST`、`DATABASE_PORT`、`USER_NAME`、`DATABASE_PASSWORD`
- `ADMIN_USER_NAME`、`ADMIN_USER_PASSWORD`、`WEAPP_APPID`、`WEAPP_SECRET`、`WEAPP_APPID2`、`WEAPP_SECRET2`

### admin/apps/admin/.env（可选）
- `VITE_APP_NAME`、`VITE_APP_PROXY_TARGET`、`VITE_TENCENT_MAP_KEY`、`VITE_TINYMCE_API_KEY`、`VITE_APP_SCENE`、`VITE_APP_REQUEST_BASE_URL`

### mini-app/apps/yesong/.env（可选）
- `TARO_APP_REQUEST_PROXY_TARGET`

## 文档产出约定
- 文档放在项目根目录：`.docs/<月>-<日>/`（例如 `.docs/05-30/`）。
- 文档文件名使用中文。
- 文档需写明：需求、改动文件、关键代码位置、改动作用、风险与验证方式。

## 提交流程建议
- 提交前建议执行对应目录最小验证（如 `build`、`typecheck`、`test`）。
- 避免跨工作区混跑命令，按 workspace 就近执行。
- 变更涉及接口时，至少进行一次冒烟验证。
- Git 提交使用 conventional commits 格式：`type(scope): description`。

## 补充参考
- `.opencode/skills/use-search-table-modal/SKILL.md`：SearchTable + Modal 标准范式。
- `.opencode/skills/backend-response-contract/SKILL.md`：后端响应契约详细规范。
- `CLAUDE.md`：Claude Code 使用的补充指引。

