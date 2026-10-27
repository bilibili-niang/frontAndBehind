# AI 方向项目扩展探索

> 日期：2026-10-27
> 性质：方向性探索文档，非实施方案。每个方向若决定推进，需再单独立需求文档（`.docs/` 规范）。
> 用途：供后续慢慢阅读、筛选，决定新增哪些内容。

---

## 一、现有 AI 资产盘点（扩展的地基）

扩展应优先复用既有底座，避免重复造轮子。当前仓库已具备的 AI 相关能力：

| 资产 | 位置 | 现状与关键能力 |
|------|------|----------------|
| LLM 客户端适配器注册表 | `backend/apps/crossPlatformBackend/src/service/Llm/llmClient.ts` | 4 通道（StepFun / 智谱 GLM / 内网 LiteLLM / m3），支持流式 SSE（`llm_delta`）、JSON 输出模式、探活预检（`pingGateway`）、熔断（`LlmFatalError`） |
| AI 资源审查 | `service/Share/AiReviewService/` | 双引擎（code 纯规则零成本 / llm 计费），断点续跑（`aiReviewStatus IS NULL` 即候选），WS 实时进度推送 |
| LLM 编排工作流平台 | `service/Workflow/`（2026-10-19 上线） | 节点：llm / aiReview / aiReviewBatch / jsonExtract / mailSend / shareUpdate / panCrawlPersist / linkCheck / output 等；`workflowRunStep` 已记录 token 用量 |
| 元数据多源刮削 | `service/Share/MetaProvider/` + `MetaEnrichService/` | TMDB / Google Books / 豆瓣书籍 / bgm.tv / Steam / RAWG；LLM 兜底判定内容类型（`contentTypeSource=llm` 带置信度） |
| 百度 AI 搜索 Provider | `service/PanCrawl/search/baiduAiSearchProvider.ts` | OpenAI 兼容搜索摘要协议 |
| 条目自动匹配 / 内容判重 | `itemAutoMatch` / `contentDedup` job | LLM 判定语义重复变体标题 |
| 工具箱（攒点工具） | `frontApps/apps/admin/src/constants/tools.ts` | 109 工具全目录、波次发布机制（当前 wave 5）；**目前零 AI 类工具** |
| WS 实时通道 | `realtime/` | 事件键体系已含 `share-ai-review`、工作流 run 事件，前端 `realtimeClient.ts` 就绪 |
| 前端流式渲染基础 | admin（TSX） | 工作流面板已消费 `llm_delta` 逐字推送 |

---

## 二、扩展方向（按投入产出排序）

### 方向 1：C 端主航路 —— AI 简历域 ⭐ 优先级最高

**为什么**：产品定位「面向 C 端求职者」，resume 域 2026-10 刚完成大改版（A4 画布真分页/智能分页/模块组拖拽），却是全站 AI 渗透率最低的域。AI 与主业务重合度最高。

**候选功能**：

1. **简历诊断**：LLM 读 resume 结构化 JSON → 输出逐模块点评（量化建议、弱动词替换、关键词密度、排版问题），WS 流式输出到画布侧边面板。
2. **JD 匹配打分**：粘贴职位描述 → 逐模块匹配度评分 + 缺口关键词清单 + 补写建议。
3. **一键润色/改写**：按模块粒度生成改写 diff，用户逐条采纳/拒绝；采纳记录可用于后续 prompt 优化。
4. **面试题生成**：基于简历内容 + 目标岗位生成模拟面试题集（可挂在分享出来的简历页）。

**技术路径**：controller → service（复用 `llmClient.chat` / `chatStream`）→ 前端流式渲染。零新基建，主要工作量在前端交互（diff 预览、采纳流）。

**风险点**：C 端用户配额控制（防刷）；简历隐私数据是否出站调用第三方 LLM 需明确（建议通道用有数据不留存承诺的，或内网 LiteLLM）。

---

### 方向 2：语义搜索 —— share_item 嵌入检索

**为什么**：现有资源检索是关键词/标签维度；C 端「想看轻松的周末日剧」「类似最后生还者的游戏改编剧」这类自然语言需求无法命中。

