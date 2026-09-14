# AI 资源审查脚本

## 脚本是干什么的

按 `.docs/09-14/AI资源审查需求.md` 实现的**本地临时脚本**（公司内网运行，不在服务器跑）：批量读取线上库 `share` 表资源，调用内网 LiteLLM 网关的 **MiniMax-M3** 对每条资源完成三项审查，结果写回 share 表三个新列 + 本地 jsonl 明细日志。

| 审查项 | 判断依据 | 输出 |
|--------|---------|------|
| 分类识别 | 文件树扩展名/目录结构 ＞ 目录名 ＞ 标题 | category（限 shareCategory 现有 slug 枚举）+ 置信度 + 证据 |
| 匹配校验 | 文件树 vs tmdbMeta（仅影视有绑定才审） | match/mismatch/uncertain + 证据链 + mismatch 时推测正确作品 |
| 违法审查 | 文件名/目录命中红线类目 | legal/illegal/suspicious + 类目 + 证据（**盗版不算违法，边界写死在 prompt**） |
| **作品清单识别** | 目录/文件名中的作品名、年份、季集编号、大小（人类整理者视角） | works 数组：每作品 {title, kind, evidence, sizeHint}；Season/Sxx 归并同一部剧；单作品资源 works=1 |

**作品清单 + 完整 TMDB 元数据**：works 每项经 `TmdbMetaService.enrichByTitle`（纯查询无落库副作用）展开为**完整 TMDB 元数据**（字段对齐 `TmdbMetaColumn`：tmdbId/title/originalTitle/releaseDate/year/posterPath/backdropPath/overview/voteAverage/genres/notFound），并保留识别上下文 `aiTitle/evidence/sizeHint`；TMDB 未命中的项保留 notFound 标记。两个关键坑（实测踩过）：
- AI title 带的 `(年份)` 后缀会大幅拉低 TMDB 搜索命中率（cleanTitle 不剥年份括号），富化前先剥
- works 按 tmdbId 去重（AI 偶发同片多项）；worksCount 在去重后重算

works 数据即为未来合集拆分（方案 B）的迁移数据源。

## 怎么运行

```bash
cd backend/apps/crossPlatformBackend
npx tsx --tsconfig tsconfig.json ../../../.temp/share-ai-review/review.mts [选项]
```

| 选项 | 默认 | 说明 |
|------|------|------|
| `--limit N` | 50 | 一次最多审多少条；`--limit 0` 不限 |
| `--ids a,b,c` | 无 | 指定 share id 逐条审 |
| `--no-apply` | （默认处置） | **AI 审查默认带处置**（用户拍板 2026-09-14）；`--no-apply` 才是只标记 |
| `--all` | 关 | 重审全部（默认跳过 aiReviewStatus 已有的行=断点续跑） |
| `--interval ms` | 1000 | 条间隔 |

**断点双保险**：库内 `aiReviewStatus` 过滤 + 本地固定清单 `reviewed-ids.txt`（每行 `<id> <状态>`，审一条追加一条）；两者都命中的才跳过。全量放量命令：`--limit 0`（新入库资源每轮自动补审）。

## 自动处置语义（仅 --apply 时）

| 状态 | 判定条件 | --apply 动作 |
|------|---------|-------------|
| `offline_illegal` | legal=illegal 且置信度 ≥ 0.85 | share.status → 1（下架） |
| `unbound` | match=mismatch 且置信度 ≥ 0.85 且非 manualMatch | **仅标记**——AI 永不改 tmdbMeta，修正走人工 MetaMatchService 重绑 |
| `suspicious` | 低置信 mismatch / uncertain / 擦边 | 仅标记（人工看汇总清单） |
| `passed` | 三项全过 | 仅标记 |
| 分类修正 | category 非 other 且置信度 ≥ 0.8 | categoryId → 对应分类 id |

**字段写入边界（重要）**：AI 审查只写 `aiReviewStatus / aiReviewResult / aiReviewedAt` 三列；`--apply` 额外只允许动 `status`（下架）与 `categoryId`。**tmdbMeta 永不写**——服务器爬取管线正在持续入库并富化该字段，AI 只读它做匹配比对，两者并发互不干扰（写入字段完全不相交）。

