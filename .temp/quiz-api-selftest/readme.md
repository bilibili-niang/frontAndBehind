# quiz-api-selftest

AiQuiz 后端 API 全链路自测脚本（本地 dev 3279，2026-10-28 功能自测轮）。

## 用法

```bash
# dev 后端在跑（pnpm adminBackend:dev，3279）的前提下：
node .temp/quiz-api-selftest/run.mjs
```

## 覆盖面

1. start 创建会话（昵称、32hex id/token）
2. 伪造凭证 / 坏 id → 404
3. 完整 10 题 next+answer（每题 4 选项断言）
4. answer 同 index 幂等覆盖
5. analyze 出报告（≥3 维度 + title + summary）+ 重复 analyze 幂等
6. detail 刷新恢复链路（questions/answers/analysis 完整）
7. 未知主题 / 选项越界 → 400
8. start IP 限频 60s/5 次 → 第 6 次 429

注意：跑一次消耗每日限额 10 次（全站 50 次口径）；LLM 出题真实调用 glm，全脚本约 2~3 分钟。
