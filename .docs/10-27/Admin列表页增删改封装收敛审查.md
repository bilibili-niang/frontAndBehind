# Admin 列表页增删改封装收敛审查

> 日期：2026-10-27
> 作者：张嘉凯 / Claude
> 状态：已批准（2026-10-27 评审通过；决策点 ①Y 渐进收敛 ②加 successMsg ④history 补确认 均已拍板）
> 关联：[useSearchTable冗余整治方案.md](useSearchTable冗余整治方案.md)、[skills/use-crud-form](../../skills/use-crud-form/SKILL.md)、AGENTS.md §7.6 / §7.7

## 1. 背景

上轮对话确认了项目封装现状：后端仓储层高度统一（BaseRepository 继承制），前端框架级封装（`useSearchTable` / `useTableAction` / `useModal` / `commonDelete` / `useCrud`）齐全且在活跃维护，但 **admin 应用层对"新增 / 编辑 / 删除"三个环节的封装执行不均**——规范指定 `useCrud`，实际 admin 主应用零使用，删除确认与提示链路散落手写。用户决策：先全面审查 admin 项目该类问题并输出本文档，文档确认后再实施收敛。

## 2. 结论（先说结论）

1. **问题不是"没有封装"，而是"封装没人用 + 各页面自选写法"**。删除确认在 admin 内存在 3 种风格、提示链路存在 3 种风格（详见 §5），同一接口（如条目解绑）在不同弹窗里一个有二次确认一个直接执行。
2. **可直接收敛项 17 处**：A 类手写删除确认 8 处、B 类危险操作防线缺失/重复造轮 7 处、D 类操作列手写 2 处；另有 C 类提示链路散布约 15 处，其中大半随 A/B 迁移自然解决，余量在 Phase 2 单独处理（详见 §5）。
3. **附带发现 1 个真实缺陷**：blog 管理页操作列字段错位（`label`/`danger` 传给了不存在的字段），删除按钮无红色危险样式、操作列无文字（§5.5）。
4. **表单（新增/编辑弹窗）不建议机械迁 `useCrud`**：admin 存量表单全部是复杂业务表单（动态字段/条件显隐/编辑器流程），迁 SchemaForm 风险大收益小；推荐"表单保留、统一三环节（载体 useModal + 提交 reqToast + 成功刷新）"的渐进收敛（§6 决策点 ①）。
5. 修复分 3 个 Phase，全部使用**既有封装**（`commonDelete` / `useConfirmAction` / `assertBatchLimit` / `useTableAction` / `reqToast`），除 1 个可选的 `commonDelete` 小扩展（决策点 ②）外**不需要新造轮子**。

## 3. 审查范围与方法

