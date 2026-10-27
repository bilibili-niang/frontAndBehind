# AI 个性人物分析出题答题功能需求

> 日期：2026-10-27
> 状态：已确认（用户已确认 4 项关键决策）
> 关联：攒点工具箱（`.docs/09-15/时间计算器与工具箱模块需求.md`）

## 1. 背景

攒点工具箱现有 109 个工具全部为本地转换类（纯函数内核），零 AI 类工具。本项目后端已有生产验证的 LLM 客户端（`service/Llm/llmClient.ts`，GLM/StepFun 通道），具备落地 AI 互动工具的全部条件。个性/人物分析类测试是 C 端高传播、高停留时长的内容形态，作为工具箱第一个 AI 工具既验证「AI 工具」品类的技术链路（出题→答题→分析→留存），也为后续 AI 工具波次探路。

## 2. 目标

1. 上线工具箱首个 AI 互动工具：用户选主题 → AI 逐题出题（出一条展示一条）→ 答题 → 提交后 AI 分析出结果；
2. 每次完整答题过程（主题/题目/答案/分析结果）落库，后台可查询展示；
3. 全程匿名可玩，无需登录；移动端与暗色模式完整适配。

## 3. 范围

### 包含

- 后端：`ai_quiz` 表 + 会话式接口（开始/逐题出题/答题/分析/详情）+ 后台记录列表/详情接口
- 前端（C 端）：工具页 `views/tools/ai-persona-quiz/index.tsx`，注册进 `tools.ts`（wave 6，`RELEASED_WAVE` 升至 6）
- 后台：答题记录管理页（列表 + 详情弹窗）

### 不包含

- 分享海报生成、结果页图片导出
- 登录账号维度的历史记录同步（匿名会话即记录）
- 题库缓存/人工题库（全部实时 AI 生成）

### 后续

- 多主题扩展（主题注册表化）、结果分享海报、登录用户历史记录

## 4. 用户故事

- 作为 访客，我想要 选择一个测试主题（如 MBTI 性格向 / 人物人格分析向 / 恋爱人格向），以便 开始一场个性分析测试
- 作为 访客，我想要 看到 AI 逐题生成并即时展示题目（选择题），以便 无需等待全部生成即可开始作答
- 作为 访客，我想要 答完全部题目后提交并收到 AI 的个性化分析结果，以便 获得结论并截图分享
- 作为 管理员，我想要 在后台查看所有答题记录（主题/题目/答案/分析），以便 了解使用情况与内容质量

## 5. UI/UX

### C 端工具页（三阶段状态机）

1. **选择阶段**：主题卡片（3 个主题起步：性格分析 / 人物人格分析 / 恋爱人格），说明题目数量（10 题）与耗时；
2. **答题阶段**：单题展示（题干 + 4 选项），顶部进度条（n/10）；下一题生成中显示 skeleton + 「AI 正在出题…」；支持返回上一题修改答案（已答缓存本地）；
3. **结果阶段**：AI 分析结果（结构化：人格类型标题 + 维度评分条 + 逐维度解读段落），底部「再测一次」。

### 后台管理页

- 列表：时间/主题/题数/状态/耗时/nickname，详情弹窗展示完整题目+答案+分析。

### 边界状态

- 出题失败：toast + 重试按钮；分析失败：保留答案，可重试分析
- 会话过期/非法 id：引导回选择阶段

## 6. API 契约

响应统一 `{ code, success, msg, data }`（`ctxBody`）；列表 `data.records/total/current/size`。

