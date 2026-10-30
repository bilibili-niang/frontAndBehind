# Cloudflare Pages 前端部署上线

> 2026-10-30 交付。前端（frontApps/apps/admin）在 Vercel 之外新增 Cloudflare Pages 部署通道，push main 后 CF 自动打包上线，双通道互为备份。

## 1. 为什么不是服务器构建 / GitHub Actions

| 方案 | 结论 |
|------|------|
| 服务器 webhook 构建（对齐 deploy-backend 模式） | 否决：生产机 1.9G 内存仅剩 ~480M 可用、swap 已吃 1.6G，vite 构建会拖垮同机 MySQL/后端 |
| GitHub Actions | 否决：2026-09-05 起停用（免费额度耗尽，私有仓按分钟计费），AGENTS 明令勿 re-enable |
| **CF Pages Git 集成（采用）** | CF 自家 CI 在 push 时构建，免费 500 次/月，服务器零参与 |

## 2. 项目信息

| 项 | 值 |
|----|-----|
| CF 项目名 | `zandian` |
| 默认域名 | `zandian-d4p.pages.dev`（`zandian.pages.dev` 已被他人占用，pages.dev 子域全局唯一） |
| 自定义域 | `zandian.fight4beauty.com`（CNAME → zandian-d4p.pages.dev，橙云代理，CF 自动建记录） |
| 仓库连接 | GitHub App：bilibili-niang/frontAndBehind，生产分支 main |
| 账号 | zhonglikaisa@gmail.com（Account ID 49ce264afc35df9f548c891e6d7cde1e） |

## 3. 构建配置（Settings → Build）

- **Build command**：`cd frontApps && pnpm install --frozen-lockfile && pnpm --filter @pkg/admin adminFront:build`
- **Build output directory**：`frontApps/apps/admin/dist`（仓库根相对路径，填错会出现「部署成功但 1101 Worker threw exception」的空部署）
- **环境变量（Production 与 Preview 都配）**：`NODE_VERSION=20`、`PNPM_VERSION=10.13.1`
- prerender 在 CF 构建机无 Chromium 时自动跳过（`isChromiumAvailable()` 探测，puppeteer-core 不下载浏览器，frontApps/.npmrc 已禁下载），SEO 由后端 sitemap 与 Vercel 主站承担

## 4. 路由与缓存（frontApps/apps/admin/public/ 下的 CF 专属文件）

- `_redirects`：`/robots.txt`、`/sitemap.xml` 302 到 api.fight4beauty.com（后端提供）；`/* /index.html 200` SPA 兜底。302 先于静态资源匹配、200 重写仅兜底未命中资产，不会遮蔽 /assets/*
- `_headers`：`/assets/*` 永久 immutable 缓存；`/models/*` 7 天 + SWR
- 两文件对 Vercel 惰性（仅作为静态文件存在，无副作用）

## 5. 踩坑记录

1. **zandian.pages.dev 返回 Error 1101 ≠ 我们的项目**：pages.dev 子域全局唯一，`zandian` 被第三方占（其部署损坏）。CF 建项目时自动分配 `zandian-d4p` 后缀。排查时不要被 pages.dev 的表现误导，以项目列表为准。
2. **Pages 项目不在「Workers 和 Pages」列表显示的场景**：新仪表盘列表仅含 Workers 时，直接访问 `/<account-id>/pages/view/<project>/domains` 类 URL 可达。
3. GitHub App 授权是仪表盘专属交互，API/CLI 无法替代；但授权一次后（选仓库可见即代表已装）后续创建全自动。

## 6. 日常运维

- 任何 push 到 main：CF 自动构建部署（约 3~5 分钟）+ Vercel 自动部署 + 后端 webhook 部署三线并行
- 回滚：Deployments 列表选历史部署 → Rollback（即时，无需重构建）
- Preview 部署：非 main 分支 push 自动生成 preview URL（本项目 vercel.json 关了 Vercel 的分支部署，CF 侧默认开启，如不需要可在 Settings → Builds → Branch control 关闭）
