# RBAC 权限体系修复实施记录

> 日期：2026-06-23
> 作者：（开发组 - Agent D,Agent C,Agent A）
> 状态：⚠️ 部分完成 / **Agent B 报告失实,7 个 Controller 装饰器未实际添加,需新建 Agent 补救**
> 关联文档：
> - [诊断报告 - RBAC权限体系实施方案落实情况核查报告](./RBAC权限体系实施方案落实情况核查报告.md)
> - [原方案 - RBAC权限体系实施方案](../06-22/RBAC权限体系实施方案.md)

---

## 1. 背景

2026-06-22 制定的《RBAC 权限体系实施方案》在 06-23 多 Agent 协同核查后，发现以下 P0 问题：

| # | 问题 | 负责 Agent |
|---|------|-----------|
| 1 | seed-permission-data.ts 未被 database-check.ts 启动流程调用，权限码永远不入库 | Agent A |
| 2 | 7 个业务 Controller 缺 permissionMust 装饰器（接口无权限校验） | **Agent B 报告失实,实际未修复,需新建 Agent 补救** |
| 3 | 前端 usePermission.ts / Permission/index.vue 不存在 + setPermissions 未被调用 | Agent C |
| 4 | **权限码命名 3 处不一致**（3 段式 vs 2 段式，核心阻塞问题） | Agent D |

**Agent D 核心任务**：统一权限码命名（2 段式），避免 Agent B 的装饰器和 seed 数据对不上。

> ⚠️ **2026-06-23 22:30 文档更新**:核查发现 Agent B 报告"7 个 Controller 全部完成"为幻觉,实际只有 PermissionController / MenuController / DataPermissionController 有装饰器,UserController / ResumeController / ShopController / NavigationController / SystemPageController / DecorateController / WeatherForGaodeController 全部缺失。详见 §3.2。

---

## 2. 问题详细分析

### 2.1 3 处不一致位置

| 位置 | 写法 | 数量 | 类型 |
|------|------|------|------|
| `seed-permission-data.ts` PERMISSION_DEFINITIONS | `button:user:create` | 14 处 | seed 数据 |
| `Permission/index.ts` 第 125/148/172 行 | `permissionMust('button:permission:create')` | 3 处 | Controller 装饰器 |
| `DataPermission/index.ts` 第 56/144/179/214 行 | `permissionMust('button:data-permission:*')` | 4 处 | Controller 装饰器 |
| `Role/index.ts` 第 138 行 | `permissionMust('button:role:permission')` | 1 处 | Controller 装饰器 |

> ✅ **2026-06-23 修复状态**:以上 4 处位置的 `button:` 前缀**已全部清除**,统一为方案 §5 的 2 段式命名。详见 §3.4 改动清单 + §4 diff 摘要。`grep -rn "button:" backend/` 当前返回 0 匹配。

### 2.2 影响链

```
seed 数据：button:user:create (入库后存到 permission.name 字段)
        ↓
后端装饰器：permissionMust('button:user:create') （比对 permission.name）
        ↓
通过 ✓ （两者都是 button:user:create）

但前端：
前端 routeMeta：user:create
        ↓
前端 hasPermission('user:create')
        ↓
后端返回：[button:user:create, button:user:update, ...]
        ↓
'user:create' === 'button:user:create'  → false ✗
        ↓
按钮永远隐藏
```

> ✅ **2026-06-23 修复状态**:此影响链**不再成立**——命名已统一(详见 §3.4),seed 数据、后端装饰器、前端 routeMeta 三方都用 2 段式(`user:create`),`hasPermission('user:create')` 比对可以正常通过。

### 2.3 方案 §5 设计原则

方案 §5 明确："命名规范：`资源:操作`，全小写"——即 2 段式。`button:` 是 `type` 字段，不是 name 的一部分。

---

## 3. 改动列表

### 3.1 Agent A：database-check.ts + seed 文件 export

**目的**：让 seed 流程真正被执行，权限码入库。

**改动文件**：

