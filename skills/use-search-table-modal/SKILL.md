---
name: use-search-table-modal
description: 列表查询 + 弹层展示的标准范式（useSearchTable + useModal）。Invoke when 实现列表分页/筛选/弹窗/刷新/清空/关闭 等组合功能。避免手写分页与请求状态机，统一调用 @pkg/core。
---

# use-search-table-modal

## Purpose

在本仓库中实现“列表查询 + 弹层展示”时，统一采用 `useSearchTable + useModal` 的标准范式，避免手写分页/请求状态机和错误的 modal 参数用法。

## When to use

- 需要在弹层内展示可分页、可筛选的表格数据。
- 需要“刷新/清空/关闭”等弹层操作按钮。
- 需要与本项目 `@pkg/core` 风格保持一致。

## Source of truth

- 参考实现：`frontApps/apps/admin/src/views/admin/share/list/index.tsx`（活页面；原 valueCard/grant-record 参考已于 2026-10-27 随死模块删除，见 `.docs/10-27/useSearchTable冗余整治方案.md`）

## Rules (must follow)

1. `useSearchTable` 负责请求、分页、筛选、表格渲染。
2. `useModal` 负责弹层承载，`content` 直接传 `Table`。
3. 操作按钮放 `useModal.actions`。
4. 不在同一弹层里混用“手写请求分页状态”和 `useSearchTable`。
5. 不传自造 modal 字段，按项目已有字段使用。

## Canonical pattern

```tsx
import { useModal, useSearchTable } from '@pkg/core'

export const openXxxModal = () => {
  const { Table, refresh } = useSearchTable({
    title: '标题',
    requestURL: '/api/xxx',
    filter: {
      list: []
    },
    table: {
      columns: []
    },
    onInterceptRequest: (params) => ({
      page: params.current,
      pageSize: params.size
    })
  })

  let modal: { close?: () => void } | null = null
  modal = useModal({
    width: 900,
    content: Table,
    actions: () => (
      <>
        <button onClick={() => void refresh()}>刷新</button>
        <button onClick={() => modal?.close?.()}>关闭</button>
      </>
    )
  })
}
```

## Checklist

- [ ] `content` 使用 `Table`（不是 `<Table />`）
- [ ] 分页参数通过 `onInterceptRequest` 映射
- [ ] 仅一套操作按钮（`actions`）
- [ ] 清空后调用 `refresh()` 同步数据
- [ ] 控制台无未定义函数或状态残留错误
