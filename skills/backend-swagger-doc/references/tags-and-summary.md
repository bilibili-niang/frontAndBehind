# backend-swagger-doc — tags-and-summary.md

<!-- tags 分组与 summary 规范 -->

## tags 分组规范

### tags 命名原则

| 业务域 | tags | Swagger 显示 |
|--------|------|-------------|
| 用户管理 | `用户` | 用户 |
| 角色管理 | `角色管理` | 角色管理 |
| 权限管理 | `权限管理` | 权限管理 |
| 菜单管理 | `菜单管理` | 菜单管理 |
| 文件检索 | `files` | files |
| 工具类 | `tools` | tools |
| 通知类 | `notifications` | notifications |

### 多 tags 场景

```typescript
// 登录接口同时属于"用户"和"登录"分组
@routeConfig({
  method: 'post',
  path: '/user/login',
  summary: '用户登录',
  tags: ['用户', '登录']  // 同时出现在两个分组
})
```

### tags 与 Controller 目录对应

```
controller/
├── User/         → tags: ['用户']
├── Role/         → tags: ['角色管理']
├── Permission/   → tags: ['权限管理']
├── Menu/         → tags: ['菜单管理']
└── common/       → tags: ['通用']
```

## summary 编写规范

### ✅ 好的 summary

```typescript
summary: '创建用户'
summary: '获取用户列表（分页）'
summary: '更新角色信息'
summary: '删除指定用户'
summary: '为用户分配角色'
summary: '获取搜索建议'
```

### ❌ 不好的 summary

```typescript
summary: '接口1'        // 太模糊
summary: 'post请求'      // 没意义
summary: '处理用户数据'  // 不够明确
```

## description 编写规范

description 是可选的，用于补充说明：

```typescript
@routeConfig({
  method: 'get',
  path: '/user/list',
  summary: '获取用户列表',
  description: `
    1. 需要登录后访问
    2. 支持分页查询
    3. 默认按创建时间倒序
  `
})
```
