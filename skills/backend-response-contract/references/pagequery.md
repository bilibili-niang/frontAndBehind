# backend-response-contract — pagequery.md

<!-- 通用分页查询封装 -->

## 通用分页查询封装（重点）

后端已封装通用分页查询方法，**推荐直接使用**，无需重复造轮子。

### 核心方法：`BaseSequelizeRepository.pageQuery`

```typescript
import { BaseSequelizeRepository } from './repository/sequelize/base.repository'
import type { PageRequest, PageResult } from './types/pagination'

// Repository 继承 BaseSequelizeRepository
class UserRepository extends BaseSequelizeRepository<User> {
  // 自动继承 pageQuery 方法
}

// Service 中调用
async getUserList(req: PageRequest): Promise<PageResult<User>> {
  return await this.userRepository.pageQuery({
    where: { status: 1 },                    // 基础查询条件
    defaultOrder: [['created_at', 'DESC']],  // 默认排序
    searchFields: ['user_name', 'phone_number'], // 关键词搜索字段
    attributes: { exclude: ['password'] }     // 排除敏感字段
  }, req)
}
```

### 请求/响应类型

```typescript
// 请求（来自前端 useSearchTable）
interface PageRequest {
  current?: number    // 当前页码
  size?: number       // 每页条数
  descs?: string     // 降序字段（snake_case）
  ascs?: string       // 升序字段
  keyword?: string     // 关键词搜索
}

// 响应（直接返回给前端）
interface PageResult<T> {
  records: T[]         // 数据列表
  total: number       // 总数
  size: number        // 每页条数
  current: number     // 当前页
  pages: number       // 总页数
}
```

### 辅助工具函数

| 函数 | 位置 | 作用 |
|------|------|------|
| `normalizePaginationQuery` | `@behind/common` | 归一化分页参数 |
| `buildKeywordWhere` | `types/pagination` | 构建关键词 LIKE WHERE |
| `mergeOrder` | `types/pagination` | 合并排序条件 |

### 文件位置

| 文件 | 说明 |
|------|------|
| `crossPlatformBackend/src/repository/BaseRepository.ts` | 分页查询基座 |
| `@behind/common`（`packages/shared/src/pagination.ts`） | normalizePagination / normalizePositiveInt |

### Controller 直接返回

```typescript
// Admin 后端（crossPlatformBackend）惯用 ctxBody（已从 @/utils 导出 successResponse/errorResponse）
import { ctxBody, ResponseCode } from '@/utils'

@routeConfig({ method: 'get', path: '/user/list', tags: ['用户'] })
async getUserList(ctx: Context) {
  const req = ctx.query as PageRequest
  const result = await userService.getUserList(req)
  ctx.body = ctxBody({ success: true, code: ResponseCode.OK, msg: '获取列表成功', data: result })
}
```
