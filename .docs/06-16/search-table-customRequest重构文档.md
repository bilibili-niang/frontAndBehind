# SearchTable customRequest 重构文档

> 重构目标：将 `customRequest` 参数从 SearchTable 中移除，统一使用 `requestURL`
> 重构日期：2026-06-16
> 文档状态：v4 — 全量检查完毕，统计更新，file-manager 独立组件已删除

---

## 修订说明（v4）

### 全量检查后的分类（2026-06-16）

经全量 grep 确认，SearchTable 业务文件中共 **4 个 customRequest 保留不转换**：

| 文件 | 原因 |
|------|------|
| `valueCard/use-record/index.tsx` | 动态 URL（`cardNo` 作路径参数） |
| `valueCard/physical-card/index.tsx`（操作日志） | 动态 URL（`record.id` 作路径参数） |
| `user-info-settings/list/index.tsx` | 条件分支（`asSelector` 决定调哪个 API） |
| `ClipboardHistory/tableConfig.tsx` | 本地数据工厂（合法适配层） |

其余 **15 个业务文件共 17 个 customRequest** 已全部完成转换或合理移除。

file-manager 独立 SearchTable 组件已被删除，所有 file-manager 业务文件已统一从 `@pkg/core` 引入。

---

## 修订说明（v2）

### 文档错误修正

本次核实发现以下重大偏差，已全部修正：

| # | 原文档内容 | 实际情况 | 修正结果 |
|---|-----------|---------|---------|
| 1 | `dataOverview/index.tsx` 在 mock 分类 | 该文件的 `customRequest` 是传给 `createEChartsWidget`（图表组件），非 `useSearchTable` | **移除**，不属于 SearchTable 重构范围 |
| 2 | `trendAnalysis/index.tsx` 在 mock 分类 | 同上，传给 `createEChartsWidget` | **移除** |
| 3 | `userProfile/index.tsx` 在 mock 分类 | 同上，传给 `createEChartsWidget` | **移除** |
| 4 | `echarts/index.tsx` 在"组件设计选项" | echarts 的 `customRequest` 是 `useECharts` hook 的设计选项，非 SearchTable | **移除** |
| 5 | `g6/index.tsx` 在"组件设计选项" | g6 的 `customRequest` 是图组件的 prop，非 SearchTable | **移除** |
| 6 | `file-uploader/index.tsx` 在"组件设计选项" | 是文件上传的 customRequest，非 SearchTable | **移除** |
| 7 | `useSelector/index.tsx` 在"组件设计选项" | 是选择器 hook 的 customRequest，非 SearchTable | **移除** |
| 8 | 未提及 file-manager SearchTable | `apps/file-manager/src/components/SearchTable/index.tsx` 是独立 SearchTable 组件，也使用 `customRequest` | **补充** |
| 9 | `physical-card/index.tsx` 只列了 1 个 | 实际有 **2 个** customRequest（主表格 + 操作日志表格） | **修正为 2 个** |
| 10 | `account/index.tsx` 和 `user-role/index.tsx` 使用真实 API | 实际导入的是 `packages/core/src/api/index.ts` 中的 **mock 占位函数** `$accountList` | **标注为 mock，修正转换方案** |
| 11 | 总计 34 个文件 | 实际 **18 个** 文件共 **20 个** `customRequest` 调用（SearchTable 场景） | **修正总数** |
| 12 | Vue2 模板文件在"保留不变"章节 | 文件已从项目中删除 | **从文档中移除** |
| 13 | `ExcludeRuleTable` 归类为"需参数合并" | 手动 `URLSearchParams` 与 `requestURL`+`params` 效果等价，可直接转换 | **移至直接转换** |
| 14 | `ClipboardHistory` 标记为"应移除" | 这是本地数据工厂模式，是合法的适配层，非 bug | **标注为合法保留** |
| 15 | 总数仍为 20 文件 | 删除 Vue2 模板后为 **16 个文件，18 个** `customRequest` 调用 | **修正总数** |

---

## 一、SearchTable 组件改动

