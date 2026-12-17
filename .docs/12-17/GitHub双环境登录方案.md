# GitHub 本地与线上双环境登录方案

> 日期：2026-12-17
> 作者：AI 助手
> 状态：已实施（代码改动已提交；外部 GitHub App 回调登记与本地 DB OAuth 配置需在对应环境完成）

## 1. 背景

线上 GitHub 登录此前已从废弃的 `https://api.fight4beauty.com` 切到可用链路；但本地 Dev 环境目前还不能形成独立、可复现的 GitHub 登录闭环。

本次需求不是重做登录页，也不是改造权限体系，而是明确两套环境下 OAuth 授权入口、回调地址、票据交换的归属，并把现有代码阻碍、环境变量、GitHub OAuth App 登记和自测口径梳理清楚。

## 2. 目标

1. 本地 Dev 环境启动前端与后端后，可完成 GitHub 登录闭环。
2. 线上环境 GitHub 登录继续可用，且不回退到旧 `api.fight4beauty.com`。
3. 授权入口、GitHub 回调、ticket 交换落在同一个后端实例，避免进程内存中的 state/ticket 跨实例丢失。
4. 方案对照当前代码可落地，不引入未确认的新中间件或新部署形态。

## 3. 范围

### 3.1 包含

- 梳理当前前端 OAuth 基址、后端授权/回调/票据交换链路。
- 设计本地全链路登录方案，并说明备选的“本地前端挂生产后端”方案。
- 明确本地 Dev、生产环境所需环境变量与 GitHub OAuth App 回调登记。
- 列出后续需要调整的后端白名单、前端环境变量说明、单测与端到端自测项。

### 3.2 不包含

- 不改造现有用户表、角色权限体系、登录弹窗 UI。
- 不把 state/ticket 立刻迁移到 Redis；本次继续沿用单进程内存口径。
- 不新建第二个 GitHub OAuth App；本地与生产可复用同一个 App，但必须分别登记回调地址。
- 不处理与本次 OAuth 无关的榜单、详情页、采集任务问题。

### 3.3 后续扩展

如果后端未来扩展为多实例部署，当前内存 Map 无法跨实例共享 state/ticket，需要后续把 `stateStore`、`ticketStore` 迁入 Redis 或其他共享存储。该事项不属于本次编码范围。

## 4. 用户故事

### 4.1 本地开发者

作为本地开发人员，我希望在 `http://localhost:<前端端口>` 点击 GitHub 登录后，回调能回到本地后端并交换出本地登录态，以便不依赖生产账号、也能验证本地后端 OAuth 逻辑。

### 4.2 线上游客或普通用户

作为线上访问用户，我希望从 `www.fight4beauty.com`、`zandian.fight4beauty.com` 或 `play.fight4beauty.com` 发起 GitHub 登录时，回调不访问旧 `api.fight4beauty.com`，并能正常完成登录或绑定。

### 4.3 管理员

作为管理员，我希望生产 OAuth 配置只允许已知生产域名作为回调域；本地 localhost 只在开发环境生效，避免任意外部 origin 通过开放重定向进入登录链路。

## 5. 当前代码链路核对

### 5.1 前端 OAuth 基址

相关文件：

- `frontApps/apps/admin/src/api/github.ts`
- `frontApps/apps/admin/src/api/request.ts`
- `frontApps/apps/admin/src/composables/authFlow.tsx`
- `frontApps/apps/admin/src/composables/useGithubCallback.ts`

当前 OAuth 专用基址：

```ts
const rawGithubBase = import.meta.env.VITE_GITHUB_OAUTH_BASE || import.meta.env.VITE_APP_BASE_API || ''
export const GITHUB_OAUTH_BASE = rawGithubBase === 'https://api.fight4beauty.com'
  ? 'https://play.fight4beauty.com'
  : rawGithubBase
```

取值优先级：

1. `VITE_GITHUB_OAUTH_BASE`；
2. `VITE_APP_BASE_API`；
3. 空串，表示跟随当前同源 `/api`。

旧值 `https://api.fight4beauty.com` 只作为历史兼容识别值，会回落 `https://play.fight4beauty.com`，不能作为新的有效回调或代理目标。

普通 axios 实例的 `baseURL` 优先级是：

1. `VITE_APP_BASE_API`；
2. `VITE_APP_REQUEST_BASE_URL`；
3. Dev 环境下 `VITE_APP_PROXY_TARGET`；
4. 空串同源。

