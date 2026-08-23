---
name: use-crud-form
description: Vue 3 列表页 CRUD 表单规范。涉及新增、编辑、删除、SchemaForm、useCrud、useSearchTable toolbar 或表格操作列时使用，统一表单校验、操作确认和刷新流程。
---

# use-crud-form（CRUD 表单与操作）

## 何时使用

- 列表页需要新增、编辑、删除或查看记录。
- 页面使用 `useSearchTable`，并需要表单弹窗或操作列。
- 用户提到 `useCrud`、`SchemaForm`、`toolbar`、`useTableAction` 或 CRUD 表单。

## 强制阅读

- `AGENTS.md` §6.1-§6.7
- `frontApps/packages/core/src/hooks/useCrud.tsx`
- `frontApps/packages/core/src/types.ts`
- `frontApps/packages/core/src/views/permission/account/index.tsx`
- `frontApps/packages/core/src/components/category/index.tsx`

## 核心规则

1. 标准新增/编辑表单必须使用 `useCrud`，不得手写 `Modal + Form + ref` 替代。
2. `useCrud` 必须在 `useSearchTable` 之前声明，确保 `toolbar` 和操作列能引用其回调。
3. 新增按钮放在 `useSearchTable.toolbar`，点击调用 `onCreate()`；不要在页面返回 JSX 中另建页面级 header 按钮。
4. 表单字段放在 `useCrud.schema`，字段类型、默认值、placeholder 和必填规则集中定义。后端必填字段必须设置 `required: true`，必要时在 object schema 设置 `required` 数组。
5. 新增请求使用 `onCreate`，编辑请求使用 `onUpdate`。接口调用应返回项目统一响应，并通过 `reqResolve` + `reqToast` 处理请求提示。
6. 新增和编辑成功后通过 `onCreateSuccess` / `onUpdateSuccess` 刷新 `useSearchTable`，不要在表单组件内部手动控制关闭和刷新。
7. 删除使用 `onRemove`，由 `useCrud` 提供确认弹窗、成功提示和错误处理；成功回调中刷新列表。不要另写 `Modal.confirm`。
8. 表格操作列使用 `useTableAction`。编辑调用 `onUpdate(record)`，删除调用 `onRemove(() => deleteApi(record.id), refresh)`。
9. 只有非标准 CRUD 场景才使用 `useModal` 或 `useSchemaFormModal`，例如重置密码、分配权限等额外业务动作。
10. 列表请求使用 `requestURL`，响应遵循 `{ success, data: { records, total, current, size } }`。

## 标准结构

```tsx
const { onCreate, onUpdate, onRemove } = useCrud<RecordType>({
  title: '分类',
  defaultValue: () => ({ id: '', name: '', icon: '' }),
  schema: {
    type: 'object',
    properties: {
      name: { title: '名称', type: 'string', required: true },
      icon: { title: '图标', type: 'string', required: true }
    },
    required: ['name', 'icon']
  },
  onCreate: (value) => createApi(value),
  onCreateSuccess: () => refresh(),
  onUpdate: (value) => updateApi(value.id, value),
  onUpdateSuccess: () => refresh()
})

const { Table, refresh } = useSearchTable({
  requestURL: '/api/example/list',
  toolbar: <Button type="primary" onClick={() => onCreate()}>新增</Button>,
  table: {
    columns: [{
      dataIndex: 'actions',
      customRender: ({ record }) => useTableAction({
        list: [
          { title: '编辑', onClick: () => onUpdate(record) },
          {
            title: '删除',
            type: 'danger',
            onClick: () => onRemove(() => deleteApi(record.id), () => refresh())
          }
        ]
      })
    }]
  }
})

return () => <Table />
```

## Checklist

- [ ] 已从 `@pkg/core` 导入 `useCrud` 和 `useTableAction`
- [ ] `useCrud` 在 `useSearchTable` 之前声明
- [ ] 新增按钮位于 `useSearchTable.toolbar`
- [ ] 新增/编辑字段均在 Schema 中定义，后端必填字段有 required 校验
- [ ] 没有页面级 `showModal`、`editing`、`form` 状态来管理标准 CRUD 弹窗
- [ ] 没有手写标准 CRUD 的 `Modal.confirm`
- [ ] 操作列使用 `useTableAction`
- [ ] 新增、编辑、删除成功后刷新列表
- [ ] 请求使用统一响应处理和正确的 `requestURL`

## 常见错误

| 错误 | 修复 |
|---|---|
| 新增按钮写在页面 header | 移到 `useSearchTable.toolbar` |
| 手写 `Modal + Form + ref` | 改用 `useCrud.schema` |
| 编辑用 `handleEdit` 打开自建弹窗 | 调用 `onUpdate(record)` |
| 删除用 `Modal.confirm` | 调用 `onRemove` |
| 操作列直接堆 `<Button>` | 使用 `useTableAction` |
| 只校验前端已知字段 | 对照后端 DTO/Schema 补齐 required |
| 成功后只关闭弹窗不刷新 | 使用 `onCreateSuccess`、`onUpdateSuccess` 或 `onRemove` 成功回调 |
