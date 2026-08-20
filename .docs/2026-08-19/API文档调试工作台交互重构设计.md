# API 文档调试工作台交互重构设计

> 日期：2026-08-19
> 作者：Codex
> 状态：草稿
> 关联需求：[../2026-08-18/API文档调试工作台需求规划.md](../2026-08-18/API文档调试工作台需求规划.md)
> 关联设计：[../2026-08-18/API文档调试工作台落地设计.md](../2026-08-18/API文档调试工作台落地设计.md)

## 1. 背景

2026-08-18 落地的 API 文档调试工作台（commit `ebc2e9d`）实现了 OpenAPI 导入、文档浏览、参数填写、请求发送、响应展示五大能力，但页面布局采用单列瀑布流，不符合内网联调场景的使用习惯：

1. 服务（devices / dictionaries / health / root / servers / WebSocket）下接口数普遍 5-30 个，6 个服务合计约 40 个接口，单列滚动浏览效率低
2. 调试工作区是页面内展开块（`api-debug-workspace`），与浏览流挤在同列；同时只能看一个接口，无法多 tab 并行
3. 服务切换依赖顶部 a-tabs，切换后整个右侧重置，跨服务对比接口困难
4. 4 个并列操作按钮（cURL / 复制 URL / 复制路径 / 调试）让主行动"调试"被次要按钮挤到第 4 位
5. Cookie 调试能力已存在于后端与 `useApiDebugRequest`，但前端无对应编辑入口（RequestEditor 缺少 Cookie tab），调试链路不完整

参考 Apifox 内网调试场景：左导航 + 右详情是行业标准。

## 2. 目标

1. 服务 6 个、接口 40+ 时，从定位接口到完成调试的点击次数 < 4 次
2. 支持多 tab 调试：A 接口输入参数切到 B 再切回 A，输入不丢失
3. ApiDocs/index.vue 收缩至 < 100 行，符合 AGENTS.md §6.5 "单文件 > 1000 行需抽离"反向约束
4. 后端 0 改动；现有 RequestEditor / ResponseViewer / useApiDebugRequest 复用率 100%

## 3. 备选方案

### 方案 A：完全重写

拆 ApiDocs 为 layout shell（左侧导航 + 右侧详情），废弃单列折叠列表。

- 优点：架构清晰；新组件职责单一；符合 Apifox 范式
- 缺点：需要重组现有 RequestEditor 接口（顶部"发送"按钮需外移）
- 工作量：3-4 天

### 方案 B：增量改造

保留 ApiDocs shell 框架，左侧新增 NavSidebar 节点；旧折叠列表降级为"无选中"时的浏览兜底。

- 优点：风险低，向后兼容旧用户习惯
- 缺点：两套布局共存，长期债
- 工作量：2-3 天

### 方案 C：引入新页面

新建 `ApiWorkspace.vue` 作为主页面；ApiDocs.vue 标 deprecated，半年后下线。

- 优点：完全不影响现有
- 缺点：用户困惑两套入口；需做路由重定向
- 工作量：1 天 + 2 天迁移

### 选型理由

选 A。三个理由：
- 当前 ApiDocs/index.vue 单文件 1045 行已超 1000 行硬上限
- RequestEditor / ResponseViewer / useApiDebugRequest / useApiDocParser 是 100% 复用的好资产，A 方案完整保留
- 选 B 留双布局债；选 C 短期内无收益

## 4. 架构

### 4.1 整体布局

