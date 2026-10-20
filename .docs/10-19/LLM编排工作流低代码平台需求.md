# LLM 编排工作流低代码平台（纯自研）

> 日期：2026-10-19
> 作者：ZCode（与用户多轮方案讨论收敛）
> 状态：已批准（路线：放弃 iframe/成熟项目嵌入，纯自研 vue-flow 画布 + 自建执行引擎）
> 修订（2026-10-19 同日二次收敛）：① 节点体系按真实业务例子推演从 6 个扩为 12 个（新增循环遍历/JSON 提取/数组处理/三个业务节点），并核定 4 项业务代码改动；② 邮件支持 LLM 生成 HTML 内容 + 模板库（AI 生成模板沉淀复用 + 元工作流）

## 1. 背景

项目需要 LLM 编排能力：管理员在后台通过**拖拽画布**搭建 LLM 工作流（模型调用、模板拼接、条件分支、HTTP 调用），并**在前端实时运行、实时查看每个节点的输入输出与流式输出**，运行历史可回查。

调研结论（2026-10-19）：

- 主流开源项目 Dify（Next.js+Python）/ Flowise（Node+React）/ Langflow（Python+React）画布均为 React 实现，**无法作为组件嵌入 Vue 前端**，只能整站独立部署 + iframe/API 对接
- iframe 方案观感割裂（独立登录态、主题不统一），用户明确否决
- Dify 部署 footprint 过重（8~10 容器、4GB+ 内存），单机服务器（已跑 admin-prod/MySQL/openresty/cloudflared）承受不起；Flowise 的 prediction API 只回最终输出，节点级 trace 缩水，无法满足「节点状态灯 + 实时日志」体验
- 项目已有可复用地基：`AiReviewService/llmClient.ts` 四通道 LLM 适配器注册表（stepfun/litellm/m3/glm，每次调用动态解析）、`cron` 体系的 configSchema 动态表单机制（`job-types` 接口 + `JobForm/cronUtils.ts`）、`cron_config` 表 KV 配置单一数据源、WS 实时推送体系（`realtimeClient`，§17.2/§17.9 模式）

因此走纯自研：**vue-flow 画布（编辑器）+ 自建 DAG 执行引擎 + WS 事件流（实时运行与日志）**。

## 2. 目标

1. 管理员可在 admin 后台画布上拖拽搭建含 LLM 节点的工作流，保存/加载/复制，全程无 iframe、观感与现有后台一致（ice- 主题 + 暗色适配）
2. 画布内点击「运行」即可执行：节点状态灯实时跳变、LLM 输出流式打字机呈现、点击节点查看完整输入输出与耗时
3. 运行历史落库可回查：历史 run 的逐步 I/O 与错误可完整还原
4. 迁移验证：现有「AI 资源审查」场景改造为预置工作流模板，引擎能力覆盖真实业务

## 3. 范围

### 包含

- 后端新增 `Workflow` 域：工作流定义 CRUD、执行引擎、运行实例与步骤日志、节点类型注册表接口
- `llmClient` 从 AiReviewService 上移为公共服务 `service/Llm/`，新增 SSE 流式能力（`chatStream`）
- **16 种节点类型**，分四层（详见 §2）：
  - 流程控制（3）：开始 / 条件分支 / 输出
  - 数据处理（5）：LLM / 模板文本 / JSON 提取 / 数组处理 / HTTP 请求
  - 业务节点（7，白名单薄封装现有 service）：查资源 / 更新资源字段 / 发送邮件（content 模式：text / 上游 HTML 变量 / 模板库引用）/ 触发AI审查 / 触发链接巡检 / 失效补货 / 发送站内信
  - LLM 强化：重试/超时/限速为节点级通用属性（引擎实现），非独立节点
- 触发器注册表接口预留（本期仅实现手动触发）
- 前端 `views/admin/workflow/`：画布编辑器（@vue-flow/core）、节点配置抽屉、变量引用下拉、测试运行面板、运行历史列表与详情
- WS 事件协议：`workflow:run:<runId>` 订阅 key，事件含 node_start / llm_delta / node_end / run_end
- 邮件模板库（P3 收尾阶段）：`workflow_email_template` 表 + 管理页（沙箱预览）+「AI 生成模板」元工作流（生成流程本身即在画布上搭建的工作流）
- 支撑性业务代码改动（已逐例核查，均为小改动，见 §11 S2）：ItemService 白名单字段更新、ShareRepository 新查询方法、通用 mailer 从 MailReportService 抽离
- 鉴权：全部接口 `jwtMust + roleMust('admin')`，WS 订阅走 `authorizeSubscription` 现有机制

### 不包含

- 子工作流嵌套、节点级并行执行（循环节点为线性内联子序列，不画环）
- RAG / 知识库 / 向量检索（与 Dify 差异化定位：只做编排，不做知识库）
- 多租户、权限细分、协作编辑（单管理员私有站）
- Agent 自主循环 / 工具调用注册体系
- 事件触发（share.created 等）与 cron 定时触发工作流——触发器注册表只留接口，本期仅手动
- 移动端适配（纯 admin 桌面功能）

### 后续