注意：`GITHUB_OAUTH_BASE` 不会自动读取 `VITE_APP_PROXY_TARGET`。本地开发若让 OAuth 走同源代理，需要让 `VITE_GITHUB_OAUTH_BASE` 和 `VITE_APP_BASE_API` 保持为空；如果显式配置了 `VITE_APP_BASE_API`，它也会被当作 OAuth 基址。

### 5.2 后端授权、回调与票据

相关文件：

- `backend/apps/crossPlatformBackend/src/controller/AuthGithub/index.ts`
- `backend/apps/crossPlatformBackend/src/controller/AuthGithub/frontOrigins.ts`

后端配置来自 `cron_config` 表 key `github_oauth`，字段：

| 字段 | 用途 |
|------|------|
| `clientId` | GitHub OAuth App client ID |
| `clientSecret` | GitHub OAuth App client secret |
| `frontendBase` | 未携带可信 `front` 时的前端兜底落点 |
| `callbackBase` | 未命中发起域时的回调兜底域，可选 |

`getOauthConfig()` 要求 `clientId`、`clientSecret`、`frontendBase` 均存在，否则 `/api/auth/github/config` 返回 `enabled: false`。

状态存储口径：

- `stateStore`：state 10 分钟过期；
- `ticketStore`：ticket 5 分钟过期，一次性消费；
- 两者都是单进程内存 Map，代码注释明确按单实例部署口径设计。

### 5.3 当前白名单实际情况

`frontOrigins.ts` 中实际存在两组白名单：

#### 前端发起落点白名单 `KNOWN_FRONT_ORIGINS`

```ts
https://www.fight4beauty.com
https://zandian.fight4beauty.com
```

另外 `resolveFrontOrigin()` 还放行：

- 配置 `frontendBase` 的同源；
- `localhost`；
- `127.0.0.1`。

#### OAuth 回调白名单 `KNOWN_CALLBACK_ORIGINS`

```ts
https://www.fight4beauty.com
https://zandian.fight4beauty.com
https://play.fight4beauty.com
```

当前 `resolveCallbackUrl()` 遇到 `http://localhost:3300` 这类本地 front 时，并不生成本地回调地址，而是回落到：

```text
https://play.fight4beauty.com/api/auth/github/callback
```

也就是说，**现有代码的本地发起域虽然被允许作为回调后的前端落点，但回调地址仍固定落到生产后端**。这与前端代码注释中“本地开发回调固定在生产后端”的口径一致。目标方案需要把本地链路改成“本地后端发起、本地后端回调、本地后端换票”。

### 5.4 现有后端端点

| Method | Path | 用途 |
|--------|------|------|
| GET | `/api/auth/github/config` | 探测 GitHub 登录是否已配置 |
| GET | `/api/auth/github?front=<origin>` | 生成 GitHub 授权 URL 并 302 |
| GET | `/api/auth/github/callback` | GitHub 回调，换 token、拉用户、签发 JWT、生成 ticket |
| POST | `/api/auth/github/bind` | 已登录用户发起 GitHub 绑定 |
| DELETE | `/api/auth/github/bind` | 解绑当前账号 GitHub |
| GET | `/api/auth/github/bind-status` | 查询当前账号绑定状态 |
| GET | `/api/auth/github/exchange` | ticket 一次性换取 token 与 userInfo |

## 6. 推荐目标方案：本地全链路登录

### 6.1 本地 Dev 链路

推荐链路：

```text
浏览器打开 http://localhost:<前端端口>
  → 前端点击 GitHub 登录
  → 本地前端同源 /api/auth/github（Vite proxy 转发到本地后端）
  → 本地后端生成 state，并 302 到 GitHub 授权页
  → GitHub 回调 http://localhost:<前端端口>/api/auth/github/callback
  → Vite proxy 转发到本地后端
  → 本地后端校验 state、换 GitHub token、拉用户、生成 ticket
  → 302 回本地前端，携带 github_ticket
  → 前端同源 /api/auth/github/exchange 换本地 token 和 userInfo
  → 写入本地登录态
```

这套链路中，state 和 ticket 始终存在本地后端进程内，不会出现“回调打到生产、交换打到本地”的票据丢失问题。

### 6.2 本地环境变量

仓库内 `.env.development`、`.env.local` 等真实环境变量不入库。以下为实施时需要在本地补充的变量口径：

