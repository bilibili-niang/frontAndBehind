# GitHub 登录修复与遗留问题清单

> 日期：2026-11-10（工作始于 11-09 深夜）
> 关联需求：本地/生产 GitHub OAuth 登录链路修复

## 一、本次已完成的修复（已提交并推送）

| Commit | 内容 |
|--------|------|
| `b4864e7c` | fix(auth): authorize 接受 `front` origin（白名单校验后随 state 存内存），callback 302 回跳优先用之；前端新增 `VITE_GITHUB_OAUTH_BASE`，授权入口/config 探测/exchange 统一直连与 GitHub 回调同实例的后端；useGithubCallback 补 `github_error` 提示 |
| `4a6b7f68` | docs(skills): 技能索引同步 `.zcode/skills` 全量清理现状 |
| `9de0c554` | feat(auth): 新增 GET/PUT `/api/auth/github/config-admin`（jwtMust + roleMust('admin')），cron_config `github_oauth` 明文读写，供生产修正 frontendBase 无需登服务器改库 |

**自测结论**：

- eslint 通过（前端 3 个改动文件 + 后端 AuthGithub/index.ts 均干净）
- 浏览器实测（Playwright）：本地点「使用 GitHub 登录」→ 成功 302 到 `github.com/login/oauth/authorize`（client_id/state 正常），probe 直连生产 `/config` 返回 enabled=true
- 23:21 首次部署（至 `4a6b7f68`）health[200] 成功

## 二、遗留问题清单（按优先级）

### 1. ⛔ 生产容器 502 —— 修复 commit `bc0cc2ac` 尚未推送（最高优先级）

- **根因**：并行会话推的 `c0b8264b`（LLM 播种）把 `middleware/index.ts` 的 `export * from './permission'` 弄丢了，而 `AuthGithub/index.ts` 用的是 `import { roleMust } from '@/middleware'` → 生产 tsc 报 `TS2305` → 容器 Exit(2) → `api.fight4beauty.com` 全域 502（CF 边缘正常、Host Error）
- **修复已就绪**：并行会话已在本地生成 `bc0cc2ac fix(middleware): middleware/index 补导出 permission，修复启动崩溃`，本地 main 领先 origin/main **1 个 commit 未推送**
- **动作**：`git push origin main`（推送即触发 webhook 自动重建部署，自检过 health[200] 即恢复）
- 注意：`LlmProviderController` 现用深路径 `import { roleMust } from '@/middleware/permission'`，与 §7.1「禁止深路径导入」规范冲突，可顺手改回聚合导入

### 2. 生产 cron_config `github_oauth.frontendBase` 待更新

- 现值指向旧域名 `https://fight4beauty.com/pkg-admin`（该域名下无前端站，404）；前端实际部署在 `zandian.fight4beauty.com`
- **动作**：容器恢复后，用 `icestone` 账号调 `PUT /api/auth/github/config-admin`（`9de0c554` 新增），整体替换为：

```json
{ "clientId": "<现值>", "clientSecret": "<现值>", "frontendBase": "https://zandian.fight4beauty.com/pkg-admin" }
```

- 该字段同时是 `front` 参数白名单锚点（zandian 域的 front 靠它放行）和 state 校验失败路径的回退，不改则生产站（zandian 域）登录仍会回落 404

### 3. 端到端回归验证（依赖问题 1、2 完成）

- 本地：点登录 → GitHub 授权 → 应回跳 `localhost:3300/?github_ticket=...` → 自动换票登录成功（本次修复的目标场景，未走到这一步）
- 生产：zandian 域点登录 → 应回跳 zandian 域带 ticket
- 绑定流程：`PUT config-admin` 后到后台设置页验证 GitHub 绑定

### 4. 已知限制（可接受，暂不处理）

- 绑定流程（`bindGithub`）在**本地开发**环境依然走本地后端 → GitHub 回调到生产后端时 state 必然失败。修复需要跨实例传登录态（本地 JWT 与生产密钥不同），成本高于收益；生产绑定不受影响
- `front` 白名单放行 localhost/127.0.0.1 是为开发便利，若未来生产前端暴露在 localhost 域名伪造场景下需收紧

## 三、过程记录（bug 调查摘要）

- 用户本地点 GitHub 登录 → 跳 `fight4beauty.com/pkg-admin/?github_error=state` 404
- 链路分析：本地前端 authorize 走 vite proxy 到本地后端（state 存本地进程）→ GitHub 回调固定到生产后端（OAuth App 单回调 URL）→ 生产无此 state → `github_error=state` → 回跳过期 frontendBase → 404
- 部署排查：webhook 日志经 SSH 通道（`.temp/prod-ops-check-1027/diag.py`）读取，确认 tsc 编译失败为容器退出原因；23:25 起 502
- 教训：并行 AI 会话同时改同一仓库，一方删除聚合导出、另一方使用聚合导入，需以编译门禁（部署前 tsc）兜底

## 四、改动文件

- `backend/apps/crossPlatformBackend/src/controller/AuthGithub/index.ts`（front 回跳 + config-admin 端点）
- `frontApps/apps/admin/.env.development`（新增 `VITE_GITHUB_OAUTH_BASE`）
- `frontApps/apps/admin/src/api/github.ts`（`GITHUB_OAUTH_BASE` 常量）
- `frontApps/apps/admin/src/composables/authFlow.tsx` / `useGithubCallback.ts`
- `skills/INDEX.md`、`AGENTS.md`（技能索引漂移修正）