**候选方案**：

- 入库/刮削（metaEnrich）时生成中文摘要 → 调 embedding API（智谱/硅基流动，成本低）→ 存 `share_item` 附属表。
- C 端搜索框支持自然语言查询：query embedding → 余弦相似度 → 混合关键词结果重排。
- 体量评估：share_item 约 3.5 万条级别，**无需引入向量数据库**——内存余弦或预计算落地页即可；超过 10 万条再考虑 pgvector / 专用库。

**依赖**：embedding provider 接入（llmClient 注册表模式可复刻一个 `embeddingClient.ts`）。

---

### 方向 3：工具箱 AI 波次（wave 6）—— 工程成本最低

**为什么**：「新增工具 = 建目录 + 注册表一行」的架构现成，AI 工具是天然的下一波；SEO 关键词覆盖也容易扩。

**候选工具**：AI 文案助手 / 翻译润色 / 名词解释 / 正则生成 / SQL 生成 / cron 表达式生成 / JSON 修复……

**技术路径**：

1. 后端新增通用 `/api/ai/chat` 端点（`jwtMust` + 匿名限流 + 复用 llmClient，prompt 模板按工具 key 固化在服务端防注入）。
2. 前端 `views/tools/ai-*/index.tsx` + 公共壳 `ToolPageShell`/`TransformPane` 不变。
3. `tools.ts` 注册 + `RELEASED_WAVE` 升 6。

**注意**：匿名工具页必须做频率限制（IP/指纹配额）；纯前端可做的（如正则生成后本地验证）尽量省 token。

---

### 方向 4：Workflow 编排平台补三块拼图

现有平台已能跑「抓取 → LLM 判重 → 入库 → 审查 → 邮件」链路，补齐后可用性大幅提升：

1. **RAG/知识库节点**：上传文档 → 切片 → embedding → 检索增强注入 prompt。邮件日报可从「数据汇总」升级为「数据 + AI 分析解读」。
2. **人工审批节点**：LLM 产出 → 暂停等待 → admin 在 WS 面板确认/修改 → 继续。事件键体系与 WS 通道现成。
3. **成本看板**：`workflowRunStep.tokenUsage` 已在记录，admin 侧加按 provider / 工作流 / 时间段聚合的用量页。计费通道（StepFun/GLM）可视化，防止超额无感知。

**附加**：工作流模板导出/导入（JSON），沉淀「AI 智能去重」「每周精选生成」等模板库。

---

### 方向 5：SEO 内容工厂

**为什么**：全站 SSG + 多源元数据已就绪；TMDB 等简介非原创内容，AI 生成的中文原创解读是真实 SEO 增量。

**候选**：

- 作品落地页「编辑推荐语」/「标签解读」段落：工作流平台批量生成 → 定时任务落库 → SSG 构建时读取 → 人工抽查队列（低置信度进待审）。
- 需遵守：生成内容落独立表并标注 `source=ai`，与人工内容区分；避免批量低质被判 farm。

---

### 方向 6：对外开放 —— MCP Server

**为什么**：把 Share 管理、Workflow 触发、审查进度查询包成 MCP server，即可在 Claude / DSH 等 agent 环境用自然语言直接管理（「把上周审查失败的 20 条重审一遍」）。

**路径**：适配器注册表模式反向使用——现有 controller 层能力映射为 MCP tool 定义；鉴权沿用 `Blade-Auth` token。工作量不大，主要在 tool schema 设计与权限收敛（只读为主先行）。

---

### 方向 7：治理与反哺（横切，不单独成产品）

- **评测集建设**：`aiReviewResult` 的人工修正记录（改判/复核）反哺为 prompt 回归测试集；code 与 llm 引擎结论差异行是天然样本。
- **博客/评论审核**：AiReview 的内容审查能力（黑名单预检、净化重审机制）推广到 blog/UGC 场景。
- **告警智能化**：alertCheck job 的告警文案由 LLM 归纳根因建议（邮件日报已聚合，下一步是解读）。