```dotenv
# frontApps/apps/admin/.env.development 或 .env.local

# Dev 下 Vite 代理目标；端口以本地后端 .env.development 的 PORT 为准
VITE_APP_PROXY_TARGET=http://localhost:<后端端口>

# OAuth 专用基址留空，跟随同源 /api；不要硬编码生产 play 域
VITE_GITHUB_OAUTH_BASE=

# 若配置 VITE_APP_BASE_API，它也会作为 OAuth 基址；
# 本地开发时应指向同一个本地后端，不能普通请求打本地、OAuth 打生产
VITE_APP_BASE_API=
```

后端本地数据库中的 `github_oauth` 配置需要满足：

- `clientId`、`clientSecret` 可用；
- `frontendBase` 指向本地前端，例如 `http://localhost:3300`；
- `callbackBase` 可留空；本地发起域应优先生成本地回调地址。

需要注意：当前后端管理端保存配置接口的 `frontendBase` 正则只接受含 `.` 的 `http(s)` 地址，`localhost` 会被拦截。如果后续希望通过管理后台保存本地配置，需要同步放宽开发环境校验；如果直接写入本地数据库配置，则可绕过该 UI 校验，但真实密钥仍不得提交 Git。

### 6.3 线上链路

生产链路保持现有形态：

```text
浏览器 → https://www.fight4beauty.com
  → /api/auth/github 经同源代理到生产后端
  → GitHub 授权
  → 生产后端回调 /api/auth/github/callback
  → 生产后端校验 state、换 token、生成 ticket
  → 回前端携带 github_ticket
  → /api/auth/github/exchange 换登录态
```

GitHub OAuth App 后台可登记多个 callback URI（2026-08-14 后单个 OAuth App 最多支持 10 个）。生产回调地址建议登记：

```text
https://www.fight4beauty.com/api/auth/github/callback
https://zandian.fight4beauty.com/api/auth/github/callback
https://play.fight4beauty.com/api/auth/github/callback
```

本地开发地址建议同时登记 `localhost` 与 `127.0.0.1` 口径；OAuth 回环地址更推荐使用 `127.0.0.1`：

```text
http://localhost:3300/api/auth/github/callback
http://127.0.0.1:3300/api/auth/github/callback
```

如果本地后端端口直连也需要调试，可额外登记：

```text
http://127.0.0.1:<后端端口>/api/auth/github/callback
```

安全注意：除非确有必要，关闭已登记回调 URI 的 wildcard matching，避免授权码被发送到受控子路径或任意外部站点。

## 7. 备选方案：本地前端挂生产后端

另一种方式是本地前端只调试 UI，OAuth 整条链路挂生产后端：

- 授权入口打 `https://play.fight4beauty.com`；
- GitHub 回调打生产后端；
- state/ticket 存在生产进程；
- 本地前端 `exchange` 也必须打生产后端。

### 7.1 优点

- 本地后端可以不配置完整 OAuth 凭据；
- 登录弹窗、落地提示、错误提示可以较快验证。

### 7.2 缺点

- 不能验证本地后端授权、回调、建号、绑定逻辑；
- 登录账号落到生产库，容易产生测试用户；
- 本地后端改动不会被 GitHub 登录链路覆盖；
- 一旦本地前端普通请求与 OAuth 请求打到不同后端，ticket 必然失效。

该方案只作为前端 UI 调试兜底，不作为本地开发主方案。

## 8. API 契约

### 8.1 `GET /api/auth/github/config`

用途：弹窗打开时探测 GitHub 登录是否开放。

响应：

```ts
{
  code: 200,
  success: true,
  msg: 'ok',
  data: { enabled: boolean }
}
```

### 8.2 `GET /api/auth/github?front=<前端origin>`

用途：生成 GitHub 授权 URL。

行为：

- 未配置 OAuth 时，302 回前端并带 `github_error=not_configured`；
- 已配置时，302 到 `https://github.com/login/oauth/authorize`，参数包含 `client_id`、`scope`、`state`、`redirect_uri`。

### 8.3 `GET /api/auth/github/callback?code=<code>&state=<state>`

成功：

- 登录场景：302 回前端，携带 `github_ticket=<ticket>`；
- 绑定场景：302 回前端，携带 `github_bind=ok`。

失败错误参数：

