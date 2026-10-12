# night-marathon 夜间本地加速马拉松（2026-10-13）

## 是干什么的

2026-10-13 凌晨用户指令「本地也加速构建，一直到早上九点，把所有未构建/时间过于久的资源文件树构建一下，还有 ai 识别」的执行脚本。两个独立进程并行：

1. `tree-marathon.ts` — 本地补树 worker 的 ts-node 移植版（原 `.temp/local-tree-worker/local-worker.mts` 是 tsx 跑不了 ORM 装饰器，本版按 tg-listener 配方改 `ts-node --transpile-only` + module-alias + addModels）。noTree 优先（余量 >20 才走，防顽固残行饿死 stale 队列），捞空转 stale 旧树重探；`--deadline "YYYY-MM-DD HH:mm"` 到点自动收工释放 `cron_job.status`。
2. `ai-review-marathon.ts` — aiReviewService **code 引擎**（纯规则零 LLM 成本）循环跑批到 deadline：分类识别/匹配校验/黑名单违法审查/作品识别 + TMDB 富化 + share_item 双写。

## 当晚战果

- code 引擎全量审查 20349 条（90 分钟，~200 条/分），分布 passed ~16k / unbound ~6k / suspicious 138 / offline_illegal 32
- 会话代理（ZCode 本人）人工精审：32 条下架中 30 条为关键词误杀（有声小说章节名、"军火/色情"子串、主流影视名）已恢复上架；138 条 suspicious 判 111 条 passed（小树无法佐证但标题即作品名），27 条真存疑维持人工
- 标题拼音首字母前缀污染（TG 频道格式）：剥离 1904 条（以 tmdbMeta.title 佐证，X战警类天然不受影响）
- unbound 根因实为**广告壳资源**：文件树全是「手机APP端保存领1T gogopanso点com」推广文件，与标题无关——unbound 判定正确

## 顺带修的 bug（已提交）

`AiReviewService/index.ts` code 引擎路径残留 `categories` 变量引用（c5f7c735 分类退役漏删）——**自 09-29 起 code 引擎全量报错**，累计 2950 条被误标 failed（当晚已重置重审）。

## 跑法

```bash
cd backend/apps/crossPlatformBackend
npx ts-node --transpile-only ../../../.temp/night-marathon/tree-marathon.ts --concurrency 6 --poll-minutes 5 --deadline "2026-10-13 08:50:00"
npx ts-node --transpile-only ../../../.temp/night-marathon/ai-review-marathon.ts --batch 300 --concurrency 4 --deadline "2026-10-13 08:50:00"
```

注意：脚本放在 app 根目录外的 `.temp` 原地跑过一次没问题（与 tg-listener 的「复制到 app 根目录」教训不同，这两个脚本不直接 INSERT 模型行，服务层写库自洽）；强杀后跑 `.temp/local-tree-worker/reset-status.mts` 释放 treeRefresh 状态位。
