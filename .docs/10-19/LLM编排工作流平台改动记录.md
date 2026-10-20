# LLM 编排工作流平台改动记录（S0~S8 全量实施）

> 日期：2026-10-19
> 关联需求：[LLM编排工作流低代码平台需求.md](LLM编排工作流低代码平台需求.md)
> 状态：已实施（LLM 真实通道成功路径待有效 GLM key 后补验，见「遗留」）

## 背景

按需求文档 S0~S8 步骤实施纯自研 LLM 编排平台：vue-flow 画布 + 自建 DAG 执行引擎 + WS 实时流 + 邮件模板库。全程边开发边自测。

## 改动文件清单

### 后端（backend/apps/crossPlatformBackend/src/）

| 文件 | 改动 |
|------|------|
| `service/Llm/llmClient.ts` | 自 AiReviewService 上移（S0，git mv）；新增 `provider` 节点级通道覆盖（`resolveAdapter`）、`chatStream`/`openAiCompatibleStream` SSE 真流式（非 2xx 先读 body 分类、2xx 交 reader 逐 chunk 行缓冲、[DONE] 标记退出+空流校验） |
| `service/Share/AiReviewService/index.ts` | 仅 import 路径指向新 llmClient，行为零变化 |
| `config/workflowEnums.ts` | 新增：RUN/STEP 状态、12 节点类型、邮件模板来源枚举 |
| `schema/workflow/` | 新增 4 模型：WorkflowDefinition / WorkflowRun（triggeredBy 为 VARCHAR(32) uuid）/ WorkflowRunStep（`serializeStepIo` 64KB 截断）/ WorkflowEmailTemplate |
| `config/db.ts` | 注册 4 模型（防差集 DROP 清表）；四表已在库中自动建出并验证 |
| `service/Workflow/types.ts` | NodeExecutor/NodeRunContext/ConfigField 接口 + `requireConfig` |
| `service/Workflow/utils/template.ts` | 全平台唯一 `{{路径}}` 插值器（点路径/下标/通配、整串保类型、严格未命中抛错、skipped marker 空串契约） |
| `service/Workflow/graph.ts` | validateGraph（唯一 start/边端点/类型注册/LLM 通道/无环）+ Kahn 拓扑 |
| `service/Workflow/nodeRegistry.ts` | 12 执行器注册表 + getNodeTypes（llm.provider 下拉单源 listProviders） |
| `service/Workflow/nodes/`（16 文件） | start/output/condition/llm(chatStream)/template/jsonExtract/arrayOps/http(fetch+30s 硬超时)/forEach(内联子序列+限速+失败策略)/shareQuery/shareUpdate/mailSend（图片域名白名单）/**aiReview（startForIds 异步句柄）/linkCheck（startJob 异步句柄，空 jobId=无待检条目如实透传）/resupply（resupplyBatch 同步批，上限 5）/notify（notifyTaskEvent 站内信）**（后四者为「业务节点扩容」批次：成熟复杂逻辑整体复用现有 service，不拆散重搭） |
| `service/Workflow/RunEngine.ts` | 拓扑执行 + realtimeEventBus 逐事件推 WS（推送失败不影响执行）+ 条件边激活/skipped 级联 + AbortController 取消 + 超时 running 回收 |
| `service/Workflow/WorkflowService.ts` | 定义 CRUD/运行/历史/详情 |
| `service/Report/mailer.ts` | 通用发送器抽离（cron_config `mail_report_config` 单一数据源）；MailReportService 改调它，日报行为零变化 |
| `service/Share/ItemService/index.ts` | 新增 `listForWorkflow`（三种白名单查询）+ `updateOverview`（白名单字段更新） |
| `controller/Workflow/`（4 文件） | WorkflowController（11 路由）+ WorkflowTemplateController（5 路由）+ DTO + 桶导出；全部 jwtMust+roleMust('admin') |
| `router/workflow/index.ts` + `router/api-index.ts` | 路由挂载 |
| `main.ts` | WS 订阅白名单加 `workflow:run:` 前缀；启动回收超时 running run |
| `schema/cron/CronConfig.ts` | 顺手拆雷：MEDIUMTEXT cast hack（运行时 undefined）改 `DataType.TEXT('medium')` |

### 前端（frontApps/apps/admin/src/）

| 文件 | 改动 |
|------|------|
| `api/workflow/index.ts` | 全部接口（reqResolve 包装，14 个） |
| `constants/workflow.ts` | 状态标签镜像 + WS 事件类型 |
| `views/admin/workflow/` | list（SearchTable 列表）/ runs（运行历史）/ run-detail（落库回看+running 续播）/ edit（VueFlow 画布：物料栏拖拽/点选、双击配置抽屉、保存、运行面板、实时控制台、节点状态灯）/ templates（模板 CRUD+iframe sandbox 预览） |
| `composables/useWorkflowRun.ts` | WS 事件分发 + 2.5s 轻量轮询对齐（快工作流事件早于订阅的兜底，§17.9）+ 安全超时 |
| 组件 | RunStepTimeline（实时/历史双源复用）、RunPanel、FlowNode（单组件通吃 12 类型，条件节点真/假双出口）、NodeConfigDrawer（configSchema 动态表单+上游变量提示） |
| 依赖 | `@vue-flow/core@1.48.2`（唯一新依赖；路由编辑页不在首屏链路） |

### 关键决策（与需求文档的差异）

1. **路由传参**：项目路由系统按目录推导不支持动态段——编辑/详情页改 query 传参（`/admin/workflow/edit?id=`）；admin 目录路由实际挂 `/admin` 前缀。
2. **分支汇聚契约**：skipped 节点输出引用解析为空串（`SKIPPED_MARKER` 传播），错误节点仍报错——分支汇聚是常见形态，不能因 false 支路跳过而炸下游。
3. **快工作流对齐**：WS 无重放，订阅建立前事件已发完 → useWorkflowRun 订阅期间 2.5s 轻量轮询以落库对齐（WS 到达时实时加速），不做「先订阅后触发」的复杂协议。
4. **forEach 形态**：循环体是节点 config 里的内联子步骤列表（引擎经 `runSteps` 回调执行），画布不出现环。

## 验证

- **单测 23/23 绿**（`.test/backend/crossPlatformBackend/unit/service/workflow-*`）：插值器 6、纯函数节点 8、图校验 5、SSE 流 4
- **后端 E2E**（真实 glm/stepfun 通道 + curl）：线性链（s→t→o 输出正确）、条件双支路（n=5 走真支路/n=1 走假支路，skipped 级联+汇聚空串）、LLM 401/额度错误正确落节点 error 不熔断引擎、notify 节点真实落库（messageId 流转到输出引用）
- **业务节点扩容**（同日二次迭代）：16 节点（业务 7 个），node-types 接口实测通过，单测回归 14/14
- **前端浏览器实点**（dev 3301，icestone 登录）：列表（菜单/表格/操作）、画布回显（3 节点 2 线）、配置抽屉（动态表单/config 回显/上游变量提示）、运行面板→实时控制台（时间线+状态灯三绿）、运行详情页、模板库页空态
- **tsc/vue-tsc 全绿**
- **截图**：画布（条件分支真/假双出口）视觉确认通过

## 风险

- llmClient 上移与 mailer 抽离均已回归（AI 审查走 import 路径零变化；日报通道逻辑原样搬移），建议下次 cron 跑 aiReview/mailReport 时目检一轮
- `workflow_run.triggeredBy` 列类型手工 ALTER 过（INT→VARCHAR(32)），生产部署时 `sync({alter:true})` 若不改列需同样手工执行一次

## 遗留 / 后续

1. ~~LLM 真实通道成功路径待验~~ **已完成（2026-10-19 当日）**：用户重供 GLM coding plan key 恢复 `AI_REVIEW_GLM_KEY`（改 .env 需重启 dev 后端——nodemon 不监听 .env）；E2E 全通（#13/#18/#20/#21/#22，usage 落库，如 391 tokens/6.7s）。**过程中抓到关键 bug**：`realtime/eventKey.ts` 的静态 key 格式白名单漏了 `workflow:run:*`，订阅被网关静默丢弃——补 `WORKFLOW_RUN_KEY` 正则后实测 23 事件全达（19 个 llm_delta 逐字 + node_start/end + run_end，含晚于 node_start 订阅的竞态场景）；useWorkflowRun 的 llm_delta 处理同步加惰性初始化（首个 delta 即建流式区，不依赖 node_start 先到）
2. 循环体内联子步骤的画布编辑 UI（当前 body 只能由 API/后续编辑器版本写入）
3. `{{` 变量自动补全下拉（当前为上游变量提示清单 + 手输）
4. cron_config 敏感 key（LITELLM_KEY 默认明文）收敛——S0 可优化点，未动