### 1.1 改动概述

**文件**：`frontApps/packages/core/src/components/search-table/index.tsx`

**改动内容**：

1. **移除 `customRequest` prop 定义**（约第 175-177 行）
   ```diff
   - customRequest: {
   -   type: Function
   - },
   ```

2. **移除 `SearchTableConfig` 接口中的 `customRequest`**（约第 111-112 行）
   ```diff
   - /** 自定义请求（或requestURL，至少存在一个） */
   - customRequest?: (params: RequestParams) => Promise<unknown>
   ```

3. **移除 `fetchData` 中的 `customRequest` 调用分支**（约第 370-386 行）
   ```diff
   - if (props.customRequest) {
   -   try {
   -     return props.customRequest(requestParams).then(onResolveHandler).catch(onErrorHandler)
   -   } catch (e) {
   -     // ignore
   -   }
   - } else {
       return request<{ message: string }, {...}>({
         url: props.requestURL,
         method: 'get',
         params: requestParams
       })
         .then(onResolveHandler)
         .catch(onErrorHandler)
   - }
   ```
   改为直接使用 `requestURL` 调用，不再有 if-else 分支。

4. **移除 `useSearchTable` 展开 config 时对 customRequest 的处理**（约第 879-888 行 `SearchTable` JSX 区域）。`config` 对象展开时会自动带上 `customRequest`，需在展开前删除该字段：
   ```diff
   + const { customRequest: _unused, ...restConfig } = config
   <SearchTable
   -   {...config}
   +   {...restConfig}
   ```

5. **更新警告信息**（约第 285-287 行）
   ```diff
   - if (!props.requestURL && !props.customRequest) {
   -   message.warning('请设置 requestURL 或 customRequest')
   + if (!props.requestURL) {
   +   message.warning('请设置 requestURL')
   ```

---

## 二、业务文件改动

### 2.1 分类统计

| 分类 | 文件数 | customRequest 数 | 状态 |
|------|--------|----------------|------|
| ✅ 直接转换 | 11 | 11 | 全部完成 |
| ⚠️ 需响应转换 | 4 | 4 | 全部完成 |
| ⚠️ 条件分支（无法用 requestURL 表达） | 1 | 1 | 保留不转换 |
| ⚠️ 动态 URL 路径参数 | 2 | 2 | 保留不转换 |
| ✅ 本地数据工厂（合法的适配层） | 1 | 1 | 保留不转换 |
| ❌ file-manager 独立组件 | 1 | — | 已删除，统一使用 `@pkg/core` |
| **合计（业务文件）** | **16** | **18** | — |

> 注：`physical-card` 有 2 个 customRequest（主表格 + 操作日志），其余均为 1:1。

---

### 2.2 ✅ 直接转换（11个文件，11个 customRequest）

#### A. `packages/core/src/views/shop/index.tsx`
- **当前写法**：`customRequest: (p) => $shopList(p)`
- **API 函数**：`$shopList`（`packages/core/src/api/shop/index.ts`）
- **URL**：`/api/shop/list`
- **改动**：
  ```diff
  - customRequest: (p) => $shopList(p),
  + requestURL: '/api/shop/list',
  ```
- **删除 import**：`$shopList`

#### B. `packages/core/src/views/log/index.tsx`
- **当前写法**：`params => $getOperateLogList({ scene: scene.value, ...params })`
- **API 函数**：`$getOperateLogList`（`packages/core/src/api/log.ts`）
- **URL**：`/null-cornerstone-system/operateLog`
- **改动**：
  ```diff
  - customRequest: params => $getOperateLogList({ scene: scene.value, ...params }),
  + requestURL: '/null-cornerstone-system/operateLog',
  + onInterceptRequest: (params) => ({ ...params, scene: scene.value }),
  ```
- **删除 import**：`$getOperateLogList`

