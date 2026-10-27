# 数字员工 Agent 与企业自进化系统（X1+X2）需求基线

> 日期：2026-10-27
> 性质：需求基线文档（讨论稿→基线）。立项后按里程碑拆任务开发。
> 前置讨论：`.docs/10-27/AI方向项目扩展探索.md`（全景盘点，本文聚焦 X1/X2 两条主线）。

---

## 一、定位与愿景

**X1 数字员工**：给 LLM Agent 一个可操作的业务系统工具层，让它以"执行主体"身份运营现有管理后台——人给目标，Agent 拆解计划、调接口执行、自我纠错，人是验收者不是操作者。

**X2 自进化**：X1 跑通后的自然延伸——Agent 不只执行，还基于系统积累的真实数据（人工修正记录、抓取成功率、链接失效率）提出并验证系统自身的优化（规则/prompt/策略），人审后生效。

**核心壁垒**：本系统已被生产验证且具备完整的可执行接口面；同时已积累数月带人工修正标注的真实数据（aiReviewStatus 改判、app_log、alertCheck）——这是"从零做 Agent 的团队花钱买不到的评测集"。

**与现有 Workflow 平台的关系**：Workflow = 确定性 DAG（人画流程、AI 执行节点）；数字员工 = 动态规划（AI 现场决定下一步）。两者不合并引擎，但共享基建；Agent 可把"触发 workflow"作为工具之一——复杂确定性流程交给 DAG，Agent 只做决策层。

---

## 二、X1 四个核心设计决策（已定）

### 决策 1：工具层 = 手工策展，非全自动转换

| 路线 | 结论 |
|------|------|
| A. 全 controller 自动转 MCP | ❌ 工具数爆炸（几百个），Agent 选择困难，危险接口全暴露 |
| **B. 手工策展 15~30 个高频安全操作** | ✅ 一期采用；工具 description 写清使用时机，质量 > 数量 |
| C. 核心 + 工具搜索按需加载 | 二期再上 |

**一期工具面 v1（15 个）**：

| 类别 | 工具 | 危险级 |
|------|------|--------|
| 资源 | share 列表查询 / 详情 / 上下架 | 读 / 读 / 可逆写 |
| 审查 | aiReview 触发（ids 或批量）/ 进度查询 | 可逆写 / 读 |
| 任务 | job 列表 / 触发 / 暂停恢复 | 读 / 可逆写 / 可逆写 |
| 工作流 | workflow 运行 / run 状态查询 | 可逆写 / 读 |
| 运维 | app_log 查询 / cron_config 读写 / 邮件发送 | 读 / 写 / 写 |

### 决策 2：权限与安全边界

- **Agent 专用身份**：新建 `agent` 角色 + 独立 JWT，走现有 `jwtMust + roleMust` 体系；不复用 admin token。审计可区分"人操作"与"Agent 操作"。
- **写操作三级分级**：
  1. 只读（查询/日志）：直接放行
  2. 可逆写（改状态/触发任务）：放行 + 全量记录
  3. 破坏性操作（批量硬删/生产资源下架/凭据变更）：**必须人工确认**——复用 Workflow 平台人工审批节点 + WS 面板确认通道
- **全量审计**：`agent_run` / `agent_step` 两张表（见 §四），记录目标、每步工具调用、参数、结果、耗时、token 用量。

### 决策 3：Agent 运行时 = 轻量自建 loop + 复用基建

**复用**：WS 实时推送（思考过程/工具调用逐事件流到前端）、`llmClient`（四通道 + 流式）、审计体系、job 调度。

**新建**：轻量 agent loop（plan → tool call → observe → reflect），要点：
- 工具调用循环 + JSON 结构化工具选择（复用 llmClient JSON 模式）
- 最大步数熔断（默认 15 步）+ 卡死检测（连续相同工具+相同参数 2 次）+ 单步超时
- 失败自我纠错：工具报错信息回灌给模型重试，连续失败 2 次升级为"请求人工"

**部署形态（已倾向）**：**内置模块**（admin 的"AI 运营助手"），不独立服务——工程小、审计天然同一套体系、复用 WS/jwtMust 零改造。

### 决策 4：验收界面 = 执行计划 + 证据链 + diff，不是聊天记录

Agent 面板结构：
1. **目标输入** → Agent 拆解出执行计划（人可编辑/拒绝后才执行）
2. **执行时间线**：每步调了什么工具、参数、返回证据（数据/截图）
3. **最终 diff**：「我改了这 12 条资源的状态，逐条理由」——人工对 diff 逐项确认/回滚
4. WS 流式展示思考与工具调用过程（演示价值高）

---

## 三、X2 自进化三阶段（按难度递增）

