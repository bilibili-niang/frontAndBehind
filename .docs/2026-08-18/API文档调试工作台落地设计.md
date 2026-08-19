# API文档调试工作台落地设计

> 日期：2026-08-18
> 作者：Codex
> 状态：草稿
> 关联需求：[API文档调试工作台需求规划.md](./API文档调试工作台需求规划.md)

## 1. 背景

需求规划已经明确：当前 `ApiDocs` 页面只是“导入并浏览 OpenAPI 文档”，而不是调试工作台。要把它演进成接近 Postman / Apifox 的内网调试工具，必须先把现状、边界和演进路径拆开，否则会出现状态管理失控、接口契约分叉、代理安全漏洞和页面一次性膨胀的问题。

本设计基于当前仓库实际代码链路整理，目标不是立刻开工，而是先把“应该改哪里、哪些东西能复用、哪些必须新增、哪些不能碰”写清楚，作为后续实现依据。

## 2. 目标

- 把当前 `ApiDocs` 页面从文档浏览器扩展为可执行请求的调试工作台。
- 保留现有 OpenAPI 导入、列表、详情、搜索、标签筛选、多文件导入能力，不回退已有功能。
- 以“内网请求复现”为第一目标，先覆盖 Base URL、变量、请求发送、响应展示、历史和分享，再逐步补齐高级能力。
- 通过清晰的模块边界避免把请求调试逻辑散落到通用请求客户端、通用配置 store 或废弃 Mock 代码中。

## 3. 备选方案

### 方案 A：直接扩展当前 `ApiDocs` 页面

- 优点：改动面小，能快速利用现有文档树、搜索和详情展示。
- 缺点：随着请求编辑器、环境变量、历史和分享加入，单页面会迅速臃肿，状态和交互复杂度会继续上升。
- 工作量：中等。

### 方案 B：保留 `ApiDocs` 作为文档入口，抽出独立“调试工作台”子模块

- 优点：文档浏览、请求编辑、历史、分享和环境管理可以拆分成清晰模块，后续可继续扩展。
- 缺点：前期需要定义更多接口和数据模型。
- 工作量：中等偏大。

### 方案 C：新建独立 API 调试应用或独立路由体系

- 优点：结构最干净。
- 缺点：与当前 file-manager 的文档导入和共享基础能力割裂，用户需要在两个入口之间切换。
- 工作量：大。

### 选型理由

建议采用 **方案 B**。原因是当前项目已经有一个稳定的 `/api-docs` 文档入口、OpenAPI 导入和后端 `api_docs` 存储，继续在 file-manager 内扩展更符合当前使用场景。我们需要的是“文档驱动的内网 API 调试工作台”，而不是再造一个独立产品入口。

## 4. 现状基线

### 4.1 前端路由与页面挂载