- **范围**：`frontApps/apps/admin/src/`（views + composables + components）。C 端展示域（share/home、share/work、share/detail、QuarkSaveModal 等）、工具箱（tools/*，纯前端无 CRUD）、演示页（test、weather、car3d）、登录注册（authFlow）、本地设置（holiday、setting/profile）不在 CRUD 收敛范围。
- **方法**：全量 grep 六类模式（`Modal.confirm` / `useModal(` / `message.success|error` / `useSearchTable|useTableAction` / `useCrud|commonDelete|SchemaForm` / `handleDelete|handleRemove|onRemove`），再逐文件读上下文核实操作性质（删除/启停/业务确认/路由守卫），按迁移成本分级。
- **对照组**：share 域（`views/admin/share/list`）已完成收敛（`useConfirmAction` × 6 + `assertBatchLimit`），作为本域参考实现；`packages/core/src/views/permission/*` 已用 `useCrud`，作为规范正面参考。

## 4. 现成封装盘点（收敛目标，全部已存在）

| 封装 | 位置 | 能力 | admin 当前使用 |
|------|------|------|--------------|
| `commonDelete` | [dataProcessing.tsx:42-85](file:///Z:/frontAndBehind/frontApps/packages/utils/src/dataProcessing.tsx)（@pkg/utils） | 删除确认弹窗 + 高危防线（`maskClosable:false`、焦点落"取消"）+ 成功 `message.success(res.msg)` + 失败 `useRequestErrorMessage` + `finally refresh`；支持 `tip`/`customContent` | 1 处（ShareResourceActions） |
| `useConfirmAction` + `assertBatchLimit` | [useConfirmAction.tsx:28-70](file:///Z:/frontAndBehind/frontApps/apps/admin/src/composables/useConfirmAction.tsx)（admin 本地） | 通用危险操作确认弹窗（content 渲染函数 + danger 主按钮 + 失败吞错交 reqToast）；批量上限守卫（超限 warning 并中断） | share 域 6 处 |
| `useCrud`（onRemove/onCreate/onUpdate/onToggleStatus） | [useCrud.tsx](file:///Z:/frontAndBehind/frontApps/packages/core/src/hooks/useCrud.tsx)（@pkg/core） | SchemaForm 弹窗驱动 + 确认/提示/错误统一 | **0 处** |
| `useTableAction` | [search-table/index.tsx:1047-1086](file:///Z:/frontAndBehind/frontApps/packages/core/src/components/search-table/index.tsx)（@pkg/core） | 操作列统一渲染；字段契约 `TableAction = { title, type?: 'danger', icon?, disabled?, hidden?, description?, onClick? }`（:1032-1041，**无 `label`/`key`/`danger` 布尔字段**） | 主力（10+ 页面） |
| `reqToast` / `reqResolve` | @pkg/utils `requestResponseProcess.ts`（AGENTS §7.7 钦定） | 请求级成功/失败提示统一 | 部分页面 |

## 5. 问题清单

### 5.1 A 类：删除确认手写 `Modal.confirm`（8 处，P1）

同一件事（确认 → 调删除 API → 提示 → 刷新）8 个页面 3 种写法：

| 页面 | 位置 | 现状 | 缺陷 |
|------|------|------|------|
| [blog/manage](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/manage/index.tsx) | :49-60 | Modal.confirm + `reqToast` + refresh | 仅确认弹窗手写，提示链路正确 |
| [admin/share/items](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/index.tsx) | :80-92 | Modal.confirm + `reqToast` + refresh | 同上 |
| [ItemEdgesModal](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/components/ItemEdgesModal/index.tsx) | :56-74 | Modal.confirm + `reqToast` | 同上（解绑，删除性质） |
| [workflow/list](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/list/index.tsx) | :48-60 | Modal.confirm + `res?.success` + message.success | ⚠️实施期复核更严重：`res?.success` 在 ResponseChain 上恒 undefined，**成功提示与列表刷新从未生效**（详见 §10） |
| [workflow/templates](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/templates/index.tsx) | :117-128 | 同上 | ⚠️同上，成功分支恒假 |
| [admin/cron](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/cron/index.tsx) | :73-82 | Modal.confirm + 裸 await + refresh | ~~无成功提示、无错误处理~~ ⚠️实施期勘误：提示实际由 api 层 reqToast 统一（见 §10 勘误 3）；确认弹窗仍手写无防线 |
| [share/tag](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/tag/index.tsx) | :120-132 | Modal.confirm + isSuccess + loadTypes | **无成功提示**；且 `isSuccess()` 在 data=null 的删除响应上恒 false，刷新从不执行（§10 勘误 4） |
| [SearchProviderManager](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/setting/search-provider/components/SearchProviderManager.tsx) | :51-60 | Modal.confirm + 裸 await + fetchProviders | ~~无成功提示、无错误处理~~ ⚠️实施期勘误：同 cron，api 层已统一提示；确认弹窗仍手写无防线 |

均无 `commonDelete` 的高危防线（`maskClosable:false` + 焦点落"取消"）。
**迁移目标**：统一改 `commonDelete(record, deleteApi, refresh)`；已带 `reqToast` 的 3 处迁移时**去掉 API 上的 reqToast 链**，避免与 commonDelete 内置提示双重弹。

### 5.2 B 类：危险操作防线缺失 / 校验重复造轮（7 处，P2）

| 页面 | 位置 | 问题 | 目标 |
|------|------|------|------|
| [share/review](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/review/index.tsx) | :209-246 | 批量硬删：手写 Modal.confirm + 手写 500 上限 | `assertBatchLimit` + `useConfirmAction`（share 域既有） |
| share/review | :193-206 | 批量复检手写 100 上限 | `assertBatchLimit` |
| [share/report](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/report/index.tsx) | :44-96 | 批量处理手写 `BATCH_LIMIT` 上限（:49-52）；弹窗含备注输入 | `assertBatchLimit`；弹窗可迁 `useConfirmAction`（content 渲染函数支持自定义输入区） |
| [CurrentMatchPanel](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/components/CurrentMatchPanel/index.tsx) | :60-73、:77-91、:115+ | **解除主绑定 / 移除作品关联 / 批量移除全部无二次确认直接执行**——与 ItemEdgesModal（同接口 `adminDeleteShareItemEdge`，:56 有确认）防线不一致 | 补确认（与 ItemEdgesModal 对齐） |
| [history](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/history/index.tsx) | :93-99、:101-114 | **删除单条观看记录 / 清空全部历史无任何确认**（C 端页面） | 补确认（⚠️ 产品决策，见 §6 决策点 ④） |
| [shareHealth](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/shareHealth/index.tsx) | :81-114 | 补 fid 批次：手写 Modal.confirm（非删除类业务确认，写法完整） | 可选迁 `useConfirmAction`，收益低可保留 |
| [ShareResourceActions](file:///Z:/frontAndBehind/frontApps/apps/admin/src/components/ShareResourceActions/index.tsx) | :183-200 | 手写 Modal.confirm 但已复刻 commonDelete 同款防线（注释声明） | 可迁 `commonDelete`（`customContent`），P3 可选 |

**明确豁免**：[blog/edit:382-391](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/edit/index.tsx) 路由离开拦截（`onCancel` 语义为"继续编辑"，非确认执行型，保留）。

### 5.3 C 类：提示链路不统一（P2，随 A/B 迁移大半自然解决）

AGENTS §7.7 钦定 `reqResolve + reqToast`，实际三态并存：

- **正确**：blog/manage togglePublish（:43）、share/items 全部操作（:73-75、:88）、blog/manage 删除（:56）
- **手写 message**：blog/edit persist（:210-211、:217）、[ItemEditModal](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/components/ItemEditModal/index.tsx) handleSave（:68-76，手写 catch message.error）、[CurrentMatchPanel](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/components/CurrentMatchPanel/index.tsx)（:68-69、:86-87 手写 catch）、[workflow/edit](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/edit/index.tsx) handleSave（:237-244）、share/report（:65-67 一个 catch 注释"reqToast 统一处理"、:107-109 另一个 catch 手写 `message.error('处理失败')`——**同文件两写法**）
- **静默失败**：cron handleStart/Stop/Execute/Delete（:55-82，await 后直接 refresh）、search-provider handleToggle/SetDefault/Delete/FormSubmit（:62-70、:93-106）、workflow 删除失败分支、share/tag 增改（:94-118 无成功提示）

**收敛原则**：服务端操作一律 `reqToast`（或迁 commonDelete/useConfirmAction 后由封装统一），失败必须有提示；本地操作（saveConfig :209-214、holiday 设置）保留 message。

### 5.4 D 类：操作列与列表载体不统一（P3）

| 页面 | 位置 | 问题 | 目标 |
|------|------|------|------|
| [share/tag](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/tag/index.tsx) | :144-157 | 操作列手写 `<Button>` 堆叠（type=link） | `useTableAction` |
| [ItemEdgesModal](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/components/ItemEdgesModal/index.tsx) | :116-125 | 操作列手写 `<Button>` | `useTableAction` |
| share/tag | :191-198 | 原生 `<Table dataSource>`（本地主从数据） | 可选迁 `useSearchTable` 新 `dataSource` 通道（上轮整治刚落地的官方本地数据源）；主从布局保留原生亦可接受 |
| ItemEdgesModal | :151-159 | 弹窗内小表格原生 Table（pagination=false） | **豁免**（非服务端分页场景，useSearchTable 无增益） |

另：弹窗载体存在三条通道并存（`useModal` / `useModalHost`（share/items :64、:123）/ `showForm ref + v-if 组件式`（cron JobForm、SearchProviderForm）），功能均正常，本轮不强制归一，仅在 Phase 3 文档中备案。

### 5.5 E 类：附带发现的真实缺陷（P0，建议随 Phase 1 顺手修）

[blog/manage :138-167](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/manage/index.tsx) 操作列传参字段错位：

```tsx
{ key: 'edit', label: '编辑', icon: <EditOutlined />, onClick }   // ❌ label 不存在
{ key: 'delete', label: '删除', icon: <DeleteOutlined />, danger: true, ... }  // ❌ danger 布尔不存在
```

对照 `TableAction` 接口（title / type?: 'danger'）：`label` 不渲染 → **操作列只剩图标无文字**；`danger: true` 不生效 → **删除项无红色危险样式**。应改为 `title` + `type: 'danger'`（同 workflow/list :169-176 的正确写法）。

### 5.6 F 类：规范与现实代差（文档级）

- [skills/use-crud-form](../../skills/use-crud-form/SKILL.md) 规定"标准新增/编辑必须 `useCrud`、禁止手写 Modal.confirm"，但 admin 全域零 `useCrud`、8 处手写删除确认——skill 与现实脱节，收敛完成后需同步修订该 skill（补充"复杂表单统一三环节"的分级规范），否则下个会话 AI 会继续按 skill 机械改写复杂表单。

## 6. 收敛方案（3 个 Phase，待确认后实施）

### 决策点（需用户拍板）

| # | 决策 | 选项 | 推荐 |
|---|------|------|------|
| ① | 表单迁移策略 | X：存量表单全部迁 useCrud/SchemaForm；Y：表单保留，统一"载体 useModal + 提交 reqToast + 成功刷新"三环节，useCrud 仅强制用于**未来新增的简单标准 CRUD** | **Y**（存量表单均为复杂业务表单：cron JobForm 515 行动态字段、ItemEditModal 条件字段、TemplateEditor 变量解析、workflow/edit 画布编辑器，机械迁移风险大于收益） |
| ② | `commonDelete` 小扩展 | 在 @pkg/utils `commonDelete` 的 record 参数加可选 `successMsg`（缺省保持 `res.msg || '操作成功'`） | **做**（一处可选字段向后兼容，让 8 处迁移保留各页现有文案，如"已删除"） |
| ③ | 提示文案基准 | 迁 commonDelete 后成功提示 = 后端 `msg` 直显 | 配合 ② 可自定义；失败提示统一 `useRequestErrorMessage` |
| ④ | history（C 端播放历史）删除/清空是否补确认 | 补（一致性）/ 不补（C 端轻操作） | **补**（清空全部不可恢复，与 ShareResourceActions 防线对齐），但尊重产品判断 |

### Phase 1（P0 + P1）：缺陷修复 + 8 处删除确认收敛

1. blog/manage 操作列字段修正（§5.5）
2. §5.1 全部 8 处 → `commonDelete`；决策点 ② 若批准则先加 `successMsg` 可选字段
3. 迁移时剥除对应 API 上的 `reqToast` 链（防双重提示）
4. 顺手补齐同文件静默操作：cron start/stop/execute（:55-71）、search-provider toggle/setDefault（:62-70）→ `reqToast`

### Phase 2（P2）：危险操作防线统一

1. share/review、share/report 手写上限校验（3 处）→ `assertBatchLimit`
2. share/review 批量硬删（:209-246）→ `useConfirmAction`
3. share/report 批量处理弹窗（:44-96）→ `useConfirmAction`（备注输入放 content）
4. CurrentMatchPanel 解绑/移除/批量移除（3 处）补确认（与 ItemEdgesModal 同款防线）
5. 决策点 ④ 批准后：history 两处补确认
6. C 类剩余手写 message 的服务端操作逐个迁 `reqToast`（blog/edit persist、ItemEditModal handleSave、workflow/edit handleSave、share/report 两处 catch 归一、CurrentMatchPanel catch）

### Phase 3（P3 + 文档）：操作列统一 + 规范修订

1. share/tag、ItemEdgesModal 操作列 → `useTableAction`
2. （可选，单列决策）share/tag 原生 Table → `useSearchTable dataSource`
3. 修订 [skills/use-crud-form/SKILL.md](../../skills/use-crud-form/SKILL.md)：写明分级规范（简单标准 CRUD → useCrud；复杂业务表单 → useModal 三环节；删除 → commonDelete；批量 → useConfirmAction + assertBatchLimit），并更新 CLAUDE.md §6 已废弃 patterns 表（新增"手写删除 Modal.confirm"条目）

**范围外（本轮不动）**：C 端展示域、工具箱、authFlow、blog/edit 编辑器业务弹窗（插入链接 :160、发布弹窗 :267）、holiday 本地设置、test 演示页、decoration 域（复用 packages/decoration，已用 useCrud）、permission 视图（packages/core，已用 useCrud）、各"查看/详情/预览"类弹窗（非增删改）。

## 7. 风险与回滚

| 风险 | 等级 | 缓解/回滚 |
|------|------|----------|
| 迁 commonDelete 后与页面 reqToast 双重提示 | P1 | 迁移清单逐条剥除 reqToast 链；自检 grep `commonDelete` 调用点 ±3 行无 `.reqToast(` |
| 成功文案变化（后端 msg 直显）引起用户困惑 | P2 | 决策点 ② `successMsg` 扩展兜底 |
| CurrentMatchPanel / history 补确认改变操作路径（多一步点击） | P2 | 高危操作可接受；history 为产品决策点 ④ |
| `useConfirmAction` 复用到 share/review 之外的 report 域 | P2 | 该 composable 为 admin 本地通用件，无 share 业务耦合（content 渲染函数 + danger 按钮均为通用参数） |
| 回滚 | - | 各 Phase 独立 commit，git revert 单 Phase 可回滚 |

## 8. 验证

按 AGENTS §15 默认不主动跑构建/typecheck，以下为建议手动验证点（实施后交用户决定执行）：

- [ ] blog/manage：操作列显示"编辑/下架(发布)/删除"文字，删除项红色；删除有确认且提示正常
- [ ] workflow 列表/模板：删除失败时有错误提示（构造失败场景或看代码断言）
- [ ] cron：删除有确认；启停/执行有成功提示
- [ ] search-provider：删除有确认；启停/设默认有提示
- [ ] share/tag：删除有确认 + 成功提示；操作列风格与其它页一致
- [ ] share/items 及两弹窗：删除/解绑行为不变（reqToast 提示不重复弹两次）
- [ ] share/review：选 >100 复检 / >500 硬删被拦；硬删确认弹窗样式与 share/list 批量一致
- [ ] CurrentMatchPanel：解绑/移除有确认弹窗
- [ ] grep 断言：`apps/admin/src/views` 下 `Modal.confirm` 仅剩豁免清单（blog/edit 路由守卫、shareHealth、ShareResourceActions 若保留）；手写 `message.error` 仅剩本地操作

## 9. 后续行动

1. ~~用户评审本文档 + 拍板 §6 四个决策点~~（2026-10-27 已完成：①Y ②加 successMsg ④补确认）
2. ~~按 Phase 1 → 2 → 3 实施~~（已实施，见 [Admin列表页增删改封装收敛改动记录.md](Admin列表页增删改封装收敛改动记录.md)）
3. 实施完成后补改动记录并修订 skill ✅（skills/use-crud-form 已改为分级收敛版；CLAUDE.md §6 已加两条废弃 pattern）

## 10. 实施期勘误（2026-10-27，实施时下钻 api 层后发现，修正本文档初审结论）

1. **审查方法盲区**：初审只看视图层，未下钻 `apps/admin/src/api/` 的响应形态与 api 层 reqToast 挂载情况。实际存在两套返回形态：`reqResolve` 包装（成功 resolve `ResponseChain`——**无 `success` 字段**，失败 reject；`reqToast` 后失败 resolve null）与原始 envelope（`{code,success,msg,data}`）。
2. **workflow 列表/模板删除成功分支从未生效**（比初审"失败静默"更严重）：`res?.success` 在 ResponseChain 上恒 undefined → 成功 toast 与 `tableRefresh` 均不执行。已随 commonDelete 迁移修复（finally refresh + successMsg 提示）。
3. **cron / search-provider 的"静默失败"结论错误**：其 api 层（`api/cron/index.ts`、`api/pan-crawl/search-provider.ts`）已全量挂 reqToast，提示实际统一。Phase 1 第 4 步"补 reqToast"取消；迁移时改传 `successMsg: ''` 防双重提示。
4. **share/tag 删除刷新从未生效**：`res?.isSuccess()` 在 data=null 的删除响应上恒 false（ResponseChain.isSuccess 要求 data 非空）→ 删除后 loadTypes 不执行。已随迁移修复。
5. **实施中新发现并一并修复的 bug**：
   - blog/edit 保存失败会抛未捕获异常且 `saving` 永久卡 true（保存按钮失效至刷新页）——迁 reqToast 后修复；
   - cron `handleExecute` 的 `res.data?.logId` 死判定（ResponseChain 无 `.data`）→ 改 `res?.getData()?.logId`；
   - CurrentMatchPanel 解除绑定成功提示双重弹（api 层 + 视图层各一次）→ 视图层提示移除。
6. **`useTableAction` 字段契约**（初审 §5.5 已记录）：blog/manage 修复外，全仓复核无其它 `label` 误传；`danger: true` 残留命中均为 `useConfirmAction` 的合法选项。