- 触发器扩展：事件触发（share.created 自动生成简介等）、cron/webhook 触发（复用现有 scheduler）
- 业务节点继续扩容候选：博客文章摘要/标签更新（需管理员归属语义决策）、panCrawl 触发、TMDB 富化触发
- 子工作流、并行执行
- 工作流版本号与发布流（改定义不影响历史 run 回看的关联一致性）
- cron 体系批处理任务的编排化（与 LLM 编排同引擎不同节点族，独立需求）

## 4. 用户故事

```
作为 管理员
我想要 在画布上拖出「开始 → 模板 → LLM → 条件 → 输出」并连线
以便 不写代码搭出一条 LLM 处理流水线

作为 管理员
我想要 配置 LLM 节点时从下拉选择通道（glm/m3/stepfun/litellm）并用 {{上游节点.输出}} 引用变量
以便 节点间数据自动流动，不用手动复制中间结果

作为 管理员
我想要 点击「运行」后看到每个节点依次点亮、LLM 输出逐字流式打印
以便 直观确认流程正确性，快速定位卡在哪个节点

作为 管理员
我想要 运行失败时点击红节点直接看到 error 与当时的完整输入
以便 不用翻服务器日志排查

作为 管理员
我想要 在运行历史里回看任意一次 run 的逐步 I/O
以便 对比不同参数版本的效果
```

## 5. UI/UX

### 页面结构（`views/admin/workflow/`）

| 页面 | 路由 | 内容 |
|------|------|------|
| 工作流列表 | `/workflow` | 卡片/表格：名称、节点数、最近运行状态/时间、操作（编辑/复制/删除/运行） |
| 画布编辑器 | `/workflow/edit/:id`（新建为 `new`） | 左侧节点物料栏（6 种节点图标，拖入画布）、中部 vue-flow 画布、右侧节点配置抽屉（双击节点弹出）、顶部工具栏（保存/运行/运行历史入口） |
| 运行详情 | `/workflow/run/:runId` | 节点时间线 + I/O 展开 + LLM 输出全文；从列表/编辑器跳入 |
| 邮件模板库 | `/workflow/templates` | 模板列表（名称/变量清单/来源 ai|manual）；详情：`<iframe sandbox>` 沙箱预览 +「填充示例数据」按变量清单渲染；编辑/删除。AI 生成的 HTML 不直接插入页面 DOM（防存储型 XSS） |

### 画布交互

- 自定义节点卡片：图标 + 名称 + 状态灯边框（idle 灰 / running 蓝脉冲 / success 绿 / error 红）
- 连线即数据流；条件节点有 true/false 两个输出口
- 双击节点 → useModal 配置抽屉：表单由后端 `node-types` 接口返回的 configSchema 动态渲染（复用 JobForm 机制）
- 变量引用：输入 `{{` 弹出上游可选变量下拉（按拓扑序计算可达集合）
- 面板支持缩放/平移/小地图（vue-flow 内建 MiniMap/Controls/Background）

### 运行面板（编辑器内嵌）

- 点「运行」→ 填开始节点入参 → 画布节点灯依次跳变；右侧滑出运行控制台：上半节点时间线（点击展开 input/output/error/duration），下半 LLM 流式输出区（`llm_delta` 逐字追加）
- `run_end` 后状态定格；失败节点红框 + 错误摘要

### 边界状态

- 空画布：物料栏提示「从左侧拖入节点开始」
- 保存校验：无开始节点 / 有环 / LLM 节点未选通道 → 阻止保存并列出问题清单
- WS 断线：run 卡 running 超估算时长 → 轮询 `GET /workflow/run/:id` 对齐终态（§17.9 无重放兜底惯例 + 安全超时）
- 加载失败/权限不足：走后台统一错误与 404 页

## 6. API 契约

统一 `{ code, success, msg, data }`（`backend-response-contract`）。Controller 层 `controller/Workflow/`，路由前缀 `/api/workflow`，全部 `jwtMust + roleMust('admin')`。

| Method | Path | 用途 |
|--------|------|------|
| GET | `/workflow/node-types` | 节点类型注册表：`[{ type, name, icon, configSchema, outputSchema }]`，前端动态渲染配置表单与物料栏 |
| GET | `/workflow/list` | 工作流定义分页列表 |
| POST | `/workflow/create` | 新建定义 `{ name, nodes, edges }` |
| POST | `/workflow/update` | 更新定义（全量覆盖 nodes/edges） |
| POST | `/workflow/delete` | 删除定义（级联置空 run 的 definitionId 语义，见 §7） |
| GET | `/workflow/detail` | 定义详情（画布回显） |
| POST | `/workflow/run` | 触发运行 `{ definitionId, input }` → 秒回 `{ runId }`（不长阻塞，§17.2 模式） |
| GET | `/workflow/run/list` | 运行历史分页（含 status/触发时间/耗时/节点成功失败计数） |
| GET | `/workflow/run/detail` | run 详情：状态 + 全部 step 记录（nodeId/status/input/output/error/usage/durationMs） |
| POST | `/workflow/run/cancel` | 取消 running 状态的 run |
| GET | `/workflow/template/list` | 邮件模板分页列表（含变量占位符清单） |
| POST | `/workflow/template/create` | 新建模板（工作流「存入模板库」输出节点或手动） |
| POST | `/workflow/template/update` | 更新模板 |
| POST | `/workflow/template/delete` | 删除模板 |

