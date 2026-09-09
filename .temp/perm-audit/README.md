# perm-audit — 权限体系重构（角色制）审计与迁移脚本

配套提交 `22ed29a5 refactor(rbac): 权限体系重构为角色制，移除细粒度权限码` 的配套工具脚本。
目标：把「细粒度权限码 + role_permissions」旧模型切换为「角色制 user_roles」，并在生产库平滑过渡。

## 运行前提

- 依赖 `.env` 的脚本（dump/migrate/check/restore/prod-tests）需在
  `backend/apps/crossPlatformBackend/` 目录下执行（脚本用 `createRequire(cwd/package.json)` 解析依赖、读 `.env.development`）：

  ```bash
  cd backend/apps/crossPlatformBackend
  dotenv -e .env.development -- tsx ../../../.temp/perm-audit/<脚本>.mts
  ```

- 纯 fetch 脚本（api-tests*、prod-*、verify-*、wait-deploy）不依赖本地环境，任意目录可跑。
- `verify-c4*.mts` 里硬编码的局域网 IP（192.168.1.118:3279）需按本机实际 IP 修改——
  用非回环地址是为了绕开 dev 环境对 127.0.0.1 的自动放行，验证真实鉴权。

## 脚本清单

| 脚本 | 用途 |
|------|------|
| `dump-perms.mts` | dump 本地库权限相关表（menus / permissions / role_permissions / roles / user）+ SHOW TABLES 总览，输出 JSON 到 `backup/` |
| `dump-perms2.mts` | 核对重构后 `user_roles` 映射表内容 |
| `migrate-c4.mts` | 角色制数据迁移：基于 `backup/` 备份与 user 表生成 `user_roles` 绑定 |
| `restore-tables.mts` | 生产兼容回滚：生产暂跑旧代码时，从 `backup/` JSON 按原 DDL 重建 permissions / role_permissions / menus 三表并回填 |
| `check-guest.mts` | 直查本地库 user 表，核对 guest 账号状态与角色绑定 |
| `api-tests.mts` | 本地 dev 后端 RBAC 冒烟：role / permission / menu 的增删查与清理 |
| `api-tests2.mts` | 本地接口第二遍：覆盖 user/create、cron/list、seo/url/list 等更多域的权限拦截 |
| `verify-c4.mts` | 局域网访问 dev 后端，验证角色制下各接口的真实拦截（非回环 IP 不触发 dev 放行） |
| `verify-c4b.mts` | 局域网第二遍：普通用户访问 admin/share/list、resume/create 等受限接口应 403 |
| `prod-tests.mts` | 对比 dev / 生产 接口列表表现（user / role / menu / permission list） |
| `prod-post-restore.mts` | 生产恢复后核验：带真实 token 调 permission/current、menu/list、role/list |
| `wait-deploy.mts` | 轮询生产登录接口：返回 `roles`（新代码）还是 `permissions`（旧代码），确认部署生效，超时 24×25s |

## backup/ 目录

- `menus.json` / `permissions.json` / `role_permissions.json`：旧模型三表数据备份（restore-tables 的回填源）
- `init-permission-tables.ts`：旧权限表建表 DDL 脚本