| 错误码 | 含义 |
|--------|------|
| `state` | state 缺失、过期或已被消费 |
| `token` | GitHub code 换 access_token 失败 |
| `user` | 拉取 GitHub 用户信息失败 |
| `server` | 回调服务端异常 |
| `bind_user_gone` | 绑定目标用户已不存在 |
| `bind_conflict` | 当前账号已绑定其他 GitHub |
| `bind_taken` | 该 GitHub 已绑定其他账号 |

### 8.4 `POST /api/auth/github/bind`

用途：已登录用户发起绑定。

当前实现通过 query 参数传参，请求体为 `null`：

```text
POST /api/auth/github/bind?syncProfile=<true|false>&front=<encoded-url>
```

成功响应：

```ts
{
  code: 200,
  success: true,
  msg: 'ok',
  data: {
    authorizeUrl: string
  }
}
```

### 8.5 `GET /api/auth/github/bind-status`

成功响应：

```ts
{
  code: 200,
  success: true,
  msg: 'ok',
  data: {
    bound: boolean,
    githubLogin: string | null
  }
}
```

### 8.6 `GET /api/auth/github/exchange?ticket=<ticket>`

成功响应：

```ts
{
  code: 200,
  success: true,
  msg: 'ok',
  data: {
    token: string,
    userInfo: {
      id: string,
      userName: string,
      avatar: string | null
    }
  }
}
```

ticket 无效、过期或重复消费时：

```ts
{
  code: 500,
  success: false,
  msg: '票据无效或已过期',
  data: null
}
```

## 9. 边界与异常场景

| 场景 | 期望行为 |
|------|---------|
| 本地后端未配置 OAuth 凭据 | `/config` 返回 `enabled: false`，前端不显示 GitHub 按钮 |
| GitHub 后台未登记 localhost 回调 | GitHub 侧提示 redirect_uri 不匹配，需先在后台补登记 |
| state 缺失、过期或重放 | 回调回到前端错误提示，不签发登录态 |
| ticket 过期、重复消费或跨实例查询 | exchange 返回“票据无效或已过期” |
| 授权入口与回调打到不同后端 | 本次方案必须避免；后续多实例部署需引入共享 state/ticket 存储 |
| 普通请求打本地后端、OAuth 打生产后端 | 视为配置错误；前端环境变量必须指向同一后端实例 |
| 任意外部 origin 作为 `front` | 白名单拒绝，回落 `frontendBase` 或生产兜底域，禁止开放重定向 |
| 旧 `api.fight4beauty.com` 出现在配置中 | 仅允许历史兼容回落；不得作为新的有效回调、代理目标 |

## 10. 实施计划（编码前待评审）

### P1. 拆分并修正回调白名单

在 `frontOrigins.ts` 中明确区分：

1. 允许回跳的前端来源域；
2. 允许写入 `redirect_uri` 的回调域。

本地 `localhost` / `127.0.0.1` 仅在开发链路允许生成本地回调；生产域保持严格白名单。非法外部 origin 不得进入 `redirect_uri`。

### P2. 调整回调地址生成逻辑

`resolveCallbackUrl()` 需要满足：

- 生产发起域：返回对应生产前端/代理域回调；
- 本地发起域：返回本地前端域或本地后端域回调；
- 未识别来源：使用配置 `callbackBase`，再兜底 `play.fight4beauty.com`；
- 禁止生成旧 `api.fight4beauty.com`。

### P3. 补全前端环境变量说明

在前端 `.env.example` 或对应环境变量模板中说明：

- `VITE_GITHUB_OAUTH_BASE`：OAuth 专用基址，优先级最高；
- `VITE_APP_BASE_API`：普通后端基址，同时会被 OAuth 基址作为次选；
- `VITE_APP_REQUEST_BASE_URL`：普通请求次选基址；
- `VITE_APP_PROXY_TARGET`：仅 Dev 代理目标；
- 本地开发建议 OAuth 留空走同源 `/api`；
- 旧 `api.fight4beauty.com` 只能作为历史识别值，不能作为有效目标。

### P4. 补充后端配置校验说明

如果本地开发需要通过管理后台保存 `localhost` 配置，需要评估 `frontendBase` 校验正则是否允许开发环境本地地址；生产环境回调域仍必须保持已知域名白名单。

### P5. 补充单元测试

覆盖：