错误码：复用 `ResponseCode`；语义错误（有环/缺开始节点/LLM 通道不可用）Service 层抛 `BusinessError` 带 code，Controller 透传（§17.5 惯例）。

WS 事件（订阅 key `workflow:run:<runId>`，需 `share:manage` 同级的订阅鉴权）：

```typescript
{ type: 'run_start', runId, ts }
{ type: 'node_start', nodeId, nodeType, nodeName, ts }
{ type: 'llm_delta', nodeId, delta }            // LLM 流式 token
{ type: 'node_end', nodeId, status: 'success'|'error'|'skipped', output, usage?, durationMs, error? }
{ type: 'run_end', status: 'success'|'failed'|'cancelled', totalDurationMs }
```

## 7. 数据模型

三张新表，全部注册进 `config/db`（否则启动差集 DROP 清表，§17.13）。时间口径遵守 2026-10-15 固化规则：DATETIME 存北京墙钟时间，不做 UTC 换算。

```sql
CREATE TABLE workflow_definition (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(500) DEFAULT '',
  nodes JSON NOT NULL,            -- [{id,type,position:{x,y},config}]
  edges JSON NOT NULL,            -- [{id,source,target,sourceHandle?}] 条件边 sourceHandle='true'|'false'
  enabled TINYINT(1) DEFAULT 1,
  createdAt DATETIME, updatedAt DATETIME
);

CREATE TABLE workflow_run (
  id INT AUTO_INCREMENT PRIMARY KEY,
  definitionId INT NOT NULL,
  definitionName VARCHAR(100) NOT NULL,   -- 冗余快照：定义改名/删除后历史仍可读
  definitionSnapshot JSON NOT NULL,       -- 运行时定义快照，保证回看一致性
  input JSON,
  status VARCHAR(20) NOT NULL,            -- running/success/failed/cancelled
  error TEXT,
  totalDurationMs INT,
  triggeredBy INT NOT NULL,               -- userId
  createdAt DATETIME, endedAt DATETIME,
  INDEX idx_run_definition (definitionId, createdAt)
);

CREATE TABLE workflow_run_step (
  id INT AUTO_INCREMENT PRIMARY KEY,
  runId INT NOT NULL,
  nodeId VARCHAR(64) NOT NULL,
  nodeType VARCHAR(32) NOT NULL,
  nodeName VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL,            -- running/success/error/skipped
  input JSON, output JSON,
  error TEXT,
  usage JSON,                             -- LLM token 用量
  durationMs INT,
  startedAt DATETIME, endedAt DATETIME,
  INDEX idx_step_run (runId, id)
);
```

唯一约束/大字段注意：nodes/edges/snapshot 均为 JSON 列（MySQL 8 JSON 类型）；无列级 unique（§17.13 表级 indexes 纪律，本期无业务唯一键需求）。

LLM 凭据不在任何 workflow 表出现：节点 config 只存 provider 标识符，实际 key 仍走 `cron_config`/env 单一数据源。

邮件模板库（P3）：

```sql
CREATE TABLE workflow_email_template (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  subjectTpl VARCHAR(300) NOT NULL,     -- 支持 {{变量}} 占位符
  bodyTpl MEDIUMTEXT NOT NULL,          -- AI 生成/人工编写的邮件 HTML
  variables JSON NOT NULL,              -- 占位符清单 [{name,description}]，LLM 生成时一并产出
  source VARCHAR(10) NOT NULL,          -- ai / manual
  sourceRunId INT,                      -- ai 来源时关联生成它的 run
  createdAt DATETIME, updatedAt DATETIME,
  INDEX idx_tpl_source (source, createdAt)
);
```

模板占位符语法与画布变量引用同用一套 `{{name}}` 插值器（S2 的 `utils/template.ts`），不发明第二套语法。发送前校验：模板变量与注入数据不匹配即节点 error，不做缺失补默认（禁止兜底铁律）。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 空画布保存 | 阻止，提示「至少包含一个开始节点」 |
| 图中有环 | 保存与运行前均校验，提示成环节点路径 |
| LLM 节点 provider 不可用/额度耗尽 | 该节点 error（`LlmFatalError` 语义），引擎按失败策略终断 run，节点面板展示原始错误 |
| MiniMax 敏感词拒审 | 单节点标记 content_rejected，不写 failed 整轮熔断（复用 `LlmContentRejectedError` 分类） |
| 思考模型 max_tokens 耗尽 | 沿用 llmClient 空内容诊断文案，指向预算/通道 |
| 运行中刷新页面 | 重进 run 详情页从落库 step 对齐已完成节点；running 中的节点继续收 WS 增量 |
| WS 断线/订阅晚于 run 开始 | 安全超时 + 轮询 run detail 兜底对齐终态（WS 无重放，§17.9） |
| run 卡 running（进程重启） | 引擎启动时扫描超时 running run 标记为 failed（服务重启恢复惯例，参照 cron scheduler） |
| 并发运行同一工作流 | 允许（各自独立 runId），前端多次运行互不干扰 |
| 非管理员访问 | 接口 403；菜单不渲染入口 |
| HTTP 节点请求外部 | 沿用现实约束：外部 API 走已有 CF Workers 反代通道；超时上限 30s |
| 删除定义时存在历史 run | 定义软语义：run 靠冗余快照继续可读，不级联删 run |
| LLM 生成的邮件 HTML 占位符与注入数据不匹配 | 发送前置校验失败即节点 error（错误信息列出缺失变量），不补默认值 |
| 循环体内单项失败 | 节点属性选择「失败继续（记入结果数组）」或「失败中断」，默认失败继续（批量场景单项失败不代表整批失败，属显式策略而非兜底） |

