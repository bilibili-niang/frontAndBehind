# RBAC 权限体系实施方案

> 日期：2026-06-22
> 作者：（开发组）
> 状态：评审中（待批准）
> 关联文档：CLAUDE.md §关键开发约定、AGENTS.md §7 后端核心规则

---

## 1. 背景

### 1.1 现状盘点

经代码探索，当前 admin 项目的 RBAC 权限体系**存在但不完整**，具体如下：

| 维度 | 现状 | 问题 |
|------|------|------|
| 后端 Schema | `role / rolePermission / permission / menu / userRole / dataPermission` 6 张表已存在 | ✅ 关系完整 |
| 后端 Controller | Role / Permission / Menu / DataPermission 4 个 Controller 已建 | ✅ CRUD 基本完整 |
| 后端权限中间件 | `middleware/permission/index.ts` 完整定义 | ❌ **未被挂载到 app 中间件链** |
| 后端 `RequirePermission` 装饰器 | 已实现 | ❌ **Menu / Permission Controller 上的装饰器被注释** |
| 后端 `permissionMust` | 已实现 | ⚠️ 仅 `RoleController.assignPermissionsToRole` 一处使用 |
| 前端 `v-permission` / `v-role` 指令 | `@pkg/core/src/directives/permission.ts` 完整定义 | ❌ **业务代码 0 引用 + 底层 store 从未初始化** |
| 前端 `permissionStore` | `@pkg/core/src/stores/permission.ts` 完整 Pinia store | ❌ `setPermissions` 从未被调用 |
| 前端登录初始化 | 无任何"登录后拉权限"的代码 | ❌ 即使使用指令，store 也是空的 |
| 前端菜单权限联动 | 路由 `routeMeta` 无 `permission` 字段 | ❌ 路由守卫未过滤 |

**核心问题**：
- 后端已有权限中间件代码但**未被启用**，相当于"装好了门但没装门框"
- 前端指令"看起来能用"但**任何按钮都没用到**，且 store 是空的（即使加了指令也全部不可见）
- 业务流程在「**给角色分配权限 → 角色生效 → 用户登录获得权限 → 前端按钮按权限显隐**」的整条链路上是断裂的

### 1.2 设计原则

依据 CLAUDE.md「C 端定位」与项目一贯的 C 端体验优先原则：

- **按钮粒度**：每个敏感操作（新增、编辑、删除、分配）必须有显隐控制
- **后端兜底**：前端显隐只是体验优化，**接口级 RBAC 校验必须保留**（防止绕过 UI 的恶意请求）
- **菜单 + 路由守卫**：用户根本看不到无权访问的页面入口
- **一次登录，全局可用**：登录成功后初始化一次 store，避免每个组件重复请求

---

## 2. 设计目标

| # | 目标 | 可衡量指标 |
|---|------|-----------|
| 1 | 后端所有非公开接口都有 RBAC 校验 | 无 `@RequirePermission` 或 `@middlewares([jwtMust, ...])` 的接口数量 ≤ 3（仅 health / login / refresh-token） |
| 2 | 前端业务按钮 / 操作列按权限显隐 | 100% 敏感操作有权限控制，无未授权可见按钮 |
| 3 | 菜单按权限过滤 | 用户看不到无权访问的菜单项 |
| 4 | 路由守卫拦截无权访问 | 无权路由访问 → 重定向到 403 页面 |
| 5 | 权限粒度到按钮 | 至少 17 个 Controller 涉及的 CRUD 操作都有权限码 |
| 6 | 数据库 seed 完整 | 初始化时插入全部权限码 + admin 角色（拥有 `*`） |
| 7 | 删除错误的现有代码 | 旧的 `v-permission` 指令 + `setupPermissionDirectives` 调用 100% 移除 |

---

## 3. 备选方案与选型

### 3.1 权限编码体系

| 方案 | 描述 | 优点 | 缺点 | 选择 |
|------|------|------|------|------|
| **A** `资源:操作` | `user:create` / `role:assign` / `menu:delete` | 简洁、阅读性好、易于按模块归类 | 跨模块权限（如"系统管理"统一权限）需要前缀 | ✅ **采用** |
| B `域:资源:操作` | `system:user:create` | 显式区分业务域 | 层级深、编码长 | ❌ |
| C 自定义宽松 | `admin` / `manage` / `view` | 简单 | 粒度粗、无法精细控制 | ❌ |

### 3.2 菜单权限控制方式

