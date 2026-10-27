# useSearchTable 冗余整治方案

> 日期：2026-10-27
> 作者：张嘉凯 / Claude
> 状态：已实施
> 关联：[全栈优化整改需求文档.md](../10-26/全栈优化整改需求文档.md)、[useSearchTable冗余整治改动记录.md](useSearchTable冗余整治改动记录.md)

## 1. 背景

对 `useSearchTable`（`frontApps/packages/core/src/components/search-table/index.tsx`）做了一次「实现 vs 全仓实际调用」的穷举对照（脚本 `Z:/frontAndBehind/.temp/analyze-useSearchTable/extract-keys.js`，括号平衡提取 32 处 hook 调用块顶层键 + 2 处 `<SearchTable>` 直接组件调用），发现：

1. **一个活功能已实质损坏**：file-manager 剪贴板历史表格（`apps/file-manager/src/views/ClipboardHistory/`）依赖 `customRequest` 取前端 store 数据，但 `customRequest` 已被 `_Table` 剥离（index.tsx:993）且 `fetchData` 无执行分支——表格一渲染（Filter `onMounted` 自动 `onSearch`，filter.tsx:244-245）即触发 `message.warning('请设置 requestURL')` 并空表。
2. **约 14 个配置项全仓 0 使用**，连带约 200 行渲染/请求死逻辑。
3. **valueCard（储值卡）视图域全仓无路由引用**（apps/admin 路由与 core/router 均无 valueCard），是死模块，且是 `exportURL`/`dataSourceFormat`/`filterFront`/`silentRefresh` 等配置的唯一名义使用方。
4. `useSearchTableMultiple.tsx` 零引用（无 import、lib.ts 未导出），是死文件；CLAUDE.md §5 记载其「已从仓库删除」与磁盘实际不符。

**用户决策（2026-10-27 已拍板）**：

- ClipboardHistory 修复方向：**新增官方 `dataSource` 本地数据源配置**（不恢复 customRequest，不加后端接口）
- valueCard 死模块：**整体删除**（views + api；`packages/config/payment.ts` 的 `ValueCard` 支付枚举不动）

## 2. 目标

1. 修复 ClipboardHistory 剪贴板历史表格（本地数据通道官方化）
2. 删除 valueCard 死模块（views/valueCard + api/valueCard）
3. 删除全仓 0 使用的配置项、关联渲染逻辑、死返回值、死文件，收敛 `SearchTableConfig` 面
4. 修正 CLAUDE.md §5 与 skill `use-search-table-modal` 的过时记载
5. 可衡量：整治后 `SearchTableConfig` 从 27 个键收敛到约 14 个；search-table/index.tsx 净减约 250 行（含 valueCard 域约 -1500 行）

## 3. 现状对照（保留集 / 删除集）

### 3.1 保留集（实测存活，不动）

| 类别 | 项 | 实测使用 |
|------|-----|---------|
| 配置 | `key`、`className`、`title`、`toolbar`、`filter`、`table`、`requestURL`、`onInterceptRequest` | 10~29 文件，主力 |
| 配置 | `defaultDescs` | 3 文件（share/list、ExcludeRuleTable、log） |
| 配置 | `titleBehind` | 1 文件（ExcludeRuleTable） |
| 配置 | `multiple` / `multipleValue` | 1 文件（file-manager FileSearch 双表格批量选择模式，组装型 config：`useFileSearchTableConfig.tsx` 组装后传入）。**实施时发现**：初版分析的字面量提取法未覆盖组装型 config，曾误判为 0 使用，已纠正并保留全部多选逻辑 |
| 配置 | `pageSizeOptions`、`columnSettings` | 1 文件（admin share/list） |
| 配置 | `onInterceptResponse` | 1 文件（PhotoOrganize，`<SearchTable>` 直接调用） |
| 返回值 | `Table`、`refresh`、`dataRef` | 30 / 22 / 2 文件 |
| 导出 | `useSearchTable`、`useTableAction` | 主力 |
| 导出 | `useTabSearchTable`（decoration/pagesSelector）、`useTableAddress`（core/user-info-settings/fields） | 低频但存活 |
| 内在行为 | keep-alive `onActivated` 内部静默刷新 + 滚动位置恢复（index.tsx:963-986） | 组件内在，与 config.onActivated 无关 |
| 内在行为 | `columnSettings` 动态展示列（localStorage 持久化，share/list 在用） | 与 `builtInActions.settings` 无关，勿混淆 |

