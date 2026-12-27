# backend-dto-dev — examples.md

<!-- 真实范例与常见错误 -->

## 真实范例

### ✅ 好例

- [backend/apps/crossPlatformBackend/src/controller/Role/type.ts](../../../backend/apps/crossPlatformBackend/src/controller/Role/type.ts) — 完整的 DTO 定义

### ❌ 反例

```typescript
// ❌ 错误：没有验证
export const CreateUserReq = z.object({
  userName: z.string(),  // 缺少长度限制
  password: z.any()       // 用 any 太宽泛
})

// ❌ 错误：没有导出类型
export const CreateUserReq = z.object({...})
// 应该：
export const CreateUserReq = z.object({...})
export type ICreateUserReq = z.infer<typeof CreateUserReq>
```

## 常见错误

| 错误 | 修复 |
|------|------|
| 必填字段没有 `.min(1)` | 加验证 |
| `.optional()` 后还用 `.default()` | 去掉 default |
| 用 `z.any()` | 用具体类型 |
| 没有导出 TypeScript 类型 | 加 `export type Ixxx = z.infer<typeof Xxx>` |