---

## 三、优先级结论

**方向 1（简历 AI）> 方向 2（语义搜索）> 方向 3（工具箱 AI 波次）**

| 判断维度 | 方向 1 | 方向 2 | 方向 3 |
|----------|--------|--------|--------|
| 与产品定位契合 | 最高（求职者主航路） | 高（C 端发现效率） | 低（泛工具） |
| 工程成本 | 中（前端交互为主） | 中（embedding 接入） | 最低 |
| 护城河 | 高 | 中高 | 低（易被抄） |
| 收益周期 | 中 | 中 | 快但浅 |

方向 4/5 适合作为工作流平台的持续迭代穿插进行；方向 6 属于锦上添花，随时可做。

---

## 四、企业应用方向补充（2026-10-27 追加）

> 企业向与 C 端向的本质差异：**有明确付费方、有私有化/内网部署诉求、重视审计与权限、按席位或用量付费**。
> 以下方向均基于既有底座推导，并标注当前架构的缺口。

### 企业现状缺口（先说清楚）

当前架构是单租户设计，做企业方向前需要补的企业级基建：

| 缺口 | 现状 | 补齐成本 |
|------|------|----------|
| 多租户 | 无租户概念，`roleMust('admin')` 全局角色 | 高（表加 tenant_id + 全链路隔离，建议趁早决策） |
| 企业 SSO | 仅账密登录，无 LDAP/OAuth/企业微信/钉钉登录 | 中（jwtMust 前挂 SSO 中间件） |
| 细粒度权限 | 无 permissionMust，仅 admin/guest 粗粒度 | 中（RBAC 点位已留） |
| 审计日志 | `app_log` 全级别落库已有，但无操作审计视图（谁改了什么） | 低（数据已有，缺查询面） |
| 私有化部署 | 生产是单机 webhook 部署 + CF Tunnel | 中（Docker Compose 一键包） |

### 方向 E1：企业知识库问答（RAG 中台）⭐ 企业向首选

**场景**：企业内部文档（制度/流程/产品手册/历史工单）→ 员工自然语言问答。HR/IT 自助答疑是企业 AI 落地率最高的场景。

**复用**：Workflow 平台补 RAG 节点（见方向 4）直接升级为独立产品；fileManagerServer 已有文件树体系可做文档源管理；`embeddingClient` 按方向 2 的模式接入。

**企业卖点**：答案带引用溯源（精确到文档段落）、权限感知（员工只搜到自己有权看的文档）、知识过期自动预警。

**体量**：企业文档通常 10 万切片级，MySQL 全量扫描不够，此时再引 pgvector 或 Qdrant（独立进程，不动现有栈）。

### 方向 E2：AI 审核中台（AiReviewService 产品化）

**场景**：把 Share 资源审查的双引擎（code 规则 + llm 语义）抽象成**通用内容审核 API**，卖给有 UGC 场景的企业（社区/评论/直播弹幕/商品描述）。

**复用**：黑名单预检、净化重审、熔断、断点续跑、人机协同（suspicious 交人工）这套机制已生产验证，是现成的审核中台内核；只需把「share 行」抽象为「待审内容项」。

**企业卖点**：规则引擎零成本兜底 + LLM 精判的分层计费模式（同行多为纯 LLM，成本劣势）；审计条目（rejectedWorks/droppedWorks 模式）满足企业合规留痕。

### 方向 E3：LLM 网关企业化（AI 中台入口）

**场景**：把 `llmClient` 适配器注册表升级为**企业统一 LLM 网关**——内部所有业务系统经由它调模型，统一鉴权/配额/计费/审计。

**复用**：适配器注册（stepfun/glm/litellm/m3 多通道）、探活、熔断、token 用量记录（workflowRunStep）全部现成。

**需补**：API Key 签发与配额表（按项目/团队）、按通道成本核算报表、prompt 模板中心（版本管理 + 评审）、敏感词出站过滤。

**定位**：不直接卖钱，但它是 E1/E2/E5 的地基，且能管住企业内 LLM 开支——这在企业采购决策里是显性价值。