```
+---------------------+----------------------------------------+
| NavSidebar (3/12)   | ApiWorkspace (9/12)                    |
| +-----------------+ | +------------------------------------+ |
| | 导入 / 搜索      | | | 服务名 [环境 ▾]                     | |
| +-----------------+ | +------------------------------------+ |
| ▾ 服务A (13)        | | [GET /api/v1/x] [POST /api/v1/y] [+] | |
|   ▾ tag1 (4)        | +------------------------------------+ |
|     [GET] xxx       | [POST ▾] 172.19.102.60:80 + path  发送  | |
|     [POST] yyy      | +------------------------------------+ |
|   ▸ tag2 (7)        | Params 1 | Body | Headers | Auth       | |
| ▸ 服务B (9)          |  matrix_id = 42010002301160000001      | |
| ▸ 服务C (1)          | ...                                    | |
|                     | +------------------------------------+ |
| - 收藏夹             | Body | Header | 控制台                  | |
|                     | 200  2.67s  1.00K                     | |
|                     | { "status": 200, "body": ... }         | |
+---------------------+----------------------------------------+

> v1 布局说明：RequestEditor 当前包含 Params / Body / Headers / Auth 四个 tab；Cookie tab 在 Phase 3 补充，使前后端调试链路完整。
```

### 4.2 模块划分

| 模块 | 职责 | 位置 |
|------|------|------|
| ApiDocs | layout shell，承载 NavSidebar + ApiWorkspace | views/ApiDocs/index.vue |
| ApiNavSidebar | 左侧导航 shell：搜索 + 服务 + 树 + 收藏夹 | views/ApiDocs/components/ApiNavSidebar/index.vue |
| SidebarTree | 树容器：服务 → tag → method 三层 | views/ApiDocs/components/ApiNavSidebar/SidebarTree.vue |
| SidebarTreeNode | 树节点：展开/折叠 + 计数 + method 颜色块 | views/ApiDocs/components/ApiNavSidebar/SidebarTreeNode.vue |
| ApiWorkspace | 右侧详情 shell：tab + URL 栏 + 请求 + 响应 | views/ApiDocs/components/ApiWorkspace/index.vue |
| InterfaceTabs | 顶部多 tab 切换 | views/ApiDocs/components/ApiWorkspace/InterfaceTabs.vue |
| RequestHeader | URL 栏：方法 + BaseURL + path + 发送 + 保存；环境下拉框（v1 仅展示当前服务 Base URL，环境切换为 v2 预留） | views/ApiDocs/components/ApiWorkspace/RequestHeader.vue |
| ResponseSection | 响应区 shell：状态码 + 耗时 + 大小 + 视图切换 | views/ApiDocs/components/ApiWorkspace/ResponseSection.vue |
| useApiDocWorkspace | 状态层：activeServiceId / openedTabs / activeTabId / favorites | views/ApiDocs/composables/useApiDocWorkspace.ts |
| useApiDebugRequest | 调试逻辑（已存在，复用） | views/ApiDocs/composables/useApiDebugRequest.ts |
| RequestEditor | 请求编辑（已存在，顶部"发送"按钮外移；Props 中 `isExecuting` 类型应为 `boolean`） | views/ApiDocs/components/RequestEditor/index.vue |
| ResponseViewer | 响应渲染（已存在，复用） | views/ApiDocs/components/ResponseViewer/index.vue |

### 4.3 数据流

```
NavSidebar click(methodKey) ────────►  useApiDocWorkspace.openMethod(docId, path, method)
                                                |
                                                +-> push 到 openedTabs（已开则激活）
                                                +-> activeTabId = tabId
                                                          |
                                                          ▼
                                       ApiWorkspace watch activeTabId
                                                          |
                                                          ▼
                                       useApiDebugRequest.selectOperation(...)
                                                          |
                                                          ▼
                                       RequestEditor 接收 props；事件命名沿用现有 `update:xxx` / `execute` / `cancel`
```

> 事件命名说明：RequestEditor 当前使用 `update:method` / `update:body` / `execute` / `cancel` 等事件，Vue 3 模板中自动兼容 kebab-case（如 `update:path-params`），新组件保持同样约定。

### 4.4 tab 状态隔离

