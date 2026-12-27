# backend-dto-dev — validation-scenarios.md

<!-- 常见验证场景 -->

## 常见验证场景

| 场景 | 写法 |
|------|------|
| 必填字符串 | `z.string().min(1)` |
| 可选字符串 | `z.string().optional()` |
| 手机号 | `z.string().regex(/^1[3-9]\d{9}$/)` |
| 邮箱 | `z.string().email()` |
| 数字 | `z.number().min(0)` |
| 分页 | `z.coerce.number().default(10)` |
| 布尔 | `z.boolean().default(true)` |
| 枚举 | `z.enum(['A', 'B', 'C'])` |
| ID 主键 | `z.string().min(1)` 或 `z.number().int().positive()` |