### 方向 E4：HR/招聘企业版（简历 AI 的 B 端变现）

**场景**：方向 1（简历 AI）的天然企业化——批量简历解析入库 → 按 JD 批量匹配打分 → 筛选看板 → 面试题生成。招聘初筛是企业愿意付费的成熟场景。

**复用**：resume 域的结构化 JSON（解析已就绪）、JD 匹配打分逻辑与 C 端同核、工作流平台跑批量任务。

**需补**：简历批量上传（PDF/Word 解析，docx/pdf 解析库）、多租户（每家公司数据隔离，硬需求）、职位管理实体。

### 方向 E5：企业数据问答 / 报表 AI 解读

**场景**：邮件日报（mailReport job）的升级——业务数据自然语言问答（「上周新增资源多少、失败率为什么升高」）+ 报表 AI 归因解读，定时推送管理层。

**复用**：app_log/share/item 全域数据已在 MySQL；mailSend 节点已有 htmlVar（LLM 生成 HTML）模式；Text-to-SQL + 白名单表/schema 注入是成熟做法。

**风险**：Text-to-SQL 必须锁只读账号 + SQL 审计，防止自然语言注入生产写操作。

### 方向 E6：智能客服/工单系统

**场景**：企业客服机器人（知识库问答 + 工单创建路由）。E1 的直接衍生品——同一个 RAG 底座，加会话管理与人工转接。

**复用**：WS 实时通道、RAG 节点、审批节点（人工转接）。

**判断**：市场竞争最激烈（大众化方向），建议作为 E1 的增值模块而非独立产品。

### 企业向优先级结论

**E1（知识库问答）> E3（LLM 网关，作为地基同步做）> E4（招聘企业版）**

- E1 是企业 AI 采购的入口级产品，且与 Workflow RAG 节点是同一份工程；
- E3 建议与任意方向并行补齐——多通道管理+用量计费无论选哪条路都需要；
- E4 依赖多租户基建，若决心做企业方向，多租户是绕不开的第一刀；
- E2 适合有内容审核行业资源时再启动。

### 附录 A：企业向 TOP3 落地拆解（供评估粒度参考）

> 粒度为方案草图，非最终设计；立项后按 `.docs/` 规范单独立需求文档细化。

#### A1. E1 企业知识库问答 —— 落地拆解

**表结构（新增 4 张）**：

| 表 | 关键字段 | 说明 |
|----|----------|------|
| `kb_space`（知识空间） | id / name / tenantId / embeddingProvider | 一企业一空间起步，字段预留 tenantId |
| `kb_document` | id / spaceId / name / sourceType(file/url/manual) / status | 文档源管理，复用 fileManager 文件树做 file 类型 |
| `kb_chunk` | id / documentId / seq / content / embedding(JSON) / tokenCount | 切片；embedding 先 JSON 列存储，超 10 万条再迁 pgvector |
| `kb_qa_log` | id / spaceId / question / answer / citedChunkIds / userId / latencyMs | 溯源 + 效果回归样本 |

**接口（约 6 个）**：空间 CRUD、文档上传（解析→切片→embedding 异步任务，复用 BaseJob 模式建 `kbIngest.job`）、问答（SSE 流式，答案流 + 引用块分离下发）、命中测试（调参用）。

**前端**：admin 侧知识库管理页（文档列表/切分预览/索引状态）；问答组件做成可嵌入 Widget（后续 E6 客服复用）。

**关键决策点**：切片策略（512 token 重叠 10% 起步）、rerank 是否引入（一期不做，纯向量 top-k + 时间衰减）、权限过滤在检索前（chunk 带权限标签）而非检索后。

**工作量估算**：后端 5~7 天（含 embeddingClient 注册表化 1 天）、前端 3~4 天、联调验证 2 天。

#### A2. E3 LLM 网关企业化 —— 落地拆解

**表结构（新增 2 张）**：