## 9. 风险

| 风险 | 应对方案 |
|------|---------|
| vue-flow 学习曲线与自定义节点工作量 | P2 首个迭代只做 6 种节点、单文件自定义组件；vue-flow 文档完善（Vue 3 原生，无 React 桥接层） |
| llmClient 上移破坏现有 AI 审查 | 纯搬移 + AiReviewService 改 import 路径，行为零变化；搬移后先回归跑一轮 AI 审查再开发新能力 |
| SSE 流式解析手写引入 bug | 四通道均 OpenAI 兼容 `stream:true` 标准 SSE，解析器独立成模块 + `.test/` 单测（分片边界/`[DONE]`/注释行） |
| WS 事件丢失导致前端状态卡死 | 安全超时 + 轮询兜底（§17.2 惯例）；前端所有节点灯默认态可从 run detail 全量对齐 |
| JSON 列大 input/output 撑爆行 | step 记录 input/output 截断存储（单字段 >64KB 存摘要标记），前端查看完整值时按需从原始记录读 |
| 引擎并发与进程重启状态漂移 | run 状态落库 + 启动扫描超时 running 标 failed；单机单进程执行，不引入消息队列 |
| 与 cron 体系概念混淆 | 文档与 UI 明确边界：Workflow = 秒级 LLM 流水线（手动触发）；cron job = 分钟级批处理（定时触发）。本期不合并 |
| 新前端依赖 @vue-flow/core 体积 | 动态 import 画布路由级异步组件（admin 首屏不背，参照 decoration 移出首屏先例） |
| AI 生成邮件 HTML 的客户端兼容性（Outlook table 布局/行内样式/暗色反转） | 约束固化在 LLM 节点 system prompt（邮件 HTML 规范：单列/table/行内样式/最大宽 640px/禁外部字体）；调优属一次性资产，先给自己发测试件实测再投入使用 |
| 163 通道反垃圾（花哨 HTML 比纯文本日报易触发） | 邮件节点属性限图片域名白名单（仅自己 CDN）；使用流程约束先测试件预览再正式发送；触发反垃圾属运营问题不写代码兜底 |
| AI 生成 HTML 的 XSS 风险 | 模板管理页 `<iframe sandbox>` 预览，不插 DOM；发送走邮件客户端渲染面，管理页是唯一浏览器渲染点 |

## 10. 验收标准

- [ ] 画布可拖入 6 种节点、连线、双击配置、保存后刷新完整回显
- [ ] 变量引用 `{{节点.输出}}` 在运行时正确解析，条件节点 true/false 边正确路由
- [ ] 点击运行：节点状态灯实时跳变，LLM 输出流式打字机呈现，结束态与后端一致
- [ ] 失败 run：红节点展示 error 与完整输入；成功 run：可展开每节点 I/O 与耗时
- [ ] 运行历史列表/详情可回查，定义改名/删除后旧 run 仍可读（快照机制）
- [ ] 非 admin 账号访问接口 403、无菜单入口；WS 订阅未授权被拒
- [ ] 现有 AI 资源审查功能回归正常（llmClient 上移无行为变化）
- [ ] 暗色模式下画布/抽屉/控制台无硬编码色残留（走 --ice-* token）
- [ ] 画布路由异步加载，admin 首屏体积无回退
- [ ] 前端浏览器自测通过（dev 环境真实走查，不接受改完即交付）
- [ ] 邮件链路：LLM 生成 HTML → 发送测试件实测排版（QQ 邮箱 + 手机邮件 App）；模板库管理页沙箱预览与示例数据渲染正常（P3）
- [ ] 「AI 审查迁移对比」与「AI 生成模板」两条真实工作流在画布上跑通（P3）

---

## 11. 需求实现：分步实施细节

> 每步统一六栏：**实现内容 / 如何实现 / 验证 / 可优化点 / 工程化合规 / 可维护性**。
> 步骤顺序即开发顺序，S1~S4 为后端一条线，S5~S7 为前端一条线，S8 收尾验证。
> 自测口径遵守 AGENTS §15：默认不跑 typecheck/build（用户要求时才跑）；**前端改动必须开浏览器实点自测**。

### S0 llmClient 上移为公共服务（地基，先行）

**实现内容**：`service/Share/AiReviewService/llmClient.ts` 搬移至 `service/Llm/llmClient.ts`，AiReviewService 改 import 路径，行为零变化。

**如何实现**：
- 纯文件搬移 + import 路径修正（引用方全仓 grep 核实：仅 `AiReviewService/index.ts` 一处 import llmClient；enrich.ts 不引用）
- 不改任何通道配置、错误分类、max_tokens 诊断逻辑——本步是纯重构，为 S2 的新调用方扫清路径
- 搬移后文件头注释更新：说明已服务 AiReview 与 Workflow 两个域

**验证**：
- `grep -r "AiReviewService/llmClient" src/` 归零，新路径引用全部正确
- 跑一轮真实 AI 审查任务（cron 手动触发 aiReview job），审查结果与搬移前同批数据输出一致

