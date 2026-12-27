# backend-service-dev — examples.md

<!-- 真实范例与常见错误 -->

## 真实范例

### ✅ 好例

- [backend/apps/crossPlatformBackend/src/service/UserService/index.ts](../../../backend/apps/crossPlatformBackend/src/service/UserService/index.ts) — 完整 Service 示例
- [backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts](../../../backend/apps/crossPlatformBackend/src/service/PermissionService/index.ts) — 复杂的权限 Service

### ❌ 反例

```typescript
// ❌ 错误：在 Service 返回 HTTP 响应
async create(ctx: Context) {
  ctx.body = { success: true }  // ❌ 这是 Controller 的活
}

// ❌ 错误：在 Service 写 SQL
async getUser(id: string) {
  const user = await sequelize.query('SELECT * FROM users WHERE id = ?')
  return user
}

// ❌ 错误：没有业务规则
async create(data: CreateUserData) {
  return await userRepository.create(data)  // ❌ 缺少校验
}
```

## 常见错误

| 错误 | 修复 |
|------|------|
| Service 返回 ctx.body | 改在 Controller 处理 |
| 直接写 SQL | 用 Repository |
| 业务错误静默处理 | 用 `throw new Error()` |
| 没有 JSDoc 注释 | 加方法注释和参数说明 |
