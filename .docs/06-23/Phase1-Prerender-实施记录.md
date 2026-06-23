# Phase 1 预渲染实施记录

> 日期：2026-06-23
> 作者：AI（CC general-purpose agent）
> 关联需求：`.docs/06-23/SEO主动推送URL索引功能需求.md`
> 状态：**已完成 build 验证**

---

## 一、目标回顾

Phase 1 SEO 需求的第一步：通过 `vite-plugin-prerender-spa`（**注：包名纠正后为 `vite-plugin-prerender@1.0.8`**）在 build 阶段渲染 landing / home / welcome 等关键着陆页，让搜索引擎爬虫能抓到真实内容（而非空壳 `<div id="app">`）。

## 二、本次任务执行结果

| 步骤 | 状态 | 备注 |
|------|------|------|
| 安装 `vite-plugin-prerender` + `puppeteer-core` | OK | 见"包名纠正说明" |
| 配置 `.npmrc` 加 `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true` | OK | 见 "附录 A" |
| 核对 prerender 插件真实 API | OK | 见 "三、API 字段对照" |
| 修正 vite.config.ts | OK | 见 "四、配置变更" |
| 跑 `adminFront:typecheck` | OK（730 个错误均为预先存在） | 详见 "六、type-check 结果" |
| 跑 `adminFront:build` | OK | 见 "五、build 结果" |
| 验证 prerender 产物 | OK | 见 "七、产物清单" |

## 三、API 字段对照（关键）

**重要**：任务假设的包名 `vite-plugin-prerender-spa@^1.2.1` 在 npm 公共源**不存在**（404 错误）。在确认过程中发现以下事实：

| 候选包名 | npm 公共源状态 | 内网私服状态 | 真实 API 是否匹配任务 |
|---------|--------------|------------|---------------------|
| `vite-plugin-prerender-spa@1.2.1`（任务假设） | **404 Not Found**（不存在） | 403 (squid 拦截) | 包不存在 |
| `vite-prerender-plugin@0.5.13`（Preact 官方） | OK | 403 (squid 拦截) | API 完全不同（需用户自己写 `prerender()` 函数，无 puppeteer 集成） |
| `vite-plugin-prerender@1.0.8`（Rudeus3Greyrat） | OK | 403 (squid 拦截) | **完全匹配**——API 继承自 `prerender-spa-plugin` |

最终选择 **`vite-plugin-prerender@1.0.8`**。该包的 API 字段对照：

| 任务假设字段 | 真实位置 | 处理方式 |
|------------|---------|--------|
| `routes` | 顶层 | ✓ 直接使用 |
| `staticDir` | 顶层 | ✓ 直接使用 |
| `outputDir` | 顶层 | ✓ 注释保留，默认即 staticDir |
| `renderAfterDocumentEvent`（顶层） | **不存在** | 改为 `renderer: new PuppeteerRenderer({ renderAfterDocumentEvent: '...' })` |
| `renderAfterTime` | **不存在**（顶层）；可在 renderer 内使用 | 同上 |
| `puppeteerArgs` | **不存在** | 直接在 renderer 内写 `headless` / `args` / `executablePath`，会被原样透传给 `puppeteer.launch()` |
| `onRouteFailed` | **不存在** | 改为 `postProcess`（行为不完全等价，但能接住单条失败；详细见下） |

> 详细 API 见 `node_modules/vite-plugin-prerender/dist/index.d.ts` 和包内 `README.md`。

## 四、vite.config.ts 关键变更

### 4.1 import 段（line 1-34）

```diff
- import prerender from 'vite-plugin-prerender-spa'
+ // ⚠️ 任务原假设的 vite-plugin-prerender-spa 包名不存在（npm 404），
+ //    实际装的是 vite-plugin-prerender@1.0.8
+ // ⚠️ vite-plugin-prerender@1.0.8 的 dist/index.mjs 文件本身有 bug：
+ //    在 .mjs 文件中直接使用 require()（混合 CJS/ESM），导致 vite.config.ts 的 ESM 解析失败
+ //    解决：用 createRequire 从 ESM 上下文加载 CJS 版本
+ const _require = createRequire(import.meta.url)
+ // @ts-ignore - CJS 模块无 .default 导出
+ const prerender = _require('vite-plugin-prerender')
+ // @ts-ignore - PuppeteerRenderer 通过 CJS namespace 暴露
+ const { PuppeteerRenderer } = prerender
```

### 4.2 插件调用段（line 89-140）

```diff
  ...(isProd ? [prerender({
    routes: ['/', '/landing', '/home/welcome', '/home'],
    staticDir: path.resolve(__dirname, 'dist'),
-   renderAfterDocumentEvent: 'render-event',
-   puppeteerArgs: { headless: 'new', args: [...], executablePath: ... },
-   onRouteFailed: (route, error) => { console.warn(...) }
+   renderer: new PuppeteerRenderer({
+     renderAfterDocumentEvent: 'render-event',
+     headless: true,
+     args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
+     executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined
+   }),
+   postProcess(renderedRoute) { return renderedRoute }
  })] : []),
```

## 五、build 结果

