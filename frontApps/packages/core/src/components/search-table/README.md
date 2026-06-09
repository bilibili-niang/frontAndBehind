# SearchTable / useSearchTable 说明

> 这份文档只整理当前源码和仓库内的真实调用方式，适合给 AI 读取。  
> 不补充源码和实例里没有出现的“推测性用法”。

## 位置

- 源码入口: [index.tsx](/R:/frontAndBehind/admin/packages/core/src/components/search-table/index.tsx)
- 筛选器实现: [filter.tsx](/R:/frontAndBehind/admin/packages/core/src/components/search-table/filter.tsx)
- 表格渲染器: [table.tsx](/R:/frontAndBehind/admin/packages/core/src/components/search-table/table.tsx)
- 公共导出: [lib.ts](/R:/frontAndBehind/admin/packages/core/lib.ts)

## 这个模块提供什么

这个目录里主要提供一套“带筛选、分页、排序、工具栏、导出、多选”的列表页面方案。

对外常用导出包括：

- `SearchTable`
- `useSearchTable`
- `useTabSearchTable`
- `useSearchTableRefresh`
- `useSearchTableReload`
- `useTableAction`
- `useTableLongText`
- `useTableImages`
- `useTableAddress`

## 典型调用点

下面这些文件是仓库里实际在用它的地方，可以作为阅读顺序：

- [admin/packages/core/src/views/permission/menu/index.tsx](/R:/frontAndBehind/admin/packages/core/src/views/permission/menu/index.tsx)
- [admin/packages/core/src/views/log/index.tsx](/R:/frontAndBehind/admin/packages/core/src/views/log/index.tsx)
- [admin/packages/decoration/src/components/systempage/list/index.tsx](/R:/frontAndBehind/admin/packages/decoration/src/components/systempage/list/index.tsx)
- [admin/packages/core/src/hooks/useSearchTableMultiple.tsx](/R:/frontAndBehind/admin/packages/core/src/hooks/useSearchTableMultiple.tsx)

## `useSearchTable(config, slots?)`

### 返回值

`useSearchTable` 返回一个对象，源码里能确认的字段是：

- `tableKey`
- `refresh()`
- `silentRefresh()`
- `reload()`
- `Table`
- `dataRef`
- `getFilterState()`
- `setFilterState(newState, autoRefresh = true)`

### 基本用途

它的作用不是“直接返回数据”，而是返回一个可直接渲染的表格组件 `Table`，同时保留刷新和筛选控制能力。

常见写法是：

```tsx
const { Table, refresh } = useSearchTable({
  title: '菜单管理',
  requestURL: '/api/menu',
  table: {
    columns: []
  }
})

return () => <div>{Table}</div>
```

### `config` 里源码确认过的字段

#### 基础展示

- `key?: string`
- `className?: string`
- `title?: any`
- `titleBehind?: any`
- `toolbar?: any`
- `toolbarHidden?: boolean`
- `filterFront?: any`
- `filterBehind?: any`
- `footer?: () => any`
- `props?: Record<string, any>`

#### 数据与请求

- `requestURL?: string`
- `customRequest?: (params) => Promise<unknown>`
- `exportURL?: string`
- `onInterceptRequest?: (params) => params`
- `onInterceptResponse?: (response) => response`
- `onReset?: () => void`
- `dataSourceFormat?: (dataSource: any[]) => any[]`

#### 表格本身

- `table?: OmittedTableProps | ComputedValue<OmittedTableProps>`
- `customTable?: (dataSource, { loading }) => any`
- `defaultDescs?: string`
- `initialSize?: number`
- `pageSizeOptions?: (string | number)[]`
- `builtInActions?: { export?: boolean; fullScreen?: boolean; settings?: boolean }`
- `multiple?: (value) => any`
- `multipleValue?: any`

#### 其他

- `filter?: ComputedValue<FilterDefine>`
- `onActivated?: () => void`

### 行为规则

- 如果 `requestURL` 和 `customRequest` 都没有，源码会提示“请设置 requestURL 或 customRequest”。
- 首次渲染后，`Filter` 会自动触发一次搜索。
- 搜索时会把分页重置到第一页。
- 排序会被转换成 `ascs` / `descs`，字段名会经过 `snakeCase` 处理。
- 列表更新后，表格会尽量滚回顶部。
- 页面重新激活时，如果已有数据，默认会做一次静默刷新。
- `builtInActions` 默认三个按钮都关闭：
  - 导出
  - 全屏
  - 设置

