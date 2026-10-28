# quiz-bank-seed

Quiz 题库种子生成脚本（2026-10-28 题库化改造）：glm 分批生成四选一情境题入 `quiz_question_bank` 表。

## 跑法

```bash
cd backend/apps/crossPlatformBackend
npx cross-env NODE_ENV=development dotenv -e .env.development -- tsx P:/frontAndBehind/.temp/quiz-bank-seed/seed.mts
```

## 说明

- 目标每主题 334/334/332（总 1000 题），BATCH=12/批，断点续跑（达标主题自动跳过）
- 查重：题干同主题完全一致即跳过；失败批次 8s 后继续（单批失败不中断）
- 走 glm 通道（quiz 钉定通道），每批 maxTokens 5000

## 现状

2026-10-28 首次全量生成台账见执行记录（后台跑约 30~60 分钟）。