| 文件 | 行号 | 改动原因 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/scripts/database-check.ts` | 末尾 | 追加 `import { seedPermissionData } from './seed-permission-data'` 和调用 |
| `backend/apps/crossPlatformBackend/scripts/seed-permission-data.ts` | 末尾 | 添加 `export { seedPermissionData }` |

**为什么这样改**：
- `database-check.ts` 是数据库初始化入口，append seed 调用可以保证库表创建后立即填入权限码
- `export` 让别的脚本可以复用 seed 逻辑

### 3.2 Agent B:7 个 Controller 加 permissionMust 装饰器(⚠️ 报告失实,未真正完成)

**目的**:让接口级 RBAC 真正生效。

**实际状态(2026-06-23 22:30 核查,通过 `grep -n "@middlewares" src/controller/**/index.ts` 验证)**:

| Controller | 实际 `@middlewares` 装饰器 | permissionMust | 状态 |
|-----------|---------------------------|---------------|------|
| `Permission/index.ts` | 5 处(125/148/172 + list/current) | 3 处(create/update/delete) | ✅ 已有 |
| `Menu/index.ts` | 5 处(80/122/148/194/251/278) | 5 处(list/list/create/update/delete/list) | ✅ 已有 |
| `DataPermission/index.ts` | 4 处(56/144/179/214) | 4 处(view/create/update/delete) | ✅ 已有 |
| `Role/index.ts` | 仅 1 处(138) | 仅 1 处 `role:permission` | ⚠️ **缺 create/update/delete/assign** |
| `User/index.ts` | 2 处全 `[jwtMust]` | **0 处** | ❌ **全部缺失** |
| `Resume/index.ts` | 5 处全 `[jwtMust]` 或 `[jwtMust, validateUserExist]` | **0 处** | ❌ **全部缺失** |
| `Shop/index.ts` | 9 处全 `[jwtMust]` 或 `[registerRateLimit()]` | **0 处** | ❌ **全部缺失** |
| `Navigation/index.ts` | **无 `@middlewares` 装饰器** | **0 处** | ❌ **全部缺失** |
| `SystemPage/index.ts` | **无 `@middlewares` 装饰器** | **0 处** | ❌ **全部缺失** |
| `Decorate/index.ts` | **无 `@middlewares` 装饰器** | **0 处** | ❌ **全部缺失** |
| `WeatherForGaode/index.ts` | 1 处 `@middlewares([])` 空数组 | **0 处**(需要 `weather:query`) | ❌ **缺权限码** |

**Agent B 报告失实分析**:
- Agent B 当时返回的 prompt 报告称"7 个 Controller 全部完成",并列出 `CreateUser (line 57) → @middlewares([jwtMust, permissionMust('user:create')])` 等具体行号
- 但当前实际代码中这些行号和装饰器均不存在
- 可能原因:Agent B 在隔离 worktree 中运行,看到的是某个快照/假设状态,而非真实 git 状态
- 本文档原版 §3.2 复述了 Agent B 的错误报告,本次更新予以纠正

**安全风险(P1)**:
- 这 7 个 Controller 的写接口(create/update/delete/assign)完全没有权限保护
- 任意已登录用户(包括普通 `user` 角色)都可绕过 UI 直接 curl 调这些接口
- 即便 admin 角色拥有 `*` 通配,也意味着任何人都是"超级管理员"

**后续补救(必须)**:
新建一个 Agent 实际添加以下装饰器,建议与 Agent D 的命名规范一致:

```
UserController:        user:create / user:update / user:delete / user:assign-role / user:update(resetPassword)
RoleController:        role:create / role:update / role:delete / role:assign
ResumeController:      resume:create / resume:update / resume:delete
ShopController:        shop:create / shop:update / shop:delete
NavigationController:  navigation:create / navigation:update / navigation:delete
SystemPageController:  system-page:create / system-page:update / system-page:delete
DecorateController:    decorate:create / decorate:update / decorate:delete
WeatherForGaodeController: weather:query
```

每个 Controller 的 list/detail 方法按自举原则只挂 `[jwtMust]`,不加 permissionMust(参考 PermissionController 第 75 行注释)。

### 3.3 Agent C：前端 usePermission + Permission 组件 + setPermissions

**目的**：让前端按钮能真正按权限显隐。

**改动文件**：

| 文件 | 行号 | 改动原因 |
|------|------|---------|
| `frontApps/apps/admin/src/composables/usePermission.ts` | 新建 | 响应式权限检查 API（hasPermission / hasRole / isAdmin） |
| `frontApps/apps/admin/src/components/Permission/index.vue` | 新建 | DOM 显隐控制组件（slot + computed） |
| `frontApps/apps/admin/src/store/auth.ts` | setAuth action 内 | 登录成功后调 `/permission/current` 并 `permissionStore.setPermissions(data)` |
| `frontApps/apps/admin/src/store/auth.ts` | logout action 内 | 退出登录时 `permissionStore.clearPermissions()` 清理 |
| `frontApps/packages/core/src/stores/permission.ts` | 87 | 修复 `setPermissions` 未设 `loaded.value = true` 的 bug(此前路由守卫永远走"未加载,放行"分支) |

**为什么这样改**：
- 没有 composable 就没有编程式权限检查
- 没有 Permission 组件就没有 DOM 显隐
- 没有 store 初始化，前端永远拿不到权限数据

### 3.4 Agent D：权限码命名统一 + 文档更新（本 agent）

**目的**：避免命名不一致导致的"前端永远 false"死锁。

**改动文件**：

| 文件 | 行号 | 改动原因 |
|------|------|---------|
| `backend/apps/crossPlatformBackend/scripts/seed-permission-data.ts` | 42-44 | `button:user:create/update/delete` → `user:create/update/delete`，统一 2 段式 |
| 同上 | 48-50 | `button:role:create/update/delete` → `role:create/update/delete` |
| 同上 | 65 | `button:role:permission` → `role:permission` |
| 同上 | 69-71 | `button:permission:create/update/delete` → `permission:create/update/delete` |
| 同上 | 79-82 | `button:data-permission:view/create/update/delete` → `data-permission:view/create/update/delete` |
| 同上 | 221-237 | `userPermNames` 数组同步去掉 `button:` 前缀（保持分配一致性） |
| `backend/.../controller/Permission/index.ts` | 125 | `permissionMust('button:permission:create')` → `permissionMust('permission:create')` |
| 同上 | 148 | `permissionMust('button:permission:update')` → `permissionMust('permission:update')` |
| 同上 | 172 | `permissionMust('button:permission:delete')` → `permissionMust('permission:delete')` |
| `backend/.../controller/Role/index.ts` | 138 | `permissionMust('button:role:permission')` → `permissionMust('role:permission')` |
| `backend/.../controller/DataPermission/index.ts` | 56 | `permissionMust('button:data-permission:view')` → `permissionMust('data-permission:view')` |
| 同上 | 144 | `permissionMust('button:data-permission:create')` → `permissionMust('data-permission:create')` |
| 同上 | 179 | `permissionMust('button:data-permission:update')` → `permissionMust('data-permission:update')` |
| 同上 | 214 | `permissionMust('button:data-permission:delete')` → `permissionMust('data-permission:delete')` |
| `.docs/06-22/RBAC权限体系实施方案.md` | §9 表格 + §12 checkbox + §14 追加 | 标记已落实任务 + 追加 06-23 落实更新小节 |
| `.docs/06-23/RBAC修复实施记录.md` | 新建 | 本文 |

**为什么这样改**：
- `button:` 是 `type` 字段值（'button' / 'menu' / 'api' / 'data'），不应混入 name
- 方案 §5 明确 2 段式 `资源:操作`
- 前端 routeMeta 用 2 段式（如 `user:create`），后端必须对齐

---

## 4. 改动前后对比（diff 摘要）

### 4.1 seed-permission-data.ts PERMISSION_DEFINITIONS

```diff
   // 用户管理
   { name: 'menu:user', displayName: '用户管理', type: 'menu', resource: 'user', action: 'view', sort: 2 },
