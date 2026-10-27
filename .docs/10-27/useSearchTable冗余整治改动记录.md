# useSearchTable 冗余整治改动记录

> 日期：2026-10-27
> 作者：张嘉凯 / Claude
> 状态：已实施
> 关联方案：[useSearchTable冗余整治方案.md](useSearchTable冗余整治方案.md)

## 改动目的

按方案完成四阶段整治：修复 ClipboardHistory 失效表格、删除 valueCard 死模块、收敛 SearchTableConfig 死配置面、修正过时文档记载。

## 改动文件（21 文件，+112 / −2532）

### Phase 1：dataSource 本地数据源 + ClipboardHistory 修复

| 文件 | 改动 |
|------|------|
| `frontApps/packages/core/src/components/search-table/index.tsx` | `SearchTableConfig` 与组件 props 新增 `dataSource?: () => any[]`；`fetchData` 开头短路：本地数据前端 slice 分页，不请求、不触发 requestURL warning |
| `frontApps/apps/file-manager/src/views/ClipboardHistory/tableConfig.tsx` | 失效的 `customRequest` 块替换为 `dataSource: () => options.data()`；删除无效顶层 `columns` 脏透传；修复 toolbar「刷新」按钮空 onClick（现调用 `table.refresh()`） |

### Phase 2：valueCard 死模块删除（−13 文件）

- 删 `frontApps/packages/core/src/views/valueCard/`（9 文件：grant-record / list / physical-card / use-record）
- 删 `frontApps/packages/core/src/api/valueCard/index.ts`
- 删 `frontApps/packages/core/src/hooks/useAction/actions/value-card.ts`（复测发现的连带死文件，actions.ts 未注册、无 glob 扫描）
- 保留 `packages/config/payment.ts` 的 `UnifiedPayMethod.ValueCard` 枚举（支付域配置，与视图无关）

### Phase 3：search-table 死配置/死逻辑清理

`frontApps/packages/core/src/components/search-table/index.tsx`（净减约 330 行）：

- **删配置与逻辑**：`customTable`（渲染分支）、`builtInActions`（导出/全屏/设置按钮、`handleExport`、`isFullScreen`）、`exportURL`、`footer`（footerComputed 非 multiple 分支改 null）、`toolbarHidden`、`filterFront`/`filterBehind`（prop + slots）、`dataSourceFormat`、`onReset`（emit('reset') 链）、config.onActivated 分支、`initialSize`、`rowSelection`、config.props 透传、`requestParamsTemp` 死变量、`SearchTableReload` emitter 监听
- **删 hook 返回值**：`tableKey`、`getFilterState`、`setFilterState`、`silentRefresh`（0 解构使用；keep-alive 内部静默刷新行为保留）
- **删函数**：`useSearchTableReload`、`useTableLongText`、`useTableImages`、`previewImages`
- **useTableAction**：删死字段 `permission`/`perm`/`label`/`pagePath`/`hiddenMode` 与权限判断段（0 使用）及 `usePermissionStore` import
- **删死文件**：`useSearchTableMultiple.tsx`（零引用）、`plugins/multi-select.tsx`（零引用）
- **lib.ts**：停止导出 `SearchTable`（组件）、`useSearchTableRefresh`、`useSearchTableReload`、`useTableLongText`、`useTableImages`

### Phase 4：文档修正

- `CLAUDE.md` §5：useSearchTableMultiple 行更新为 2026-10-27 实删记录
- `skills/use-search-table-modal/SKILL.md`：Source of truth 由已删的 valueCard 参考换为 `apps/admin/src/views/admin/share/list/index.tsx`

## 实施中发现并纠正的问题

1. **初版方案误判 `multiple` 为 0 使用**：字面量调用块提取法未覆盖组装型 config——`FileSearch/composables/useFileSearchTableConfig.tsx` 组装 `multipleTableConfig` 供活路由 `/search` 双表格批量选择使用。已回滚恢复多选全套逻辑（selection 列注入、isAllChecked、footerComputed 多选分支、expansionStyle.scss 动态 import），并对全部判死键补做组装型复测（其余均通过）。
2. esbuild 校验捕获一处语法错误（删 emits 时误删 slots 定义尾逗号），已修复。

## 验证

- [x] grep 断言：全仓无 toolbarHidden/builtInActions/exportURL/filterBehind/filterFront/dataSourceFormat/initialSize/customTable/useSearchTableMultiple/valueCard 残留
- [x] esbuild 语法校验通过：index.tsx / lib.ts / tableConfig.tsx
- [x] valueCard 全仓复测：仅剩 payment.ts 枚举（按决策保留）
- [ ] **未执行**（按 AGENTS.md §14 默认不跑）：vue-tsc、vitest、dev 冒烟——建议手动验证：file-manager 剪贴板页（复制→出数据→分页/删除/刷新）、`/search` 批量选择模式、admin share/list 展示列下拉、各列表筛选条「重置」