openedTabs 存储视觉 tab 元数据；tabDebugStates: Map<tabId, debugState> 存储每个 tab 独立的调试状态。debugState 是 useApiDebugRequest 返回的 reactive 引用，按 tabId 缓存，切换 tab 不重置。

## 5. 数据模型

无后端数据模型变更。客户端新增内存状态：

```typescript
// views/ApiDocs/composables/useApiDocWorkspace.ts
interface WorkspaceTab {
  id: string                  // `${docId}:${path}:${method}`
  docId: number
  path: string
  method: string              // 'GET' | 'POST' | ...
  title: string               // summary 或 path
  closable: boolean
}

interface WorkspaceState {
  activeServiceId: number | null
  openedTabs: WorkspaceTab[]             // 视觉 tab 列表，用于 InterfaceTabs 渲染
  activeTabId: string | null
  tabDebugStates: Map<string, any>       // tabId -> useApiDebugRequest 返回的 reactive 引用，实现状态隔离
  favorites: Set<string>                 // tabId 集合
  collapsedTags: Set<string>             // `${docId}:${tag}` 折叠记忆
}
```

## 6. API 契约

无后端变更。复用现有端点：

| 端点 | 用途 | 已有 |
|------|------|------|
| `GET /api/config/api-docs` | 文档列表 | 是 |
| `GET /api/config/api-docs/:id` | 文档详情 | 是 |
| `POST /api/config/api-docs` | 导入 | 是 |
| `DELETE /api/config/api-docs/:id` | 删除 | 是 |
| `POST /api/api-debug/requests/execute` | 调试执行 | 是 |

## 7. 关键流程

### 7.1 选中接口并调试

```mermaid
sequenceDiagram
  participant U as User
  participant N as NavSidebar
  participant W as useApiDocWorkspace
  participant A as ApiWorkspace
  participant D as useApiDebugRequest
  participant E as RequestEditor
  participant B as api-debug/execute

  U->>N: click "POST 登录接口"
  N->>W: openMethod(docId, '/api/v1/login', 'POST')
  W->>W: push tab + activeTabId = tabId
  W-->>A: reactive update
  A->>D: selectOperation(openapiDoc, path, method)
  D-->>A: parameters / query / body / auth
  A-->>E: render props
  U->>E: 修改 matrix_id 值
  U->>A: click "发送"
  A->>D: execute(docId)
  D->>B: POST /api/api-debug/requests/execute
  B-->>D: { success: true, data: { status, statusText, headers, body, contentType, durationMs, sizeBytes, truncated } }
  D-->>A: response.value
  A-->>U: 显示 200 / 2.67s / Body
```

### 7.2 多 tab 隔离

```
openedTabs: [
  { id: '1:/api/v1/login:POST', debugState: refA },
  { id: '1:/api/v1/user:GET',   debugState: refB }
]

activeTabId: '1:/api/v1/login:POST'
  -> ApiWorkspace watch activeTabId
  -> useApiDebugRequest 切换为 refA
  -> RequestEditor 接收 refA 的 params
  -> 用户输入 matrix_id = '123'

activeTabId = '1:/api/v1/user:GET'
  -> ApiWorkspace watch activeTabId
  -> useApiDebugRequest 切换为 refB
  -> refA 保持 matrix_id = '123' 不变

activeTabId = '1:/api/v1/login:POST'  // 切回
  -> useApiDebugRequest 切回 refA
  -> RequestEditor 显示 matrix_id = '123'（已保留）
```

## 8. 性能 / 安全 / 兼容性

| 维度 | 要求 | 方案 |
|------|------|------|
| 性能 | 1000+ 接口大服务加载 < 500ms；切换 tab < 100ms | 树节点懒渲染（仅渲染可见 + 一级展开）；tab 状态用 Map 缓存避免重建 |
| 安全 | ApiDebug 接口要求鉴权（既有） | 复用 apiDebugApi.execute，不新增鉴权面 |
| 兼容性 | Chromium 90+ / Electron 22+ | 沿用现有浏览器栈 |
| 主题 | 深/浅主题自适应 | 使用 `--ice-color-*` 变量（AGENTS.md §6.3 强制） |
| 响应式 | < 1024px 自动折叠左侧 | 监听 window.resize，< 1024px 时左侧 drawer 化 |

