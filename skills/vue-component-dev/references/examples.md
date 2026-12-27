# vue-component-dev — examples.md

<!-- 真实范例与常见错误 -->

## 真实范例

### ✅ 好例

参考真实组件：

- [packages/ui/src/components/menu/index.tsx](../../../frontApps/packages/ui/src/components/menu/index.tsx) — 基础 UI 组件
- [packages/core/src/components/search-table/table.tsx](../../../frontApps/packages/core/src/components/search-table/table.tsx) — 业务通用组件
- [packages/core/src/components/search-table/filter.tsx](../../../frontApps/packages/core/src/components/search-table/filter.tsx) — 业务通用组件

### ❌ 反例

```tsx
// ❌ 错误：路径导入
import Button from '@pkg/ui/src/components/button/index.tsx'

// ❌ 错误：内联样式
<div style={{ color: '#1677ff' }}>

// ❌ 错误：h() 渲染
h('div', { class: 'foo' }, children)

// ❌ 错误：emoji
<Button>🗑️ 删除</Button>
```

## 常见错误

| 错误 | 修复 |
|------|------|
| 路径 `@pkg/ui/src/...` | 改 `from '@pkg/ui'` |
| 内联 `style={{ color: '#xxx' }}` | 用 `class` + scss CSS 变量 |
| `h('div', ...)` | 改 TSX |
| 业务组件放进 `@pkg/ui` | 重检分类，应放 `@pkg/core` |
| 单文件 > 1000 行 | 抽组件 |
| 公共组件无 README / 无单测 | 补齐 |
