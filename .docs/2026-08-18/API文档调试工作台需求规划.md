# API 文档调试工作台需求规划

> 日期：2026-08-18
> 作者：Codex
> 状态：草稿
> 关联设计：[API文档调试工作台落地设计.md](./API文档调试工作台落地设计.md)

## 1. 背景

当前文件管理前端的 API 文档页面主要用于导入和浏览 OpenAPI JSON。用户可以查看接口路径、方法、参数、请求体和响应说明，也可以复制 cURL、URL 或路径，但不能直接填写参数并发起请求。Base URL 当前仅停留在页面状态，环境变量、全局变量、请求历史、请求保存和请求分享均未形成完整能力。

目标用户主要在内网环境中进行接口联调、问题排查和请求复现。他们通常需要在文档、浏览器开发者工具、Postman 或 Apifox 之间来回切换，手工拼接内网地址、Header、Token 和请求体；同事之间分享请求时，也缺少统一的可复现格式。项目已有 OpenAPI 文档存储和浏览能力，适合在此基础上发展为面向内网的 API 调试工作台。

本需求参考 Postman、Apifox 的常见交互，但不追求一次复制全部能力，优先解决“从文档选择接口、配置内网地址、发送请求、查看结果、保存并重现请求、在内网分享请求”的核心问题。

## 2. 目标

- 目标 1：用户从已导入 OpenAPI 文档选择接口后，可以在同一页面完成参数填写、请求发送和响应查看，不再依赖外部工具手工拼接请求。
- 目标 2：支持文档默认 Base URL、环境 Base URL、全局变量和环境变量，变量可用于 URL、Query、Header、Cookie、请求体和认证配置。
- 目标 3：一次请求可以保存为可重复执行的请求模板，并能查看、复制或分享请求配置；分享默认不泄漏 Token、Cookie、密码等敏感值。
- 目标 4：针对内网请求提供可解释的超时、网络错误、CORS/代理错误和目标地址限制提示。
- 目标 5：新增能力不破坏现有 OpenAPI 导入、文档浏览、搜索、标签筛选和多文件导入流程。

## 3. 范围

### 包含

#### 3.1 第一阶段：请求调试 MVP

- 从 OpenAPI 文档的 paths 和 method 中选择接口。
- 自动生成请求方法、URL、Path 参数、Query 参数、Header 参数和请求体编辑区。
- 支持 Base URL 输入、规范化和按文档/环境覆盖。
- 支持填写 Bearer Token、Basic Auth、API Key 等常用认证配置的基础形态。
- 发送 HTTP 请求并展示状态码、耗时、响应 Headers、JSON/文本响应和错误信息。
- 支持复制最终 cURL、请求 URL、请求体和响应内容。
- 支持加载中、取消请求、超时和请求失败状态。

#### 3.2 第二阶段：变量和环境

- 支持全局变量和多个环境变量集合。
- 支持 `{{variableName}}` 变量引用。
- 支持变量预览、变量覆盖和敏感值脱敏。
- 支持环境切换后重新计算 Base URL 和请求配置。
- 支持本地当前值与可分享初始值分离。

#### 3.3 第三阶段：请求保存、历史和重现

- 保存请求模板、请求集合和请求名称。
- 记录请求历史的元信息和响应摘要。
- 一键重新执行历史请求。
- 将当前请求导出为 JSON、cURL 或 Postman Collection 兼容格式。
- 从分享 JSON 或分享链接恢复请求配置。

#### 3.4 第四阶段：内网分享

- 分享请求模板。
- 分享一次请求的脱敏结果。
- 支持内网链接和 JSON 文件两种分享方式。
- 分享内容显示文档来源、请求方法、URL 模板、参数、请求体和响应摘要。
- 分享内容默认排除敏感变量当前值、Authorization、Cookie、密码和 Secret。

### 不包含

- 第一阶段不实现完整 Postman/Apifox 替代品。
- 第一阶段不实现前置脚本、后置脚本、断言、自动提取变量和复杂 OAuth 流程。
- 第一阶段不实现 GraphQL、WebSocket、SSE、gRPC 等非普通 HTTP 调试协议。
- 第一阶段不实现团队权限、审批、接口发布流程和在线协作编辑。
- 不把请求历史、变量和请求配置直接塞入 `api_docs.openapi_data`。
- 不提供无约束的任意 URL 代理，不允许通过调试功能访问服务器本机、云元数据或未授权外网地址。