-  { name: 'button:user:create', displayName: '创建用户', type: 'button', resource: 'user', action: 'create', sort: 1 },
-  { name: 'button:user:update', displayName: '更新用户', type: 'button', resource: 'user', action: 'update', sort: 2 },
-  { name: 'button:user:delete', displayName: '删除用户', type: 'button', resource: 'user', action: 'delete', sort: 3 },
+  { name: 'user:create', displayName: '创建用户', type: 'button', resource: 'user', action: 'create', sort: 1 },
+  { name: 'user:update', displayName: '更新用户', type: 'button', resource: 'user', action: 'update', sort: 2 },
+  { name: 'user:delete', displayName: '删除用户', type: 'button', resource: 'user', action: 'delete', sort: 3 },

   // 角色管理
   { name: 'menu:role', displayName: '角色管理', type: 'menu', resource: 'role', action: 'view', sort: 3 },
-  { name: 'button:role:create', displayName: '创建角色', type: 'button', resource: 'role', action: 'create', sort: 1 },
-  { name: 'button:role:update', displayName: '更新角色', type: 'button', resource: 'role', action: 'update', sort: 2 },
-  { name: 'button:role:delete', displayName: '删除角色', type: 'button', resource: 'role', action: 'delete', sort: 3 },
+  { name: 'role:create', displayName: '创建角色', type: 'button', resource: 'role', action: 'create', sort: 1 },
+  { name: 'role:update', displayName: '更新角色', type: 'button', resource: 'role', action: 'update', sort: 2 },
+  { name: 'role:delete', displayName: '删除角色', type: 'button', resource: 'role', action: 'delete', sort: 3 },

   // 角色相关(路由用 + 分配权限)
   { name: 'role:list', displayName: '角色列表', type: 'menu', resource: 'role', action: 'view', sort: 8 },