| 表 | 关键字段 | 说明 |
|----|----------|------|
| `llm_api_key` | id / name / keyHash / quotas(每日 token/调用) / allowedProviders / ownerId / revokedAt | 签发即记录，key 只存哈希 |
| `llm_usage` | id / keyId / provider / model / promptTokens / completionTokens / costUsd / bizTag | 从 workflowRunStep 同款字段泛化；bizTag 标记来源业务 |

**改造点**：`llmClient.ts` 的 `chat()` 入口加 usage 埋点（适配器层统一记，业务方零改动）；新增 `/api/ai-gateway/v1/chat/completions`（OpenAI 兼容协议对外，内部任意系统 SDK 零成本接入）；配额中间件在 jwtMust 后挂。

**前端**：admin 用量看板（按 key/provider/日聚合，复用现有图表组件）、key 管理页、成本单价配置（走 `cron_config` KV，遵循单一数据源规范）。

**工作量估算**：后端 3~4 天、前端 2~3 天。**建议作为 E1 立项的第一批任务先做**——知识库问答的调用直接走网关，用量从一开始就可核算。

#### A3. E4 招聘企业版 —— 落地拆解

**表结构（新增 3 张）**：

| 表 | 关键字段 | 说明 |
|----|----------|------|
| `hr_job` | id / title / jdText / requirements(JSON) / tenantId | JD 解析后的结构化要求 |
| `hr_resume` | id / tenantId / parsedJson / fileUrl / sourceStatus | resume 域解析核复用，存原始+结构化 |
| `hr_match` | id / resumeId / jobId / score / dimensionScores(JSON) / gaps(JSON) / aiStatus | 匹配结果，gaps 即缺口关键词清单 |

**接口**：简历批量上传（docx/pdf 解析→既有 resume 解析核）、JD 录入 + 结构化、批量匹配（工作流 aiReviewBatch 模式复刻：互斥锁+断点续跑+WS 进度）、筛选看板聚合接口。

**前端**：职位管理、简历库（复用 SearchTable 批量操作上限 500 的既有优化）、匹配看板（按分数分箱 + 缺口热力）。

**前置依赖**：多租户方案必须先定（E4 是硬隔离需求）；建议先读 A4。

**工作量估算**：多租户基建另计；业务本体后端 6~8 天、前端 5~7 天（解析核若需适配 PDF 版式 +2~3 天）。

#### A4. 多租户方案速览（E4/E1 企业化的前置决策）

| 方案 | 做法 | 适合 | 对本仓的侵入度 |
|------|------|------|----------------|
| 独立库 | 每租户一套 MySQL schema | 大客户、强隔离合规 | 低（Sequelize 连接池切换），运维成本随客户数增长 |
| 共库租户列 | 业务表加 `tenant_id` + repository 层自动注入 where | 中小客户 SaaS | **高**（所有 repository/查询要过一遍，越早做代价越小） |
| 共库 schema 隔离 | MySQL database-per-tenant | 折中 | 中 |

**建议**：若企业方向立项，一期用「独立部署实例」（现有 webhook 部署链路本来就支持多实例），**代码层只预留 tenantId 字段不启用**；等客户数上来再上共库方案。这是侵入最小、不阻塞当下开发的路线。

#### A5. 企业向一期组合建议

若决定启动企业方向，建议一期打包为「**E3 网关 + E1 知识库**」：

1. E3 先行（约 1 周）→ 网关可独立演示、管住 LLM 开支；
2. E1 跟进（约 2 周）→ 问答底座直接跑在网关上，用量真实可见；
3. 演示故事完整：「企业接入统一 AI 网关 → 上传内部文档 → 员工即问即答带溯源」；
4. E4/E2/E5 视一期反馈决定，多租户按 A4 的「独立实例预留字段」路线走，不阻塞。

## 五、下一步建议

1. 从本档挑选 1~2 个方向，单独立需求文档（`.docs/` 规范，含表结构/接口/页面/工作量）。
2. 确定后可用 `superutils-orchestrator` 启动前后端并行开发。
3. 若先做简历 AI，需同步决策隐私策略（数据出站通道选择）与 C 端配额方案。
