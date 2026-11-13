# 账号管理登录渠道展示与GitHub解绑需求

> 日期：2026-11-13
> 作者：ZCode（AI）
> 状态：已评审待实施
> 关联：`.docs/11-10/GitHub登录修复与遗留问题清单.md`（GitHub 登录链路）

---

## 1. 背景

权限管理 → 账号管理页（`/pkg-admin/permission/account`）当前不展示账号的登录渠道。GitHub 登录链路 2026-11 上线后，出现了 GitHub OAuth 独立建号的账号（`gh_` 前缀，如 `gh_bilibili-niang`，生产 user 表 githubId=60811236），管理员无法从列表分辨哪些账号是 GitHub 渠道、哪些是账号密码渠道；GitHub 绑定出错或换号时也没有管理侧的解绑入口（现有 `DELETE /auth/github/bind` 是**当前登录人自我解绑**语义，管理员无法对列表中的其他账号操作）。

## 2. 现状盘点（2026-11-13 实测）

| 项 | 现状 | 结论 |
|----|------|------|
| user 表字段 | `githubId BIGINT`（uk）+ `githubLogin STRING` 快照，未绑定为 null | **数据层就绪，零迁移** |
| `/api/user/list` | `attributes: { exclude: ['password'] }`，githubId/githubLogin **已随行返回** | 列表接口零改动 |
| `DELETE /auth/github/bind` | jwtMust 取 `decode.id`，仅解绑**当前登录人自己** | 不能复用，需管理员代操作新端点 |
| 前端页面 | `@pkg/core` 的 `AccountPage`（`views/permission/account`，useCrud + useSearchTable 范式） | 加一列一按钮 |

生产 user 实况：`gh_bilibili-niang`（已绑定）、`guest` / `icestone` / `admin`（均未绑定）。

## 3. 目标

1. 管理员在账号管理页一列看清每个账号的登录渠道（GitHub / 账号密码），GitHub 渠道可见其 GitHub login 快照。
2. 管理员可对已绑定 GitHub 的账号执行解绑，解绑后该账号回到纯密码登录。

## 4. 范围

### 包含

| # | 改动 | 位置 |
|---|------|------|
| 1 | 列表新增「登录渠道」列（绑定 → `GitHub` Tag + githubLogin 文本；未绑定 → `密码登录` Tag） | `frontApps/packages/core/src/views/permission/account/index.tsx` |
| 2 | 操作列新增「解绑」按钮（仅 githubId 非空的行显示，管理员行沿用 disabled 惯例），确认弹窗后调用解绑接口并刷新 | 同上 |
| 3 | 新增管理员代解绑端点 `DELETE /user/github-bind/:id`（`jwtMust + roleMust('admin')`） | `backend/.../src/controller/User/index.ts` + UserService/Repository |
| 4 | 前端 API `$accountUnbindGithub(id)` | `frontApps/packages/core/src/api/account/index.ts` |

### 不包含

- 列表页「发起绑定」入口（绑定是用户本人在安全设置页的自助操作，管理员代绑定需要对方 GitHub 授权，语义不成立）
- 对既有自我解绑端点 `DELETE /auth/github/bind` 的任何改动（并行会话正在 AuthGithub/index.ts 上有未提交改动，本需求**不触碰该文件**，避免冲突）
- 解绑时顺带重置密码（确认弹窗文案提示风险即可，不引入隐式改密）

### 后续（不排期）

- 账号编辑弹窗内展示绑定信息卡（githubId/githubLogin 只读区）

## 5. 用户故事

- 作为管理员，我想要在账号列表看到每行的登录渠道，以便分辨 GitHub 独立建号与密码账号。
- 作为管理员，我想要对绑定异常的 GitHub 账号一键解绑，以便账号回到密码登录恢复可控。

## 6. UI/UX

- 「登录渠道」列插在「类型」列之后、「状态」列之前，宽 160：
  - 已绑定：`<Tag color="primary">GitHub</Tag>` + githubLogin 灰色文本（无快照则不显示文本）
  - 未绑定：`<Tag>密码登录</Tag>`
- 操作列「解绑」：`type: 'danger'`、`show: !!record.githubId`、`disabled: isAdmin`（跟随操作列对管理员行的既有保护惯例）；点击弹 `Modal.confirm`：
  - 标题：`确认解绑 GitHub`
  - 内容：`解绑后「{userName}」将只能使用账号密码登录；若该账号为 GitHub 独立建号（gh_ 前缀），请先确认其密码可用。`
- 解绑成功 toast + `refresh()`；失败走接口 msg
- 边界：未绑定行的解绑按钮不渲染（`show` 控制）；接口侧未绑定返回失败 `该账号未绑定 GitHub`（fail fast，不做幂等成功）

## 7. API 契约

```text
DELETE /api/user/github-bind/:id      # 管理员代解绑指定账号的 GitHub 绑定
鉴权：jwtMust + roleMust('admin')（管理接口惯例，AGENTS §17.6）
成功：{ success: true, code: 200, msg: '已解绑', data: null }
失败：{ success: false, code: INTERNAL_ERROR, msg: '该账号未绑定 GitHub' | '用户不存在', data: null }
```

- 实现：`findByPk(id)` → 不存在报 `用户不存在`；`githubId` 为空报 `该账号未绑定 GitHub`；否则 `update({ githubId: null, githubLogin: null })`
- uk `uk_user_github_id` 允许多行 NULL（MySQL 唯一索引语义），置空无冲突

## 8. 数据模型

无迁移。复用 `user.githubId` / `user.githubLogin`（`schema/user/index.ts`），置 null 即解绑。

## 9. 边界与风险

| 项 | 处理 |
|----|------|
| GitHub 独立建号（gh_ 前缀、随机密码）解绑后无密码可用 | 确认弹窗文案明示「请先确认其密码可用」；管理员可先用「重置密码」再解绑 |
| 管理员行保护 | 解绑按钮 `disabled: isAdmin`，与操作列既有惯例一致 |
| 并行会话冲突 | 本需求不触碰 `AuthGithub/index.ts` 与 `api/github.ts`（该两文件有并行未提交改动） |
| dev 后端共写生产库 | 改动触发 nodemon 重启会跑 `recoverStaleRuns`（2026-11-13 已备案的既有环境风险，用户已拍板保留环境） |

## 10. 自测清单

1. 列表「登录渠道」列：`gh_bilibili-niang` 显示 GitHub + login 快照，其余显示密码登录
2. 已绑定行出现「解绑」，未绑定行不出现；管理员行禁用
3. 确认弹窗 → 解绑成功 → 行刷新为「密码登录」、按钮消失
4. 接口直调未绑定 id → `该账号未绑定 GitHub`
5. 浏览器实测（dev 3300，`admin/123456` 本地账号或生产 `icestone`）