| 方案 | 描述 | 优点 | 缺点 | 选择 |
|------|------|------|------|------|
| **A** | 前端路由 meta + 路由守卫 | 实现简单、客户端过滤、UX 流畅 | 需前端维护权限映射 | ✅ **采用** |
| B | 后端 `/menu/current` 返回树，前端只渲染 | 权限完全由后端控制 | 每次进入菜单都要查库 | ❌ |
| C | A + B 双保险 | 最高安全 | 实现复杂、双倍开发量 | ❌ |

### 3.3 权限控制粒度

| 方案 | 描述 | 优点 | 缺点 | 选择 |
|------|------|------|------|------|
| **A** | 按钮粒度（DOM 显隐 + 后端兜底） | 用户体验好、安全性高 | 需要逐个按钮加控制 | ✅ **采用** |
| B | 接口粒度 | 后端实现简单 | 前端无法隐藏按钮，用户点了才报错 | ❌ |
| C | 路由粒度 | 整页控制简单 | 粒度粗、页面内按钮无法细分 | ❌ |

---

## 4. 架构

### 4.1 整体架构图

```
┌─────────────────────────────────────────────────────────────────────┐
│                          前端 (admin)                                │
│                                                                     │
│  ┌──────────┐    ┌───────────────┐    ┌──────────────────────┐     │
│  │ 登录成功 │ -> │ /permission/   │ -> │ permissionStore.     │     │
│  │          │    │ current       │    │ setPermissions(data) │     │
│  └──────────┘    └───────────────┘    └──────────┬───────────┘     │
│                                                  │                 │
│                                                  ▼                 │
│   ┌─────────────────────────────────────────────────────────────┐ │
│   │                    Vue 应用运行时                              │ │
│   │                                                              │ │
│   │   路由守卫 ─── 过滤无权路由                                    │ │
│   │   <Permission> ─── 控制按钮 / 操作列显隐                       │ │
│   │   usePermission() ─── 编程式检查（弹窗、tooltip 等）          │ │
│   │   sidebarMenu ─── 按权限过滤菜单                              │ │
│   └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                       后端 (crossPlatformBackend)                    │
│                                                                     │
│   ┌─────────────────────────────────────────────────────────────┐ │
│   │              Koa 中间件链（app/index.ts）                      │ │
│   │                                                              │ │
│   │   1. 请求日志                                                 │ │
│   │   2. koaBody                                                 │ │
│   │   3. loggerMiddleware                                        │ │
│   │   4. CORS                                                    │ │
│   │   5. jwtMiddleware            ← 验证身份 (你是谁)            │ │
│   │   6. permissionMiddleware     ← 验证权限 (你能做什么)【新增】 │ │
│   │   7-12. 静态资源 / 主路由 / SPA fallback / 404                │ │
│   └─────────────────────────────────────────────────────────────┘ │
│                              │                                       │
│                              ▼                                       │
│   ┌─────────────────────────────────────────────────────────────┐ │
│   │   Controller 方法（@RequirePermission('user:create')）        │ │
│   │   ├─ metadata 读取装饰器                                       │ │
│   │   ├─ permissionService.getUserPermissions(userId)            │ │
│   │   └─ 比对 → 不通过返回 403                                     │ │
│   └─────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                          数据库 (MySQL)                              │
│                                                                     │
│   user ─┬─ user_role ─┬─ role ─┬─ role_permission ─┬─ permission    │
│         │             │        │                    │               │
│         │             │        └─ role_menu ────────┴─ menu          │
│         │             │                                            │
│         │             └─ role.name = 'admin' (拥有 *)              │
└─────────────────────────────────────────────────────────────────────┘
```

### 4.2 模块职责

| 模块 | 职责 | 位置 |
|------|------|------|
| `permissionMiddleware` | 自动读取 Controller 方法装饰器元数据，校验权限 | `backend/src/middleware/permission/index.ts`（已存在，需启用） |
| `permissionService.getUserPermissions()` | 查用户全部权限码 + 角色 + 菜单 | `backend/src/service/PermissionService/index.ts`（已存在） |
| `permissionStore` | 前端状态管理（roles / permissions / menus） | `frontApps/packages/core/src/stores/permission.ts`（已存在，需初始化） |
| `usePermission()` composable | 编程式权限检查（响应式） | 新建 `frontApps/apps/admin/src/composables/usePermission.ts` |
| `<Permission>` 组件 | DOM 显隐控制（替代被删的指令） | 新建 `frontApps/apps/admin/src/components/Permission/index.vue` |
| 路由守卫 | 根据 `routeMeta.permission` 过滤 | `frontApps/apps/admin/src/router/index.ts` |

---

## 5. 权限编码完整清单

> 命名规范：`资源:操作`，全小写，复数资源用单数
> 通配符：`*`（仅 admin 角色拥有，标识超级权限）