**可优化点**：搬移顺手把 STEPFUN_KEY 等默认值硬编码收敛为「只读 env/cron_config、无默认明文」（现文件里 LITELLM_KEY 有默认明文，属历史遗留）——但注意与 cron_config 单一数据源规则对齐，不引入 env→文件→DB 兜底链

**工程化合规**：分层不变（仍在 service/ 下）；不改公共包；无新依赖；提交信息按 `commit-message` 规范单独一笔（`refactor(llm): ...`），与后续功能开发隔离，方便回滚

**可维护性**：llmClient 独立成域后，LLM 通道的新增/下线只动一个目录；AiReview 与 Workflow 的通道配置天然共享，不存在两份适配器漂移问题

### S1 数据层：三张表 + 模型注册

**实现内容**：新建 `schema/workflow/`（WorkflowDefinition / WorkflowRun / WorkflowRunStep 三个 Sequelize 模型）并注册进 `config/db`。

**如何实现**：
- 按需求 §7 DDL 建模；JSON 列用 `DataTypes.JSON`
- **必须注册进 `config/db`**——initDatabase 启动时差集 DROP 未注册表（§17.13），漏注册等于上线即被清表
- 表级 indexes 按 §17.13 纪律定义在 indexes 选项，不在列上写 unique
- 状态枚举常量放 `config/workflowEnums.ts`（对齐 `shareEnums` 先例），前端 `constants/workflow.ts` 人工保持一致

**验证**：本地起后端，确认三张表自动建出、索引正确（`SHOW INDEX FROM workflow_run`）；重启二次启动不报差异

**可优化点**：run_step 的 input/output 截断存储（>64KB 存摘要标记）在本步就直接落进写入工具函数，不留到 S3 补——避免先写大 JSON 再迁移

**工程化合规**：模型目录结构与 Share/Blog 域同构；不写迁移脚本（项目惯例 `sync({alter:true})` 自动同步）；测试按 §10.1 放 `.test/backend/crossPlatformBackend/unit/`

**可维护性**：枚举双端分置是既有人工惯例（shareEnums 同款），文档 §7 已注明；run 表冗余 definitionName/snapshot 字段让历史回看不依赖 join，读路径最简

### S2 节点类型注册表 + 六种节点执行器

**实现内容**：`service/Workflow/nodeRegistry.ts`——12 个节点类型执行器 + 4 项支撑业务代码改动，注册表聚合导出 `{ type, name, icon, configSchema, outputSchema, run(ctx) }`。

**如何实现**：
- 目录：`service/Workflow/nodes/` 下流程控制 `start.ts` / `condition.ts` / `output.ts`，数据处理 `llm.ts` / `template.ts` / `jsonExtract.ts` / `arrayOps.ts` / `http.ts`，业务节点 `shareQuery.ts` / `shareUpdate.ts` / `mailSend.ts`，各文件导出统一 `NodeExecutor` 接口
- 循环遍历（forEach）：**不做成图节点**，作为 LLM/模板/业务等节点的「循环体容器」实现复杂度过高——收敛为独立执行器 `forEach.ts`：config 指定数组变量 + 内联子步骤列表（body 数组，串行执行），循环体内 `{{item}}`/`{{index}}` 可用；节点属性含每项间隔（限速）与失败策略（继续/中断）。画布不出现环，拓扑排序与校验逻辑零改动
- JSON 提取节点：点路径取值（`a.b[0].c`），输出 `{ value }` 或 `{ values }`（通配数组场景）；解析失败即节点错误
- 数组处理节点：单节点操作枚举 filter / sort / slice / pluck / unique / length，config 按操作渲染字段
- 业务节点 = 现有 service 薄封装（已逐例核查可行性；注意 overview 在 `share_item` 表、主键 itemId，非 share 表）：
  - `shareQuery`：查条目列表（**新增** ShareItem 仓储方法：按 overview 为空/评分/近 N 天白名单条件查 `share_item` 行）+ 查 share 详情（`ShareRepository.findWhereIn` 复用）；**新增** `findRecentTopRated(days, limit)`（~30 行）
  - `shareUpdate`：**新增** `ItemService.updateOverview(itemId, text)` 白名单字段更新（~20 行，按 itemId 定位，防改到 status 等危险字段）
  - `mailSend`：content 模式三选一（text / 上游 HTML 变量 / 模板库引用）；**重构**从 MailReportService 抽出通用 `service/Report/mailer.ts`（`sendHtml(subject, html)`，~40 行），MailReportService 改调它、日报行为零变化
- LLM/模板/HTTP 三处共用的 `{{}}` 插值器独立 `utils/template.ts` 纯函数
- 执行上下文 `ctx`：`{ input, vars: Record<nodeId, output>, config, signal(取消用), onDelta?(流式回调) }`
- LLM 节点：provider 标识符调 `service/Llm/llmClient`，user/system 支持 `{{nodeId.field}}` 插值；输出格式 text / json（json 模式解析失败按节点错误抛出，**不写正则兜底提取**——禁止兜底铁律）
- 模板节点：纯字符串插值，输出 `{ text }`
- 条件节点：三段式（左值引用/操作符/右值字面量），操作符枚举 eq/ne/gt/lt/contains/regex；不开放自由表达式执行（安全边界，避免 eval 注入面）
- HTTP 节点：method/url/headers/body 模板插值，超时 30s 硬上限，走 node:http 原生（与 llmClient 同风格，不加 axios 依赖）；外部域名遵循「公司网不可直连、走 CF Workers 反代」现状
- `GET /workflow/node-types` 的 payload 即注册表序列化，configSchema 结构对齐 cron 的 `getConfigSchema()` 惯例（前端动态表单零新机制）

