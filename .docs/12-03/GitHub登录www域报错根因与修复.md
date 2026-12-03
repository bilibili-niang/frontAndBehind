# GitHub 登录 www 域报错：根因与修复

> 日期：2026-12-03
> 现象：`https://www.fight4beauty.com/share/home` 点「使用 GitHub 登录」后登录不成功 / 报错。
> 用户提示「需要改 Cloudflare」，实际根因在后端 OAuth 回跳白名单与生产配置，Cloudflare 侧无需改动。

## 1. 证据链（系统化调试：先复现与追踪数据流）

| 证据 | 结论 |
|------|------|
| 两域构建产物 `GITHUB_OAUTH_BASE="https://api.fight4beauty.com"` | 前端授权/config/exchange 都直连生产 api，链路起点正确 |
| `www` 与 `api` 的 `/api/auth/github?front=...` 均 302 到 GitHub authorize | API 可达，CF 边缘转发正常，**不是 CF 路由问题** |
| 生产 `github_oauth.frontendBase = https://zandian.fight4beauty.com`（config-admin 读回） | 兜底域指向旧站 |
| 用真实 `state` 分别以 `front=www` / `front=zandian` 走 callback（假 code） | 两者回调都 302 到 `zandian/?github_error=token` |
| 对照实验：临时把 `frontendBase` 改为 www 后重测 | `front=www` 与无 front 兜底都回到 `www/?github_error=...` |

**关键判定**：`front=www` 走 callback 时没能带回自己的 origin，说明 `resolveFrontOrigin` 在 authorize 阶段拒绝了 www（白名单只认当时 `frontendBase` 的 origin=zandian + localhost）。GitHub 授权成功后 ticket 302 回旧域 zandian，www 页面始终等不到 `github_ticket`，表现即为「登录报错/无反应」。

`github_error=token` 是本次用假 code 的预期结果，恰好证明**回跳目标域**已随配置切换，与登录成功与否无关。

## 2. 修复（两层，均已落地）

### 2.1 配置层热修复（立即生效，无需部署）

通过管理端点 `PUT /api/auth/github/config-admin`（jwtMust + roleMust('admin')）把 `frontendBase` 从旧域改为 www：

```json
{ "clientId": "Ov23lis65uhjnueHZj4A", "clientSecret": "<原值>", "frontendBase": "https://www.fight4beauty.com" }
```

回读确认 + 真实 state 复测：callback 已回到 `https://www.fight4beauty.com/?github_error=token`（假 code），授权入口与兜底均落 www。

### 2.2 代码层根治（防再次切域复发）

- `backend/apps/crossPlatformBackend/src/controller/AuthGithub/frontOrigins.ts`（新增纯函数）
  - `KNOWN_FRONT_ORIGINS`：`www` + `zandian` 两个生产域，与 `frontendBase` 解耦。
  - `resolveFrontOrigin(conf, front)`：白名单 = 已知生产域 ∪ `frontendBase` origin ∪ localhost/127.0.0.1；校验通过返回完整 URL（保留 pathname，绑定回跳落回发起页）。
  - 任意外部 origin / 非法 URL → `undefined` 回落 frontendBase，保持 open redirect 防护。
- `backend/apps/crossPlatformBackend/src/controller/AuthGithub/index.ts`
  - 删除内联单域版 `resolveFrontOrigin`，改为从 `./frontOrigins` 导入。
  - 效果：切换 `frontendBase` 只改变「无 front 时的兜底落点」，不再连带收紧发起域白名单；www / zandian 两域发起的登录都能正确回跳。
- `backend/.test/crossPlatformBackend/unit/controller/FrontOrigins.test.ts`（新增，5 用例）
  - 覆盖两生产域与 frontendBase 解耦、带 pathname 回跳、自定义同源与本地域、外部 origin/非法 URL 拒绝、frontendBase 为空不抛错。

## 3. 验证

| 项 | 结果 |
|----|------|
| 单测 `FrontOrigins.test.ts` | 5/5 通过 |
| eslint（controller 两个改动源码） | 0 错误；`.test/` 目录无独立 eslint 配置，测试文件不参与 lint（仓库惯例） |
| `build:packages && adminBackend:typecheck` | 通过 |
| 生产配置回读 | `frontendBase=https://www.fight4beauty.com` |
| 生产 callback 真实 state 复测 | 回到 www（带假 code 的 token 错误，证明回跳域正确） |

## 4. 仍需人工确认

- **端到端真实授权**：本次未用真实 GitHub 账号走完整授权（浏览器自动化无 GitHub 登录态，Cloudflare 控制台登录又被安全验证拦截）。请人工点一次「使用 GitHub 登录」，确认跳 GitHub → 授权 → 回 www 带 `github_ticket` → 自动登录。
- **Cloudflare 无需改动**：证据显示 www/api 的 `/api/auth/github*` 路由都正常 302，CF 边缘转发无问题；报错在后端回跳白名单，已在代码+配置层修复。若你此前看到 CF 上有相关 Page Rule/Worker，可另行核对是否与本链路有关，但本次修复不依赖它。

## 5. 设计取舍

- 为何不把白名单也放进 `cron_config`：front 白名单是代码级安全边界（open redirect 防护），放数据库可热改但会引入「配置被误改成外部域」的风险；已知生产域数量少且稳定，代码登记 + 单测锁定更稳。
- 为何保留 `frontendBase`：它是无 front 时的兜底落点（如恶意/异常请求、老客户端），仍需可配置；本次只让它不再兼任白名单单一来源。
