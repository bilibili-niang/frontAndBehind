# perm-menu-verify

权限体系重建「菜单收敛浏览器活体补验」前置脚本目录。

## 脚本

- `reset-operator-test.mts`：连远程库（`.env.development` 的 `DATABASE_*`）核对 `operator_test` 用户仍在 → 重置其密码为 `bcrypt("operator123")`（走查临时脚本已删，原密码未知）→ 核对 `panCrawl` 任务 `enabled` 状态（dev 后端安全启动前提 `enabled=0`）。

## 用法

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../.temp/perm-menu-verify/reset-operator-test.mts
```

## 背景

- 关联：`.docs/11-18/权限体系重建改动记录.md` §7（验收标准 2 走查，2026-11-30）
- 走查数据（`operator` 角色 + `operator_test` 用户）保留在远程库 `122.51.117.18:23303`，供菜单收敛浏览器活体补验使用
- 清理方式：删 `user WHERE userName='operator_test'` + 删 `roles WHERE name='operator'`（级联 `role_permissions`/`user_roles`）