- 路由入口在 [frontApps/apps/file-manager/src/router/index.ts:4-33](../../frontApps/apps/file-manager/src/router/index.ts#L4-L33)，`/api-docs` 对应 `@/views/ApiDocs/index.vue`。
- 主布局在 [frontApps/apps/file-manager/src/App.vue:54-63](../../frontApps/apps/file-manager/src/App.vue#L54-L63)，通过 `RouterView + KeepAlive` 渲染当前 tab 页面。
- 主布局样式在 [frontApps/apps/file-manager/src/App.scss:106-194](../../frontApps/apps/file-manager/src/App.scss#L106-L194)，`main-content`、`window-content`、`tab-view-pane` 现已补齐 `min-height: 0` 和 `overflow` 链路，适合承载内部滚动页面。

### 4.2 ApiDocs 页面现状

`ApiDocs` 页面当前职责：

- 导入 OpenAPI JSON。
- 列出 API 文档服务。
- 展示单个文档的 tag、path、method、参数、请求体和响应说明。
- 支持多文件导入、删除、搜索、复制 cURL / URL / 路径。

关键状态都用局部 `ref` 管理，见 [frontApps/apps/file-manager/src/views/ApiDocs/index.vue:251-288](../../frontApps/apps/file-manager/src/views/ApiDocs/index.vue#L251-L288)。

当前页面的能力边界：

- 详情区数据来自 `allDocs[activeService]`。
- `loadDocList()` 负责拉文档列表并逐个加载详情，见 [frontApps/apps/file-manager/src/views/ApiDocs/index.vue:424-461](../../frontApps/apps/file-manager/src/views/ApiDocs/index.vue#L424-L461)。
- 导入由浏览器 `FileReader` 完成，仅检查 `openapi` 或 `swagger` 顶层字段。
- 页面本身没有 Pinia store，也没有请求历史、环境变量、Base URL 持久化能力。

### 4.3 前端 API 封装现状

- 统一请求客户端在 [frontApps/apps/file-manager/src/api/client.ts:237-256](../../frontApps/apps/file-manager/src/api/client.ts#L237-L256)，开发环境走相对路径，生产环境默认 `http://localhost:30999`。
- 文档 API 封装在 [frontApps/apps/file-manager/src/api/modules/config.ts:289-348](../../frontApps/apps/file-manager/src/api/modules/config.ts#L289-L348)，已存在 `getApiDocs`、`getApiDocById`、`addApiDoc`、`updateApiDoc`、`deleteApiDoc`。
- 当前 `getApiDocs()` 和 `getApiDocById()` 已对齐为分页结构和 `data` 结构，这是后续扩展的基础。

### 4.4 后端现状

- 路由总入口在 [backend/apps/fileManagerServer/src/router/koa/index.ts:17-29](../../backend/apps/fileManagerServer/src/router/koa/index.ts#L17-L29)，挂载了 `ApiDocsMockController`。
- 主控制器在 [backend/apps/fileManagerServer/src/controller/api-docs-mock/index.ts](../../backend/apps/fileManagerServer/src/controller/api-docs-mock/index.ts) ，提供 API 文档 CRUD 和 Mock 路由 CRUD。
- Service 在 [backend/apps/fileManagerServer/src/services/apiDocsMockService.ts:26-104](../../backend/apps/fileManagerServer/src/services/apiDocsMockService.ts#L26-L104)，主要负责模型转结构和 JSON 序列化/反序列化。
- 文档模型在 [backend/apps/fileManagerServer/src/schema/apiDoc.ts:7-22](../../backend/apps/fileManagerServer/src/schema/apiDoc.ts#L7-L22)，仅保存 `name/source_file/openapi_data`。
- Mock 模型在 [backend/apps/fileManagerServer/src/schema/mockRoute.ts:7-27](../../backend/apps/fileManagerServer/src/schema/mockRoute.ts#L7-L27)，保存 `method/path/response`。

### 4.5 当前限制

- `servers[0]` 在页面里曾被当字符串使用，实际上 OpenAPI 中通常是对象数组，需要读取 `servers[0].url`。
- 目前没有真正的请求执行能力。
- 没有环境、变量、历史和分享模型。
- 现有 Mock 路由存在历史接口契约分叉，未来扩展前应先统一。
- 当前页面的详情、搜索、标签和选中状态都只存在页面内，刷新即丢失。

## 5. 总体架构

### 5.1 模块划分

| 模块 | 职责 | 建议位置 |
|---|---|---|
| 文档目录 | OpenAPI 文档树、搜索、标签、收藏 | `src/views/ApiDocs/` 或子组件 |
| 请求编辑器 | Method、URL、参数、Headers、Body、Auth | `src/views/ApiDocs/components/RequestEditor/` |
| 响应面板 | 状态码、Headers、响应体、耗时、错误 | `src/views/ApiDocs/components/ResponseViewer/` |
| 环境管理 | Base URL、环境变量、全局变量 | `src/views/ApiDocs/components/EnvironmentPanel/` 或 `src/stores` |
| 请求历史 | 历史列表、重放、搜索、删除 | `src/views/ApiDocs/components/HistoryPanel/` |
| 分享导出 | 分享链接、JSON、脱敏预览 | `src/views/ApiDocs/components/ShareDialog/` |
| 请求执行 | 发送请求、取消请求、错误处理 | `src/api/modules/api-debug.ts` 或 `src/services` |
| 后端代理 | 请求转发、白名单、响应截断 | `backend/apps/fileManagerServer/src/controller/api-debug*` |

### 5.2 推荐架构图

```mermaid
graph TD
  A[ApiDocs 页面] --> B[文档目录]
  A --> C[请求编辑器]
  A --> D[响应面板]
  A --> E[环境/变量面板]
  A --> F[历史/分享面板]

  C --> G[请求执行服务]
  E --> H[变量解析器]
  F --> I[分享/脱敏服务]
  G --> J[后端代理 API]
  B --> K[OpenAPI 文档数据]
  K --> L[(api_docs)]
  J --> M[(api_debug_* 表)]
```

## 6. 数据模型

### 6.1 已有表

#### `api_docs`

对应 [backend/apps/fileManagerServer/src/schema/apiDoc.ts:7-22](../../backend/apps/fileManagerServer/src/schema/apiDoc.ts#L7-L22)。

| 字段 | 用途 |
|---|---|
| `name` | 文档名称 |
| `source_file` | 来源文件名或路径 |
| `openapi_data` | OpenAPI JSON 字符串 |

#### `mock_routes`

对应 [backend/apps/fileManagerServer/src/schema/mockRoute.ts:7-27](../../backend/apps/fileManagerServer/src/schema/mockRoute.ts#L7-L27)。

| 字段 | 用途 |
|---|---|
| `method` | HTTP 方法 |
| `path` | 路由路径 |
| `response` | Mock 响应体 |

### 6.2 建议新增表

> 下面是规划结构，后续落地前仍需结合数据库风格和项目基类再定稿。

#### `api_debug_environments`

- 保存环境集合。
- 支持项目级默认环境和用户自定义环境。

#### `api_debug_variables`

- 保存环境变量、全局变量和请求局部变量的定义。
- 变量应支持初始值、当前值和敏感标记。

#### `api_debug_saved_requests`

- 保存请求模板。
- 保留变量引用，不保存最终敏感值。

#### `api_debug_request_history`

- 保存请求执行历史和响应摘要。
- 支持重复执行。

#### `api_debug_shares`

- 保存分享记录和过期时间。
- 支持脱敏请求和结果分享。

## 7. API 契约

### 7.1 当前已存在接口

当前文档页已经依赖的接口如下：

- `GET /api/config/api-docs`
- `GET /api/config/api-docs/:id`
- `POST /api/config/api-docs`
- `PUT /api/config/api-docs/:id`
- `DELETE /api/config/api-docs/:id`

详情数据结构现已对齐为：

```typescript
{
  success: true,
  data: {
    id: number,
    name: string,
    source_file: string,
    openapi_data: string,
    created_at: string,
    updated_at: string
  }
}
```

### 7.2 规划新增接口

#### 环境

```typescript
GET /api/api-debug/environments
POST /api/api-debug/environments
PUT /api/api-debug/environments/:id
DELETE /api/api-debug/environments/:id
```

#### 变量

```typescript
GET /api/api-debug/environments/:id/variables
POST /api/api-debug/environments/:id/variables
PUT /api/api-debug/variables/:id
DELETE /api/api-debug/variables/:id
```

#### 请求执行

```typescript
POST /api/api-debug/requests/execute
```

返回建议统一为：

```typescript
{
  success: true,
  data: {
    status: number,
    statusText: string,
    headers: Record<string, string>,
    body: string,
    contentType?: string,
    durationMs: number,
    sizeBytes?: number
  }
}
```

#### 保存和历史

```typescript
POST /api/api-debug/saved-requests
GET /api/api-debug/saved-requests
GET /api/api-debug/saved-requests/:id
PUT /api/api-debug/saved-requests/:id
DELETE /api/api-debug/saved-requests/:id

GET /api/api-debug/request-history
GET /api/api-debug/request-history/:id
DELETE /api/api-debug/request-history/:id
```

#### 分享

```typescript
POST /api/api-debug/shares
GET /api/api-debug/shares/:shareId
DELETE /api/api-debug/shares/:shareId
```

## 8. 关键流程

### 8.1 选择接口并发送请求

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant B as Backend
  participant T as Target API

  U->>F: 选择文档中的接口
  F->>F: 生成请求模板
  U->>F: 填写参数/Base URL/变量
  U->>F: 点击发送
  F->>B: POST /api/api-debug/requests/execute
  B->>T: 代理请求
  T-->>B: 响应
  B-->>F: 结构化响应
  F-->>U: 展示响应和耗时
```

### 8.2 保存请求并重放

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant B as Backend
  U->>F: 保存请求模板
  F->>B: POST /saved-requests
  B-->>F: 保存成功
  U->>F: 打开历史请求
  F->>B: GET /saved-requests/:id
  B-->>F: 返回模板
  U->>F: 重新发送
  F->>B: POST /requests/execute
```

### 8.3 分享请求

```mermaid
sequenceDiagram
  participant U as User
  participant F as Frontend
  participant B as Backend
  participant O as Other User
  U->>F: 生成分享链接
  F->>B: POST /shares
  B-->>F: shareId/url
  U->>O: 发送分享链接
  O->>B: GET /shares/:shareId
  B-->>O: 脱敏后的请求配置/响应摘要
```

## 9. 前端实现边界

### 9.1 适合复用的已有能力

- `ApiDocs` 页面现有文档列表、tags、search、cURL 复制逻辑可以作为起点，见 [frontApps/apps/file-manager/src/views/ApiDocs/index.vue:297-418](../../frontApps/apps/file-manager/src/views/ApiDocs/index.vue#L297-L418)。
- `MonacoEditor` 可以作为请求体和响应体编辑/展示组件复用。
- `@pkg/ui` 的 `Button`、`Modal`、`message`、`Tabs`、`Collapse`、`Table` 已满足基础交互。
- `AppLayout` 的主布局和滚动容器已修好，能承载复杂内容区。

### 9.2 建议新增的前端状态边界

建议把调试功能拆成专用 composable 或 store，不再继续堆在 `ApiDocs/index.vue`：

- `useApiDebugDocument`：文档树、搜索、选中接口、tag 筛选。
- `useApiDebugRequest`：请求模板、参数映射、变量替换、发送/取消。
- `useApiDebugEnvironment`：环境、Base URL、变量集合。
- `useApiDebugHistory`：历史请求与重放。
- `useApiDebugShare`：分享和脱敏。

如果一次性都放在 `ApiDocs/index.vue`，页面会持续膨胀到难以维护。

### 9.3 当前页面需要优先修正的细节

在扩展调试能力之前，建议先治理以下现有问题：

1. `servers[0]` 必须读取 `url`，不能直接当字符串拼接。
2. 文档详情和列表接口的响应结构要在前端类型层完全对齐。
3. 目前 `/api-docs` 已改为 hash 路由，后续调试页面也应保持一致，避免刷新 404。
4. 当前 `ApiDocs` 页面依赖内部滚动，新增右侧请求编辑器后要继续保持 `min-height: 0` 和 `overflow` 链路。

## 10. 后端实现边界

### 10.1 建议新增独立调试域

当前 `api-docs-mock` 领域已经包含文档与 mock 路由，继续在这里塞请求代理不合适。建议新增独立调试域，例如：

- `api-debug-controller`
- `api-debug-service`
- `api-debug-repository`

这样可以把“请求执行”“历史记录”“环境变量”“分享”与“文档 CRUD / Mock CRUD”分开。

### 10.2 代理层安全边界

请求代理必须强制约束：

- 目标地址白名单或内网网段白名单。
- 禁止访问 `127.0.0.1`、`localhost`、`0.0.0.0`、云元数据地址和未授权外网域名。
- 限制请求超时、请求体大小和响应体大小。
- 响应过大时截断并标记。
- 记录审计日志，但默认不记录敏感 Header 原文。

### 10.3 数据持久化边界

建议将调试记录持久化为结构化 JSON，而不是把所有字段硬塞进 `openapi_data`。这样可以：

- 保留请求模板和执行结果。
- 按环境查询历史。
- 对敏感字段做脱敏和分级存储。
- 支持后续导出和分享。

## 11. 性能 / 安全 / 兼容性

| 维度 | 要求 | 方案 |
|---|---|---|
| 性能 | 请求发送反馈应在 300ms 内进入 loading 状态 | 前端本地立即进入 loading，后端异步处理代理 |
| 性能 | 文档过多时不要一次性加载所有详情 | 详情改懒加载或限制并发 |
| 安全 | 不得提供任意外部代理能力 | 后端白名单和协议限制 |
| 安全 | 敏感值默认不分享 | 分享前统一脱敏 |
| 兼容性 | 兼容现有 OpenAPI 导入页 | 渐进增强，不替换现有导入入口 |
| 兼容性 | 兼容浏览器和 Electron | 维持 hash 路由模式 |
| 兼容性 | 兼容内网无公网环境 | 不依赖外部 SaaS、CDN 仅作为可选资源 |

## 12. 风险与回滚

| 风险 | 等级 | 回滚方案 |
|---|---|---|
| 请求代理安全风险 | P0 | 未完成白名单和审计前不开放代理功能 |
| 状态复杂导致页面失控 | P1 | 先抽 composable/store，再拆组件 |
| 变量解析错误导致请求失败 | P1 | 保留变量预览和失败提示，支持原文重试 |
| 旧 Mock 契约冲突 | P1 | 先统一后端路由契约，再扩展前端入口 |
| 详情接口/列表接口再度不一致 | P2 | 类型层统一 response 结构，补测试 |
| 文档加载慢 | P2 | 懒加载详情并控制并发 |

回滚原则：

- 新增的调试能力必须可独立关闭。
- 首版可只保留文档浏览，不影响现有 `/api-docs` 功能。
- 请求代理接口和数据表应能单独下线，不影响 `api_docs` 的导入与浏览。

## 13. 实施计划

| 阶段 | 任务 | 说明 |
|---|---|---|
| Phase 0 | 确认产品边界 | 决定请求代理、分享脱敏、历史保存和权限范围 |
| Phase 1 | 请求执行 MVP | 接口选择、参数编辑、Base URL、发送请求、响应展示 |
| Phase 2 | 环境与变量 | 全局变量、环境变量、变量替换、环境切换 |
| Phase 3 | 保存与历史 | 保存请求、重放历史、请求模板管理 |
| Phase 4 | 分享与导出 | 分享链接、JSON、cURL、脱敏 |
| Phase 5 | 安全加固 | 白名单、审计、限流、响应截断 |
| Phase 6 | 高级能力 | 断言、脚本、Mock、文件上传等 |

## 14. 验证

- [ ] 能从现有 `api_docs` 文档中选中接口并生成请求编辑区。
- [ ] Base URL、环境变量和全局变量可以参与 URL 拼接。
- [ ] 请求执行返回结构化响应，不再只复制 cURL。
- [ ] 请求保存和历史可以重放。
- [ ] 分享结果默认脱敏。
- [ ] 后端代理具备白名单和超时保护。
- [ ] 现有 OpenAPI 导入、文档列表、tab 切换、页面滚动不回归。
- [ ] 文档与实际代码中的接口契约一致。
