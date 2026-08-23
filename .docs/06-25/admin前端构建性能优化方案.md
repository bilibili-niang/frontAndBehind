# admin 前端构建性能优化方案

> **创建时间**：2026-06-25
> **触发场景**：admin 前端 `pnpm run adminFront:build` 当前耗时 **22.10 秒**，删除 echarts + images-side-slide 后仅省 2.2MB 体积，build 速度几乎未变（21.77s → 22.10s），需专项优化
> **范围**：`frontApps/apps/admin`（`@pkg/admin`）
> **目标**：在不破坏功能的前提下，将生产构建耗时从 22s 降到 8-12s

---

## 1. 现状分析（实测 2026-06-25）

### 1.1 当前 build 耗时

| 阶段 | 耗时（预估） | 证据 |
|------|------------|------|
| 模块 transform | ~5-8s | 3953 modules × esbuild（输出："✓ 3953 modules transformed"） |
| Rollup 打包 + minify | ~8-10s | 100+ chunk 拆分 + esbuild minify |
| `reportCompressedSize` | **~2-4s** | Vite 5 生产默认开启，zlib 重新测每个 chunk 的 gzip 体积 |
| 写盘 I/O | ~1-2s | 60 JS + 43 CSS + 10 图片 落盘 |
| plugin 钩子 | ~2s | vite-plugin-eslint、prerender 跳过、SSG 提示 |
| **合计** | **22.10s** | 实测 |

### 1.2 当前 vite.config.ts 关键配置

- `minify: isTest ? false : true`（生产走 esbuild，已最快）
- `sourcemap: isTest`（生产**已禁** sourcemap ✅）
- `reportCompressedSize`: **未配置**（Vite 5 默认 true ⚠️）
- `target`: **未配置**（Vite 默认 `'modules'` 即 ES2017）
- `cssMinify`: **未配置**（默认 esbuild）
- `chunkSizeWarningLimit`: **未配置**（默认 500KB，超 1.5MB 的 index/vendor 触发警告流程）

### 1.3 模块数量分布（实测 grep）

| 包 | ts/tsx 数 |
|----|----------|
| `packages/core/src` | 231 |
| `packages/decoration/src` | **218** |
| `apps/admin/src` | 82 |
| `packages/jsf/src` | 79 |
| `packages/ui/src` | 55 |
| `packages/utils/src` | 21 |
| `packages/file-utils/src` | 12 |
| `packages/resume/src` | 10 |
| `packages/config/src` | 5 |
| `packages/markdown/src` | 2 |
| `packages/debug/src` | 2 |
| **合计** | **717** |

**decoration 装修包 218 个文件**通过 `import.meta.glob(..., { eager: true })` 在 `render-components/index.ts:3-4` + `canvas-components/index.ts:22+` 注册，**全量打入 dist**（产生 39 个 `render-*.css` + 39 个 `render-*.js` chunk）。

### 1.4 Vite 缓存状态

`node_modules/.vite` = **1.0 KB** → dev 模式持久化缓存**几乎没在用**（对 build 无影响，但 dev 启动慢）

---

## 2. 优化方案（按性价比分级）

### P0 — 一行配置立竿见影

**改动**：[frontApps/apps/admin/vite.config.ts](frontApps/apps/admin/vite.config.ts) `build` 块加一行：

```ts
build: {
  outDir: process.env.VERCEL ? '../../dist/admin' : 'dist',
  emptyOutDir: true,
  minify: isTest ? false : true,
  sourcemap: isTest,
  reportCompressedSize: false,  // ← 新增：跳过 Vite 5 zlib 重新测 gzip 体积
  // ...
}
```

**原理**：Vite 5 生产构建**默认开启** `reportCompressedSize: true`，会用 zlib 跑一遍所有产物重新算 gzip 体积（用于终端显示 `gzip: xxx kB`）。这是**纯计算开销**，对产物无影响。关掉后**控制台不再显示 gzip 数字**，但产物完全一致。

**预期效果**：build 耗时 -2~4 秒（22s → 18-20s）

**风险**：🟢 **零风险**
- 产物完全一致
- 仅影响终端显示
- Vite 5 官方支持的可配置项

**验证方法**：
```bash
cd frontApps/apps/admin
rm -rf dist
time pnpm run adminFront:build
```

---

### P1 — 配置微调（三行）

在 P0 基础上继续加：

```ts
build: {
  reportCompressedSize: false,
  chunkSizeWarningLimit: 2000,    // 阈值从 500KB 提到 2MB，避免 Rollup 对大 chunk 走警告流程
  target: 'es2022',                // 默认 modules(ES2017) → es2022，减少 transform polyfill 工作
}
```

**原理**：
- `chunkSizeWarningLimit`：admin 主 chunk 1.5MB + vendor 1.5MB 频繁触发警告流程，提阈值可省时间
- `target: 'es2022'`：现代浏览器都支持 ES2022，transform 时可跳过大量兼容性处理（async/await、可选链、nullish 合并等原生支持）

**预期效果**：build 耗时 -1~2 秒（在 P0 基础上）

**风险**：🟢 **低风险**
- 前提：目标用户浏览器都支持 ES2022（Chrome 94+ / Firefox 93+ / Safari 15+ / Edge 94+）
- 产物兼容性：若需兼容 IE11 或更老的浏览器，**不要用**
- 当前 admin 是 Vue 3 + Vite 5 + 现代化项目，**应该用 ES2022**

**验证方法**：打包后用 `npx es-check` 验证产物语法级别

---

### P2 — 源码层面：decoration 装修组件懒加载

