# searchTable 组件优化改动记录

> 日期：2026-10-27
> 作者：张嘉凯 / Claude
> 状态：已实施
> 关联：[useSearchTable冗余整治方案.md](useSearchTable冗余整治方案.md)、[useSearchTable冗余整治改动记录.md](useSearchTable冗余整治改动记录.md)

## 改动目的

在冗余整治（删除死配置）之后，对 `search-table/index.tsx` 做一轮质量审查并修复实证存在的缺陷，覆盖「行为 bug → 健壮性 → 结构 → 类型与文档」四个批次，共 25 项建议全部落地。

## 批次 1：行为缺陷修复（P1）

| # | 位置 | 问题 | 修复 |
|---|------|------|------|
| 1 | index.tsx:791/808 | **滚动位置监听与恢复是死代码**：查询 `.null-table-body`，该类名全仓零定义（真实类名为 `.ice-table-body`），导致 keep-alive 切页后滚动恢复从未生效 | 改为 `${PREFIX_CLS}-table-body` 拼接；新增 `MutationObserver` 追踪 Table 内部动态挂载的滚动容器并重新绑定；卸载时清理监听与观察器 |
| 2 | index.tsx:261 | `onInterceptResponse` 被调用两次（一次空调用丢弃结果） | 删除多余调用，只保留赋值那一次 |
| 3 | index.tsx:636-639 | title 三层兜底逻辑错乱：slots.title 存在时会去调用可能非函数的 `props.title` | 压成单条链路：`slots.title` > `props.title`（函数形式）> 无 |
| 4 | index.tsx:254 | 裸 `Promise.reject()` 导致调用方 unhandled rejection | 改为 `Promise.resolve()`（无数据源属正常结束） |

## 批次 2：数据正确性（P1）

| # | 位置 | 问题 | 修复 |
|---|------|------|------|
| 5 | fetchData | **请求竞态无防护**：快速翻页/连续筛选时旧响应覆盖新数据 | 引入 `requestSeq` 请求序号，响应与错误处理均校验序号，过期响应直接丢弃 |
| 6 | isAllChecked | 用「本页行数 == 选中总数」判断全选，跨页选择时错位显示全选态 | 改为「本页所有记录 id 均在选中集合内」判定 |
| 7 | 本地 dataSource 分支 | 数据变少后当前页越界 → 表格空白但页码停留越界值 | 取数后校正 `pagination.current`（回退到最后一页） |

## 批次 3：健壮性与结构

| # | 改动 |
|---|------|
| 8 | 本地 `dataSource` 支持筛选：回调签名改为 `(filterState?) => any[]`，组件传入当前 filter state，数据源可自行过滤 |
| 9 | 本地 `dataSource` 分支补「数据更新后滚动回顶」，与远程分支行为一致 |
| 10 | `utils.ts` 文本宽度缓存加上限（5000）并在超出时清空，避免随动态内容无限增长 |
| 11 | columns 取值收敛为单一 `tableColumns` computed，消除 `props.table?.columns \|\| props.table?.value?.columns` 双路径重复 |
| 12 | `useRoute()` 改为在确认是路由组件后才调用（`routePath` 局部变量），非路由上下文更安全 |
| 13 | 删除未使用的 `attrs` 解构 |
| 14 | 删除 `dataSource` computed 别名（整治后已退化为 `dataSourceRef` 的纯代理），统一用 `dataSourceRef.value` |
| 15 | `silent` ref 提前到 `fetchData` 之前声明，避免「先用后声明」误导 |
| 16 | hook 内 `tableRef`（wrapper div）与组件内 `tableRef`（Table 实例）语义区分：滚动容器改用独立变量 `scrollContainer` |
| 17 | emitter 监听补 `onBeforeUnmount` 清理（原有 Refresh/SilentRefresh 已清理，Reload 分支随功能删除一并移除） |
| 18 | `restConfig` 对象展开从渲染函数体提到 hook 顶层，避免每次渲染做一次展开 |
| 19 | **config → 组件 props 改为显式映射**（`useSearchTable` 与 `useTabSearchTable` 两处）：新增 config 字段必须显式决定是否透传，杜绝「组件没这个 prop 却静默接收」的双份定义漂移；同时消除 `className` 经 attrs 泄漏到根 DOM 的隐患 |
| 20 | `handleSort` 直接构造新对象替代「先重置 ref 内部字段再赋值」（改 ref 内部字段不触发响应，写法误导） |

