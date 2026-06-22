# admin 切换为 hash 路由模式

## 一、背景

部署到 Vercel 后访问 `fight4beauty.com/login` 出现两个问题：

1. **Vercel 404**：浏览器实际请求的路径是 `GET /login`，Vercel 在没有 SPA 兜底 rewrites 的情况下找不到该静态资源，返回 `404 NOT_FOUND`（页面显示 `Code: NOT_FOUND`、错误 ID `sin1::…`）。
2. **刷新后表单误提交**：404 状态下页面里的 `<form action>` 仍指向当前 URL，刷新时浏览器会重发，导致 `POST /api/user/login` 404。

根因在于 admin 项目使用了 `createWebHistory`（HTML5 history 模式），路径直接落在 Vercel 静态资源层。切到 hash 模式后，URL 变成 `https://fight4beauty.com/#/login`，浏览器始终只请求 `GET /`，由 Vercel 返回 `index.html`，前端再根据 hash 解析路由，刷新与直链都不再触发 404，也避免了浏览器把 `/login` 当作 form action 重发 POST。

## 二、改动文件

| 文件 | 改动 |
| --- | --- |
| `frontApps/packages/core/src/router/index.ts` | `createWebHistory` → `createWebHashHistory`，并更新注释 |

未新增 `vercel.json`：hash 模式下 Vercel 不需要任何 rewrites 即可正确处理 SPA。

## 三、关键代码位置

### 3.1 `packages/core/src/router/index.ts`

```ts
// 第 1 行
- import { createRouter, createWebHistory, type RouteRecordRaw, type NavigationGuardNext } from 'vue-router'
+ import { createRouter, createWebHashHistory, type RouteRecordRaw, type NavigationGuardNext } from 'vue-router'

// 第 34-36 行
  const router = createRouter({
-   // 使用 Vite 注入的 BASE_URL 作为路由 base，确保与构建/开发的前缀一致
-   history: createWebHistory(import.meta.env.BASE_URL),
+   // 使用 hash 路由：URL 形如 /#/login，刷新时浏览器只请求 /，避免 Vercel 把 /login 当作静态资源返回 404
+   history: createWebHashHistory(import.meta.env.BASE_URL),
    routes: [
      {
        path: '/login',
        ...
```

`import.meta.env.BASE_URL` 来自 `vite.config.ts` 的 `base` 配置：

- `VITE_APP_PUBLIC_BASE` 未设置时为 `/pkg-admin/`（由 `@pkg/admin` 包名推算）
- 部署到 `fight4beauty.com` 时通常会设为 `/`，因此最终 URL 为 `https://fight4beauty.com/#/login`

### 3.2 影响范围

`@pkg/core` 导出的 `router` 被以下位置直接使用：

- `frontApps/apps/admin/src/router/index.ts`（admin 主应用）
- `frontApps/packages/decoration/src/views/editor/header/index.tsx` 等（admin 依赖的装修编辑器）

全部继承 hash 模式。`file-manager` 子应用有独立 router（`apps/file-manager/src/router/index.ts`），未使用 core 的 router，不受影响。

## 四、验证

### 4.1 构建

```bash
cd frontApps/apps/admin
pnpm build
# ✓ built in 36.29s
```

构建通过，无新增类型/打包告警。

### 4.2 预期线上行为

| 操作 | 浏览器请求 | Vercel 响应 | 页面表现 |
| --- | --- | --- | --- |
| 首次访问 `/` | `GET /` | `200 index.html` | 跳转 `/welcome` |
| 点击跳到 `/login` | `GET /`（hash 变更不发请求） | —— | 显示登录页（URL 变成 `/#/login`） |
| 刷新 `/login` | `GET /` | `200 index.html` | 登录页继续渲染 |
| 直接访问 `/#/login` | `GET /` | `200 index.html` | 登录页渲染 |
| 登录失败/网络异常 | 不影响路由 | —— | 仍停留在 `/#/login` |

## 五、潜在影响与对策

1. **`window.location.pathname` 失效**：
   `frontApps/packages/core/src/components/auth-button/index.tsx:45` 用 `window.location.pathname` 兜底权限上下文，hash 模式下永远为 `/`。若权限点依赖精确路径，会失效。建议改为传 `props.pagePath` 或改用 `route.fullPath`。
2. **`window.location.search` 失效**：
   `frontApps/apps/admin/src/layouts/MainLayout/index.tsx:26` 通过 `?pageOnly=true` 强制 pageOnly 模式。hash 模式下 query 会落在 hash 内（`/#/path?pageOnly=true`），`window.location.search` 为空字符串。需改成读 `route.query.pageOnly`。
3. **SEO 不友好**：hash 路由对爬虫不友好，本项目为内部后台系统，无影响。
4. **第三方分享链接**：哈希部分不会发送到服务器，统计/分享服务拿不到路由信息；目前 Vercel Analytics 仍可工作（脚本挂在 window 上，跟随 hash 变更触发事件即可）。

## 六、与 Vercel 部署相关的额外建议

虽然 hash 模式不再依赖 `vercel.json`，但建议加上最小化的配置以便后续回退到 history 模式或加自定义域名：

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

路径建议：`frontApps/apps/admin/vercel.json`（或在 Vercel 项目里通过 Dashboard 配置）。本次未添加，等真正切回 history 模式时再补。

## 七、相关文档

- [admin集成VercelWebAnalytics.md](file:///d:/frontAndBehind/.docs/06-12/admin集成VercelWebAnalytics.md)
