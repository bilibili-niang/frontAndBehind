# perm-menu-verify

权限体系重建「菜单收敛浏览器活体补验」与「验收标准 5 缓存一致性」验证脚本目录。

## 脚本

- `reset-operator-test.mts`：连远程库（`.env.development` 的 `DATABASE_*`）核对 `operator_test` 用户仍在 → 重置其密码为 `bcrypt("operator123")`（走查临时脚本已删，原密码未知）→ 核对 `panCrawl` 任务 `enabled` 状态（dev 后端安全启动前提 `enabled=0`）。
- `cache-consistency-verify.mts`：验收标准 5（改角色授权后受影响用户 ≤60s 生效/全清即时）活体验证，13 项断言（放行关闭证明 + 基线 + 即时性加/删 + TTL 直写对照 62s）。**须以 `NODE_ENV=production` 起后端**（关闭 dev 回环放行，全回环走真实鉴权链；本机防火墙丢弃非回环入站，局域网 IP 方案不可用）。

## 用法

```bash
cd backend/apps/crossPlatformBackend
# 1) 前置：重置 operator_test 密码
pnpm exec tsx ../../../.temp/perm-menu-verify/reset-operator-test.mts
# 2) 起后端（production 模式，端口取 .env 的 30033，回环放行关闭）
pnpm exec cross-env NODE_ENV=production pnpm exec dotenv -e .env.development -- pnpm exec nodemon ./src/main.ts
# 3) 跑验证（约 90s，含 62s TTL 等待）
pnpm exec tsx ../../../.temp/perm-menu-verify/cache-consistency-verify.mts
```

## 背景

- 关联：`.docs/11-18/权限体系重建改动记录.md` §7（验收标准 2 走查 2026-11-30；验收标准 5 缓存一致性 2026-12-01）
- 走查数据（`operator` 角色 + `operator_test` 用户）保留在远程库 `122.51.117.18:23303`，供菜单收敛与缓存一致性验证复用
- 清理方式：删 `user WHERE userName='operator_test'` + 删 `roles WHERE name='operator'`（级联 `role_permissions`/`user_roles`）