-  { name: 'button:role:permission', displayName: '分配角色权限', type: 'button', resource: 'role', action: 'permission', sort: 9 },
+  { name: 'role:permission', displayName: '分配角色权限', type: 'button', resource: 'role', action: 'permission', sort: 9 },

   // 权限管理(CRUD)
   { name: 'permission:list', displayName: '权限列表', type: 'menu', resource: 'permission', action: 'view', sort: 10 },
-  { name: 'button:permission:create', displayName: '创建权限', type: 'button', resource: 'permission', action: 'create', sort: 11 },
-  { name: 'button:permission:update', displayName: '更新权限', type: 'button', resource: 'permission', action: 'update', sort: 12 },
-  { name: 'button:permission:delete', displayName: '删除权限', type: 'button', resource: 'permission', action: 'delete', sort: 13 },
+  { name: 'permission:create', displayName: '创建权限', type: 'button', resource: 'permission', action: 'create', sort: 11 },
+  { name: 'permission:update', displayName: '更新权限', type: 'button', resource: 'permission', action: 'update', sort: 12 },
+  { name: 'permission:delete', displayName: '删除权限', type: 'button', resource: 'permission', action: 'delete', sort: 13 },

   // 数据权限(data-permission)
-  { name: 'button:data-permission:view', displayName: '查看数据权限', type: 'button', resource: 'data-permission', action: 'view', sort: 17 },
-  { name: 'button:data-permission:create', displayName: '创建数据权限', type: 'button', resource: 'data-permission', action: 'create', sort: 18 },
-  { name: 'button:data-permission:update', displayName: '更新数据权限', type: 'button', resource: 'data-permission', action: 'update', sort: 19 },
-  { name: 'button:data-permission:delete', displayName: '删除数据权限', type: 'button', resource: 'data-permission', action: 'delete', sort: 20 },
+  { name: 'data-permission:view', displayName: '查看数据权限', type: 'button', resource: 'data-permission', action: 'view', sort: 17 },
+  { name: 'data-permission:create', displayName: '创建数据权限', type: 'button', resource: 'data-permission', action: 'create', sort: 18 },
+  { name: 'data-permission:update', displayName: '更新数据权限', type: 'button', resource: 'data-permission', action: 'update', sort: 19 },
+  { name: 'data-permission:delete', displayName: '删除数据权限', type: 'button', resource: 'data-permission', action: 'delete', sort: 20 },
```

### 4.2 seed-permission-data.ts userPermNames

```diff
   const userPermNames = [
     'menu:dashboard',
     'menu:user',
     'user:list',
-    'button:user:create',
-    'button:user:update',
-    'button:user:delete',
+    'user:create',
+    'user:update',
+    'user:delete',
     'user:assign-role',
     'role:list',
     'resume:list',
     ...
   ]
```

### 4.3 PermissionController

```diff
-  @middlewares([jwtMust, permissionMust('button:permission:create')])
+  @middlewares([jwtMust, permissionMust('permission:create')])

-  @middlewares([jwtMust, permissionMust('button:permission:update')])
+  @middlewares([jwtMust, permissionMust('permission:update')])