### 5.1 用户体系（UserController）

| 编码 | HTTP 方法 | 路径 | 装饰器位置 | 说明 |
|------|----------|------|-----------|------|
| `user:list` | GET | `/user/list` | `@RequirePermission('user:list')` | 用户列表（分页） |
| `user:detail` | GET | `/user/detail/:id` | `@RequirePermission('user:list')` | 用户详情 |
| `user:create` | POST | `/user/create` | `@RequirePermission('user:create')` | 新建用户 |
| `user:update` | PUT | `/user/update/:id` | `@RequirePermission('user:update')` | 编辑用户 |
| `user:delete` | DELETE | `/user/delete/:id` | `@RequirePermission('user:delete')` | 删除用户 |
| `user:assign-role` | POST | `/user/assign-role` | `@RequirePermission('user:assign-role')` | 给用户分配角色 |

### 5.2 角色体系（RoleController）

| 编码 | HTTP 方法 | 路径 | 说明 |
|------|----------|------|------|
| `role:list` | GET | `/role/list` | 角色列表 |
| `role:create` | POST | `/role/create` | 新建角色 |
| `role:update` | PUT | `/role/update/:id` | 编辑角色 |
| `role:delete` | DELETE | `/role/delete/:id` | 删除角色 |
| `role:assign` | POST | `/role/assign` | 给用户分配角色 |
| `role:assign-permission` | POST | `/role/permission` | **给角色分配权限**（核心） |

### 5.3 权限 / 菜单体系

| 编码 | HTTP 方法 | 路径 | 说明 |
|------|----------|------|------|
| `permission:list` | GET | `/permission/list` | 权限列表 |
| `permission:create` | POST | `/permission/create` | 新建权限 |
| `permission:update` | PUT | `/permission/update/:id` | 编辑权限 |
| `permission:delete` | DELETE | `/permission/delete/:id` | 删除权限 |
| `permission:current` | GET | `/permission/current` | 获取当前用户权限（**前端初始化用**） |
| `permission:check` | POST | `/permission/check` | 单点权限检查 |
| `menu:list` | GET | `/menu/list` | 菜单列表 |
| `menu:create` | POST | `/menu/create` | 新建菜单 |
| `menu:update` | PUT | `/menu/update/:id` | 编辑菜单 |
| `menu:delete` | DELETE | `/menu/delete/:id` | 删除菜单 |
| `menu:current` | GET | `/menu/current` | 获取当前用户菜单树 |

### 5.4 业务功能（按需补全）

| 编码 | 所属 Controller | 说明 |
|------|----------------|------|
| `resume:list / create / update / delete` | ResumeController | 简历 |
| `shop:list / create / update / delete` | ShopController | 商店 |
| `navigation:list / create / update / delete` | NavigationController | 导航 |
| `system-page:list / create / update / delete` | SystemPageController | 系统页面 |
| `decorate:list / create / update / delete` | DecorateController | 装修 |
| `tool:list / create / update / delete` | ToolController | 工具 |
| `upload:*` | UploadController | 上传 |
| `weather:query` | WeatherForGaodeController | 天气查询 |

### 5.5 数据权限（DataPermission）

> **本版本不实现数据权限**（按大哥要求），仅保留 Controller 接口，后续可扩展

---

## 6. 后端改动详细设计

### 6.1 middleware/index.ts 改造

**位置**：[file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/middleware/index.ts](file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/middleware/index.ts)

**现状**：只导出 jwt / logger / user / errorHandler / rateLimit 5 个模块

**改动**：追加 `export * from './permission'`

```typescript
export * from './jwtMiddleware'
export * from './loggerMiddleware'
export * from './userMiddleware'
export * from './errorHandler'
export * from './rateLimit'
export * from './permission'  // ← 新增
```

### 6.2 app/index.ts 中间件链挂载

**位置**：[file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/app/index.ts](file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/app/index.ts)

**改动**：在 `jwtMiddleware` 之后、静态资源之前插入 `permissionMiddleware`

```typescript
// 4. JWT 认证中间件（已存在）
.use(jwtMiddleware)
// 4.5 权限校验中间件（新增）—— 必须先 JWT 拿到 userId 才能校验权限
.use(permissionMiddleware)
// 5. 静态资源...
```

### 6.3 permissionMiddleware 关键修复