**验证**：
- 每个执行器在 `.test/backend/crossPlatformBackend/unit/workflow/` 下配单测（vitest 或 tsx --test 按所在体系）：插值解析、条件六操作符、JSON 点路径、数组六操作、forEach 限速与失败策略、HTTP 超时、LLM json 输出解析失败路径
- mailer 抽离回归：手动触发 mailReport job，日报正常发出且内容与重构前一致
- LLM 执行器用真实 glm 通道手动跑通一条「模板 → LLM → JSON 提取 → 数组处理 → 输出」五跳链

**可优化点**：插值器做成独立 `utils/template.ts` 纯函数（S2 内 LLM/模板/HTTP 三处共用），后续 cron 编排化可直接复用；configSchema 先手写 JSON，若字段增多再考虑 zod schema 单源生成（本项目 koa-swagger-decorator 已用 zod，可评估复用）——第一版不做，避免过度设计

**工程化合规**：Controller 不写业务（§17.5）；无原生 SQL；错误统一 `BusinessError` 带 code；节点执行器彼此零 import（只依赖 ctx 接口），新增节点 = 加一个文件 + 注册表一行

**可维护性**：节点注册表是整个平台的扩展点，接口先收敛（NodeExecutor 类型定义放 `service/Workflow/types.ts`）再堆实现；六种节点互相不可见，改任何一个不影响其余五个

### S3 执行引擎 + WS 事件流

**实现内容**：`service/Workflow/RunEngine.ts`——拓扑排序执行 DAG，逐节点落 run_step，逐事件推 WS。

**如何实现**：
- 入口 `run(definition, input, userId) → runId`：落 workflow_run（status=running，存定义快照）后**异步执行、立即返回**（§17.2 模式）
- 执行循环：Kahn 拓扑排序 → 就绪节点顺序执行（单进程串行，第一期不做节点级并行——LLM 调用是瓶颈，并行收益低且引入 vars 汇合复杂度）
- 条件边：condition 节点输出 `{ result: boolean }`，出边按 sourceHandle 路由，false 分支的下游节点标 skipped
- 事件推送：`realtimeEventBus.publish({ key, data })`（`@/realtime/eventBus`，InMemory 总线，服务端各域同款用法）；main.ts `authorizeSubscription` 白名单加 `workflow:run:` 前缀（admin 角色限制）
- LLM 流式：llmClient 新增 `chatStream(options, onDelta)`，SSE 解析独立模块（处理分片边界/`[DONE]`/注释行），onDelta 桥接到 `llm_delta` 事件
- 取消：`AbortController` 挂 ctx.signal，cancel 接口触发后当前节点尽快中断、后续节点不再派发，run 置 cancelled
- 崩溃恢复：引擎随服务启动，扫描超时（>30min）running 的 run 标 failed、error 写「服务重启中断」（对齐 cron scheduler 重启恢复惯例）

**验证**：
- SSE 解析器单测覆盖分片边界（一条 delta 跨两个 chunk）/ `[DONE]` / 空行注释
- 手动构造：3 节点线性流（真实 glm 通道）→ WS 客户端脚本收全 8 类事件；条件分流流 → 验证 skipped 落库；运行中 cancel → 验证 run/step 终态一致
- 杀进程重启 → 超时 running run 被标 failed

**可优化点**：
- 事件推送与落库共用一个 `emitStep` 内聚函数，避免「日志写了事件没推」的双写漂移
- run_step 批量写本期不做（每节点一条，量级很小）；未来循环节点引入高频 step 时再合并
- 引擎预留 `parallel: true` 的拓扑分层执行接口（分层后组内 Promise.all），本期不实现，接口形状先留

**工程化合规**：禁止 try/catch 吞错走备选（铁律）——节点错误如实落库上抛，失败策略就是终断 run；WS 推送失败不影响执行（push 是可丢的观测通道，落库才是事实源）；长任务用 AbortController 不用裸 setTimeout 链

**可维护性**：引擎是唯一有「全局视野」的模块，其余全部是无状态执行器；执行循环控制在单文件 ~300 行内，超了就拆 `topology.ts`（排序/校验）与 `engine.ts`（执行），职责单一

### S4 Controller 域 + 路由注册

**实现内容**：`controller/Workflow/WorkflowController.ts` + `WorkflowRunController.ts`，需求 §6 全部接口。

**如何实现**：
- `routeConfig` 装饰器 + zod `@body/@responses`（对齐 PanCrawlController 写法，见 §17.5 三件套）
- 全部 `@middlewares([jwtMust, roleMust('admin')])`
- `run/detail` 返回 run + 全量 steps；`run/list` 分页带每 run 的节点成败计数（一次子查询聚合，不 N+1）
- main.ts 路由链挂载新域

**验证**：Swagger（`/swagger-html`）目检全部接口出文档；api-tester skill 走一遍 create→run→detail 闭环