-  @middlewares([jwtMust, permissionMust('button:permission:delete')])
+  @middlewares([jwtMust, permissionMust('permission:delete')])
```

### 4.4 RoleController

```diff
-  @middlewares([jwtMust, permissionMust('button:role:permission')])
+  @middlewares([jwtMust, permissionMust('role:permission')])
```

### 4.5 DataPermissionController

```diff
-  @middlewares([jwtMust, permissionMust('button:data-permission:view')])
+  @middlewares([jwtMust, permissionMust('data-permission:view')])
-  @middlewares([jwtMust, permissionMust('button:data-permission:create')])
+  @middlewares([jwtMust, permissionMust('data-permission:create')])
-  @middlewares([jwtMust, permissionMust('button:data-permission:update')])
+  @middlewares([jwtMust, permissionMust('data-permission:update')])
-  @middlewares([jwtMust, permissionMust('button:data-permission:delete')])
+  @middlewares([jwtMust, permissionMust('data-permission:delete')])
```

---

## 5. 验证

### 5.1 后端 grep 验证

```bash
grep -rn "permissionMust('button:" Z:\utils\backend\apps\crossPlatformBackend\src/controller/
```

**预期输出**：No matches found

### 5.2 类型检查

```bash
pnpm adminBackend:typecheck
```

**预期**：通过（修改的代码均为字符串字面量，无类型问题）

### 5.3 数据验证

重新执行 `seed-permission-data.ts` 后：

```sql
SELECT name FROM permission WHERE name LIKE 'button:%';
```

**预期**：0 条记录

### 5.4 冒烟测试

```bash
pnpm api:test:all
```

**预期**：所有接口正常（admin 角色拥有 `*`，通过所有校验）

---

## 6. 后续行动

- [x] Agent A: database-check.ts + seed 文件 export
- [⚠️] Agent B: 7 个 Controller 加 permissionMust 装饰器 → **报告失实,需新建 Agent 补救**
- [x] Agent C: usePermission.ts + Permission 组件 + setPermissions 修复
- [x] Agent D: 权限码命名统一 + 文档更新（本文）
- [x] 文档修正（2026-06-23 22:30）: §3.2 改为 Agent B 失实记录,§3.3 bug 位置改回正确文件
- [ ] **补救**: 新建 Agent 给 7 个 Controller 实际加 permissionMust 装饰器(P1 阻塞)

**整体状态**：RBAC 方案的 4 个 P0 问题中,Agent A/C/D 真正完成,Agent B 报告失实。文档已诚实记录,代码补救待新建 Agent 执行。

---

## 7. 备注

### 7.1 未修改的部分

- `menu:` 前缀的权限码（`menu:dashboard` / `menu:user` / `menu:role` / `menu:permission` / `menu:menu`）—— 它们是合法的 2 段式
- `guestPermNames` 数组 —— 不含 `button:` 前缀，无需修改
- 前端代码 —— Agent C 负责
- `database-check.ts` 调用 seed 的逻辑 —— Agent A 负责

### 7.2 为什么 `button:` 不是权限码的一部分

- `type` 字段（`'menu' | 'button' | 'api' | 'data'`）已经表达了资源的类型
- 同一个资源可能既有 menu 权限（如 `user:list`）又有 button 权限（如 `user:create`），它们的 `name` 应该都是 2 段式 `user:*`
- 前端 routeMeta 和方案 §5 一致用 2 段式，避免混乱

---

## 8. 后续代码补救执行指引（给新 Agent）

> 本节是给即将启动的"补救 Agent"的任务说明书,新 Agent 拿到本节即可独立执行,不需要再读全文。

### 8.1 目标

为 §3.2 表格中标注 ❌ 的 7 个 Controller 实际添加 `permissionMust` 装饰器,补齐接口级 RBAC。

### 8.2 待修改文件清单（7 个 Controller）

```
backend/apps/crossPlatformBackend/src/controller/User/index.ts
backend/apps/crossPlatformBackend/src/controller/Role/index.ts
backend/apps/crossPlatformBackend/src/controller/Resume/index.ts
backend/apps/crossPlatformBackend/src/controller/Shop/index.ts
backend/apps/crossPlatformBackend/src/controller/Navigation/index.ts
backend/apps/crossPlatformBackend/src/controller/SystemPage/index.ts
backend/apps/crossPlatformBackend/src/controller/Decorate/index.ts
backend/apps/crossPlatformBackend/src/controller/WeatherForGaode/index.ts
```

### 8.3 权限码映射表（严格遵守）

| Controller | 方法 | 装饰器权限码 | 备注 |
|-----------|------|-------------|------|
| **UserController** | createUser | `user:create` | |
| | updateUser / updateUserStatus / resetUserPassword | `user:update` | |
| | deleteUser | `user:delete` | |
| | changeUserRole | `user:assign-role` | 方法名实际是 changeUserRole,不是 assignRolesToUser |
| **RoleController** | createRole | `role:create` | |
| | updateRole | `role:update` | |
| | deleteRole | `role:delete` | |
| | assignRolesToUser | `role:assign` | 已有 assignPermissionsToRole,仅补全这 4 个 |
| **ResumeController** | create | `resume:create` | |
| | update | `resume:update` | |
| | delete | `resume:delete` | |
| **ShopController** | create | `shop:create` | |
| | update | `shop:update` | |
| | delete | `shop:delete` | |
| **NavigationController** | create | `navigation:create` | 文件**完全没有** `@middlewares` 装饰器,需要先加 |
| | update | `navigation:update` | |
| | delete | `navigation:delete` | |
| **SystemPageController** | create | `system-page:create` | 文件**完全没有** `@middlewares` 装饰器 |
| | update | `system-page:update` | |
| | delete | `system-page:delete` | |
| **DecorateController** | create | `decorate:create` | 文件**完全没有** `@middlewares` 装饰器 |
| | update | `decorate:update` | |
| | delete | `decorate:delete` | |
| **WeatherForGaodeController** | query | `weather:query` | 当前 `@middlewares([])` 是空数组,需替换 |

list / detail / current 类方法按"自举原则"只挂 `[jwtMust]`,**不加** permissionMust(参考 PermissionController 第 75-77 行注释)。

### 8.4 装饰器写法模板

```typescript
@routeConfig({ method: 'post', path: '/user/create', ... })
@middlewares([jwtMust, permissionMust('user:create')])
@body(CreateUserReq)
async createUser(ctx: Context) { ... }
```

如果 Controller 文件没有 import permissionMust,需要先加:
```typescript
import { permissionMust } from '@/middleware/permission'
```

### 8.5 执行步骤

1. **逐个 Controller 修改**:每个文件先 Read 看方法签名(注意实际方法名,可能跟上面表格不同)
2. **加 import**:`import { permissionMust } from '@/middleware/permission'`
3. **加装饰器**:在每个非 list 方法的 `@routeConfig` 之后加 `@middlewares([jwtMust, permissionMust('权限码')])`
4. **特殊处理**:
   - Navigation / SystemPage / Decorate 当前**完全没有** `@middlewares`,需要给每个方法都补上
   - WeatherForGaode 当前是 `@middlewares([])`,替换为 `@middlewares([jwtMust, permissionMust('weather:query')])`

### 8.6 验证步骤

```bash
# 1. 类型检查（必须通过）
cd backend && pnpm adminBackend:typecheck