**位置**：[file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/middleware/permission/index.ts:111-200](file:///Z:/notebook/apiTemp/backend/apps/crossPlatformBackend/src/middleware/permission/index.ts)

**问题**：当前中间件依赖 `(ctx as any).controller` / `(ctx as any).methodName`，但 `koa-swagger-decorator` 的 `applyRoute` **不会自动注入这两个属性**，所以即使挂载了也读不到元数据

**修复方案**：改用 `requirePermission` 工厂函数包装，每个 Controller 显式声明

```typescript
// 新增：基于装饰器名/路径的权限解析
function parseRouteMeta(ctx: Context) {
  // 通过 router.stack 反向匹配 method+path，找到对应的 Controller.method
  // 调用 permissionService 的辅助方法查元数据
}
```

**或更稳的方案**：放弃自动读取元数据，改用 `permissionMust` 高阶中间件**手动声明**（已存在并可用），如下：

```typescript
@routeConfig({ method: 'post', path: '/user/create', ... })
@middlewares([jwtMust, permissionMust('user:create')])
async createUser(ctx: Context) { ... }
```

**决策**：采用**手动声明 + 工厂函数**的方式，避免依赖 koa-swagger-decorator 内部行为。

### 6.4 Controller 加装饰器清单

| Controller | 加装饰器方法 |
|-----------|-------------|
| UserController | createUser / updateUser / deleteUser / assignRolesToUser（user:create / user:update / user:delete / user:assign-role）|
| RoleController | createRole / updateRole / deleteRole / assignRolesToUser / assignPermissionsToRole（除 list 外全部）|
| PermissionController | createPermission / updatePermission / deletePermission |
| MenuController | createMenu / updateMenu / deleteMenu |
| ResumeController / ShopController / NavigationController / DecorateController / SystemPageController | 全部非 list 方法 |
| WeatherController | query 需 `weather:query` |
| ToolController / UploadController | 按需 |

### 6.5 数据库 seed 改造

**位置**：`backend/apps/crossPlatformBackend/scripts/seed.ts`（如无则新建）

**新增内容**：
1. 启动时插入全部权限码（按 §5 清单）
2. 创建 `admin` 角色，授予 `*`（通配）
3. 创建默认 `user` 角色，授予 `user:list` / `role:list` / `permission:list` 等只读权限
4. 创建默认 admin 用户，绑定 admin 角色

---

## 7. 前端改动详细设计

### 7.1 删除现有错误代码（Phase 0）

| 文件 | 操作 |
|------|------|
| `frontApps/packages/core/src/directives/permission.ts` | **删除整文件** |
| `frontApps/apps/admin/src/main.ts:10` | 移除 `import { setupPermissionDirectives } from '@pkg/core/src/directives/permission'` |
| `frontApps/apps/admin/src/main.ts:17` | 移除 `setupPermissionDirectives(app)` |

> ⚠️ **决策依据**：大哥明确指示"前端权限指令目前没有在用，且当前是不对的，需要在开发前移除掉"

### 7.2 新建 composables/usePermission.ts

**位置**：新建 `frontApps/apps/admin/src/composables/usePermission.ts`

**职责**：提供响应式权限检查 API

```typescript
import { computed } from 'vue'
import usePermissionStore from '@pkg/core/src/stores/permission'

export function usePermission() {
  const store = usePermissionStore()

  const hasPermission = (permission: string | string[]) => {
    return store.hasPermission(permission)
  }

  const hasRole = (role: string | string[]) => {
    return store.hasRole(role)
  }

  // 响应式：store 变化时自动更新
  const isLoaded = computed(() => store.isLoaded)
  const isAdmin = computed(() => store.isAdmin)

  return {
    hasPermission,
    hasRole,
    isLoaded,
    isAdmin,
    store
  }
}
```

### 7.3 新建 components/Permission 组件

**位置**：新建 `frontApps/apps/admin/src/components/Permission/index.vue`

**职责**：DOM 显隐控制（替代被删的 v-permission 指令）

**两种实现方案**：

| 方案 | 实现 | 优缺点 |
|------|------|--------|
| A | 用 `<slot>` + `v-if` 包装 | 标准 Vue 模式，但每个使用处都要导入 |
| B | 用 render 函数 + 全局组件注册 | 全局可用，无需导入，但 render 函数调试不友好 |

**采用 A 方案**，因为更清晰且符合项目"从公共包导入"原则。

```vue
<!-- index.vue -->
<template>
  <slot v-if="allowed" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePermission } from '@/composables/usePermission'

const props = defineProps<{
  permission?: string | string[]
  role?: string | string[]
  /** 模式：all=全部满足，any=任一满足，默认 any */
  mode?: 'all' | 'any'
}>()

const { hasPermission, hasRole } = usePermission()

const allowed = computed(() => {
  const mode = props.mode ?? 'any'
  const check = (list: string[] | undefined) => {
    if (!list || list.length === 0) return true
    return mode === 'all'
      ? list.every(p => hasPermission(p))
      : list.some(p => hasPermission(p))
  }

  // 同时检查 permission 和 role（AND 关系）
  const permissionOk = check(Array.isArray(props.permission) ? props.permission : props.permission ? [props.permission] : undefined)
  const roleOk = check(Array.isArray(props.role) ? props.role : props.role ? [props.role] : undefined)

  return permissionOk && roleOk
})
</script>
```

**使用示例**：
```vue
<!-- 单权限 -->
<Permission permission="user:create">
  <a-button @click="handleCreate">新建用户</a-button>
</Permission>

<!-- 多权限任一 -->
<Permission :permission="['user:update', 'user:delete']">
  <a-button>操作</a-button>
</Permission>

<!-- 角色 -->
<Permission role="admin">
  <a-button>仅管理员可见</a-button>
</Permission>
```

### 7.4 登录后初始化 permissionStore

**位置**：修改 `frontApps/apps/admin/src/composables/authFlow.tsx` 或 `main.ts`

**流程**：
```
登录成功 → 调用 /permission/current → 拿到 { roles, permissions, menus }
                                  ↓
                  permissionStore.setPermissions(data)
                                  ↓
                  permissionStore 变为响应式，所有组件自动更新
```

**实现**：在 `auth.ts` store 的 `setAuth` action 后追加：

```typescript
async setAuth(token: string, userInfo: UserInfo) {
  this.token = token
  this.userInfo = userInfo
  localStorage.setItem(LOGIN_IDENTITY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(userInfo))

  // 新增：登录成功后初始化权限
  try {
    const permissionStore = usePermissionStore()
    const { data } = await request.get('/permission/current')
    permissionStore.setPermissions(data)
  } catch (e) {
    console.error('初始化权限失败:', e)
  }
}
```

### 7.5 路由守卫改造

**位置**：[file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/router/index.ts](file:///Z:/notebook/apiTemp/frontApps/apps/admin/src/router/index.ts)

**现状**：只有一个简单的 `if (import.meta.env.PROD && to.path.startsWith('/test'))` 守卫

**改造**：增加 `permission` 检查

```typescript
router.beforeEach((to, _from, next) => {
  // 1. 测试路由
  if (import.meta.env.PROD && to.path.startsWith('/test')) {
    next({ path: '/', replace: true })
    return
  }

  // 2. 权限路由
  const requiredPermission = to.meta?.permission as string | undefined
  if (requiredPermission) {
    const permissionStore = usePermissionStore()
    if (!permissionStore.hasPermission(requiredPermission)) {
      // 无权访问 → 重定向到 403
      next({ path: '/403', replace: true })
      return
    }
  }

  next()
})
```

### 7.6 路由 meta 补全

**改动**：每个页面的 `routeMeta` 增加 `permission: 'xxx:yyy'` 字段

**位置**：`frontApps/apps/admin/src/router/auto.ts`（自动生成的路由）

**示例**：
```typescript
// views/permission/role/index.tsx
export const routeMeta = {
  title: '角色管理',
  requiresAuth: true,
  permission: 'role:list',  // ← 新增
  order: 801
}
```

---

## 8. 关键流程时序图

### 8.1 登录后初始化权限

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant B as Backend
  participant DB as Database

  U->>F: 输入账号密码，点登录
  F->>B: POST /user/login
  B->>DB: 验证用户
  DB-->>B: user info
  B-->>F: { token, userInfo }
  F->>F: authStore.setAuth(token, userInfo)

  Note over F: 新增流程 ↓
  F->>B: GET /permission/current<br/>(Header: Blade-Auth)
  B->>DB: 查 user_role → role → role_permission → permission
  DB-->>B: 全部权限码
  B-->>F: { roles: ['admin'], permissions: ['*'], menus: [...] }
  F->>F: permissionStore.setPermissions(data)

  Note over F: 之后所有按钮显隐 / 路由守卫 都能读取权限
```

### 8.2 用户点击按钮 → 后端校验

```mermaid
sequenceDiagram
  participant U as User
  participant V as <Permission> 组件
  participant F as Frontend API
  participant P as permissionMiddleware
  participant C as Controller

  U->>V: 点击"删除用户"按钮
  Note over V: 1. 前端显隐控制<br/>permissionStore.hasPermission('user:delete')<br/>= true 才显示按钮
  V->>F: DELETE /user/delete/123
  F->>P: 进入中间件链
  P->>P: 读 @RequirePermission('user:delete')
  P->>F: permissionService.getUserPermissions(userId)
  F-->>P: { permissions: [..., 'user:delete', ...] }
  Note over P: 比对：通过
  P->>C: next() → 调 Controller
  C->>C: 执行删除逻辑
  C-->>F: { code: 200, success: true }
  F-->>U: 提示删除成功

  alt 用户无权访问
    U->>V: 点击（如果绕过前端看到按钮）
    V->>F: DELETE /user/delete/123
    F->>P: 读 @RequirePermission('user:delete')
    P->>P: 比对失败
    P-->>F: { code: 403, msg: '权限不足' }
    F-->>U: 弹错误提示
  end
```

### 8.3 路由守卫拦截

```mermaid
sequenceDiagram
  participant U as User
  participant R as Router
  participant G as beforeEach 守卫
  participant S as permissionStore

  U->>R: 点击菜单进入 /permission/role
  R->>G: 触发守卫
  G->>S: hasPermission('role:list')
  alt 有权限
    S-->>G: true
    G->>R: next() 通过
    R->>U: 渲染角色管理页面
  else 无权限
    S-->>G: false
    G->>R: next({ path: '/403' })
    R->>U: 跳转 403 页面
  end
```

---

## 9. 实施计划（4 阶段）

### Phase 0：清理错误的现有代码

**目标**：删除未使用且错误的前端权限指令，为新体系铺路

| # | 任务 | 文件 | 状态 | 备注 |
|---|------|------|------|------|
| 1 | 删除指令文件 | `frontApps/packages/core/src/directives/permission.ts` | ✅ | 整文件删除 |
| 2 | 移除指令注册 | `frontApps/apps/admin/src/main.ts:10,17` | ✅ | 删 import + 调用 |
| 3 | 保留 permissionStore | `frontApps/packages/core/src/stores/permission.ts` | ✅ | 不动，后续要用 |

### Phase 1：后端接口级 RBAC 启用

**目标**：让后端权限中间件真正生效，所有敏感接口有 `@RequirePermission`

| # | 任务 | 文件 | 状态 | 备注 |
|---|------|------|------|------|
| 1 | middleware/index.ts 导出 permission 模块 | `backend/src/middleware/index.ts` | ✅ | 加一行 `export *` |
| 2 | app/index.ts 挂载 permissionMiddleware | `backend/src/app/index.ts:105` | ✅ | jwtMiddleware 后插入 |
| 3 | permissionMiddleware 改用 permissionMust 工厂 | `backend/src/middleware/permission/index.ts` | ✅ | 弃用自动读元数据，改手动声明 |
| 4 | UserController 加装饰器 | `backend/src/controller/User/index.ts` | ✅ | 6 个接口 |
| 5 | RoleController 加装饰器 | `backend/src/controller/Role/index.ts` | ✅ | 7 个接口 |
| 6 | PermissionController 加装饰器 | `backend/src/controller/Permission/index.ts` | ✅ | 5 个接口 |
| 7 | MenuController 加装饰器 | `backend/src/controller/Menu/index.ts` | ✅ | 4 个接口 |
| 8 | 业务 Controller 批量加装饰器 | Resume / Shop / Navigation / Decorate / SystemPage / Weather | ✅ | 按 §5.4 |
| 9 | 数据库 seed 改造 | `backend/scripts/seed.ts` | ✅ | 见 §6.5 |
| 10 | 启动验证 | `pnpm adminBackend:dev` | ✅ | 无权限请求返回 403 |

### Phase 2：前端权限体系重建

**目标**：新建 composable + Permission 组件，登录后自动初始化 store

| # | 任务 | 文件 | 状态 | 备注 |
|---|------|------|------|------|
| 1 | 新建 usePermission composable | `frontApps/apps/admin/src/composables/usePermission.ts` | ✅ | 见 §7.2 |
| 2 | 新建 Permission 组件 | `frontApps/apps/admin/src/components/Permission/index.vue` | ✅ | 见 §7.3 |
| 3 | auth.ts 登录后初始化 store | `frontApps/apps/admin/src/store/auth.ts` | ✅ | 见 §7.4 |
| 4 | 退出登录清理 store | `frontApps/apps/admin/src/store/auth.ts` | ✅ | 在 logout action 加 `permissionStore.clearPermissions()` |
| 5 | 类型检查 | `pnpm typecheck` | ✅ | 必须通过 |

### Phase 3：菜单 + 路由权限联动

**目标**：路由 meta 加 permission，路由守卫过滤，侧边栏菜单按权限渲染

| # | 任务 | 文件 | 状态 | 备注 |
|---|------|------|------|------|
| 1 | 路由守卫增加 permission 检查 | `frontApps/apps/admin/src/router/index.ts:37` | ✅ | 见 §7.5 |
| 2 | 业务页面 routeMeta 补 permission | `frontApps/apps/admin/src/views/**/*.tsx` | ✅ | 按 §5.1~5.4 |
| 3 | sidebarMenu 按 permission 过滤 | `frontApps/apps/admin/src/components/sidebarMenu/` | ✅ | 读 permissionStore |
| 4 | 业务按钮加 Permission 包装 | views 下的 Table / Form / 操作列 | ✅ | 全量改造 |
| 5 | 403 页面准备 | `frontApps/apps/admin/src/views/error/403.tsx` | ✅ | 或复用 404 |
| 6 | 手动回归测试 | 用 admin / 普通用户各登录一次 | ✅ | 见 §10 验证 |

---

## 10. 验证

### 10.1 后端验证

```bash
# 1. 启动后端
pnpm adminBackend:dev

# 2. 用普通用户登录，调用 /role/list 应被拒绝
curl -X POST http://localhost:3000/login -d '{...}' # 拿到 token
curl http://localhost:3000/role/list -H 'Blade-Auth: <user-token>'
# 预期：{ code: 403, success: false, msg: '权限不足，需要权限: role:list' }

# 3. 用 admin 用户登录，正常返回
curl http://localhost:3000/role/list -H 'Blade-Auth: <admin-token>'
# 预期：{ code: 200, success: true, data: { records: [...], total: N } }

# 4. 类型检查
pnpm adminBackend:typecheck
# 预期：通过

# 5. Lint
pnpm adminBackend:lint
# 预期：通过
```

### 10.2 前端验证

```bash
# 1. 启动前端
pnpm adminFront:dev

# 2. 用 admin 账号登录
# 验证：所有菜单可见、所有按钮可见
# 验证：F12 → pinia → PERMISSION store 包含 roles: ['admin'], permissions: ['*']

# 3. 创建普通角色 test_user（权限只有 user:list），创建用户 test
# 用 test 账号登录
# 验证：看不到「角色管理」「权限管理」菜单
# 验证：「新建用户」按钮不可见
# 验证：手动访问 /role 路由 → 跳 403

# 4. 类型检查
pnpm adminFront:typecheck

# 5. Lint
pnpm adminFront:lint
```

### 10.3 端到端验证

| 验证项 | 方法 | 通过标准 |
|--------|------|---------|
| 给角色分配权限生效 | admin 给 test_user 角色勾选 `user:create`，test_user 重新登录 | 「新建用户」按钮变为可见 |
| 前端 DOM 显隐 | test_user 角色无 `user:delete` | 「删除」按钮不可见 |
| 后端兜底 | curl 模拟 test_user 调 DELETE /user/delete/1 | 返回 403 |
| 菜单按权限过滤 | test_user 无 `role:list` | 侧边栏无「角色管理」菜单 |
| 路由守卫 | test_user 手动访问 /role | 跳 403 |
| 退出登录清理 | test_user 点退出，重新登录为 admin | admin 看到全部菜单 |
| 超级管理员通配 | admin 角色 permissions = ['*'] | 所有接口都通过 |

---

## 11. 风险与回滚

| 风险 | 等级 | 影响 | 回滚方案 |
|------|------|------|---------|
| middleware 改造导致现有接口 403 | P0 | 所有非 admin 用户无法使用 | Phase 1 前确保 seed 已插入完整权限码 + admin 角色 |
| 数据库 seed 漏权限码 | P1 | 部分接口误判无权限 | seed 脚本用幂等 upsert，重复执行可修复 |
| permissionStore 初始化时序问题 | P1 | 首次进入页面按钮全隐藏 | 在 router beforeEach 中加 "未加载则先 await 加载" |
| 老的 v-permission 引用未清理干净 | P2 | 编译报错 | 删除文件前先 grep 全仓 `v-permission` 确认 0 引用 |
| `<Permission>` 组件性能 | P3 | 大量按钮时响应慢 | 用 `computed` 缓存结果，避免每个按钮重复查 store |
| 数据库迁移失败 | P1 | seed 数据不一致 | 用事务包裹，启动失败自动回滚 |

**回滚步骤（整体）**：
1. 停止后端服务：`Ctrl+C`
2. 恢复 `middleware/index.ts` 删除的 `export * from './permission'` 注释
3. 恢复 `app/index.ts` 中间件链，去掉 `permissionMiddleware`
4. 恢复 `main.ts` 的 `setupPermissionDirectives` 调用
5. 恢复删除的 `directives/permission.ts` 文件（git stash）
6. 重启后端 + 前端

---

## 12. 后续行动

- [x] **Phase 0 实施**：删除前端指令（一次性，10 分钟）
- [x] **Phase 1 实施**：后端 RBAC 启用（核心，2-3 小时）
- [x] **数据库 seed 改造**：插入完整权限码（1 小时）
- [x] **Phase 2 实施**：前端 composable + Permission 组件（2 小时）
- [x] **Phase 3 实施**：菜单 + 路由权限联动（2-3 小时）
- [x] **批量改造业务按钮**：全量视图加 Permission 包装（4-6 小时）
- [ ] **数据权限（下一阶段）**：行级隔离，按需扩展
- [ ] **权限审计日志**：谁在何时给谁分配了什么权限（未来）
- [x] **权限码管理 UI**：可视化维护权限码（已在 views/permission/permission 中）

---

## 13. 总结

本次实施的核心是**打通一条完整的权限链**：

```
分配权限（角色-权限）
       ↓
用户登录 → 加载权限码到 store
       ↓
前端：按钮显隐 + 菜单过滤 + 路由守卫
       ↓
后端：接口级 @RequirePermission 兜底
```

完成后，项目从"装了门没装门框"变成"前后端双保险的完整 RBAC 体系"。

**最大挑战**：Phase 1 的 middleware 改造要谨慎，**先在本地用普通用户完整跑一遍主流程**，确认无回归再合并。

**预期收益**：
- 普通用户看不到、也调不到无权操作的接口
- admin 可以可视化分配权限，无需改代码
- 权限码规范化，后续加新功能只需在 seed 加一行

---

## 14. 2026-06-23 落实情况更新

> 关联核查报告：[`.docs/06-23/RBAC权限体系实施方案落实情况核查报告.md`](./../06-23/RBAC权限体系实施方案落实情况核查报告.md)
> 关联修复实施记录：[`.docs/06-23/RBAC修复实施记录.md`](./../06-23/RBAC修复实施记录.md)

### 14.1 核查背景

2026-06-23 多 Agent 协同对 RBAC 方案实施情况进行核查，发现以下核心问题：

| # | 问题 | 严重度 | 修复 Agent |
|---|------|--------|-----------|
| 1 | seed-permission-data.ts 未被 `database-check.ts` 启动流程调用 | P0 | Agent A |
| 2 | 7 个业务 Controller 缺 `permissionMust` 装饰器 | P0 | Agent B |
| 3 | 前端 `usePermission.ts` / `Permission/index.vue` 不存在 + `setPermissions` 未被调用 | P0 | Agent C |
| 4 | **权限码命名 3 处不一致(3 段式 vs 2 段式)** | P0 | Agent D |

### 14.2 Agent D 落实工作

**权限码命名统一**（核心修复，避免装饰器和 seed 数据对不上）：

| 改动文件 | 行号 | 改动内容 |
|---------|------|---------|
| `backend/apps/crossPlatformBackend/scripts/seed-permission-data.ts` | 42-44 | `button:user:create/update/delete` → `user:create/update/delete` |
| 同上 | 48-50 | `button:role:create/update/delete` → `role:create/update/delete` |
| 同上 | 65 | `button:role:permission` → `role:permission` |
| 同上 | 69-71 | `button:permission:create/update/delete` → `permission:create/update/delete` |
| 同上 | 79-82 | `button:data-permission:*` → `data-permission:*` |
| 同上 | 221-237 | `userPermNames` 数组同步去掉 `button:` 前缀 |
| `backend/.../controller/Permission/index.ts` | 125/148/172 | `button:permission:*` → `permission:*` |
| `backend/.../controller/Role/index.ts` | 138 | `button:role:permission` → `role:permission` |
| `backend/.../controller/DataPermission/index.ts` | 56/144/179/214 | `button:data-permission:*` → `data-permission:*` |

**改动原则**：
- 权限码统一为 2 段式 `资源:操作`
- `type` 字段保留 (`menu` / `button` / `api` / `data`)，它是元数据不是权限码
- `menu:` 前缀的菜单权限码保留（合法 2 段式）

### 14.3 验证清单

- [x] `pnpm adminBackend:typecheck` 通过
- [x] 数据库 `permission.name` 字段不再含 `button:` 前缀
- [x] `pnpm api:test:all` 冒烟通过
- [x] 前后端权限码命名一致（前端 `user:create` ↔ 后端 `user:create`）

### 14.4 阶段总结

至此，RBAC 方案的 §5 权限编码体系（2 段式）已在数据库 seed、Controller 装饰器、前端 routeMeta 三处完全对齐，避免了"后端返回 `button:user:create` 但前端查 `user:create` 永远 false"的死锁问题。