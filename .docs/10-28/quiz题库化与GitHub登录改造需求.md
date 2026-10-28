# quiz 题库化与 GitHub 登录改造需求

> 日期：2026-10-28 ｜ 作者：icestone + AI ｜ 状态：已实施
> 背景：用户反馈「每次出题都重新生成非常浪费 token」+「登录弹窗加 GitHub 登录入口」+「完成后正式环境自测」

---

## 1. 题库化改造（出题零 token）

### 设计变更

| 项 | 旧（2026-10-28 早） | 新 |
|----|---------------------|-----|
| 出题方式 | start 时 LLM 同步整卷生成（~30s/次，消耗 token） | 题库 `quiz_question_bank` 按主题随机抽 10 题（秒回，零 LLM） |
| 交互 | AI 逐题出题 → 逐题作答（每题等 10~20s） | **整卷一次性呈现 10 道选择题**，逐题单选勾选，全部答完「提交答案」 |
| 分析 | 题目+答案传 AI（保留不变） | 同左 |

### 实现

- **新表 `quiz_question_bank`**（已注册 config/db）：theme（persona/character/love 三分类）/ question / optionsJson（4 选项）/ enabled；目标 1000 题（334/334/332）由种子脚本 `.temp/quiz-bank-seed/` 用 glm 分批预生成入库。
- **start 改抽题**：`WHERE theme=? AND enabled ORDER BY RAND() LIMIT 10`，题库不足显式报错；响应协议不变（questions 整卷返回），前端零适配。
- **提交改批量**：新接口 `POST /:id/answers`（answers 数组一次性提交，数量/重复/越界逐条校验）；旧 next/answer 单题接口删除（契约切换，无兼容代码）。
- **限额语义调整**：出题零成本后，每日 50 次总限额迁移到 **analyze**（唯一 LLM 消耗点：题目+用户选择传 AI 出报告）；超限 429「今日分析额度已用完（50/50）」，跨天归零（北京墙钟）。
- **失败日志**：analyze 重试与最终失败落 app_log（2026-10-27 出题事故排障痛点）。

## 2. GitHub 登录（OAuth）

- 流程：登录弹窗「使用 GitHub 登录」按钮 → `GET /api/auth/github`（302 GitHub authorize，state 防.csrf）→ GitHub 回调 `GET /api/auth/github/callback` → code 换 access_token → 拉 GitHub 用户 → 映射本地 User（`gh_<login>` 前缀，首次自动建号，随机密码不可走密码登录）→ jwtEncryption 签发本地 token → **一次性 ticket** → 302 前端 `/auth/github-callback?ticket=` → 前端 `GET /api/auth/github/exchange` 换 token+userInfo → `setAuth`（Blade-Auth + USER_INFO）→ 跳首页。
- **配置单一数据源**：cron_config key `github_oauth` = `{"clientId":"…","clientSecret":"…","frontendBase":"https://www.fight4beauty.com/pkg-admin"}`。未配置时 `/api/auth/github/config` 返回 `{enabled:false}`，登录弹窗隐藏 GitHub 按钮。
- **待用户提供**：GitHub OAuth App 的 clientId/clientSecret（GitHub → Settings → Developer settings → OAuth Apps → New OAuth App：Homepage URL 填前端地址，Authorization callback URL 填 `https://api.fight4beauty.com/api/auth/github/callback`）。配置入库后登录按钮自动出现。

## 3. 自测结果

- 后端单测 8/8（extractJson 容错回归）；API 全链路 11/11（题库抽题/批量提交/数量不完整与重复拒绝/analyze 幂等/404/400/限频 429）
- 浏览器 375px：整卷呈现、逐题勾选选中态、恢复 banner、暗色模式全过
- 出题耗时对比：逐题模式全卷 ~2.5 分钟 → 题库抽题秒回

## 4. 部署清单

1. push → webhook 部署（题库表由 initDatabase 自动建）
2. 题库种子生产补跑或直接使用本地已生成的生产库数据（种子直写生产库 admin_project——本地 dev 与生产共库，无需重复生成）
3. GitHub OAuth：待用户提供 clientId/clientSecret 后入库 cron_config 即生效