**可优化点**：serialize 层抽 `serializeRun/serializeStep` 小函数（对齐 PanCrawl serializeTask 惯例），Controller 只做「取参→调 service→ctxBody」

**工程化合规**：响应契约 `{ code, success, msg, data }`；错误码 `e?.code || ResponseCode.INTERNAL_ERROR` 透传；Controller 零 SQL 零业务

**可维护性**：与既有 20 个域完全同构，任何熟悉项目的开发者零学习成本接手

### S5 前端：常量/API 层 + 工作流列表页 + 运行历史/详情页

**实现内容**：`constants/workflow.ts`（状态枚举/节点图标映射）+ `api/workflow/index.ts` + 列表页 + run 历史/详情页（含逐步 I/O 时间线组件）。

**如何实现**：
- 列表页用 `useSearchTable` + `useTableAction`（§6.6/§17.3 惯例：requestURL 直连、操作列 icon+文字、禁 emoji）
- run 详情页的「节点时间线 + I/O 展开 + LLM 全文」抽成页面私有组件 `components/RunStepTimeline/`——S7 编辑器内嵌控制台**复用这同一个组件**，实时和历史是同一渲染器的两种数据源（WS 事件 / 落库记录）
- 路由 routeMeta 同文件导出（§17.1），`requiresAuth + hideInMenu` 按需

**验证**：dev 起前端浏览器实点——列表分页/筛选、run 详情展开收起、暗色模式无硬编码色残留（浏览器切换主题走查）

**可优化点**：I/O JSON 树展示第一期直接用格式化 `<pre>` + 折叠（不做虚拟滚动，单 step 数据量小）；等真实使用出现超大输出再优化

**工程化合规**：组件三层架构（页面私有组件放 `views/admin/workflow/components/`，跨页复用才上 @pkg/core，本期不满足 3 页阈值不抽公共包）；API 模块目录对齐 §17.12；`reqResolve` 链式判断 + reqToast（§17.8）；样式 scss + --ice-* token、零行内样式

**可维护性**：RunStepTimeline 一个组件服务实时/历史两场景，是前端侧最关键的复用点，接口（props: steps + 可选 liveEvents）先定稳

### S6 前端：vue-flow 画布编辑器

**实现内容**：`views/admin/workflow/edit/` 画布页——左侧物料栏、中部画布、双击节点配置抽屉、顶部工具栏（保存/运行/历史）。

**如何实现**：
- `@vue-flow/core` 路由级**异步组件**（defineAsyncComponent + 路由懒加载，admin 首屏不背，对齐 decoration 移出首屏先例）；vite manualChunks 是否单独分包实测后定
- 自定义节点组件：图标 + 名称 + 状态灯边框（四态 CSS class 切换，动画写 cubic-bezier 字面量——§17.14 禁用 var(--ease-*) 系变量）；一个 `FlowNode.vue/tsx` 通吃六类型（type 决定图标与输出口数量），不六个组件
- 配置抽屉：useModal 命令式（§17.10），表单按 node-types 返回的 configSchema 动态渲染——**动态表单渲染器从 cron 的 JobForm/cronUtils 抽公共或复制改造**，先评估 JobForm 结构：可抽则放 @pkg/core（满 3 页使用阈值：cron 表单 + workflow 节点 + 未来 cron 编排化），不可抽则 workflow 内私有实现并在代码注释注明来源
- 变量引用：配置表单输入 `{{` 触发下拉，候选项由前端按画布拓扑序计算可达上游节点的 outputSchema
- 保存校验：无开始节点/成环/LLM 未选通道 → 阻止并列问题清单（前端校验 + 后端 S4 同规则双保险，后端为权威）

**验证**：浏览器实点——拖六种节点、连线/删线、双击配置保存、刷新回显一致、成环被拦、暗色主题走查、390px 视口不做要求（桌面功能，宽屏校验 1280/1440）

**可优化点**：
- 自动布局（dagre）后续有「一键整理」需求再加，第一期手动拖拽即可
- 节点卡片上的内联运行状态（耗时徽标）二期加，本期状态灯边框已够用

**工程化合规**：新依赖 @vue-flow/core 走 pnpm workspace 安装并确认 dedupe（§17.17：装完确认 vue 实例唯一，页面空白/路由不动即中招）；TSX 写法禁 h()；单文件 >1000 行拆 components/（画布页大概率触发，预留 `components/FlowNode/` `components/NodeConfigDrawer/` `components/PalettePanel/`）

**可维护性**：画布数据结构即存储结构（vue-flow nodes/edges JSON 直存直取），编辑器无序列化转换层 = 永不掉「存取不一致」这类 bug；节点类型增删只影响物料栏数据，画布组件零改动

### S7 前端：运行面板（实时控制台）

**实现内容**：编辑器内点「运行」→ 入参弹窗 → 画布节点灯实时跳变 + 右侧滑出控制台（时间线 + LLM 流式区）。

**如何实现**：
- realtimeClient.subscribe(`workflow:run:<runId>`)，四类事件分发：node_start/node_end 驱动节点状态灯（按 nodeId 映射画布节点 class）、llm_delta 追加流式区、run_end 定格
- 复用 S5 的 RunStepTimeline（历史数据源）
- 安全超时兜底（§17.2 全套惯例）：`setTimeout(节点数 × 30s + 60s)`；模块级 running 标志防重入；onBeforeUnmount 退订 + 清定时器；超时后轮询 run/detail 对齐终态
- 流式区打字机：接 delta 直接 append，requestAnimationFrame 批量渲染防高频 setState