### 3.2 删除集 A：全仓 0 使用的配置与关联逻辑

| 配置项（index.tsx 行号） | 关联死逻辑 |
|------|-----------|
| `customTable`（:107-109） | customTable 渲染分支（:874） |
| `builtInActions`（:120-124） | 导出/全屏/设置三按钮（:773-804）、`handleExport`（:473-513）、`isFullScreen`（:514）、fullscreen class（:748） |
| `exportURL`（:113） | 随 `builtInActions.export` 死（按钮永不渲染） |
| `footer`（:134） | `footerComputed` 非 multiple 分支改为返回 null（multiple 分支保留，见 3.1 修正） |
| `toolbarHidden`（:99） | 工具栏条件渲染（:764） |
| `filterBehind`（:101） | prop + `slots.filterBehind`（:819） |
| `filterFront`（:100） | 唯一使用在 valueCard 死模块（physical-card:50），随其删除归零；prop + `slots.filterFront`（:807） |
| `onReset`（:132） | `emit('reset')` 链（:251-253、:813-815）+ `_Table` 包装（:1003-1005） |
| `onActivated`（config，:136） | :966-972 的自定义分支（默认 silentRefresh 分支保留） |
| `initialSize`（:138） | pagination.size 初始化改恒 20（:275） |
| `rowSelection`（props :210-213） | antd 原生多选通道 0 使用（:881 透传点） |
| `props`（config 透传 :1000 `{...config.props}`） | 0 调用传 `props` 键（实施时复测，仍 0 则删） |

### 3.3 删除集 B：死模块 valueCard（整体删除）

- `packages/core/src/views/valueCard/`（grant-record、physical-card、use-record、list，含 Modal/actions）
- `packages/core/src/api/valueCard/`
- 保留：`packages/config/payment.ts` 的 `UnifiedPayMethod.ValueCard` 枚举（支付域配置，与视图无关）
- 删除后以下「名义使用」归零：`exportURL`、`dataSourceFormat`、`filterFront`（合并入删除集 A）、`silentRefresh` 返回值、`customRequest` 2 处
- **连锁检查**：删除前复测 views/valueCard 与 api/valueCard 的 import 方（应仅互相引用）

### 3.4 删除集 C：死返回值 / 死文件 / 死字段

| 项 | 说明 |
|----|------|
| hook 返回值 `tableKey`、`getFilterState`、`setFilterState`、`silentRefresh` | 0 解构使用。**注意**：Filter 组件 expose 的 `getFilterState`/`patchFilterState` 是内部活的（:435、:467、:470 在用），删的仅是 hook 返回对象透传 + `setFilterState` 函数（:941-943） |
| `useSearchTableMultiple.tsx` | 死文件，直接删除 |
| `useTableAction` 字段 `perm` / `pagePath` / `hiddenMode` / `vPermission` / `permission` | 0 使用（唯一 `permission:` grep 命中是 decoration 包 manifest.tsx:241，非 TableAction）；连带简化 :1160-1171 权限判断段（删字段后 allow 恒 true，`usePermissionStore` import 一并清理） |
| `_Table` 内 `customRequest` 剥离（:993） | ClipboardHistory 切换 `dataSource` 后，剥离逻辑与注释删除 |
| lib.ts 停止导出 `useSearchTableRefresh` / `useSearchTableReload` | 排除 valueCard 后 0 外部使用；模块内部 refresh 链路继续用（函数保留，仅去 lib.ts:36-37 导出） |
| `useTableLongText` / `useTableImages` 函数删除 | 唯一使用在 valueCard 死模块；连带清理 `previewImages`、`Modal`/`Tooltip` import，`getSimpleText`/`withImageResize`（utils）删除前复测其它使用方 |

### 3.5 修复项：新增 `dataSource` 本地数据源

**设计**（最小语义，只服务前端本地数据场景）：

```tsx
// SearchTableConfig 新增
/** 本地数据源：提供后跳过请求层，全量数组 + 前端分页。无 requestURL 也不再 warning */
dataSource?: () => any[]
```