### 后续（未来版本可能扩展）

- Mock Server 与 OpenAPI 响应示例联动。
- 文件上传、二进制响应、表单和 multipart 参数。
- OAuth 2.0、OIDC、签名认证和 Cookie Jar。
- 前置/后置脚本、断言、批量执行和测试报告。
- OpenAPI、Postman Collection、Apifox 数据格式的双向导入导出。
- WebSocket、SSE、GraphQL 调试。
- 团队成员、权限和审计日志。

## 4. 用户故事

### 4.1 内网接口联调人员

作为内网接口联调人员，
我想要从 OpenAPI 文档选择接口并填写参数后直接发送请求，
以便减少在文档、浏览器和 Postman 之间切换。

### 4.2 问题排查人员

作为问题排查人员，
我想要保存一次请求的完整配置和响应摘要，
以便之后重复执行并确认问题是否复现。

### 4.3 团队协作人员

作为团队协作人员，
我想要把不包含敏感凭证的请求模板分享给同事，
以便同事在自己的内网环境中快速重现请求。

### 4.4 环境维护人员

作为环境维护人员，
我想要为不同内网环境配置不同 Base URL 和变量，
以便同一份接口文档在测试、预发和生产环境之间切换。

## 5. UI/UX

### 5.1 页面结构

建议将现有 API 文档页面逐步扩展为三栏工作台：

```text
┌──────────────────────────────────────────────────────────┐
│ 文档/项目  环境选择  Base URL  全局变量  历史  分享       │
├──────────────────┬───────────────────────────────────────┤
│ 接口目录          │ 请求编辑区                            │
│ 标签/搜索          │ Method  URL                  发送    │
│ GET /users        │ Params / Headers / Auth / Body       │
│ POST /users       ├───────────────────────────────────────┤
│ 收藏/最近请求      │ 响应区：状态码 / 耗时 / Headers / JSON │
└──────────────────┴───────────────────────────────────────┘
```

第一阶段可以在现有页面中采用“左侧接口目录 + 右侧请求详情”的双栏布局，避免一次重写全部浏览视图。

### 5.2 关键交互

1. 导入或选择文档。
2. 在接口目录中按 tag、method、path 搜索接口。
3. 点击接口后，依据 OpenAPI operation 生成请求编辑表单。
4. 选择环境并计算 Base URL，展示变量替换后的预览地址。
5. 填写参数、Header、认证和请求体。
6. 点击发送，展示请求状态和响应结果。
7. 可保存请求、复制 cURL、查看历史或生成脱敏分享内容。

### 5.3 状态要求

| 状态 | 期望行为 |
|---|---|
| 文档为空 | 保留现有空状态和导入入口 |
| 文档加载中 | 显示列表/详情加载状态，避免空白误判 |
| 接口未选择 | 显示选择接口提示 |
| 参数缺失 | 在字段附近提示，必要字段阻止发送 |
| 请求发送中 | 禁用重复发送，提供取消能力 |
| 请求成功 | 显示状态码、耗时、Headers 和格式化响应 |
| HTTP 错误 | 区分 4xx/5xx，保留响应体供排查 |
| 网络错误 | 区分超时、连接失败、CORS、代理拒绝 |
| 无效 JSON | 允许查看原文并提示格式错误，不丢失输入 |
| 敏感值 | 默认掩码，复制/分享前明确脱敏 |
| 环境切换 | 重新计算 URL 和变量，提示未保存改动 |

## 6. API 契约

以下为规划接口，不代表当前已经存在。现有接口见“落地设计”文档中的现状章节。

### 6.1 文档与环境

```typescript
GET /api/config/api-docs
Response: {
  success: true,
  data: { records: ApiDocSummary[], total: number, current: number, size: number }
}

GET /api/config/api-docs/:id
Response: {
  success: true,
  data: ApiDoc
}

GET /api/api-debug/environments?scope=project
Response: {
  success: true,
  data: Environment[]
}

POST /api/api-debug/environments
Request: {
  name: string
  baseUrl?: string
  variables: VariableInput[]
}
```

### 6.2 请求执行

建议第一阶段通过后端代理执行，避免浏览器 CORS 限制，但必须配合目标地址安全策略：