## 批次 4：类型安全与文档

| # | 改动 |
|---|------|
| 21 | 消除全部 5 处 `@ts-ignore`：其中 `rowKey` 是无效传递（`table.tsx` 已硬编码 `rowKey="id"`），直接删除；`nativeProps` 展开改为 `...(props.table?.value ?? props.table)`——**原写法 spread ComputedValue ref 会把 `_value`/`dep` 等内部字段一并带入 antd Table** |
| 22 | `multiple` / `multipleValue` / `dataSource` 补类型（`multipleValue` 为 `{ value: (string\|number)[] }`） |
| 23 | `TableAction.type` 收敛为 `'danger'`（`'default'` 从未被判定） |
| 24 | `search-table/README.md` 重写：删除已失效 API 记载（`useTableLongText`/`useTableImages`/`useSearchTableReload`/`customRequest`/`builtInActions` 等），补 `dataSource` 新配置与行为规则说明 |
| 25 | `useModal/README.md` 移除对已删文件 `useSearchTableMultiple.tsx` 的两处引用 |

## 附带发现（已核实，未改动）

- `OmittedTableProps` 的 `columns[].hidden` **是活功能**：`table.tsx:111` 会过滤 `hidden` 列，勿删。
- `columns` 的 `customRender` 已被 `table.tsx` 与 `search-table` 双重包裹 try/catch。

## 实施过程中的自查修正

1. **显式映射前的字段覆盖核对**：写脚本校验所有 `useSearchTable({...})` 调用块的顶层键是否都属于 `SearchTableConfig`（脚本 `.temp/analyze-useSearchTable/check-config-keys.js`）——确认无调用方依赖未声明键的透传，显式映射不会丢配置。核对项含 `customRequest`/`exportURL`/`dataSourceFormat`/`filterFront`（均已随整治清理）。
2. **`useComputedValue` 兼容性**：`config.filter` 直接透传组件 props，组件内部 `useComputedValue` 兼容「原始值 / Ref / 函数」三种形态（`hooks/useComputedValue.ts`），传原始对象安全。
3. **`multipleValue` 类型收紧兼容性**：FileSearch 实际存在 `Ref<string[]>`（`useFileSelection.ts:6`）与 `Ref<number[]>`（`useFileBatchActions.tsx:9`）两种声明，收紧为 `{ value: (string | number)[] }` 两者皆兼容。
4. **ClipboardHistory 返回值契约**：改写为解构风格时一度只返回 `{ refresh }`，会破坏调用方 `index.vue:87` 的 `const { Table: ClipboardTable } = createClipboardTable(...)`——已当场修正为返回 `{ Table, refresh }`。

## 验证

- [x] esbuild 语法校验通过（**批量改动完成后**）：`search-table/index.tsx`、`utils.ts`、`lib.ts`、`tableConfig.tsx`
- [x] grep 断言：全仓无已删 API 残留、无 `null-table-body` 残留
- [x] `@ts-ignore` 计数归零
- [x] 人工复核括号配平与调用方契约（ClipboardHistory / share/list / FileSearch）
- [ ] **未执行**：最后两处微调（MutationObserver 回调加 `isConnected` 短路、ClipboardHistory 解构风格）的 esbuild 复验——执行时工具限流未恢复，改动已人工复核但**无机器校验**
- [ ] **未执行**（按 AGENTS.md §14 默认不跑）：vue-tsc、vitest、dev 冒烟
- [ ] **建议手动验证**（涉及交互行为）：
  - file-manager `/search`：批量选择（全选态判定、跨页选择）
  - file-manager `/clipboard`：表格出数据、无「请设置 requestURL」warning、刷新按钮生效、删除记录后分页越界回退
  - admin share/list：快速连续翻页（竞态防护）、排序、筛选重置、展示列下拉
  - admin 各列表页：keep-alive 切页返回后表格滚动位置是否恢复（本次修复的核心验证点）
