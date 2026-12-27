---
name: backend-swagger-doc
description: Swagger API 文档编写规范。Invoke when 用户说"swagger"/"接口文档"/"tags分组"/"api文档". 覆盖: routeConfig tags/summary/description、@responses 响应类型、参数说明与公开仓库脱敏。
---

# backend-swagger-doc（Swagger API 文档规范）

## When to use

- 新增接口时编写 Swagger 文档
- 检查 Swagger 页面显示效果
- 规范接口命名和分组

## When NOT to use

- 仅改代码逻辑（用 `backend-controller-dev`）
- 仅定义类型（用 `backend-dto-dev`）

## Source of truth

- `backend/apps/crossPlatformBackend/src/controller/` — 参考项目
- `backend/apps/crossPlatformBackend/src/controller/User/index.ts` — 用户接口

## 公开仓库脱敏要求

Swagger 描述、参数说明和响应示例会随仓库公开，禁止写入：

- 真实账号、密码、token、API Key、secret；
- 内部服务器地址、数据库连接串、私人机器路径；
- 测试账号口令组合、个人联系方式、用户资料；
- 真实请求头中的认证值。

示例只写字段名、类型、约束和公开接口路径；需要演示账号时使用 `<本地测试账号>`、`<本地测试密码>` 占位符。

## 核心概念

Swagger 文档通过 `@routeConfig` 装饰器生成，访问 `/swagger-html` 查看。

## routeConfig 完整配置

```typescript
@routeConfig({
  method: 'post',
  path: '/user/create',
  summary: '创建用户',           // 简短描述（必填）
  tags: ['用户'],              // 分组标签（必填）
  description: '详细说明...',    // 详细描述（可选）
  request: {                    // 请求参数（可选）
    headers: headerParams(),    // Header 参数
    query: querySchema,         // Query 参数
    body: bodySchema            // Body 参数（用 @body 装饰器）
  }
})
@body(CreateUserReq)           // Body 验证（自动生成文档）
@responses(CreateUserRes)       // 响应类型（可选）
async CreateUser(ctx: Context) {
  // ...
}
```

## @responses 响应类型

```typescript
import { responses } from 'koa-swagger-decorator'

// 响应类型定义（放在 type.ts）
export const OkRes = {
  description: '成功响应',
  schema: {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: true },
      msg: { type: 'string', example: '操作成功' }
    }
  }
}

export const UserRes = {
  description: '用户信息',
  schema: {
    type: 'object',
    properties: {
      id: { type: 'string' },
      userName: { type: 'string' },
      avatar: { type: 'string' }
    }
  }
}

// 使用
@responses({ 200: UserRes, 400: ErrorRes })
```

## 常见错误

| 错误 | 修复 |
|------|------|
| 没有 tags | 加 `tags: ['分组名']` |
| summary 太模糊 | 改成具体描述如 `获取用户列表` |
| tags 不一致 | 统一用中文业务名称 |
| 接口没有分组 | 按 Controller 目录名设置 tags |
| description 缺失 | 复杂接口补充说明 |

## Checklist

- [ ] routeConfig 包含 method、path、summary、tags
- [ ] tags 与 Controller 目录对应
- [ ] summary 用简洁中文描述
- [ ] 复杂接口补充 description
- [ ] 文档无真实账号、口令、token、内部地址或个人信息
- [ ] 接口访问 `/swagger-html` 验证显示效果

## 真实范例

- [backend/apps/crossPlatformBackend/src/controller/User/index.ts](../../backend/apps/crossPlatformBackend/src/controller/User/index.ts) — 完整 Swagger 文档
- [backend/apps/crossPlatformBackend/src/controller/Role/index.ts](../../backend/apps/crossPlatformBackend/src/controller/Role/index.ts) — 角色管理接口

---

## 详细参考（references/）

- [tags-and-summary.md](references/tags-and-summary.md)：tags 分组与 summary 规范
- [params-and-restful.md](references/params-and-restful.md)：参数说明与 RESTful 规范
- [examples.md](references/examples.md)：完整示例