#### C. `packages/core/src/views/open/cashier/index.tsx`
- **当前写法**：`params => $getOpenAppCashierList(params)`
- **API 函数**：`$getOpenAppCashierList`（`packages/core/src/api/open/cashier.ts`）
- **URL**：`/null-cornerstone-open/open/page`
- **改动**：
  ```diff
  - customRequest: params => $getOpenAppCashierList(params),
  + requestURL: '/null-cornerstone-open/open/page',
  ```
- **删除 import**：`$getOpenAppCashierList`

#### D. `packages/core/src/views/valueCard/grant-record/index.tsx`
- **当前写法**：`customRequest(params) { return $getValueCardGrantRecords(params) }`
- **API 函数**：`$getValueCardGrantRecords`（`packages/core/src/api/valueCard/index.ts`）
- **URL**：`/null-cornerstone-goods/storeValueCard`
- **改动**：
  ```diff
  - customRequest(params) {
  -   return $getValueCardGrantRecords(params)
  - },
  + requestURL: '/null-cornerstone-goods/storeValueCard',
  ```
- **删除 import**：`$getValueCardGrantRecords`

#### E. `packages/core/src/views/valueCard/list/index.tsx`
- **当前写法**：`customRequest: params => $getValueCardList(params)`
- **API 函数**：`$getValueCardList`（`packages/core/src/api/valueCard/index.ts`）
- **URL**：`/null-cornerstone-goods/cardManage`
- **改动**：
  ```diff
  - customRequest: params => $getValueCardList(params),
  + requestURL: '/null-cornerstone-goods/cardManage',
  ```
- **删除 import**：`$getValueCardList`

#### F. `packages/core/src/views/valueCard/physical-card/index.tsx` — 主表格
- **当前写法**：`customRequest(params) { return $getPhysicalValueCardCreateRecords(params) }`
- **API 函数**：`$getPhysicalValueCardCreateRecords`（`packages/core/src/api/valueCard/index.ts`）
- **URL**：`/null-cornerstone-finance/storeValueCardBatchRecord`
- **改动**：
  ```diff
  - customRequest(params) {
  -   return $getPhysicalValueCardCreateRecords(params)
  - },
  + requestURL: '/null-cornerstone-finance/storeValueCardBatchRecord',
  ```
- **删除 import**：`$getPhysicalValueCardCreateRecords`

#### G. `apps/file-manager/src/components/DevErrorLogDialog/index.tsx`
- **当前写法**：`customRequest: devErrorLogApi.getLogs`
- **API 函数**：`devErrorLogApi.getLogs`（`apps/file-manager/src/api/modules/devErrorLog.ts`）
- **URL**：`/api/dev-error-logs`
- **改动**：
  ```diff
  - customRequest: devErrorLogApi.getLogs,
  + requestURL: '/api/dev-error-logs',
  ```
- **保留 import**：`devErrorLogApi`（其他地方如 `clearLogs` 仍在用）

#### H. `packages/decoration/src/components/decorationPage/list/index.tsx`
- **当前写法**：`params => $decorationList({ ...params, scene })`
- **API 函数**：`$decorationList`（`packages/decoration/src/api/decoration/index.ts`）
- **URL**：`/api/decorate/customize/list`
- **改动**：
  ```diff
  - customRequest: params => $decorationList({ ...params, scene }),
  + requestURL: '/api/decorate/customize/list',
  + onInterceptRequest: (params) => ({ ...params, scene }),
  ```
- **删除 import**：`$decorationList`

#### I. `packages/decoration/src/components/navigation/list/index.tsx`
- **当前写法**：`p => $navigationList({ ...p, scene: SCENE_YESONG })`
- **API 函数**：`$navigationList`（`packages/decoration/src/api/navigation/index.ts`）
- **URL**：`/api/navigation/list`
- **改动**：
  ```diff
  - customRequest: p => $navigationList({ ...p, scene: SCENE_YESONG }),
  + requestURL: '/api/navigation/list',
  + onInterceptRequest: (params) => ({ ...params, scene: SCENE_YESONG }),
  ```
- **删除 import**：`$navigationList`

