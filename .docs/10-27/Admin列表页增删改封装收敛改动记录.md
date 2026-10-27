# Admin 列表页增删改封装收敛改动记录

> 日期：2026-10-27
> 作者：张嘉凯 / Claude
> 状态：已实施（代码改动完成；构建/typecheck/页面手测未执行，见 §6 验证）
> 关联：[Admin列表页增删改封装收敛审查.md](Admin列表页增删改封装收敛审查.md)（含 §10 实施期勘误）

## 1. 背景

按已批准的审查方案实施三阶段收敛：A 类 8 处手写删除确认迁 `commonDelete`；B 类危险操作防线统一（`assertBatchLimit` + `useConfirmAction`）；C 类提示链路统一 reqToast；D 类操作列统一 `useTableAction`；F 类修订 skill 与 CLAUDE.md。用户拍板：表单策略 Y（渐进收敛）、commonDelete 加 `successMsg`、history 补确认。

## 2. 封装层改动（1 个文件）

| 文件 | 改动 |
|------|------|
| [dataProcessing.tsx](file:///Z:/frontAndBehind/frontApps/packages/utils/src/dataProcessing.tsx) | `commonDelete` 升级：① record 支持 `successMsg`（`''` = 静默，防 api 层 reqToast 双弹）与 `okText`；② 确认按钮统一红色 `okType: 'danger'`（缺省文案「删除」，ShareResourceActions 存量调用从「确定」升级，语义更准）；③ 响应双形态兼容——`reqResolve` 包装（ResponseChain，`typeof res.getData === 'function'`）视为成功、失败走 reject/null 分支，原始 envelope 按 `success` 布尔；④ `id` 放宽为 `string \| number`；⑤ `deleteRequest` 结果经 `Promise.resolve` 包装（兼容 async api） |

## 3. Phase 1：删除确认收敛（8 处）+ P0 缺陷

| 文件 | 改动 | 顺带修复 |
|------|------|---------|
| [blog/manage](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/manage/index.tsx) | 删除迁 commonDelete（customContent 保留「C 端立即不可见」警示）；操作列 `label`/`danger:true` → `title`/`type:'danger'` | **P0：操作列字段错位**（无文字、删除无红色） |
| [workflow/list](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/list/index.tsx) | 删除迁 commonDelete | `res?.success` 恒 undefined → 成功提示与列表刷新从不生效 |
| [workflow/templates](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/templates/index.tsx) | 同上 | 同上 |
| [admin/cron](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/cron/index.tsx) | 删除迁 commonDelete（`successMsg: ''`，提示归 api 层 reqToast） | `handleExecute` 死判定 `res.data?.logId` → `res?.getData()?.logId` |
| [admin/share/tag](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/tag/index.tsx) | 删除迁 commonDelete；操作列手写 Button → `useTableAction`（`disabled` 保留内置标签禁删） | `isSuccess()` 在 data=null 删除响应上恒 false → 刷新从不执行 |
| [admin/share/items](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/index.tsx) | 删除迁 commonDelete（剥除视图层 reqToast 链防双弹） | — |
| [ItemEdgesModal](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/components/ItemEdgesModal/index.tsx) | 解绑迁 commonDelete（闭包适配双参 api）；操作列 → `useTableAction` | — |
| [SearchProviderManager](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/setting/search-provider/components/SearchProviderManager.tsx) | 删除迁 commonDelete（`successMsg: ''`；入参改传 provider 对象以显示名称） | — |

各文件同步清理 `Modal` 死导入；提示文案语义不变（原「确定删除…吗？」警示语经 customContent 全部保留）。

## 4. Phase 2：危险操作防线 + 提示链路

| 文件 | 改动 |
|------|------|
| [share/review](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/review/index.tsx) | 复检/硬删上限校验（手写 warning ×2）→ `assertBatchLimit`；批量硬删手写 Modal.confirm → `useConfirmAction`（danger 主按钮） |
| [share/report](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/report/index.tsx) | 批量上限 → `assertBatchLimit`；批量处理 + 单条处理两处手写 useModal 弹窗 → `useConfirmAction`（备注 textarea 进 content，rootClassName/contentClassName 保持原样式钩子）；同文件两种 catch 写法归一（api 层 reqToast 统一） |
| [CurrentMatchPanel](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/components/CurrentMatchPanel/index.tsx) | 解除主绑定 / 移除作品关联 / 批量移除 **3 处无确认直接执行** → 补 `useConfirmAction` 确认；解除绑定双重成功提示消除（api 层已有 reqToast）；移除/批量移除手写 catch → reqToast（批量逐条 showSuccess:false 汇总数） |
| [history](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/history/index.tsx) | 单条删除 / 清空全部（均无确认）→ 补 `useConfirmAction`（决策点 ④） |
| [blog/edit](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/edit/index.tsx) | persist 手写 message → reqToast；**修复保存失败抛未捕获异常且 `saving` 卡死**（reqToast 吞错返回 null，saving 在 finally 外其后重置） |
| [ItemEditModal](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/admin/share/items/components/ItemEditModal/index.tsx) | handleSave 手写 message.success/catch → reqToast；失败不再 emit（res 判空门控，409 冲突展示后端 msg） |
| [workflow/edit](file:///Z:/frontAndBehind/frontApps/apps/admin/src/views/workflow/edit/index.tsx) | handleSave 手写 message.success/error → reqToast；重定向以 res 判空门控 |

明确豁免（保持现状）：blog/edit 路由离开拦截（onCancel 语义特殊）、shareHealth 补 fid 确认（写法完整）、ShareResourceActions 自带防线的 confirmAction（服务多类非删除确认）、holiday/本地操作 message。

## 5. Phase 3：规范文档同步

| 文件 | 改动 |
|------|------|
| [skills/use-crud-form/SKILL.md](file:///Z:/frontAndBehind/skills/use-crud-form/SKILL.md) | 重写为**分级收敛版**：①简单标准 CRUD→useCrud ②复杂业务表单→useModal 三环节（载体/reqToast/刷新）③删除→commonDelete ④批量危险确认→useConfirmAction+assertBatchLimit ⑤操作列字段契约（title/type，label/danger 静默失效警示） |
| [CLAUDE.md](file:///Z:/frontAndBehind/CLAUDE.md) §6 | 新增两条废弃 pattern：视图层手写删除 Modal.confirm；useTableAction 传 label/key/danger:true |
| 审查文档 | 状态改已批准 + §10 实施期勘误（api 层 reqToast 盲区、workflow 成功分支恒假等 5 项修正） |

## 6. 验证（按 AGENTS §15 默认未跑构建/typecheck，以下为静态断言 + 建议手测）

**已执行的静态自检（grep 断言，2026-10-27）**：

- [x] `apps/admin/src` 内 `Modal.confirm` 仅剩 3 处豁免（ShareResourceActions:185 / blog/edit:377 路由守卫 / shareHealth:82）
- [x] views 内 `label: '编辑|下架|发布|删除'` 0 命中；`danger: true` 残留命中全部为 useConfirmAction 合法选项
- [x] `commonDelete(` 共 9 处调用点 = 8 迁移 + 1 存量（ShareResourceActions），与方案一致
- [x] 迁移点双弹检查：cron/search-provider 传 `successMsg: ''`（api 层 reqToast）；其余 6 处 api 层无 reqToast、视图层 reqToast 链已剥除

**建议手动验证（交用户决定执行）**：审查文档 §8 清单全部适用，重点：blog/manage 操作列文字与红色删除、workflow 删除后列表实际刷新（原 bug 修复验证）、share/tag 删除后右侧表刷新、CurrentMatchPanel 三处新确认弹窗、history 删除/清空确认、条目删除提示只弹一次。

## 7. 风险与回滚

- commonDelete 语义变化：ShareResourceActions 确认按钮「确定」→ 红色「删除」（改进）；envelope 失败分支行为不变。
- workflow 删除/模板删除/share/tag 删除原本"成功后不刷新"的表面行为被修复——列表会真正刷新，属预期修复。
- 回滚：按 §2-§5 文件粒度 git revert 即可；封装层仅 1 个文件（dataProcessing.tsx），其余为视图层替换。