**改动**：[frontApps/packages/decoration/src/render-components/index.ts:3-4](frontApps/packages/decoration/src/render-components/index.ts#L3-L4)：

```ts
// 当前（eager 立即全量加载）
const commonEntries = import.meta.glob('./common-components/*/index.{ts,tsx}', { eager: true })
const businessEntries = import.meta.glob('./business-components/*/index.{ts,tsx}', { eager: true })

// 改为（lazy 按需加载）
const commonEntries = import.meta.glob('./common-components/*/index.{ts,tsx}')
const businessEntries = import.meta.glob('./business-components/*/index.{ts,tsx}')
```

**原理**：当前 218 个装修组件文件**全部** transform + 全部进入 dist（产生 39 个 render-*.css + 39 个 render-*.js）。改 lazy 后，只有运行时**真正被用到的**组件才会进入 chunk。

**预期效果**：build 耗时 -3~6 秒
- transform 阶段：~218 个文件从必须处理 → 按需处理
- chunk 数量：从 100+ 降到 30-50（少写盘）
- minify 阶段：处理的代码量减少

**风险**：🟡 **中等风险**
- 装修编辑器依赖"全量注册"特性（编辑器需要预览所有组件）
- 运行时首屏可能多一次异步加载
- 改造后必须全量回归测试装修功能

**验证方法**：
1. `pnpm adminFront:build` 看 chunk 数量
2. 启动 dev server 测试装修编辑器（list / new / systempage/decorate 三个页面）
3. 测试装修预览渲染

---

### P3 — 工具链升级：Vite 6 + Rolldown

**改动**：升级 `vite` + `@vitejs/plugin-vue` + `@vitejs/plugin-vue-jsx` 到 Vite 6，启用 Rolldown（Rust 实现的 Rollup 替代品，官方宣传 **10x 速度**）

**预期效果**：build 耗时 -5~10 秒（Vite 6 + Rolldown 全面碾压 Vite 5 + Rollup 4）

**风险**：🔴 **高风险**
- Vite 6 还在演进，破坏性变更多
- 装饰系统 (`@pkg/decoration`)、`@pkg/jsf`、`vite-plugin-prerender` 等插件兼容性**未知**
- 升级后必须**全量回归测试**

**验证方法**：先在 feature 分支升级，完整跑通 `pnpm adminFront:dev` + `pnpm adminFront:build` + 跑测试套件

**建议**：**不要现在做**，等 Vite 6 稳定（预计 2026 Q3-Q4）后再考虑

---

## 3. 推荐实施顺序

| 顺序 | 任务 | 预期耗时 | 累计节省 | 风险 |
|------|------|---------|---------|------|
| 1 | P0（一行） | 5 分钟 | 2-4s | 零 |
| 2 | P1（三行） | 5 分钟 | 1-2s | 低 |
| 3 | P2（懒加载） | 2-4 小时 | 3-6s | 中 |
| 4 | P3（Vite 6） | 1-2 天 | 5-10s | 高 |

**P0 + P1 完成**：build 22s → **15-19s**（节省 15-30%），改动仅 4 行，5 分钟搞定

**P0 + P1 + P2 完成**：build → **10-13s**（节省 40-55%），需 2-4 小时回归装修功能

**全部完成**：build → **5-8s**（节省 65-75%），需 1-2 天完整升级

---

## 4. 验证方法

### 4.1 build 速度对比

```bash
cd frontApps/apps/admin
rm -rf dist
time pnpm run adminFront:build
```

### 4.2 产物大小验证

```bash
du -sh dist
# 当前：5.9 MB
# P0/P1 后：应基本不变（5.9 MB 左右）
# P2 后：可能进一步缩小
```

### 4.3 功能回归

- [ ] 装修编辑器：`/decoration/new` `/decoration/list` `/decoration/navigation` `/decoration/systempage/decorate`
- [ ] 设置页：`/setting/profile`
- [ ] 用户画像：已被删除（trendAnalysis + userProfile 2026-06-25 已移除）
- [ ] 跑现有测试：`pnpm adminFront:test`（如配置）

---

## 5. 附录：相关文件路径

| 文件 | 作用 |
|------|------|
| [frontApps/apps/admin/vite.config.ts](frontApps/apps/admin/vite.config.ts) | Vite 配置（build 块在 239-285 行） |
| [frontApps/packages/decoration/src/render-components/index.ts](frontApps/packages/decoration/src/render-components/index.ts) | 装修组件 eager glob 注册（line 3-4） |
| [frontApps/packages/decoration/src/canvas-components/index.ts](frontApps/packages/decoration/src/canvas-components/index.ts) | 装修组件手动 import 注册（line 15-29） |
| [.docs/06-25/admin前端打包分析报告.md](.docs/06-25/) | 2026-06-25 打包产物分析（基线对比用） |
| [frontApps/apps/admin/package.json](frontApps/apps/admin/package.json) | vite ^5.2.0 当前版本 |
| `node_modules/.vite` | Vite 持久化缓存（dev 模式），当前 1KB（未生效） |

---

## 6. 不确定项（避免过度肯定）

- **P2 实际节省时间**：取决于 Vite/Rollup 的 chunk 拆分算法，3-6s 是经验估计
- **P3 实际节省时间**：Rolldown 官方说 10x 是综合 benchmark，admin 项目实际可能 3-5x
- **decoration 装修组件全量依赖性**：是否所有组件都必须 eager 加载，**未实测**，需要看装修编辑器的具体调用方式
- **es2022 target 对老浏览器的影响**：admin 项目是 C 端 + 内部管理后台，**用户浏览器分布未统计**，可能存在 IE 兼容需求

---

**待用户确认后开始实施**。建议先做 P0（零风险）验证效果。