- 生产 `www` 发起 → 回调 `www`；
- 生产 `zandian` 发起 → 回调 `zandian`；
- 本地 `localhost:3300` 发起 → 回调本地地址；
- 本地 `127.0.0.1` 发起 → 回调本地地址；
- 非法 origin → 回落已知生产兜底域；
- 旧 api 域不出现在生成结果中；
- ticket 过期、重复消费返回失败。

### P6. 端到端自测

本地：

1. 启动本地后端和前端；
2. 访问 `/api/auth/github/config`，确认 `enabled: true`；
3. 打开登录弹窗，确认 GitHub 按钮可见；
4. 点击后检查授权 URL 的 `redirect_uri` 为 localhost；
5. 授权后回调 state 校验通过；
6. ticket 交换成功，登录态写入；
7. 绑定账号场景回 `/setting/profile` 后提示绑定成功。

线上：

1. 生产授权 URL 回调指向 `www`、`zandian` 或 `play`；
2. 回调不访问旧 api 域；
3. ticket 交换成功；
4. 无效、过期或重复 ticket 显示既有错误提示。

## 11. 风险与应对

| 等级 | 风险 | 影响 | 应对 |
|------|------|------|------|
| P0 | 授权入口、回调、交换落到不同后端实例 | state/ticket 查不到，登录失败 | 本次环境变量和回调域按同实例口径设计；后续多实例再迁入 Redis |
| P1 | 本地复用生产 OAuth App 凭据 | 本地配置失误可能影响生产授权体验 | 本地回调地址独立登记；真实凭据只放本地私有配置，不入库 |
| P1 | localhost 被误用于生产 | 安全边界混乱 | 生产白名单不包含 localhost；生产兜底固定为已知生产域 |
| P1 | GitHub 后台未登记回调地址 | GitHub 侧 redirect_uri 不匹配 | 实施前先补齐生产与本地回调登记 |
| P1 | 回调 URI 开启 wildcard matching | 授权码可能被发送到受控子路径或任意外部站点 | 非必要关闭通配匹配；只登记精确本地与生产地址 |
| P2 | 旧 api 域残留 | 登录再次 502 | 搜索 OAuth 配置、代理重写、前端 env 示例，禁止旧域作为有效目标 |
| P2 | 本地数据库未配置 OAuth | 按钮不显示 | 启动前先访问 `/api/auth/github/config` 确认 `enabled: true` |

## 12. 验收标准

- [ ] 本地 Dev 环境可完成 GitHub 登录闭环；
- [ ] 线上环境 GitHub 登录闭环不回退到旧 api 域；
- [ ] 授权入口、回调、交换命中同一后端实例；
- [ ] 白名单测试覆盖本地、生产、非法来源三类场景；
- [ ] 前端类型检查、后端相关 lint 和代理脚本语法检查通过；
- [ ] GitHub OAuth App 后台登记本地与生产全部回调地址；
- [ ] 文档中列出的环境变量、端点和错误码与实际代码一致。

## 13. 本次代码自检修订记录

对照实际代码复核后，已修正以下初版不准确之处：

1. **生产前端白名单范围**：`KNOWN_FRONT_ORIGINS` 实际只有 `www`、`zandian`；`play.fight4beauty.com` 只在回调白名单中，不能写成前端发起白名单。
2. **当前本地回调行为**：现有代码遇到 localhost 发起域仍回落生产 `play`，并不是已经支持本地回调；本方案描述的是后续目标行为。
3. **后端配置保存校验**：当前管理端保存配置的 `frontendBase` 正则会拒绝 `localhost`；这是本地全链路落地时需要评估的阻碍项。
4. **OAuth 基址变量来源**：`GITHUB_OAUTH_BASE` 只读取 `VITE_GITHUB_OAUTH_BASE` 和 `VITE_APP_BASE_API`，不会自动读取 `VITE_APP_PROXY_TARGET`；本地空串才会走 Vite 同源代理。
5. **契约与边界补全**：补充现有端点请求/响应口径、错误码、ticket 重复消费、跨实例票据失效等场景。
6. **绑定接口参数位置**：当前 `POST /api/auth/github/bind` 的 `syncProfile`、`front` 走 query 参数，请求体为 `null`，文档已按真实实现修正。
7. **响应码口径**：后端成功响应使用 `ResponseCode.OK = 200`，文档已把示例中的 `code: 0` 修正为 `200`。
8. **GitHub 回调登记**：2026-08-14 后单个 OAuth App 最多支持 10 个 redirect URI；本地与生产可在同一 App 内分别登记，非必要关闭 wildcard matching。