| Method | Path | 用途 | 鉴权 |
|--------|------|------|------|
| POST | `/api/ai-quiz/start` | 创建会话 `{theme, nickname?}` → `{id, theme, questionCount}` | 匿名（限频） |
| POST | `/api/ai-quiz/:id/next` | 生成下一题 → `{index, total, question, options[4]}`；`index===total` 表示出题完成 | 匿名（限频） |
| POST | `/api/ai-quiz/:id/answer` | 提交答案 `{index, choice}` → `{nextReady:true}` 或 `{finished:true}` | 匿名 |
| POST | `/api/ai-quiz/:id/analyze` | 触发 AI 分析（LLM，耗时 5~20s）→ 结构化结果 | 匿名 |
| GET | `/api/ai-quiz/:id` | 会话详情（结果页刷新恢复） | 匿名（ownerToken 校验） |
| GET | `/api/ai-quiz/list` | 后台记录列表（分页+主题/状态筛选） | jwtMust + roleMust('admin') |
| GET | `/api/ai-quiz/detail/:id` | 后台记录完整详情 | jwtMust + roleMust('admin') |

安全设计：`start` 返回 `ownerToken`（随机串），匿名侧后续操作带 `ownerToken` 头校验归属，防遍历他人会话；`analyze/next` 服务端限频（同 IP 每分钟 N 次），LLM 成本防刷。

## 7. 数据模型

```sql
CREATE TABLE ai_quiz (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  theme VARCHAR(32) NOT NULL COMMENT '主题 key：persona/character/love',
  nickname VARCHAR(32) DEFAULT NULL,
  owner_token CHAR(32) NOT NULL COMMENT '匿名归属令牌',
  status VARCHAR(16) NOT NULL DEFAULT 'questioning' COMMENT 'questioning/answered/analyzed/failed',
  question_count INT NOT NULL DEFAULT 10,
  questions_json JSON DEFAULT NULL COMMENT '已生成题目[{index,question,options}]',
  answers_json JSON DEFAULT NULL COMMENT '答案[{index,choice,text}]',
  analysis JSON DEFAULT NULL COMMENT '分析结果{title,dimensions[],summary}',
  llm_provider VARCHAR(16) DEFAULT NULL,
  duration_ms INT DEFAULT NULL COMMENT 'start→analyze 总耗时',
  createdAt / updatedAt DATETIME
);
CREATE INDEX idx_ai_quiz_created ON ai_quiz(createdAt);
CREATE INDEX idx_ai_quiz_theme_status ON ai_quiz(theme, status);
```

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| LLM 出题超时/失败 | 单题重试 1 次，仍失败返回错误，前端可重试（已生成题目不丢） |
| 重复调 next（并发） | 服务端按 questions_json 当前长度幂等返回 |
| answer 越界/重复提交 | 幂等覆盖同 index 答案 |
| analyze 在未答完时调用 | 返回业务错误 |
| IP 高频调用 | 限频中间件，429 语义（code 非 0 + msg） |
| LLM 通道不可达 | 启动探活复用 `pingGateway`，不可达时工具页显示「AI 服务繁忙」 |
| 刷新页面 | 凭 id + ownerToken 恢复进行中会话或已出结果 |

## 9. 风险与应对

| 风险 | 应对 |
|------|------|
| 匿名接口被刷产生 LLM 费用 | IP 限频 + 每会话题数上限 10 + analyze 每会话仅一次成功 |
| LLM 输出不稳定（JSON 解析失败） | 复用 AiReviewService 的「解析失败整条重试一次」经验；prompt 强约束 JSON schema |
| 生成慢（单题 2~5s） | skeleton + 渐进展示（需求本身即逐题出）；后续可优化为 SSE 流式 |
| 兼容性 | 移动端断点 768 适配；暗色模式走 CSS 变量体系；不使用新 API（无 WebGPU 等），ES2017 目标与站点一致 |
| 内容安全 | 出题/分析 prompt 注入项目内容黑名单预检关键词，命中即拒绝；后台列表可见全部产出可巡检 |

## 10. 验收标准

- [ ] 游客不登录可完成「选主题 → 逐题答题 → 提交 → 看分析结果」全流程
- [ ] 题目逐条生成、逐条展示（出一条显示一条）
- [ ] 每次会话在 `ai_quiz` 表落库，后台列表/详情页可查
- [ ] 匿名接口具备 ownerToken 归属校验与 IP 限频
- [ ] 移动端（<768）与暗色模式显示正常
- [ ] 出题/分析失败有重试路径，已答内容不丢失