```typescript
POST /api/api-debug/requests/execute
Request: {
  documentId: number
  environmentId?: number
  method: string
  url: string
  query?: Array<{ key: string; value: string; enabled: boolean }>
  pathParams?: Record<string, string>
  headers?: Array<{ key: string; value: string; enabled: boolean; sensitive?: boolean }>
  cookies?: Array<{ key: string; value: string; enabled: boolean; sensitive?: boolean }>
  body?: unknown
  auth?: {
    type: 'none' | 'bearer' | 'basic' | 'api-key'
    config: Record<string, string>
  }
  requestOptions?: {
    timeoutMs?: number
    followRedirects?: boolean
  }
}
Response: {
  success: boolean
  data: {
    status: number
    statusText: string
    headers: Record<string, string>
    body: string
    contentType?: string
    durationMs: number
    sizeBytes?: number
  }
}
```

### 6.3 保存和历史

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

保存请求时保存变量引用和请求模板，不保存最终敏感值。请求历史默认只保存脱敏请求元信息、状态码、耗时和响应摘要；是否保存完整响应体需要后续确认。

### 6.4 分享

```typescript
POST /api/api-debug/shares
Request: {
  type: 'request-template' | 'request-result'
  request: SanitizedRequest
  response?: SanitizedResponse
  expiresAt?: string
}
Response: {
  success: true
  data: { shareId: string; url: string; expiresAt?: string }
}

GET /api/api-debug/shares/:shareId
Response: {
  success: true
  data: SharedRequest
}
```

错误场景至少包括：文档不存在、请求方法非法、目标地址不允许、变量未解析、参数校验失败、请求超时、代理连接失败、响应过大、分享内容不存在或已过期。

## 7. 数据模型

当前已存在：

- `api_docs`：保存 `name`、`source_file`、`openapi_data`，见 `backend/apps/fileManagerServer/src/schema/apiDoc.ts`。
- `mock_routes`：保存 `method`、`path`、`response`，见 `backend/apps/fileManagerServer/src/schema/mockRoute.ts`。

规划新增实体：

```sql
CREATE TABLE api_debug_environments (
  id BIGINT PRIMARY KEY,
  document_id BIGINT NULL,
  name VARCHAR(128) NOT NULL,
  base_url VARCHAR(2048) NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  INDEX idx_api_debug_env_document (document_id)
);

CREATE TABLE api_debug_variables (
  id BIGINT PRIMARY KEY,
  environment_id BIGINT NULL,
  scope VARCHAR(32) NOT NULL,
  variable_name VARCHAR(128) NOT NULL,
  initial_value TEXT NULL,
  current_value TEXT NULL,
  is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  description VARCHAR(500) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  UNIQUE KEY uk_api_debug_variable_scope_name (environment_id, scope, variable_name)
);

CREATE TABLE api_debug_saved_requests (
  id BIGINT PRIMARY KEY,
  document_id BIGINT NULL,
  environment_id BIGINT NULL,
  name VARCHAR(255) NOT NULL,
  folder_name VARCHAR(255) NOT NULL DEFAULT '',
  request_config JSON NOT NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  deleted_at DATETIME NULL,
  INDEX idx_api_debug_saved_document (document_id)
);

CREATE TABLE api_debug_request_history (
  id BIGINT PRIMARY KEY,
  saved_request_id BIGINT NULL,
  document_id BIGINT NULL,
  request_snapshot JSON NOT NULL,
  response_snapshot JSON NULL,
  status_code INT NULL,
  duration_ms INT NULL,
  success BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL,
  INDEX idx_api_debug_history_created (created_at),
  INDEX idx_api_debug_history_document (document_id)
);

CREATE TABLE api_debug_shares (
  id BIGINT PRIMARY KEY,
  share_token VARCHAR(128) NOT NULL,
  share_type VARCHAR(32) NOT NULL,
  payload JSON NOT NULL,
  expires_at DATETIME NULL,
  created_by BIGINT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uk_api_debug_share_token (share_token)
);
```

说明：表结构是规划初稿，正式实现前需要根据项目实际数据库方言、`BaseModelBigInt`、软删除策略和是否存在用户体系进一步确认。敏感值不应直接写入共享 payload；本地当前值可以采用加密存储或仅浏览器本地存储。

## 8. 边界与异常

