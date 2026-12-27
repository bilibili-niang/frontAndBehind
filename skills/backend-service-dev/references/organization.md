# backend-service-dev — organization.md

<!-- Service 类组织与 Repository 调用 -->

## Service 类组织

```typescript
/**
 * 用户 Service
 * 处理用户相关的业务逻辑
 */
export class UserService {
  /**
   * 创建用户
   * @param userData 用户数据
   * @returns 创建的用户
   * @throws Error 密码为空时抛出
   */
  async create(userData: CreateUserData) {
    // 1. 业务规则校验
    if (!userData.password) {
      throw new Error('密码不能为空')
    }

    // 2. 业务规则：管理员状态必须为 1
    let status = userData.status
    if (userData.isAdmin === true || userData.isAdmin === 1) {
      status = 1
    }

    // 3. 调用 Repository
    return await userRepository.create({
      ...userData,
      status
    })
  }

  /**
   * 获取用户列表
   * @param current 当前页
   * @param size 每页大小
   */
  async getUserList(current: number, size: number) {
    return await userRepository.findUserList(current, size)
  }
}

// 单例导出
export const userService = new UserService()
```

## 方法命名规范

| 操作 | 方法命名 | 示例 |
|------|----------|------|
| 创建 | `createXxx` | `createUser` |
| 查询单个 | `getXxx` / `findXxxById` | `getUserById` |
| 查询列表 | `getXxxList` / `findXxxs` | `getUserList` |
| 更新 | `updateXxx` | `updateUser` |
| 删除 | `deleteXxx` | `deleteUser` |
| 检查存在 | `checkXxxExists` | `checkUserExists` |
| 业务判断 | `hasXxx` / `isXxx` | `hasPermission`, `isAdmin` |

## 调用 Repository

```typescript
// ✅ 单个查询
const user = await userRepository.findById(id)

// ✅ 列表查询
const result = await userRepository.findUserList(current, size)

// ✅ 条件查询
const criteria: FindUserCriteria = {}
if (userName) criteria.userName = userName
const users = await userRepository.findByCriteria(criteria)

// ✅ 创建
const newUser = await userRepository.create(data)

// ✅ 更新
await userRepository.update(id, data)

// ✅ 删除
const deleted = await userRepository.deleteById(id)
```
