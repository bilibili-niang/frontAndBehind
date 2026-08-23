# admin 项目集成 Vercel Web Analytics

## 一、需求

为 `admin`（`@pkg/admin`，位于 `frontApps/apps/admin`）启用 Vercel Web Analytics，实现：

1. 部署到 Vercel 后，Vercel 控制台能自动看到页面访问量、独立访客等指标。
2. SPA 路由切换时自动上报 `pageview`（不需要手动监听 `router.afterEach`）。
3. 仅在生产环境上报，避免本地开发数据污染控制台。

## 二、技术调研

Vercel 官方包 `@vercel/analytics` 提供了多框架入口（见 `node_modules/@vercel/analytics/package.json` 的 `exports`）：

- `@vercel/analytics/react`
- `@vercel/analytics/next`
- `@vercel/analytics/nuxt`
- `@vercel/analytics/remix`
- `@vercel/analytics/sveltekit`
- `@vercel/analytics/astro`
- `@vercel/analytics/vue`  ← **admin 使用此入口**
- `@vercel/analytics`（根入口，导出 `inject()` 等命令式 API，框架无关）

`admin` 是 Vue 3 + Vue Router + Vite 项目，控制台截图的 "Add the React component" 不适用，应使用官方 Vue 入口 `@vercel/analytics/vue`。该入口导出一个 `Analytics` 组件，内部使用 `useRoute()` 监听路由变化并自动调用 `window.va('pageview', { route, path })`。

## 三、改动文件

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `frontApps/apps/admin/package.json` | 新增依赖 | `pnpm add @vercel/analytics` → `"@vercel/analytics": "^2.0.1"` |
| `frontApps/apps/admin/src/App.tsx` | 引入组件 | 引入 `Analytics` 并在 `<BaseApp>` 内挂载 |
| `frontApps/pnpm-lock.yaml` | 锁定依赖 | 由 pnpm 自动更新 |

`frontApps/apps/admin/pnpm-lock.yaml` 不存在（被 pnpm 提升到根 `frontApps/pnpm-lock.yaml`），由 pnpm 自动管理。

## 四、关键代码位置

### 4.1 `package.json`

第 31 行新增：

```json
"@vercel/analytics": "^2.0.1",
```

### 4.2 `frontApps/apps/admin/src/App.tsx`

完整修改片段（变更行用注释标出）：

```tsx
import { BaseApp } from '@pkg/core'
import { defineComponent, onMounted } from 'vue'
import { RouterView } from 'vue-router'
import { Analytics } from '@vercel/analytics/vue'  // ← 新增
import '@pkg/styles'
import './app.scss'
import { initTheme } from '@/composables/theme'
import { createDebugLogger, DebugPanel } from '@pkg/debug'

export default defineComponent({
  name: 'App',
  setup() {
    initTheme()
    onMounted(() => { createDebugLogger() })

    return () => (
      <BaseApp>
        <RouterView/>
        <DebugPanel />
        {/* Vercel Web Analytics：自动跟踪 SPA 路由变化，仅在生产构建上报 */}  // ← 新增
        <Analytics mode="auto" />                                                 // ← 新增
      </BaseApp>
    )
  },
})
```

### 4.3 关键配置说明

- `mode="auto"`：由 SDK 自动判断环境。开发环境 `process.env.NODE_ENV === 'development'`，不发送真实事件但仍加载 debug 脚本；生产环境 `process.env.NODE_ENV === 'production'`，发送真实事件。Vite 在 build 时会把 `process.env.NODE_ENV` 替换为 `'production'`，因此本地 dev 不会污染控制台。
- 组件必须放在 `vue-router` 上下文内（`app.use(router)` 之后），因为内部使用 `useRoute()` 拿到 `path / params`，并把动态段（`/users/123`）转成模板化路径（`/users/[id]`）以避免统计面板被参数污染。本项目的 `<Analytics>` 在 `<RouterView>` 同级，可正确获取当前路由。
- 组件不渲染任何 DOM（`render() { return null }`），仅是 `onMounted` 钩子 + `watch(route)`，对页面布局零影响。

## 五、为什么不用根入口的 `inject()`

- `inject()` 只在调用瞬间注入一次 `script` 标签，不会订阅 `vue-router` 变化，需要业务侧自行实现 `router.afterEach` 上报，重复造轮子。
- `Analytics` 组件封装了 `useRoute` 监听 + 路径模板化，对 Vue 项目更自然。
- 两者底层一致（都通过 `window.va` 队列上报），不影响数据。

## 六、风险与验证

### 风险

1. **`type-check`（`vue-tsc --build`）报错与本次集成无关**：
   ```
   error TS5089: Option 'jsxImportSource' cannot be specified when option 'jsx' is 'react'.
   ```
   该错误来自 `tsconfig.app.json` 第 22 行 `"jsx": "react"` 与继承的 `@vue/tsconfig/tsconfig.dom.json` 中的 `jsxImportSource` 冲突，是仓库预存在的问题。本次改动未触及 tsconfig。如需修复，可移除 `tsconfig.app.json` 中的 `"jsx": "react"`（vue-jsx 插件已通过 `compilerOptions.jsxImportSource` 注入）。
2. **第三方包 peer 警告**（与本集成无关）：`vite-plugin-ali-oss` 要求 `vite ^6 || ^7`，当前 `vite ^5`；`@vitejs/plugin-vue-jsx` 在 `packages/ui` 中也已发出类似警告。均为仓库历史问题。
3. **Vite `optimizeDeps`**：未把 `@vercel/analytics/vue` 加入 `vite.config.ts` 的 `optimizeDeps.include`。该包是纯 ESM 且体积小（gzip 后 < 2KB），Vite 默认会按需预构建；如后续出现 dev 启动缓慢或 `Loading chunk failed`，可按相同模式追加。

### 验证步骤

1. 安装成功：

   ```bash
   cd frontApps/apps/admin
   pnpm add @vercel/analytics
   # Done in 23.1s using pnpm v10.13.1
   # dependencies:
   # + @vercel/analytics ^2.0.1
   ```

2. 生产构建通过：

   ```bash
   pnpm build
   # ✓ built in 48.22s
   ```

3. 产物中已包含 Vercel SDK：

   ```bash
   grep -c "va.vercel-scripts.com" frontApps/dist/@pkg/admin/assets/vendor-*.js
   # 命中 ≥1
   ```

4. 部署到 Vercel 后检查：
   - Vercel 项目 → Analytics 标签页 30 秒后开始显示数据。
   - 浏览器 DevTools Network 过滤 `/_vercel/insights/`，可见 `script.js` 加载和 `view` 请求。
   - 切换 SPA 路由，控制台 Top Pages 实时增加 `route` 模板化后的路径（动态段以 `[id]` 形式展示）。

5. 本地开发验证（可选）：
   - 打开 admin dev，控制台不应有真实 `view` 请求；只看到 debug 脚本提示，且 Vercel 控制台不会计入本地访问。

## 七、后续可选项

- 自定义事件：业务代码可调用 `window.va?.('event', { name: 'xxx' })` 上报按钮点击、表单提交等。
- `beforeSend` 钩子：在 `Analytics` 组件上设置 `:beforeSend="(e) => e"`，可在 SDK 端过滤敏感页面。
- Debug 模式：`<Analytics mode="auto" :debug="true" />` 可在本地强制走 debug 脚本，方便联调。
