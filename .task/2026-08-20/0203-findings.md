# 2026-08-20 0203 巡检记录

## 环境
- 分支: autodev
- 端口: 后端 3000 / 前端 3300（注：crossPlatformBackend .env.development 实际端口为 3279，.env 为 30033）
- Node: v24.1.0, pnpm: 10.13.1
- MySQL: 127.0.0.1:3306 **不可用**（连接被拒绝）— 远程沙箱未安装 MySQL 服务

## 启动状态
- 后端: ❌ 跳过（MySQL 不可用，`initDatabase()` 无法通过；`pnpm adminBackend:dev` / `:lint` 已尝试但无 MySQL 支撑；`:lint` 还会因 ESLint 10 + 缺 .eslintrc 报错，见 P0-2）
- 前端: ⚠️ 部分 — `pnpm adminFront:build` ✅ 通过；`pnpm adminFront:dev` 因 inotify 句柄数不足（`ENOSPC`）无法启动（沙箱限制），改用 `pnpm adminFront:typecheck` + `:lint` + `:build` 三件套验证
- 文件管理后端: 未启动（受 MySQL 缺失影响，且不在本轮范围）

## 发现问题（按优先级 P0/P1/P2）

### P0-1 ant-design-vue 类型桥接缺失，导致前端 724 个 TS 错误
- 位置: [frontApps/packages/ant-design-vue/index.d.ts](file:///workspace/frontApps/packages/ant-design-vue/index.d.ts)
- 现象: `pnpm adminFront:typecheck` 报 `Module '"ant-design-vue"' has no exported member 'Button'/'Input'/'Modal'/...`（87 处 TS2305）
- 根因: 本地 fork 包的 `index.d.ts` 写成 `export {}` 占位（避免 fork 源码里 vue-types / PropTypes 类型污染），但 `package.json.typings: index.d.ts` 直接被 TS 消费，所有 `import { Button } from 'ant-design-vue'` 都拿不到类型
- 修复: 把 `index.d.ts` 改为 `export * from '<pnpm 路径>/ant-design-vue/es/index'`，运行时仍走 `index.js`（Vite 通过 `package.json.main` 解析）
- 状态: 已解决 ✅（typecheck 错误数从 724 → 563）

### P0-2 前端 `adminFront:lint` 报 `Cannot read .eslintignore file: .gitignore`
- 位置: [frontApps/apps/admin/](file:///workspace/frontApps/apps/admin/)
- 现象: `eslint . --ignore-path .gitignore` 启动时找不到 `.gitignore`
- 根因: `frontApps/apps/admin/` 目录缺少 `.gitignore`（同级 `file-manager` 包有，但 admin 包漏配）
- 修复: 新建最小化 `.gitignore`（node_modules/dist/.env*/coverage/test-reports/...）
- 状态: 已解决 ✅
- 后续: 修复后仍发现 `scripts/move-dist.mjs` 内 `catch {}` 触发 `no-empty` 规则，已补全注释 ✅

### P0-3 `Property 'env' does not exist on type 'ImportMeta'` 群发（前后端配置读取崩溃）
- 位置: [frontApps/apps/admin/env.d.ts](file:///workspace/frontApps/apps/admin/env.d.ts) + [frontApps/apps/admin/tsconfig.app.json](file:///workspace/frontApps/apps/admin/tsconfig.app.json)
- 现象: `import.meta.env.VITE_*` 报 TS2339，多个文件（`packages/config/index.ts`、`packages/core/.../login/index.tsx`、`packages/core/.../menu/index.tsx` 等）失效
- 根因: `tsconfig.app.json` 继承 `@vue/tsconfig/tsconfig.dom.json`，后者把 `types: []` 清空，导致 vite/client 与 @types/node 都没被自动加载
- 修复: 在 `tsconfig.app.json` 显式 `types: ["node"]`；在 `env.d.ts` 顶部加 `/// <reference types="vite/client" />`
- 状态: 已解决 ✅（错误数从 577 → 563，且 process/NodeJS 命名空间错误全部清零）

### P0-4 后端 `adminBackend:lint` 因 ESLint 10 + 缺 .eslintrc 崩溃
- 位置: [backend/apps/crossPlatformBackend/](file:///workspace/backend/apps/crossPlatformBackend/)
- 现象: `pnpm adminBackend:lint` 报 `ESLint: 10.8.1 - couldn't find an eslint.config.(js|mjs|cjs) file`
- 根因: 后端 `package.json` 的 lint script 仍使用 `.eslintrc` 旧版配置，但本机/全局安装的是 ESLint 10（默认 flat config），且 `backend/` 工作区未安装本地 eslint，无 `.eslintrc` 配置
- 修复: 暂未修复 — 见"遗留事项"。本轮优先关注前端 3 个 P0 + 1 个 P1；后端 lint 链路需独立工单（需要在 backend/ 引入 eslint + ts-eslint 并写一份最小 flat config）
- 状态: 待办（记录在文档；不阻塞本轮提交）

### P1-1 前端 typecheck 仍残留 563 个错误（多为业务代码问题）
- 位置: 多文件，前 15 高频：
  - [src/api/share/index.ts](file:///workspace/frontApps/apps/admin/src/api/share/index.ts) (58)
  - [packages/core/src/components/search-table/widgets/dynamic-range-picker/index.tsx](file:///workspace/frontApps/packages/core/src/components/search-table/widgets/dynamic-range-picker/index.tsx) (29)
  - [packages/core/src/views/login/index.tsx](file:///workspace/frontApps/packages/core/src/views/login/index.tsx) (22)
  - [packages/resume/src/views/resume/create/components/right/index.tsx](file:///workspace/frontApps/packages/resume/src/views/resume/create/components/right/index.tsx) (22)
  - [packages/resume/src/views/resume/create/index.tsx](file:///workspace/frontApps/packages/resume/src/views/resume/create/index.tsx) (20)
  - [src/composables/authFlow.tsx](file:///workspace/frontApps/apps/admin/src/composables/authFlow.tsx) (17)
  - [src/views/weather/components/WeatherHero/LottieScene.tsx](file:///workspace/frontApps/apps/admin/src/views/weather/components/WeatherHero/LottieScene.tsx) (16)
  - [src/views/test/lottie/index.tsx](file:///workspace/frontApps/apps/admin/src/views/test/lottie/index.tsx) (13)
  - [packages/jsf/src/theme/default/widgets/border-radius/index.tsx](file:///workspace/frontApps/packages/jsf/src/theme/default/widgets/border-radius/index.tsx) (13)
  - [packages/decoration/src/views/editor/header/snapshot/index.tsx](file:///workspace/frontApps/packages/decoration/src/views/editor/header/snapshot/index.tsx) (11)
- 根因（主要类别）:
  - 业务代码类型与 UI 封装组件 props 不对齐（如 `class/suffix/placement` 等未在封装 props 中）
  - `TMap`/`NodeJS`/`JSX` 命名空间缺失（部分组件用全局三方类型）
  - 隐式 `any` / `null` 防御缺失
  - 第三方模块无 .d.ts（如 `blueimp-md5`）
- 状态: 部分转 P2（按文件优先级逐步修复，本轮暂不批量修；不影响 build/runtime）

### P1-2 MySQL 不可用 → 后端 dev/test/e2e 全部跳过
- 位置: [backend/apps/crossPlatformBackend/.env](file:///workspace/backend/apps/crossPlatformBackend/.env)
- 现象: `nc 127.0.0.1 3306` Connection refused
- 根因: 远程沙箱无 MySQL 服务/客户端
- 状态: 环境性问题，转运维；本轮所有后端 API 验证、SSO 登录测试、接口契约测试均跳过
- 临时缓解: 仅运行 `pnpm adminBackend:typecheck`（已 ✅ 0 错误）

## 静态检查
- typecheck (admin): 563 errors（已从 724 改善，新增的 3 个 P0 修复后降到 563；剩余为业务代码问题）
- typecheck (backend): ✅ 0 errors
- lint (admin): ✅ 0 errors
- lint (backend): ❌ 环境/工具链问题（见 P0-4）
- build (admin): ✅ 成功（dist 已生成）

## 本次总结
- 修复问题数: P0 3 / P1 0 / P2 0（外加 1 个 P0 留作待办：后端 lint 工具链）
- 新增/推进需求: 无（见下方遗留事项：本轮发现大量业务层 typecheck 错误，建议下一次专门工单）
- 提交记录: 即将包含本次 P0-1/P0-2/P0-3 修复
- 遗留事项:
  1. **后端 `adminBackend:lint` 工具链修复**（P0-4）：需要安装 `eslint`/`@typescript-eslint/parser`/`@typescript-eslint/eslint-plugin` 并写一份 `eslint.config.mjs`（flat config），或降级到 ESLint 8 + 旧 .eslintrc。本轮未修。
  2. **前端 563 个 typecheck 业务错误**：建议下一个工单专门做 1-2 个 P0/P1 修复（如 `src/api/share/index.ts` 全部 58 个 + login 模块 22 个）。
  3. **MySQL 服务缺失**：远程沙箱环境未装 MySQL → 无法跑后端运行时验证，建议接入 docker compose / 内网 MySQL。
  4. **dev server 启动**：受 inotify 句柄数限制（`max_user_watches=15173`、`max_user_instances=128`、且只读）无法跑 `pnpm adminFront:dev`。考虑用 `vite build` + 静态 server 替代。
  5. **ant-design-vue 类型桥接 pnpm 路径硬编码**：当前 `index.d.ts` 直接 `export *` 写了 pnpm hash 路径 `ant-design-vue@4.2.6_vue@3.5.39_typescript@5.3.3_`，下次 pnpm install 锁文件变化会失效。后续应改用 pnpm `peerDependencies` 桥接或 `tsconfig.paths` 重定向。
