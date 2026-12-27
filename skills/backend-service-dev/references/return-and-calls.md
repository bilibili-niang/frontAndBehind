# backend-service-dev — return-and-calls.md

<!-- 返回值规范与 Service 间调用 -->

## 返回值规范

```typescript
// ✅ 返回数据
async getUserById(id: string): Promise<User | null> {
  return await userRepository.findById(id)
}

// ✅ 返回布尔
async checkUserExists(id: string): Promise<boolean> {
  const user = await userRepository.findById(id)
  return !!user
}

// ✅ 返回数字（影响行数）
async deleteUser(id: string): Promise<number> {
  return await userRepository.deleteById(id)
}

// ✅ 返回分页结果
async getUserList(current: number, size: number) {
  return await userRepository.findUserList(current, size)
}
```

## Service 间调用

```typescript
// 在 UserService 中调用 PermissionService
import { permissionService } from './PermissionService'

async login(credentials: LoginCredentials) {
  // ... 验证逻辑 ...

  // 获取用户权限
  const permissions = await permissionService.getUserPermissions(user.id)

  return { token, userInfo, permissions }
}
```