| 场景 | 期望行为 |
|---|---|
| OpenAPI 没有 `servers` | 使用环境 Base URL 或要求用户填写 |
| `servers` 是对象数组 | 读取 `servers[].url`，不能直接拼接对象 |
| Base URL 末尾有 `/` | 统一规范化，避免双斜杠 |
| Path 不是 `/` 开头 | 拼接前自动补齐或提示 |
| URL 仍含未解析变量 | 阻止发送并列出变量名 |
| 请求体不是 JSON | 允许按原始文本发送 |
| 响应不是 JSON | 提供 Raw 文本视图 |
| 响应体过大 | 截断展示，允许下载或按配置放宽 |
| 请求超时 | 终止请求并显示超时信息 |
| 目标地址不在白名单 | 后端拒绝并说明原因 |
| 内网接口要求特殊证书 | 明确提示代理/证书问题，不默认关闭安全校验 |
| Token/Cookie 被复制 | 复制前脱敏或二次确认 |
| 分享过期 | 返回明确的过期提示 |
| 文档被删除 | 保存请求保留快照或标记来源失效，不能直接报空白 |
| 多人同时修改环境 | 以后端更新时间或版本号处理冲突 |

## 9. 风险

| 类型 | 风险 | 应对方案 |
|---|---|---|
| 安全 | 后端代理被滥用为 SSRF 或内网扫描器 | 内网域名/IP 白名单、禁止本机和云元数据地址、限制端口和协议、记录审计信息 |
| 安全 | Token、Cookie、密码进入历史或分享 | 敏感字段识别与脱敏，默认不保存当前值，分享前预览脱敏结果 |
| 安全 | 请求体或响应体包含业务敏感数据 | 限制保存范围，完整内容保存需显式开启，并支持删除 |
| 技术 | 浏览器直连受 CORS 和混合内容限制 | 默认后端代理，保留直连作为明确配置 |
| 技术 | OpenAPI 结构复杂、`$ref` 和 schema 解析不完整 | 第一阶段只支持常用参数和 JSON body，复杂 schema 提示降级处理 |
| 兼容性 | 当前 Mock 路由存在历史接口契约分叉 | 在实现 Mock 前先统一 controller、service、前端 API 契约 |
| 性能 | 每个文档逐个拉详情，文档数量增加后加载慢 | 增加详情批量接口或懒加载，并限制并发数 |
| 数据 | 新表与已有 `paranoid` 软删除和初始化流程不一致 | 复用现有模型基类、注册流程和测试迁移策略 |
| 业务 | 一次实现过多 Postman 能力导致范围失控 | 按 MVP 和阶段拆分，阶段验收后再进入下一阶段 |
| 网络 | 内网服务不可达、超时或证书异常 | 展示分层错误信息，提供请求诊断信息，不吞掉原始错误 |

## 10. 验收标准

### MVP

- [ ] 从 OpenAPI 文档选择接口后，能够生成 Method、URL、Path、Query、Header 和 Body 编辑区。
- [ ] Base URL 可填写、规范化，并能应用到当前请求。
- [ ] 能填写至少一种认证方式并发送请求。
- [ ] 能查看状态码、耗时、响应 Headers 和 JSON/Raw 响应。
- [ ] 请求发送中不可重复提交，并能处理超时和失败。
- [ ] 未解析变量、必要参数缺失和不允许目标地址会阻止请求并给出明确提示。
- [ ] 现有文档导入、多文件导入、列表刷新、tab 切换和文档浏览不回归。

### 环境与变量

- [ ] 至少支持一个全局变量集合和两个环境集合。
- [ ] `{{variableName}}` 可用于 URL、Header、Query 和 JSON Body。
- [ ] 变量优先级和敏感值显示规则有明确测试。
- [ ] 环境切换后 Base URL 和变量预览正确更新。

### 保存、历史、分享

- [ ] 请求模板可保存并再次打开。
- [ ] 历史记录可以重新执行。
- [ ] 分享模板默认不包含敏感当前值。
- [ ] 分享结果可以查看过期状态和脱敏说明。
- [ ] 所有保存、历史和分享数据都有删除或过期处理。

### 文档与质量

- [ ] API 契约、数据模型和安全策略文档与实际实现同步。
- [ ] 后端代理、变量解析、脱敏、分页和错误场景有自动化测试。
- [ ] 不修改 `example/` 目录。
- [ ] 不把调试请求能力直接耦合进通用文件请求客户端的错误日志逻辑。