| 阶段 | 内容 | 数据来源 | 闭环机制 |
|------|------|----------|----------|
| Z1 参数自调 | 分析 aiReview 误判修正记录 → 生成 CodeReview 规则/审查 prompt 修改建议 → 历史人工修正数据作为回归评测集跑分 → 分数提升才提交人审 | aiReviewStatus 人工改判记录（已积累数月） | 评测集回归：改动前后分数对比，降分自动丢弃 |
| Z2 策略自选 | 抓取源成功率/链接失效率分析 → 自动调整 panCrawl 频率、linkCheck 策略 | panCrawl 日志 / shareHealth / linkCheck 结果 | 建议制起步：Agent 只产出配置 diff，人审后经 cron_config 生效 |
| Z3 流程自编 | Agent 自己生成 workflow DAG 草案 → 人审 → 上线 | 系统运行数据 + 人工操作日志 | 人审是硬门槛；上线后 run 指标回传 |

X2 全程原则：**Agent 永远不直接改生产逻辑，产出物（规则 diff / 配置 diff / DAG 草案）必须经人审 + 评测集验证**。

---

## 四、数据模型（新增）

| 表 | 关键字段 | 说明 |
|----|----------|------|
| `agent_run` | id / goal(目标) / status(planning/running/wait_confirm/done/failed) / planJson / resultJson / tokenUsage / userId / startedAt / finishedAt | 一次目标式任务 |
| `agent_step` | id / runId / seq / type(thought/tool_call/observe/confirm_request) / toolName / inputJson / outputDigest / durationMs / createdAt | 每步审计；output 只存摘要+指针防膨胀 |
| `agent_confirm` | id / runId / stepSeq / diffJson / decision(pending/approved/rejected) / decidedBy / decidedAt | 破坏性操作人工确认单 |
| `agent_eval_case` | id / source(share) / inputSnapshot / expectStatus / origin(人工修正回填) | Z1 评测集，从历史改判记录回填 |
| `agent_eval_run` | id / ruleVersionBefore/After / scoreBefore/After / caseCount / verdict | 规则改动回归报告 |

工具面本身不做新表——工具 = service 层方法的包装，权限走角色体系。

---

## 五、接口概要

- `POST /api/agent/run` —— 提交目标（走 roleMust('agent'|'admin')）
- `GET /api/agent/run/:id` —— run 详情 + steps 时间线
- `GET /api/agent/runs` —— run 列表（复用 SearchTable）
- `POST /api/agent/confirm/:id` —— 人工确认/拒绝（审批通道）
- `WS agent-run:{runId}` —— 复用 realtime 事件键体系，thought/tool_call/delta 逐事件推送
- 工具调用内部直达 service 层（不走 HTTP 自调用），但**必须过与 HTTP 等价的权限检查点**，防止工具层成为绕权限的后门

---

## 六、前端（admin）

- 新增「AI 运营助手」入口：目标输入框 + run 列表（复用 SearchTable 既有批量/密度优化）
- run 详情页：计划确认卡 → 执行时间线（WS 流式）→ diff 验收区（逐项确认/回滚）
- 确认请求全局提醒（复用现有 WS 通知通道）

---

## 七、里程碑

| 里程碑 | 内容 | 验收标准 | 估算 |
|--------|------|----------|------|
| M1 | 工具面 v1（15 个只读+低危写）+ agent loop + 审计表 + WS 流式面板 | Agent 能回答"系统当前状态/待审多少"并完整触发一次审查 | ~1 周 |
| M2 | 写操作分级 + 人工确认通道 + 目标式任务（如"重审失败项"） | 完整跑通带写操作的多步任务，diff 可验收、破坏性操作被拦截 | ~1 周 |
| M3（X2/Z1 起步） | 误判分析 Agent：评测集回填 + 规则优化建议 + 回归报告 | 至少一条 Agent 建议被采纳且评测分提升 | ~1~2 周 |

---

## 八、风险与对策

| 风险 | 对策 |
|------|------|
| Agent 误操作生产数据 | 三级权限 + 破坏性人工确认 + diff 验收制 + 全量审计可回溯 |
| 工具层绕过 HTTP 权限 | 工具包装层强制走与 HTTP 等价的权限检查点（架构红线） |
| LLM 幻觉编造工具参数 | JSON 模式 + 参数 schema 校验 + 非法即报错回灌 |
| token 成本失控 | run 级 tokenUsage 落库（复用 workflowRunStep 同款字段）+ 步数熔断 + 按角色日配额 |
| 评测集偏差（历史数据不代表未来） | Z1 建议只做增量验证，不做全自动上线；置信区间过窄不提交 |

---

## 九、开放问题（开发前需拍板）

1. 工具面 v1 的 15 个工具清单是否照 §二 执行，还是有增删？
2. `agent` 角色是否允许普通 admin 用户创建自己的 Agent run（多用户并发 run 排队策略）？
3. M3 的评测集规模目标（建议先 200~500 条人工改判样本）？