#### J. `packages/decoration/src/components/systempage/list/index.tsx`
- **当前写法**：`params => $systemPageList({ ...params, scene: SCENE_YESONG })`
- **API 函数**：`$systemPageList`（`packages/decoration/src/api/systempage/index.ts`）
- **URL**：`/api/system-page/list`
- **改动**：
  ```diff
  - customRequest: params => $systemPageList({ ...params, scene: SCENE_YESONG }),
  + requestURL: '/api/system-page/list',
  + onInterceptRequest: (params) => ({ ...params, scene: SCENE_YESONG }),
  ```
- **删除 import**：`$systemPageList`

#### K. `apps/file-manager/src/components/ExcludeRuleTable/index.tsx`
- **当前写法**：
  ```typescript
  customRequest: async (params: any) => {
    const query = new URLSearchParams()
    if (params.current) query.set('current', String(params.current))
    if (params.size) query.set('size', String(params.size))
    if (params.descs) query.set('descs', params.descs)
    if (params.ascs) query.set('ascs', params.ascs)
    if (params.keyword) query.set('keyword', params.keyword)
    const res = await configApi.getExcludeRules(query.toString())
    return { code: 200, data: { records: res?.data?.records || [], total: res?.data?.total || 0, ... } }
  }
  ```
- **API 函数**：`configApi.getExcludeRules`（`apps/file-manager/src/api/modules/config.ts`）
- **URL**：`/api/config/exclude-rules`
- **分析**：手动 `URLSearchParams` 拼接效果与 `requestURL` + `params` 自动拼接**完全等价**。`getExcludeRules(queryString)` 最终构建的路径是 `/api/config/exclude-rules?current=1&size=20&...`，SearchTable 的 `request({ url, params })` 同样生成此格式。无需特殊处理。
- **改动**：
  ```diff
  - customRequest: async (params: any) => {
  -   const query = new URLSearchParams()
  -   if (params.current) query.set('current', String(params.current))
  -   ...
  -   const res = await configApi.getExcludeRules(query.toString())
  -   return { code: 200, data: { records: res?.data?.records || [], ... } }
  - },
  + requestURL: '/api/config/exclude-rules',
  ```
- **保留 import**：`configApi`（`saveConfig` 等其他方法仍在用）

---

### 2.3 ✅ 需响应转换（已完成）

#### L. `packages/core/src/views/permission/data-permission/index.tsx` ✅
- **已实现**：`requestURL: '/api/data-permission'` + `onInterceptRequest` 注入 `roleId`（后端已返回正确格式）
- **移除 import**：`getDataPermissionList`（`packages/core/src/api/permission.ts`）

#### M. `packages/core/src/views/permission/user-role/index.tsx` ✅
- **已实现**：import 修正 + `requestURL: '/api/user/list'`
- **修正 import**：从 `'../../../api/account'` 导入 `$accountList`（而非从 `'../../../api'` 导入 mock 版本）

#### N. `packages/resume/src/views/resume/list/index.tsx` ✅
- **已实现**：`requestURL: '/api/resume/list'`（后端已返回正确格式）
- **移除 import**：`$resumeList`（`packages/core/src/api/resume/index.ts`）

#### O. `packages/core/src/views/account/index.tsx` ✅
- **已实现**：barrel 文件 `api/index.ts` 修正 + `requestURL: '/api/user/list'`
- **barrel 修正**：`api/index.ts` 移除 mock `$accountList`，改为 `export * from './account'`
- **移除 import**：原从 `'../../../api'` 导入的 `$accountList`（mock 版本）

---

### 2.4 ⚠️ 条件分支（1个文件，1个 customRequest）— **保留 customRequest**

#### P. `packages/core/src/views/user-info-settings/list/index.tsx`
- **当前写法**：
  ```typescript
  customRequest: (params) => {
    if (props.asSelector) {
      return $getUserList(params)
    }
    return $getUserProfileList(params)
  }
  ```
- **两个 API**：
  - `$getUserList` → `/null-cornerstone-system/user`
  - `$getUserProfileList` → `/null-cornerstone-system/userInfo/list`
