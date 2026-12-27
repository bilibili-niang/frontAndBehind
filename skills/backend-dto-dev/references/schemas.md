# backend-dto-dev — schemas.md

<!-- Zod Schema 定义规范 -->

## Zod Schema 定义规范

### 基础类型

```typescript
import { z } from 'koa-swagger-decorator'

// 字符串类型
z.string()
z.string().min(1)                    // 必填，最小1字符
z.string().min(1).max(100)          // 长度限制
z.string().optional()               // 可选
z.string().default('xxx')           // 默认值

// 数字类型
z.number()
z.number().int()                    // 整数
z.number().min(0)                   // 最小值

// 布尔类型
z.boolean()
z.boolean().default(true)

// 数组类型
z.array(z.string())
z.array(z.string()).optional()

// 枚举类型
z.enum(['active', 'inactive'])

// 允许多种类型
z.union([z.string(), z.number()])
```

### 分页参数

```typescript
import { normalizePositiveInt } from '@behind/common'

// 列表查询参数
export const paginationQuery = (params?: object) => {
  return z.object({
    size: z.coerce.number().default(10).transform(v => normalizePositiveInt(v, 10)),
    page: z.coerce.number().default(1).transform(v => normalizePositiveInt(v, 1)),
    current: z.coerce.number().optional()  // 兼容 current/size
  })
}
```

### 通用验证规则

```typescript
// ✅ 好的验证
export const CreateUserReq = z.object({
  userName: z.string().min(1, '用户名不能为空').max(50),
  password: z.string().min(6, '密码至少6位').max(100),
  phoneNumber: z.string().regex(/^1[3-9]\d{9}$/, '手机号格式不正确').optional(),
  email: z.string().email('邮箱格式不正确').optional(),
  status: z.number().default(1)
})

// ✅ 有默认值
export const CreateRoleReq = z.object({
  name: z.string().min(1).max(50),
  displayName: z.string().min(1).max(100),
  description: z.string().max(255).optional(),
  status: z.number().default(1),        // 默认启用
  isDefault: z.boolean().default(false),
  permissionIds: z.array(z.string()).optional()
})

// ✅ 条件必填
export const UpdateUserReq = z.object({
  userName: z.string().optional(),
  phoneNumber: z.string().optional(),
  email: z.string().optional(),
  // 用 .nullable() 表示可以传 null 清除字段
  avatar: z.string().nullable().optional()
})
```

### 创建/更新分离

```typescript
// 创建请求（必填字段）
export const CreateRoleReq = z.object({
  name: z.string().min(1),
  displayName: z.string().min(1),
  status: z.number().default(1)
})

// 更新请求（全部可选）
export const UpdateRoleReq = z.object({
  name: z.string().optional(),
  displayName: z.string().optional(),
  status: z.number().optional()
})
```
