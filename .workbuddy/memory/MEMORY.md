# 项目长期备忘（frontAndBehind monorepo）

## 项目路径
- 仓库根目录：`R:\frontAndBehind`（Windows R 盘）。会话工作区可能被指向别处（如 `C:\Users\icestone\WorkBuddy\<session>` 空目录），**以本路径为准**，勿在 C 盘常见目录瞎找。前端 monorepo 在 `R:\frontAndBehind\frontApps`（pnpm workspace，admin app 在 `apps/admin`，UI 组件库 `@pkg/ui` 在 `packages/ui`）。

## 工作流约定（用户明确要求，必须遵守）

- **功能完成即提交推送**：用户没有条件人工确认视觉效果/运行产物，每个功能 lint + typecheck 验证通过后，就直接 commit 并 push，不要询问"要不要先人工确认"。方案文档先落 `.docs/`，代码验证后即推。
- **提交隔离**：工作区常有多个会话并行改动（如 pan-crawl、json-render 等），每次只精确 `git add` 本次需求的文件，逐项复核 staged 清单，绝不混入其他会话/需求的改动。
- **推送前**：`git fetch origin` + `git rev-list --count main..origin/main` 确认远端无新提交（多会话并行易非快进）。

## 关键规范

- 遵循根目录 `AGENTS.md`（§7.8 页面标题单一数据源 / §15 typecheck 口径等）。
- commit message 按项目 `skills/commit-message/SKILL.md` 规范，主题行中文、正文列要点。
- 前端样式强制 CSS 变量，禁止硬编码色值；管理后台页面禁传 useSearchTable title（ESLint 已拦截）。
- 调试日志写 `.log/` 目录；方案文档写 `.docs/MM-DD/`。

## 契约治理长期约定（2026-11-19 总案 P0~P4 落地后）

- **类型/枚举真源在 `backend/packages/contracts`**：新域契约先落 contracts（as const + typeof 派生 + 纯 interface），双端 re-export 维持 import 路径零改动；禁止在 controller/api 层手写字面值双写。
- **`@zandian/contracts` 解析**：前端 vite alias 直引 TS 源码（构建不依赖 dist）；后端 tsconfig paths 指 `packages/*/dist/index.d.ts`——**backend/packages/utils|contracts 改动后必须 npm run build**，否则 typecheck 读旧产物。
- **zod 数字枚举**：z.enum 只收 string，数字枚举（如 DELIVER_STATUS 0-4）用 `z.number().int().refine(isXxx)` 模式，谓词与常量同在 contracts。
- **错误家族**：BusinessError/BusinessRateError 唯一定义在 `@behind/utils/error.ts`（code 字段 + statusCode getter 别名）；领域语义错误（LlmFatalError 等）保持 extends Error + instanceof 精确捕获，不进 BusinessError 家族。
- **分页规范化**：一律 `import { normalizePositiveInt as normalizePage } from '@behind/common'`，禁止文件内重写（已收敛 9 处）。
- **新 controller 强制用 withController**（types/controller.ts），存量 280 处 catch 样板渐进迁移。
- **parity 哨兵 34 条**（backend/.test/.../constants-enum-parity.test.ts）：改契约键集/信封字段/订阅 key 拼装时测试会拦截回潮；`.test` 目录在 gitignore 中，已跟踪文件改动需 `git add -f`。