- `SearchTable` 组件 props 增加 `dataSource`（Function），`fetchData` 开头短路：有 `dataSource` 时 `records = dataSource()`，按 `pagination.current/size` 前端 slice，`total = records.length`，其余（loading/滚动回顶/表格渲染）复用既有链路
- `_Table` 透传 `dataSource`（随 restConfig 自然透传，无需特判）
- ClipboardHistory 的 `tableConfig.tsx`：`customRequest` 块整体替换为 `dataSource: () => options.data()`，删除注释掉的「暂用 customRequest」技术债说明
- store 增删后的表格刷新：视图层已有响应式入口（`v-if history.length` 切换渲染），数据变更时 Filter 的搜索/分页操作会重新求值 `dataSource()`；如需 store 变化即时刷新，由视图层调用返回的 `refresh()`（本次不给组件加 watch，保持最小）

## 4. 备选方案（修复 ClipboardHistory，已决策）

- **方案 A：新增 `dataSource` 配置（已选）**——语义清晰，不违反 §6「统一 requestURL」规范（该规范针对接口请求），一处改动惠及未来本地数据场景
- 方案 B：恢复 `customRequest` 分支——走 §6 已废弃回头路，否决
- 方案 C：fileManagerServer 加 slice 接口走 requestURL——需后端配套，且剪贴板数据本就只存在前端 store，过度设计，否决

## 5. 风险与回滚

| 风险 | 等级 | 缓解/回滚 |
|------|------|----------|
| 删除配置被运行时动态传入（grep 无法覆盖的字符串键） | P2 | 私有仓小团队代码，配置均为字面量传入；grep 复测 + 构建期 TS 类型收敛兜底 |
| `dataSource` 前端分页在超大数组下的性能 | P2 | 剪贴板历史为内存级小数据；如未来大数组场景再议虚拟化 |
| valueCard 误删（存在动态路由/菜单注入） | P1 | 删除前复测 import 方；菜单若由 DB 动态下发需核对 share 域菜单表无 valueCard 路径 |
| 多选（multiple）未来回归需求 | P2 | git 历史可回溯；admin 批量操作已有外部实现（批量上限 500 那套），非本组件职责 |
| 删 `onReset`/`emit('reset')` 影响 Filter 重置行为 | P2 | 已核实 filter.tsx:242-246：Filter 的 `onReset` 自带清空 state + `onSearch()`，不依赖 SearchTable 透传；删除仅影响外部 `config.onReset` 回调（0 使用） |

## 6. 实施计划

| 阶段 | 任务 | 关键文件 |
|------|------|---------|
| Phase 1 | `dataSource` 通道 + ClipboardHistory 切换 | `search-table/index.tsx`、`apps/file-manager/src/views/ClipboardHistory/tableConfig.tsx` |
| Phase 2 | 删 valueCard 死模块（删前复测 import 方） | `packages/core/src/views/valueCard/`、`packages/core/src/api/valueCard/` |
| Phase 3 | 删死配置/死逻辑/死返回值/死文件（删除集 A、C） | `search-table/index.tsx`、`useSearchTableMultiple.tsx` |
| Phase 4 | 文档修正：CLAUDE.md §5（useSearchTableMultiple 行）、skill `use-search-table-modal` 参考实现换成 `apps/admin/src/views/admin/share/list/index.tsx` | `CLAUDE.md`、`skills/use-search-table-modal/SKILL.md` |
| Phase 5 | 改动记录 + grep 断言复测 | 本目录新增改动记录 |

## 7. 验证

按 AGENTS.md §14，默认不主动跑构建/typecheck，以下为**建议的手动验证点**（实施后交由用户决定执行）：

- [ ] file-manager（5174）剪贴板页：复制 2 条内容 → 表格出数据、无「请设置 requestURL」warning、分页/删除/复制正常
- [ ] admin（3300）：share/list（columnSettings 展示列下拉 + pageSizeOptions + defaultDescs）、日志页（defaultDescs）、任一 workflow 列表（onInterceptRequest）正常
- [ ] file-manager：排除规则表（titleBehind/defaultDescs）、照片整理（onInterceptResponse 直调组件）、文件搜索正常
- [ ] 各列表筛选条「重置」按钮行为不变（删 emit 透传后）
- [ ] grep 断言：全仓无 `multiple`/`customTable`/`builtInActions`/`exportURL`/`toolbarHidden`/`filterBehind`/`filterFront`/`dataSourceFormat`/`onReset`/`initialSize`/`useSearchTableMultiple`/`valueCard` 残留引用；lib.ts 不再导出 `useSearchTableRefresh`/`useSearchTableReload`，全仓无 `useTableLongText`/`useTableImages` 引用
