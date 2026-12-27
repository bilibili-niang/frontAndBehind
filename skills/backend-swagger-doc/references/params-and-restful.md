# backend-swagger-doc — params-and-restful.md

<!-- 参数说明与 RESTful 规范 -->

## 参数说明

### Query 参数

```typescript
import { paginationQuery } from '@/controller/common'

@routeConfig({
  method: 'get',
  path: '/user/list',
  summary: '获取用户列表',
  tags: ['用户'],
  request: {
    query: paginationQuery({ keyword: z.string().optional() })
  }
})
```

### Header 参数

```typescript
import { headerParams } from '@/controller/common'

@routeConfig({
  method: 'get',
  path: '/user/info',
  summary: '获取当前用户信息',
  tags: ['用户'],
  request: {
    headers: headerParams()  // 自动包含 Authorization
  }
})
@middlewares([jwtMust])
```

## RESTful 规范

### 路径命名

| 操作 | 方法 | 路径 | summary |
|------|------|------|---------|
| 查询列表 | GET | `/users` | 获取用户列表 |
| 查询单个 | GET | `/users/{id}` | 获取用户详情 |
| 创建 | POST | `/users` | 创建用户 |
| 更新 | PUT | `/users/{id}` | 更新用户 |
| 部分更新 | PATCH | `/users/{id}` | 更新用户部分信息 |
| 删除 | DELETE | `/users/{id}` | 删除用户 |

### 嵌套资源

```typescript
// 获取用户的角色
@routeConfig({ method: 'get', path: '/users/{id}/roles', tags: ['用户'] })

// 为用户分配角色
@routeConfig({ method: 'post', path: '/users/{id}/roles', tags: ['用户'] })

// 获取角色的用户
@routeConfig({ method: 'get', path: '/roles/{id}/users', tags: ['角色管理'] })
```