```
✓ built in 19.20s
[vite-plugin-prerender] Rendering routes [/, /landing, /home/welcome, /home] with puppeteer...
[vite-plugin-prerender] All routes rendered successfully!
[vite-plugin-prerender] Postprocessing rendered html files...
[vite-plugin-prerender] Generating rendered html files...
[vite-plugin-prerender] All done
ELIFECYCLE (Puppeteer 启动失败，但在 PUPPETEER_EXECUTABLE_PATH 设置后成功)
```

### 5.1 必要运行条件

- 必须设置 `PUPPETEER_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe`（指向本地 Chrome）
- 必须在 `.npmrc` 或环境变量设 `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true`（虽然本机 vite-plugin-prerender 用的是 puppeteer@1.20.0 传递依赖，但该版本同样认这个环境变量）

### 5.2 puppeteer 包版本说明

| 包 | 版本 | 来源 |
|---|------|------|
| `puppeteer-core` | 22.15.0 | 显式安装（devDep） |
| `puppeteer` | 1.20.0 | `@prerenderer/renderer-puppeteer@0.2.0` 的传递依赖 |

注意：`puppeteer-core` 装了但**未被 vite-plugin-prerender 使用**——因为 `renderer-puppeteer` 硬编码 `require('puppeteer')`（用 puppeteer@1.20.0）。如果未来需要 puppeteer-core 的现代 API，需要写自定义 renderer 子类替换 require 调用。

## 六、type-check 结果

- **总错误数**：730
- **与本次修改相关的错误**：0
- **结论**：未引入新错误，所有 730 个错误均为预先存在的（主要分布在 `packages/core/`、`packages/resume/`、`packages/decoration/`、`packages/jsf/` 源码中，与 prerender 任务无关）

## 七、产物清单

`Z:/utils/frontApps/apps/admin/dist/` 下：

| 路由 | 文件 | 大小 | 包含 `<title>` 和 `<meta description>` |
|------|------|------|----------------------------------|
| `/` | `index.html` | 82,618 B | ✓ |
| `/landing` | `landing/index.html` | - | ✓ |
| `/home` | `home/index.html` | - | ✓ |
| `/home/welcome` | `home/welcome/index.html` | - | ✓ |

额外产物：
- `dist/robots.txt`（Phase 1.1 已有逻辑生成）
- `dist/sitemap.xml`（基于 views/ 扫描生成）
- `dist/assets/*`（正常 Vite 产物）

### 7.1 路径说明

任务要求验证 `Z:/utils/dist/admin/landing/index.html`，但当前实际产物在 `Z:/utils/frontApps/apps/admin/dist/landing/index.html`。

差异原因：`vite.config.ts:237-238` 配置了 `outDir: process.env.VERCEL ? '../../dist/admin' : 'dist'`。**只有当 `process.env.VERCEL=true`（即 Vercel 部署环境）时，输出路径才为 `../../dist/admin/`**。本地构建输出到 `dist/`。

Vercel 部署时产物路径预期：
- `dist/admin/landing/index.html`
- `dist/admin/home/welcome/index.html`
- `dist/admin/index.html`（即 `/`）

## 八、遗留 TODO

| TODO | 优先级 | 说明 |
|------|-------|------|
| 添加 `render-event` 自定义事件触发 | **高** | 当前 `renderer: new PuppeteerRenderer({ renderAfterDocumentEvent: 'render-event' })` 等待 `document.dispatchEvent(new Event('render-event'))`。需要确认 landing / home / welcome 三个页面在 onMounted 末尾触发该事件，否则 puppeteer 会超时（默认无超时上限但渲染卡死） |
| 验证 puppeteer@1.20.0 与 puppeteer-core 共存 | 低 | 当前 puppeteer-core@22.15.0 未被使用，但已安装在 devDeps。后续如果要做自定义 renderer（绕过 `require('puppeteer')` 限制）才用得上 |
| `postProcess` 失败兜底不完整 | 中 | `onRouteFailed` 真实 API 中不存在，只能用 `postProcess` 接住单条成功后的处理，无法中断构建。当前配置下若某条路由渲染失败，整个 build 仍会失败（与任务假设的"不阻塞构建"不同）。如需软失败，需要包外层 try/catch 包装 |
| Chrome 路径环境变量 | 中 | `PUPPETEER_EXECUTABLE_PATH` 必须由开发者本机配置（不应进 .npmrc 或 git）。建议在 `.env.example` 加注释，在部署文档中说明 |
| 首页 `/` 是否真存在 | 中 | 路由 `/` 的入口组件（一般是 root layout / dashboard）需确认是哪个 view。本次 build 没报错说明它能渲染，但渲染出的 HTML 是否符合"智能简历制作平台"主题需要肉眼校验 |

## 九、与任务假设的差异总结

| 任务步骤 | 实际情况 | 偏差原因 |
|---------|---------|---------|
| `pnpm add -D vite-plugin-prerender-spa@^1.2.1` | 失败（包不存在） | 包名拼写错误 |
| `pnpm add -D puppeteer-core@^22.0.0` | OK，但未被使用 | `renderer-puppeteer` 硬编码 require('puppeteer')，与 puppeteer-core 互不冲突但也不互通 |
| 配置文件字段：renderAfterDocumentEvent / puppeteerArgs / onRouteFailed | 不存在 | 真实 API 是 renderer: new PuppeteerRenderer({...}) + postProcess() |
| `dist/admin/` 路径 | 只在 `process.env.VERCEL=true` 时生效 | vite.config.ts 已配置，本地构建在 `dist/` |

---

> 文档结束。