**验证**：浏览器实点真实 glm 通道工作流——节点灯依次跳变、流式逐字出、失败节点红框可点开看 error；DevTools 断网 10s 模拟 WS 断线 → 验证轮询兜底对齐终态；后台标签页场景注意 §记忆（rAF 节流假不可见坑：先激活标签再断言）

**可优化点**：llm_delta 高频事件做 100ms 合帧（buffer flush）再 append，实测卡顿再加、不过早优化

**工程化合规**：WS 客户端零改动（复用 realtimeClient 单例，globalThis 挂载防 HMR 丢实例 §17.17）；控制台样式与 RunStepTimeline 共用 scss 变量；无行内样式

**可维护性**：前端对 WS 事件的处理收敛为一个 `useWorkflowRun(runId)` composable（事件分发、状态机、超时兜底全在里面），编辑器页与 run 详情页共用，测试面收敛

### S8 收尾：邮件模板库 + 元工作流 + 迁移验证 + 全链路回归

**实现内容**：`workflow_email_template` 表与管理页（沙箱预览）上线；搭「AI 生成邮件模板」元工作流并产出首批模板（如「资源精选日报 HTML 模板」）；AI 审查迁移对比；全仓回归。

**如何实现**：
- 模板 CRUD 接口 + `views/admin/workflow/templates/` 管理页（iframe sandbox 预览 + 示例数据渲染，见 §5/§7）
- 元工作流（画布上搭）：开始（需求描述+示例数据）→ LLM（system 固化邮件 HTML 约束规范，输出 subject+body+变量清单 JSON）→ JSON 提取 → 人工预览确认 → 存入模板库。**生成模板的流程本身就是平台工作流——引擎建好即免费获得自举能力**
- 「AI 审查变体」工作流与现有 aiReview job 并行跑同批数据对比
- 回归清单：AI 审查（S0 搬移回归）、mailReport 日报（S2 mailer 重构回归）、cron 全家桶启动无异常、admin 其他页面无体积/路由回退

**验证**：
- 元工作流跑通产出模板 → 管理页预览正常（亮/暗色邮件内容分开目检）→ 用该模板走「查资源 → 模板注入 → 发邮件」链路给自己发测试件，QQ 邮箱/手机邮件 App 实测排版
- 对照 AI 审查两路输出一致性；`pnpm adminFront:build`（如用户要求）确认分包体积无回退；文档补「改动记录」（docs-convention 模板）入库

**可优化点**：对比中若发现节点模型缺能力（如缺「多输入合并」），记入「后续」清单不改本期范围——防 scope creep

**工程化合规**：改动记录按 docs-convention 必填六项（背景/文件/位置/作用/风险/验证）；commit 按 `commit-message` 分域拆笔；测试全部落 `.test/`

**可维护性**：第一条真实业务工作流跑通即引擎的验收，也是后续所有使用者的活文档（画布截图入改动记录）

## 12. 依赖与影响面总览

**后端新增**（全部在 crossPlatformBackend，零公共包改动）：
- `src/service/Llm/`（S0 搬移）
- `src/schema/workflow/`（S1，含 P3 的 WorkflowEmailTemplate）
- `src/service/Workflow/`（S2/S3：types / nodeRegistry / nodes×12 / RunEngine / utils/template）
- `src/service/Report/mailer.ts`（S2 抽离）+ ItemService/ShareRepository 各一小方法（S2 支撑改动）
- `src/controller/Workflow/`（S4，含模板 CRUD）
- `config/db` 注册 + `main.ts` 路由挂载 + WS 订阅鉴权 key 扩展

**前端新增**（全部在 apps/admin，零 @pkg 改动）：
- `src/constants/workflow.ts`、`src/api/workflow/`
- `src/views/admin/workflow/`：list / edit / runDetail / templates 四页 + components（FlowNode / NodeConfigDrawer / PalettePanel / RunStepTimeline / useWorkflowRun composable）

**新依赖**：`@vue-flow/core`（唯一）。数据库：三张新表（首次部署自动建，无存量迁移）。风险项：llmClient 搬移（S0 已隔离为独立 commit 可单独回滚）、vue 实例 dedupe（§17.17 装后即查）。

## 13. 维护性设计原则（跨步骤约定）

1. **扩展点唯一**：加节点类型 = `nodes/` 加文件 + 注册表一行 + 物料栏自动出现，画布/引擎/前端零改动
2. **读写分离**：WS 事件是观测通道（可丢），run/step 落库是事实源（可回放）——前端任何状态都能从落库数据全量重建
3. **双端契约单源**：节点 configSchema 后端单源下发，前端不硬编码节点配置结构；枚举双端文件对齐 shareEnums 既有惯例
4. **与 cron 域物理隔离**：Workflow 与 cron 是两套触发模型（手动秒级 vs 定时分钟级），不共享表不共享调度器，仅复用机制（configSchema 动态表单、cron_config 凭据、WS 推送范式）——防止过早统一引入耦合，cron 编排化作为独立后续需求再评估
5. **禁止兜底铁律全程有效**：节点失败如实落库终断、JSON 解析失败即错误、不写主路径+备选路径双实现
