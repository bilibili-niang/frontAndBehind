# Admin 前端 Vite 构建警告记录

> 日期：2026-06-23
> 作者：AI Agent
> 关联构建：Vercel deploy commit c7225ea + 本地 `pnpm adminFront:build`
> 构建结果：✓ built（构建成功，但有以下警告）

---

## 1. 背景

Vercel 部署构建成功后，排查构建过程中的所有警告（WARNING / (!) 标记），按类型分类记录，便于后续逐项优化。

---

## 2. 警告总览

| # | 类型 | 数量 | 严重度 | 影响 |
|---|------|------|--------|------|
| 1 | Dart Sass `map-get` 弃用 | 2 | 低 | Dart Sass 3.0 将移除全局内置函数 |
| 2 | Rollup 循环依赖（跨 chunk reexport） | 5 | 中 | 可能导致运行时执行顺序异常 |
| 3 | Vite 动态/静态导入冲突 | 27+ | 低 | dynamic import 无法拆 chunk |
| 4 | Chunk 体积超 500kB | 4 | 低 | 首屏加载偏大，但已 manualChunks 拆分 |
| 5 | pnpm 忽略 puppeteer build scripts | 1 | 低 | 本地/CI 无 Chromium（Vercel 已跳过 prerender） |

---

## 3. 详细警告

### 3.1 Dart Sass `map-get` 弃用警告（2 处）

**文件**：`packages/ui/src/components/buttonEffect/index.scss` 第 143 行

**警告内容**：
```
DEPRECATION WARNING [global-builtin]: Global built-in functions are deprecated 
and will be removed in Dart Sass 3.0.0. Use map.get instead.
```

**问题代码**：
```scss
background: linear-gradient(135deg, #{map-get($colors, start)}, #{map-get($colors, end)});
```

**修复方向**：将 `map-get($colors, start)` 改为 `map.get($colors, start)`（Dart Sass 新语法）

**严重度**：低（当前仍可正常编译，Dart Sass 3.0 发布后才会报错）

---

### 3.2 Rollup 循环依赖警告（5 处）

模块通过 `lib.ts` 重新导出（reexport），但两个模块互相依赖且被分到不同 chunk，可能导致运行时执行顺序错误。

| # | 源模块（被 reexport） | 中间模块 | 消费方（import 来源） |
|---|----------------------|---------|---------------------|
| 1 | `packages/decoration/src/components/navigation/list/index.tsx` | `packages/decoration/lib.ts` | `src/views/decoration/list/index.tsx` |
| 2 | `packages/decoration/src/components/decorationPage/list/index.tsx` | `packages/decoration/lib.ts` | `src/views/decoration/navigation/index.tsx` |
| 3 | `packages/decoration/src/components/decorationPage/new/index.tsx` | `packages/decoration/lib.ts` | `src/views/decoration/new/index.tsx` |
| 4 | `packages/core/src/stores/app.ts`（export `openSettings`） | `packages/core/lib.ts` | `packages/decoration/src/views/editor/menu/index.tsx` |
| 5 | `packages/jsf/src/schema-form.tsx` | `packages/jsf/lib.ts` | `packages/decoration/src/views/editor/configure/index.tsx` |

**修复方向**：
- 方案 A：消费方直接 import 源模块路径，不走 `lib.ts` 中转
- 方案 B：在 `manualChunks` 中将相关模块归入同一 chunk

---

### 3.3 Vite 动态/静态导入冲突（27+ 处）

同一个模块既被 `import()` 动态导入，又被 `import` 静态导入，导致 Vite 无法将其拆为独立 chunk。

**涉及的主要模块**：

| 模块 | 动态导入来源 | 静态导入来源（部分） |
|------|------------|-------------------|
| `packages/ui/src/lib.ts` | `packages/utils/src/dataProcessing.tsx` 等 4 处 | `apps/admin/src/components/` 下 12+ 处、`packages/core/` 下 50+ 处 |
| `packages/core/src/utils/emitter.ts` | `apps/admin/src/App.tsx` | `packages/core/lib.ts`、`useLoginGuard.ts` 等 5 处 |
| `packages/core/src/router/index.ts` | `basic-layout/index.tsx`、`stores/app.ts` 等 4 处 | `packages/core/lib.ts`、`useLogin.ts` |
| `src/views/decoration/index.tsx` | `src/router/auto.ts` | `src/router/auto.ts`（同一文件） |
| `src/views/error/403/index.tsx` | `src/router/auto.ts`、`src/router/index.ts` | `src/router/auto.ts` |
| 其余 20+ 个 `src/views/` 页面模块 | `src/router/auto.ts` | `src/router/auto.ts`（同一文件） |

**根因**：`router/auto.ts` 中同时使用了静态 import 和 `import.meta.glob` 动态导入路由组件。

**修复方向**：
- 统一 `auto.ts` 的导入方式（全静态或全动态）
- 或将 `emitter.ts`、`router/index.ts` 等工具模块从动态导入改为静态导入

---

### 3.4 Chunk 体积超 500kB 警告（4 个 JS chunk）

| Chunk | 原始大小 | gzip 后 | 说明 |
|-------|---------|---------|------|
| `vendor-rNZaE8GY.js` | 1,801.79 kB | 493.72 kB | 第三方库总包（已 manualChunks 拆分） |
| `index-CQIKcjkW.js` | 1,824.75 kB | 538.66 kB | 主入口 bundle |
| `antd-D1VDyZmT.js` | 1,293.90 kB | 391.04 kB | Ant Design Vue |
| `data-viz-D-hEwf_X.js` | 823.57 kB | 270.13 kB | ECharts 数据可视化 |
| `antd-icons-j1YzDk7E.js` | 635.05 kB | 135.33 kB | Ant Design 图标 |

**说明**：`manualChunks` 已将 Vue/Ant/ECharts 拆分，超 500kB 主要因为库本身体积大。gzip 后 vendor 仅 493kB，可接受。

---

### 3.5 pnpm 忽略 puppeteer build scripts

**警告**：
```
Ignored build scripts: puppeteer.
Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.
```

**原因**：`.npmrc` 设置了 `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`，pnpm 不执行 puppeteer 的 postinstall 脚本。

**影响**：本地和 CI 无法使用 puppeteer（需手动设置 `PUPPETEER_EXECUTABLE_PATH`）。Vercel 已通过 `isVercel` 判断跳过 prerender 插件，不受影响。

---

## 4. 已修复的问题（本次构建前）

| 问题 | 修复方式 | 修复 commit |
|------|---------|------------|
| Vercel 构建崩溃：Chromium 未下载 | `vite.config.ts` 中 `isVercel` 跳过 prerender 插件 | f4fb9a0 |
| Vercel Function 部署失败：`runtime: 'nodejs18.x'` 不合法 | 改为 `runtime: 'nodejs'` | 待提交 |

---

## 5. 后续优化建议

| 优先级 | 建议 | 预估工作量 |
|--------|------|-----------|
| P1 | 修复 `seo-push.ts` runtime 配置（已完成） | 1 分钟 |
| P2 | `router/auto.ts` 统一导入方式，消除 27+ 个动态/静态导入冲突 | 30 分钟 |
| P2 | 装饰器包 `lib.ts` reexport 循环依赖修复（5 处） | 1 小时 |
| P3 | `buttonEffect/index.scss` 的 `map-get` → `map.get` 迁移 | 5 分钟 |
| P3 | 评估是否可对 `antd`、`data-viz` 进一步按需引入减包 | 2 小时 |