- **问题**：条件分支，根据 `props.asSelector` 调用不同的 API，无法用静态 `requestURL` 表达
- **结论**：**保留 `customRequest`**

---

### 2.5 ❌ 动态 URL 路径参数（2个文件，2个 customRequest）— **保留 customRequest**

#### Q. `packages/core/src/views/valueCard/use-record/index.tsx`
- **当前写法**：`params => $getValueCardUseRecords({ ...params, cardNo: props.cardNo })`
- **API 函数**：`$getValueCardUseRecords`（`packages/core/src/api/valueCard/index.ts` 第 79-88 行）
- **URL**：根据 `cardNo` 是否存在动态变化：
  - 有 `cardNo`：`/null-cornerstone-goods/storeValueCard/${cardNo}`（作为路径参数）
  - 无 `cardNo`：`/null-cornerstone-goods/cardPaymentRecord`（作为查询参数）
- **问题**：URL 路径中包含动态 `cardNo`，无法用静态 `requestURL` 表达
- **结论**：**保留 `customRequest**`，暂不转换

#### R. `packages/core/src/views/valueCard/physical-card/index.tsx` — 操作日志表格
- **当前写法**：
  ```typescript
  customRequest: (params) => {
    return $getPhysicalValueCardOperateLog({ ...params, id: record.id })
  }
  ```
- **API 函数**：`$getPhysicalValueCardOperateLog`（`packages/core/src/api/valueCard/index.ts` 第 67-75 行）
- **URL**：`/null-cornerstone-finance/storeValueCardBatchRecord/${params.id}/operateLog`
- **问题**：`id` 作为路径参数嵌入 URL，无法用静态 `requestURL` 表达
- **结论**：**保留 `customRequest**`，暂不转换

---

### 2.6 ✅ 本地数据工厂（1个文件，1个 customRequest）— **合法的适配层，保留**

#### Q. `apps/file-manager/src/views/ClipboardHistory/tableConfig.tsx`
- **当前写法**：
  ```typescript
  customRequest: async () => {
    return { code: 200, data: { records: options.data(), total: options.data().length } }
  }
  ```
- **数据源**：本地内存 `options.data()`（由 `ClipboardItem[]` 闭包提供）
- **性质**：这是一个**工厂函数**（factory pattern），`createClipboardTable` 创建 SearchTable，数据来自 Pinia store 的本地状态，非 HTTP API。
- **分析**：`customRequest` 在此作为**本地数据与 SearchTable API 契约之间的适配层**，使本地数据能无缝接入 SearchTable 的分页/排序等能力。SearchTable 没有 `dataSource` 属性（它始终通过 `request` 或 `customRequest` 获取数据），因此这是**合法且必要的用法，不是 bug**。
- **结论**：**保留 `customRequest`**，无需修改。

---

### 2.7 ❌ file-manager 独立 SearchTable 组件 — **已删除**

#### `apps/file-manager/src/components/SearchTable/`
- **状态**：该独立组件已被删除，所有 file-manager 业务文件已统一从 `@pkg/core` 引入 `useSearchTable`
- **受影响文件**（已全部迁移）：
  - `ExcludeRuleTable/index.tsx` — `from '@pkg/core/src/components/search-table'`
  - `DevErrorLogDialog/index.tsx` — `from '@pkg/core/src/components/search-table'`
  - `FileSearch/index.tsx` — `from '@pkg/core/src/components/search-table'`
  - `FileShare/index.tsx` — `from '@pkg/core'`
  - `PhotoOrganize/index.tsx` — `from '@pkg/core/src/components/search-table'`
  - `ClipboardHistory/tableConfig.tsx` — `from '@pkg/core/src/components/search-table'`
- **结论**：无需重构，统一使用 `@pkg/core` 的 SearchTable 组件

---

## 三、重构优先级与实施顺序

### Phase 1：SearchTable 组件核心改动
1. 移除 `customRequest` prop 和接口定义
2. 简化 `fetchData` 分支逻辑
3. 更新警告信息
4. 移除 config 展开时的 customRequest 字段
5. file-manager 独立 SearchTable 组件已删除，统一使用 `@pkg/core`