## 9. 风险与回滚

| 风险 | 等级 | 应对 | 回滚 |
|------|------|------|------|
| RequestEditor 顶部"发送"按钮外移后与 props 不匹配 | P1 | RequestHeader 只 emit execute 事件，URL 拼装在 useApiDebugRequest 内部 | 还原 send 按钮到 RequestEditor |
| 多 tab 状态隔离 bug（params 串台） | P1 | 单元测试覆盖：tabA 输入 -> 切 tabB -> 切回 tabA 校验 | 临时禁用多 tab |
| 服务切换丢失已开 tab | P2 | openedTabs 按 serviceId 分组 | 接受损失 |
| 大服务树渲染卡顿 | P2 | 树节点虚拟滚动（@pkg/ui 不支持时降级为展开懒加载） | 限制服务接口数 < 500 |
| 路由 hash 改变 | P2 | 路由不变（`#/api-docs`），仅内部重排 | 无 |
| 用户已收藏接口（v1 引入前） | P2 | v1 不做收藏夹持久化，仅内存 | 移除收藏夹 UI |

## 10. 实施计划

| 阶段 | 任务 | 工期 | 验收 |
|------|------|------|------|
| Phase 1 | 新增 useApiDocWorkspace 状态层（activeServiceId / openedTabs / activeTabId） | 0.5d | 单元测试覆盖 |
| Phase 2 | 新增 ApiNavSidebar + SidebarTree + SidebarTreeNode | 1d | 树渲染与 OpenAPI paths 一致；搜索过滤正常 |
| Phase 3 | 新增 ApiWorkspace + InterfaceTabs + RequestHeader | 1d | 选中接口后详情实时刷新 |
| Phase 4 | 改造 ApiDocs/index.vue 为 layout shell；删除旧单列 template/style | 0.5d | 单文件 < 100 行 |
| Phase 5 | 收藏夹 + 快捷键（Ctrl+K 搜索聚焦 NavSidebar、Esc 关闭当前 tab、Ctrl+Enter 发送；绑定在 ApiWorkspace） | 0.5d | 手测覆盖 |
| Phase 6 | 浅/深主题适配 + 响应式（< 1024px 抽屉化） | 0.5d | 截图手测 |

PR 切分：PR1 = Phase 1-3（新组件 + 状态层），旧 ApiDocs/index.vue 保留作为路由兜底，**此时仍使用旧模板**；PR2 = Phase 4-6（layout shell 切换 + 主题/响应式 + 旧 template/style 清理），PR2 合并后旧代码才被删除。

## 11. 验证

- [ ] ApiDocs/index.vue < 100 行
- [ ] 任一服务加载：左侧树渲染 3 层（服务 / tag / method），method 数量与 OpenAPI paths 一致
- [ ] 左侧点击 method：右侧 200ms 内出现详情
- [ ] 多 tab 调试：A 接口输入参数切到 B 再切回 A，输入保留
- [ ] 单接口"发送"成功：响应区显示状态码 / 耗时 / Body
- [ ] 浅/深主题切换：无视觉错位
- [ ] 窄屏（< 1024px）：左侧自动折叠为抽屉
- [ ] 现有 ApiDebug 后端接口 0 改动（`grep -r "api-debug" backend/` 仍命中 `/api-debug/requests/execute`；`grep -r "api-docs" backend/` 仍命中 5 个 CRUD 端点）
- [ ] pnpm fileManagerFront:typecheck 通过
- [ ] pnpm fileManagerFront:lint 通过
- [ ] 单元测试 useApiDocWorkspace 覆盖率 >= 80%
