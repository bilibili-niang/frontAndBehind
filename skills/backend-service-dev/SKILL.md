---
name: backend-service-dev
description: 后端 Service 层开发规范。Invoke when 用户说"写service"/"业务逻辑"/"service层". 覆盖: Service 类组织、业务方法命名、Repository 调用、错误抛出、事务管理。
---

# backend-service-dev（后端 Service 层规范）

## When to use

- 编写业务逻辑
- 调用 Repository
- 处理业务规则

## When NOT to use

- 仅写接口定义（用 `backend-controller-dev`）
- 仅定义数据类型（用 `backend-dto-dev`）
- 仅写 SQL（用 Repository）

## Source of truth

- `backend/apps/crossPlatformBackend/src/service/UserService/index.ts` — 用户 Service
- `backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts` — 权限 Service

## Service 职责

- **处理业务逻辑**：数据转换、业务规则校验
- **编排 Repository**：调用数据访问层
- **抛出业务错误**：用 `throw new Error()` 而非直接返回错误码

```typescript
// ❌ Service 不应该这样
async createUser(data: CreateUserData) {
  if (!data.password) {
    return { success: false, error: '密码不能为空' }
  }
  // ...
}

// ✅ Service 应该这样
async create(data: CreateUserData) {
  if (!data.password) {
    throw new Error('密码不能为空')
  }
  // ...
}
```

## 业务规则处理

```typescript
async create(data: CreateRoleData) {
  // 1. 唯一性检查
  const existing = await roleRepository.findByName(data.name)
  if (existing) {
    throw new Error(`角色 ${data.name} 已存在`)
  }

  // 2. 创建角色
  const role = await roleRepository.create({...})

  // 3. 关联处理
  if (data.permissionIds && data.permissionIds.length > 0) {
    await rolePermissionRepository.batchCreate(role.id, data.permissionIds)
  }

  return role
}
```

## 文件结构

```
service/
├── UserService/
│   └── index.ts
├── PermissionService/
│   └── index.ts
└── tool/
    └── index.ts
```

## Checklist

- [ ] Service 类放在 `service/模块名/index.ts`
- [ ] 导出单例：`export const userService = new UserService()`
- [ ] 业务错误用 `throw new Error()`
- [ ] 调用 Repository 而非直接写 SQL
- [ ] 方法有 JSDoc 注释
- [ ] 唯一性检查在 Service 层
- [ ] 禁止在 Service 层返回 HTTP 响应

---

## 详细参考（references/）

- [organization.md](references/organization.md)：Service 类组织与 Repository 调用
- [return-and-calls.md](references/return-and-calls.md)：返回值规范与 Service 间调用
- [examples.md](references/examples.md)：真实范例与常见错误
