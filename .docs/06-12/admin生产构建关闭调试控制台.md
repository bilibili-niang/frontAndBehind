# admin 生产构建关闭调试控制台

## 一、需求

`build-only`（`vite build`）打包后，admin 页面右下角仍出现"调试工具"浮窗（`DebugPanel`）和带计数的小图标，问题：

1. 生产环境暴露调试入口，存在信息泄露/被恶意利用风险。
2. 浮窗依赖的 `createDebugLogger` 会在生产环境持续劫持 `console.log/info/warn/error/debug`，并对 `error` 类型调用 `throw new Error()` 抓栈，存在性能开销。

要求：**仅在开发模式（`pnpm dev`）保留调试能力，`pnpm build-only` 打包时彻底关掉，且产物中完全 tree-shake。**

## 二、改动文件

| 文件 | 改动 |
| --- | --- |
| `frontApps/apps/admin/src/App.tsx` | 用 `import.meta.env.DEV` 包住 `DebugPanel` 的渲染与 `createDebugLogger()` 的注册 |

## 三、关键代码位置

[App.tsx](file:///d:/frontAndBehind/frontApps/apps/admin/src/App.tsx) 修改片段：

```tsx
export default defineComponent({
  name: 'App',
  setup() {
    // 初始化主题（优先本地存储；否则跟随系统偏好）
    initTheme()

    // 调试日志捕获：仅在开发模式启用，build-only 打包时通过 import.meta.env.DEV 被 Vite tree-shake 掉
    if (import.meta.env.DEV) {
      onMounted(() => {
        createDebugLogger()
      })
    }

    return () => (
      <BaseApp>
        <RouterView/>
        {/* 调试工具面板：仅开发模式可见，避免生产环境暴露调试入口 */}
        {import.meta.env.DEV ? <DebugPanel /> : null}
        {/* Vercel Web Analytics：自动跟踪 SPA 路由变化，仅在生产构建上报 */}
        <Analytics mode="auto" />
        <SpeedInsights/>
      </BaseApp>
    )
  },
})
```

## 四、设计要点

1. **用 `import.meta.env.DEV` 而不是 `import.meta.env.PROD`**：开发/调试是显式开启、生产是默认关闭，语义更清晰。
2. **同时关掉 `createDebugLogger` 而不仅是 `<DebugPanel />`**：`createDebugLogger` 会劫持全局 `console` 并对每个 `console.error` `throw` 抓栈，纯属无意义开销。`onMounted` 整段用 `if (DEV)` 包住后，Vite/Rollup 在生产构建中可直接消除这块死代码。
3. **不动 `@pkg/debug` 包本身**：包内 `createDebugLogger` / `DebugPanel` 仍然按需导出，其他工作区（如 `file-manager-server`、未来的 devtools 子项目）可以继续使用。

## 五、验证

### 5.1 编译时死代码消除

`vite build` 后逐个 grep 关键标识：

```powershell
cd frontApps/dist/@pkg/admin/assets
Get-ChildItem *.js | ForEach-Object {
  $c = Get-Content $_.FullName -Raw
  foreach ($k in '查看日志','复制日志','调试工具','导出日志','清空日志','DebugPanel','createDebugLogger') {
    if ($c -match [regex]::Escape($k)) { Write-Host "$($_.Name) -> $k" }
  }
}
```

输出为空 → 产物中已无任何调试相关字符串，tree-shake 生效。

### 5.2 运行时

| 命令 | `import.meta.env.DEV` | 行为 |
| --- | --- | --- |
| `pnpm dev` | `true` | 正常注册 `createDebugLogger`，右下角显示 `DebugPanel` 浮窗 |
| `pnpm build-only` / `pnpm build` | `false` | `onMounted` 死代码被消除；JSX 渲染 `null`，不挂任何浮窗节点 |

### 5.3 包体积影响

- 开发模式无变化（条件分支求值恒为 `true`，分支被内联）。
- 生产模式会少一整块调试面板（UI 组件 + 子组件）以及劫持 `console` 的代码，间接影响首屏 JS 体积几百字节。

## 六、风险与备选方案

1. **风险**：未来若需要在测试/预发环境也想保留调试面板，可改成读 `VITE_ENABLE_DEBUG` 环境变量，规则更灵活：

   ```tsx
   const enableDebug = import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEBUG === 'true'
   {enableDebug ? <DebugPanel /> : null}
   ```

   本次未做，避免引入新的环境变量。
2. **风险**：若后续要按"用户角色"或"URL 参数 `?debug=1`"动态开启，需要把判定从编译期常量改成运行时变量，那时调试面板会进入运行时分支，需评估对包体积的影响。
3. **关联改动**：[frontApps/apps/admin/src/App.tsx](file:///d:/frontAndBehind/frontApps/apps/admin/src/App.tsx) 中已存在 Vercel Web Analytics 与 Speed Insights，生产环境这两者是预期开启的，保留即可。

## 七、相关文档

- [admin切换hash路由.md](file:///d:/frontAndBehind/.docs/06-12/admin切换hash路由.md)
- [admin集成VercelWebAnalytics.md](file:///d:/frontAndBehind/.docs/06-12/admin集成VercelWebAnalytics.md)
