# backend-swagger-doc — examples.md

<!-- 完整示例 -->

## 完整示例

```typescript
import { Context } from 'koa'
import { body, routeConfig, responses } from 'koa-swagger-decorator'
import { CreateUserReq } from './type'
import { successResponse, errorResponse } from '@/utils/response'
import { formatError } from '@/utils/error'

class UserController {
  /**
   * 创建用户
   */
  @routeConfig({
    method: 'post',
    path: '/user/create',
    summary: '创建用户',
    tags: ['用户'],
    description: '创建一个新用户，需要提供用户名和密码'
  })
  @body(CreateUserReq)
  async CreateUser(ctx: Context) {
    try {
      const data = ctx.request.body
      const user = await userService.create(data)
      ctx.body = successResponse(user, '创建用户成功')
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, 400)
    }
  }

  /**
   * 获取用户列表
   */
  @routeConfig({
    method: 'get',
    path: '/user/list',
    summary: '获取用户列表（分页）',
    tags: ['用户'],
    description: '分页查询用户列表，支持按用户名搜索'
  })
  async getUserList(ctx: Context) {
    try {
      const { page = 1, size = 10 } = ctx.query
      const result = await userService.getUserList(+page, +size)
      ctx.body = successResponse(result)
    } catch (err) {
      const formatted = formatError(err)
      ctx.body = errorResponse(formatted.message, 500)
    }
  }
}

export { UserController }
```
