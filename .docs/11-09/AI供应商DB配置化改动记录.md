# AI 供应商 DB 配置化改动记录

> 日期：2026-11-09
> 作者：AI（TraeCode）
> 关联需求：用户口头需求「AI 供应商在远程数据库配置、admin 有页面、可选默认」

## 1. 背景

LLM 供应商此前走 env 配置（`AI_REVIEW_PROVIDER` + `AI_REVIEW_GLM_KEY` 等），切换通道要改 .env 且无管理界面；glm key 失效后排查成本高。按「可变配置单一数据源存 cron_config」铁律，将 LLM 供应商配置迁入远程数据库，并在 admin 新增管理页，支持设默认供应商。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/.../src/service/Llm/llmProviderConfigService.ts` | 新增 | 供应商配置服务（cron_config KV：`llm_providers` 数组 + `llm_default_provider`），内置 4 条按适配器注册表播种，key 首次从 env 播种后即弃 |
| `backend/.../src/controller/Llm/LlmProviderController.ts` | 新增 | `/api/llm/providers` 系列接口（list / default / update / set-default / toggle / test），key 脱敏返回，`jwtMust + roleMust('admin')` |
| `backend/.../src/controller/Llm/index.ts` | 新增 | controller 桶导出 |
| `backend/.../src/router/llm/index.ts` | 新增 | LLM SwaggerRouter |
| `backend/.../src/router/api-index.ts` | 修改 | 注册 `llmRouter` 到 `/api` 前缀 |
| `backend/.../src/main.ts` | 修改 | `initialize()` 增加 `llmProviderConfigService.initialize()`（DB 空时播种，幂等） |
| `backend/.../src/service/Llm/llmClient.ts` | 修改 | 解析层改造：`currentAdapter/resolveAdapter`（env 判定）→ `resolveChannel()`（每次调用现读 DB）；`chatOnce` 增加 `apiKey` 参数，stepfun/glm 不再读 env 常量 key |
| `backend/.../src/service/Workflow/nodes/llm.ts` | 修改 | 节点 `provider` 改非必填：留空跟随默认供应商，选择则覆盖为该通道的启用供应商记录 |
| `.temp/llm-node-provider-cleanup/`（脚本 + readme） | 新增 | 一次性清理脚本：def 40/41 画布 llm 节点 `config.provider: "glm"` → 置空（已执行） |
| `.test/crossPlatformBackend/unit/llm-provider-config.test.ts` | 新增 | 服务单测 6 项（播种幂等/更新/默认互斥/禁用清默认/回退/掩码），内存 KV stub 不连真库 |
| `frontApps/.../src/api/llm-provider.ts` | 新增 | API 客户端 + 各通道默认模型展示映射 |
| `frontApps/.../src/views/setting/llm-provider/index.tsx` | 新增 | 「AI 供应商」管理页（系统设置二级菜单，`role: 'admin'`）。use-crud-form 分级规则①简单标准 CRUD：`useCrud`（编辑 SchemaForm 弹窗）+ `useSearchTable`（requestURL 分页契约）+ `useTableAction` 操作列；无页面级样式文件（样式由封装层供给） |

## 3. 关键设计

1. **DB 单一真源**：`resolveChannel()` 每次调用动态读 cron_config——改配置/切默认下一轮任务即生效，无需重启；env 仅作首次播种，播种后运行时只认 DB（无多级兜底）。
2. **内置 4 条不可增删**：`stepfun / glm / litellm / m3` 与 `llmClient` 适配器注册表 1:1，通道协议语义锁定，页面只能编辑名称/密钥/启停/默认。
3. **默认解析**：显式 default 优先；未设置（或默认被禁用自动清除）时回退第一个启用项；全禁用 fail fast 报「无可用 LLM 供应商」。
4. **节点级覆盖语义**：workflow llm 节点 `provider` 留空 = 跟随默认；填适配器标识符 = 取该通道启用中的记录（不要求是默认）。
5. **密钥安全**：明文落私有库，接口统一脱敏 `******`；前端回传 `******` 时后端保留原 key 不覆盖。
6. **连通测试**：复用 `chat()` 最小对话（探活预算 512），走实际生效的 DB key，错误分类与重试与业务调用一致。
7. **列表分页契约**：`GET /api/llm/providers` 按 SearchTable 契约返回 `records/total/current/size`（内置固定 4 条不做真实分页），前端 useSearchTable 直接 `requestURL` 消费（§7.6，禁 customRequest 包装）。

## 4. 自测记录（开发一步自测一步）

| 步骤 | 结果 |
|------|------|
| 后端 `adminBackend:typecheck` | ✅ 0 错误 |
| 单测 `tsx --test`（6 项） | ✅ 全过 |
| 画布清理脚本（def 40/41） | ✅ 各清 1 个 llm 节点 provider，写回成功 |
| 前端 `vue-tsc` | ✅ 本次文件 0 新增错误（存量 531 基线不变） |
| 前端 eslint（--fix） | ✅ 通过 |
| curl 接口链路（播种/列表/设默认/恢复） | ✅ 4 条内置记录播种正确、默认切换互斥、key 脱敏 |
| 浏览器实测（icestone 登录，useCrud 版） | ✅ 表格渲染 / 操作列按状态正确 / useCrud 编辑弹窗（SchemaForm 名称+密钥回填）保存成功 toast「更新 AI 供应商成功」并关窗刷新 / 连通测试真实回报 glm 401 错误详情 |

## 5. 使用说明

1. admin → 系统设置 → **AI 供应商**：编辑 glm 通道密钥（粘贴新 key）→ 保存 → 点「测试」验证连通。
2. 设默认供应商：点卡片「设为默认」；工作流中「留空通道」的 LLM 节点立即跟随（无需重启）。
3. 节点需要固定通道时，画布中选通道即可（覆盖默认）。

## 6. 遗留与注意

- `.env` 中 `AI_REVIEW_PROVIDER` / `AI_REVIEW_GLM_KEY` 已被 DB 取代，保留无害（仅作新库首次播种源）；`AI_REVIEW_STEPFUN_HOST/PATH`、`AI_REVIEW_GLM_PATH`、内网网关地址等**端点类** env 仍生效。
- 生产部署后首次启动会自动播种 4 条内置记录（默认 glm，key 从生产 env 播入）。
- 旧 key（已失效）已随播种入库，替换新 key 后在页面点「测试」即可确认。

## 7. 端到端验证（2026-11-09 晚，stepfun 实测）

| 项 | 结果 |
|---|---|
| 连通测试（stepfun，key 由用户页面填入） | ✅ 「测试成功：OK」 |
| market workflow run 5376 | ⚠️ llm 节点 success，save 节点失败：`watchedFocus 含订阅清单外的标的 511260` |
| graph.ts 修复 | 移除「LLM 节点未选择通道」保存期拦截（与「provider 留空=跟随默认」新语义冲突） |
| 订阅配置操作 | `511260 十年国债ETF` watched 置 true（PUT /market/subscription） |
| market workflow run 5378 重跑 | ✅ 全链路 success，LLM 输出完整研判 JSON（html 正文 / action=hold / reasons / riskNotes / watchedFocus 逐标的结论） |
| 邮件投递 | 未发出：订阅配置 `mail.to` 为空——**用户历史收不到邮件的另一半根因**，需在订阅设置页填收件邮箱 |

## 8. 顺手修复

- `frontApps/.../views/tools/utils/markdownTable.ts`：`/\u0000/` 正则字面量触发 eslint `no-control-regex` 导致 vite 启动即退出（前端 dev 3300 起不来的根因）。改为 split/join 等价实现（语义已用 node 验证：`\|` 还原字面 `\|`），dev 服务恢复正常（HTTP 200）。