阈值常量在 `review.mts` 顶部（`TH_*`）。

## 数据落点

- **share 表 3 列**（脚本启动幂等补列，`queryInterface.addColumn`，**未改动项目模型定义**；sync alter 不删列，已注册表上的手工列安全）：
  - `aiReviewStatus` STRING(32)：passed / offline_illegal / unbound / suspicious / failed
  - `aiReviewResult` JSON：三项结论 + 置信度 + 证据链
  - `aiReviewedAt` DATE
- **本地明细日志**：脚本目录 `review-log-<时间戳>.jsonl`（含 AI 原始结论、token 用量、耗时）
- 汇总报告跑完打印；待人工清单 SQL：`SELECT * FROM share WHERE aiReviewStatus IN ('offline_illegal','suspicious','unbound')`

## LLM 通道（双通道，env `AI_REVIEW_PROVIDER=stepfun|litellm` 切换）

### stepfun（家里外网用，默认——有 key 即自动选中）

- Step Plan 订阅端点 `https://api.stepfun.com/step_plan/v1/chat/completions`（**OpenAI 兼容协议**，HTTPS 直连，无需代理）
- 订阅账号 Mini Plan（有效期至 2026-09-29），可用模型：`step-3.7-flash`（默认）/ `step-3.5-flash` / `step-3.5-flash-2603` / `step-router-v1` 等，以订阅页「可用模型」为准
- 专用 key「share-ai-review」内置于 `llmClient.mts`（env `AI_REVIEW_STEPFUN_KEY` 可覆盖）
- ⚠️ 密钥页面行内两个按钮 = 编辑名称 / **查看（删除确认弹窗里显示完整 key）**，查看时千万别点删除

### litellm（公司内网用）

- 内网 LiteLLM 网关 `http://172.21.103.57:4000/v1/messages`，**Anthropic messages 协议**
- **必须走公司代理 `http://172.21.101.102:8050`**（直连超时）；脚本内 `http.request` 绝对 URL 方式转发，零依赖
- 模型名 `MiniMax-M3`（**不能带 `[1m]`**，否则 403）；key 为网关虚拟 key（可用 env `AI_REVIEW_API_KEY` 等覆盖，默认值内置于 llmClient.mts）

## 服务端化（2026-09-14 深夜已收编进项目）

审查逻辑已全部进 backend 正式分层，**本目录脚本保留作手动备用通道**（两者断点语义一致，可交替使用）：

- 服务：`backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/`（index.ts 主流程+黑名单+采样+富化 / llmClient.ts 双通道 / prompts.ts 提示词）
- 定时任务：`src/cron/jobs/aiReview.job.ts`，type=`aiReview` 已注册 jobRegistry——管理页「定时任务」→ 新建任务 → 类型选「AI 资源审查」，支持 cron/interval/once 任意调度与「立即执行」
- 任务配置项：`limit`（条数上限，0=不限）/ `apply`（自动处置）/ `intervalMs`（条间隔）/ `ids`（逗号分隔定向重审，含已审行）
- 进度：WS `share:ai-review:<runId>:progress|finished`；整轮汇总写 cron_log
- 断点语义服务端化后不变：候选集 = status=0 且 aiReviewStatus IS NULL；**failed 行不自动重试**，重审先 `UPDATE share SET aiReviewStatus=NULL WHERE aiReviewStatus='failed'`
- `MAX_TOKENS=8000`（2026-09-14 实测：4000 会被大合集资源的推理耗尽 → content 空 → 整条 failed；本目录 llmClient.mts 已同步）
- 环境变量：`AI_REVIEW_PROVIDER / AI_REVIEW_STEPFUN_KEY / AI_REVIEW_MODEL` 已入 backend `.env` 与 `.env.development`

## 维护说明

- fileTree 采样规则：目录全量 + 200 行上限 + 深度 8（`sampleTree`）；大树截断会在 prompt 里告知 AI
- prompt 与 JSON schema 在 `prompts.mts`；注入防护（数据段标注不可信）不要删
- 403/401 触发 `LlmFatalError` 熔断整轮停止（额度/权限问题跑下去无意义）
- 后续服务端化（入库自动审查 + 管理端 UI）时：把 3 列补进 `src/schema/share/Share.ts` 模型定义 + 日志落库
