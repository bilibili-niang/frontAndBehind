---
name: backend-dto-dev
description: 后端 DTO 定义与 Zod 验证规范。Invoke when 用户说"写DTO"/"定义类型"/"请求体验证"/"响应类型". 覆盖: Zod schema 定义、类型推导、Request/Response 类型、字段验证规则。
---

# backend-dto-dev（后端 DTO 定义规范）

## When to use

- 新增/修改接口请求参数
- 定义响应类型
- 使用 Zod 做参数校验

## When NOT to use

- 仅写 Service 逻辑（用 `backend-service-dev`）
- 仅改 Controller 路由（用 `backend-controller-dev`）

## Source of truth

- `backend/apps/crossPlatformBackend/src/controller/Role/type.ts` — DTO 定义示例
- `backend/apps/crossPlatformBackend/src/controller/common/responseType/index.ts` — 响应类型

## DTO 文件位置

```
controller/
├── User/
│   ├── index.ts    # Controller 类
│   └── type.ts     # DTO 类型定义
```

## 类型导出

```typescript
// 推断 TypeScript 类型
export type ICreateUserReq = z.infer<typeof CreateUserReq>
export type IUpdateUserReq = z.infer<typeof UpdateUserReq>
export type IUserListQuery = z.infer<typeof UserListQuery>

// 响应类型
export interface CreateUserRes {
  code: number
  success: boolean
  msg: string
  data: IUser
}
```

## 在 Controller 中使用

```typescript
import { body, routeConfig, responses } from 'koa-swagger-decorator'
import { CreateUserReq, ICreateUserReq } from './type'
import { successResponse } from '@/utils/response'

class UserController {
  @routeConfig({
    method: 'post',
    path: '/user/create',
    summary: '创建用户',
    tags: ['用户']
  })
  @body(CreateUserReq)
  async CreateUser(ctx: Context, args: ParsedArgs<ICreateUserReq>) {
    const data = args.body  // 类型安全
    const res = await userService.create(data)
    ctx.body = successResponse(res, '创建用户成功')
  }
}
```

## Checklist

- [ ] DTO 放在 controller/模块名/type.ts
- [ ] 创建和更新 DTO 分离
- [ ] 必填字段用 `.min(1)` 验证
- [ ] 可选字段用 `.optional()`
- [ ] 有默认值用 `.default()`
- [ ] 导出 TypeScript 类型 `Ixxx`
- [ ] Controller 中使用 `@body(DtoSchema)`

---

## 详细参考（references/）

- [schemas.md](references/schemas.md)：Zod Schema 定义规范
- [validation-scenarios.md](references/validation-scenarios.md)：常见验证场景
- [examples.md](references/examples.md)：真实范例与常见错误