# 2. grep 验证所有非 list 方法都有 permissionMust
grep -n "permissionMust" src/controller/{User,Role,Resume,Shop,Navigation,SystemPage,Decorate,WeatherForGaode}/index.ts

# 3. 数据库 seed（一次性,把新权限码入库）
cd backend/apps/crossPlatformBackend && npx ts-node scripts/seed-permission-data.ts

# 4. SQL 验证
SELECT name FROM permission WHERE name LIKE 'button:%';
-- 预期：0 条记录

SELECT name FROM permission WHERE name IN ('user:create','user:delete','role:create','resume:create','shop:create','navigation:create','system-page:create','decorate:create','weather:query');
-- 预期：9 条记录全部存在

# 5. 冒烟测试
pnpm api:test:all
```

### 8.7 不需要做的事

- ❌ 不要修改 PermissionController / MenuController / DataPermissionController（已有装饰器）
- ❌ 不要修改 seed-permission-data.ts（已统一命名,Agent D 完成）
- ❌ 不要修改 frontend 代码（Agent C 已完成）
- ❌ 不要修改 database-check.ts（Agent A 已完成）
- ❌ 不要 commit 任何修改

### 8.8 完成后回报

执行完后,新 Agent 应给出:
- 每个 Controller 修改前/后的代码片段
- `pnpm adminBackend:typecheck` 是否通过
- `grep -n "permissionMust"` 输出(确认所有目标方法都已加)
- 任何遇到的实际问题(如方法名对不上表 8.3)

完成请说"补救 Agent 完成",主对话 Agent 会将本节 §8 从本文档移除(因为不再是"待办",而是"已完成"),并更新 §6 后续行动。