### `customRequest` 的注意点

源码里的 `onResolveHandler` 读取的是请求结果里的 `res.data`，再进一步识别：

- `res.data` 是数组时，直接作为表格数据
- `res.data` 是对象时，读取：
  - `records`
  - `total`
  - `size`
  - `current`

因此，写新代码时应优先按这个结构准备返回值。  
仓库里的个别旧示例里出现过更简化的返回对象写法，阅读时请以当前源码为准，不要把历史写法当成统一规范。

## `filter`

`filter` 的源码在 [filter.tsx](/R:/frontAndBehind/admin/packages/core/src/components/search-table/filter.tsx)。

### `FilterDefine`

```ts
type FilterDefine = {
  list: FilterItem[]
  autoSearchOnChange?: boolean
  format?: (rawParams) => record
  default?: Record<string, any>
}
```

### `FilterItem` 里确认过的字段

- `key: string`
- `label: string`
- `type?: 'input' | 'input-number' | 'range-number' | 'select' | 'date-picker' | 'range-picker' | 'time-picker' | 'time-range-picker' | 'cascader' | 'size-condition'`
- `widget?: (props) => any`
- `config?: any`
- `autoSearchOnChange?: boolean`
- `flex?: 1..24`
- `fixed?: boolean`
- `hidden?: boolean`
- `withWrap?: boolean`
- `maxWidth?: number`
- `minWidth?: number`

### 筛选器行为

- 默认只渲染固定项；点击“全量筛选”后显示全部。
- `widget` 优先级高于 `type`。
- `widget` 出现时，默认会带一层包裹。
- `autoSearchOnChange` 可以写在单项上，也可以写在整个 `filter` 上。
- `type === 'range-picker'` 时，`getFilterState()` 会把值拆成 `xxx_ge` / `xxx_le` 形式。
- `defaultState` 会在初始化时进入筛选器状态。
- `getFilterState()` 和 `setFilterState()` 会通过 `ref` 暴露给 `useSearchTable`。

## `table`

表格列配置来自 `config.table.columns`。

源码里确认过的特性：

- `hidden` 会被过滤掉
- `sorter` 可以显式传
- `defaultDescs` 会影响默认降序字段
- `customRender` 会被包一层 `try/catch`
- `multiple` 打开时会自动插入选择列

## `useTabSearchTable(list)`

这个方法用于把多个表格/组件包装成标签页样式。

输入可以是：

- `useSearchTable(...).Table` 的数组
- `{ title, config }[]`

它会：

- 只激活当前 tab 对应的内容
- 缓存已经打开过的页
- 暴露 `current` 和 `toggle` 给外部

## `useSearchTableRefresh(key, silent?)`

- `useSearchTableRefresh(key)` 触发普通刷新
- `useSearchTableRefresh(key, true)` 触发静默刷新

## `useSearchTableReload(key)`

强制触发 reload 事件，当前实现里会把页码重置到 1 再拉取数据。

## `useTableAction`

用于生成操作列。

### 配置

```ts
useTableAction({
  align?: 'center' | 'left' | 'right',
  list: Array<TableAction | false | null | undefined>
})
```

### `TableAction` 里源码确认过的字段

- `title: string`
- `description?: any`
- `type?: 'default' | 'danger'`
- `disabled?: boolean`
- `hidden?: boolean`
- `permission?: string | string[]`
- `icon?: any`
- `onClick?: () => void`
- `perm?: string`
- `label?: string`
- `pagePath?: string`
- `hiddenMode?: 'hide' | 'disable'`

### 行为

- `hidden: true` 直接不渲染
- `perm` 的优先级高于 `permission`
- 无权限时，如果 `hiddenMode !== 'disable'`，会直接隐藏
- 如果 `hiddenMode === 'disable'`，会显示为禁用态
- `icon` 是字符串时会走 `Icon name=...`

## `useTableLongText`

把长文本裁切显示，点击后用 `useModal` 打开全文。

## `useTableImages`

用于图片列表展示，点击后打开图片预览弹层。

## `useTableAddress`

用于经纬度地址展示，点击后调用地图查看能力。

## 备注

这套实现里还有一份旧的 `SearchTable` 实现，仓库内也能搜到；如果要继续维护新代码，优先以当前这个目录下的实现和导出为准。