### Phase 2：简单直接转换（无需响应处理）
1. `shop/index.tsx`
2. `open/cashier/index.tsx`
3. `valueCard/grant-record/index.tsx`
4. `valueCard/list/index.tsx`
5. `valueCard/physical-card/index.tsx`（主表格）
6. `DevErrorLogDialog/index.tsx`
7. `ExcludeRuleTable/index.tsx`

### Phase 3：需参数合并
7. `log/index.tsx` — `onInterceptRequest` 注入 `scene`
8. `decorationPage/list/index.tsx` — `onInterceptRequest` 注入 `scene`
9. `navigation/list/index.tsx` — `onInterceptRequest` 注入 `SCENE_YESONG`
10. `systempage/list/index.tsx` — `onInterceptRequest` 注入 `SCENE_YESONG`

### Phase 4：需响应转换
11. `permission/user-role/index.tsx` — 修正 import + `requestURL` ✅
12. `account/index.tsx` — 修正 import + `requestURL` ✅
13. `permission/data-permission/index.tsx` — `onInterceptRequest` + `requestURL` ✅
14. `resume/list/index.tsx` — `requestURL` ✅

### Phase 5：保留不变
- `user-info-settings/list/index.tsx` — 条件分支
- `valueCard/use-record/index.tsx` — 动态 URL 路径
- `valueCard/physical-card/index.tsx`（操作日志）— 动态 URL 路径
- `ClipboardHistory/tableConfig.tsx` — 本地数据工厂（合法适配层）
- `file-manager SearchTable 独立组件` — 已删除，统一使用 `@pkg/core`

---

## 四、关键注意事项

### 4.1 `$accountList` import 陷阱（已修复）
`packages/core/src/api/index.ts` 曾导出 mock 占位函数：
```typescript
export const $accountList = (_params: any) => Promise.resolve({ success: true, data: { records: [], total: 0 } })
```
而 `packages/core/src/api/account/index.ts` 有真实实现（URL: `/api/user/list`）。

`account/index.tsx` 和 `user-role/index.tsx` 都从 `'../../../api'`（barrel）导入 `$accountList`，导致用了 mock 而非真实 API。

**已修复**：`api/index.ts` 已改为 `export * from './account'`，不再覆盖真实实现。业务文件改用 `requestURL: '/api/user/list'`。

### 4.2 echarts / g6 / file-uploader / useSelector 组件
这些组件的 `customRequest` 是**各自的设计选项**，与 SearchTable 完全无关，**不属于本次重构范围**。它们不受 SearchTable 组件改动影响。

### 4.3 ClipboardHistory 本地数据工厂
`ClipboardHistory/tableConfig.tsx` 使用工厂函数 + `customRequest` 桥接本地 Pinia 数据，是合法模式。SearchTable 没有 `dataSource` 属性，始终依赖请求获取数据，`customRequest` 在此作为适配层使用。**无需修改**。

### 4.4 dataOverview / trendAnalysis / userProfile 页面
这些页面的 `customRequest` 是传给 `createEChartsWidget` 图表组件的配置项，用于图表数据请求。**不属于本次 SearchTable 重构范围**。

### 4.5 响应格式匹配
SearchTable `onResolveHandler`（index.tsx 第 311-322 行）期望响应格式为：
```typescript
// 列表格式
{ data: { records: T[], total: number, current: number, size: number } }
// 或直接数组
{ data: T[] }
```
转换时需确保 API 响应格式匹配。

### 4.6 scene 参数注入
多个 API（valueCard、log、decoration）依赖 `useAppStore().scene` 作为额外查询参数，通过 `onInterceptRequest` 注入。

### 4.7 导出 URL 推断
`handleExport` 方法（index.tsx 第 455 行）会将 `requestURL` 自动转换为导出 URL（`/api/xxx` → `/api/xxx/export`），转换后导出功能应继续正常工作。
