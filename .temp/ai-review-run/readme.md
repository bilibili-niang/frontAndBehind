# ai-review-run

AI 资源审查**全量跑批**临时脚本：对剩余全部未审资源分批审查，逐条实时输出日志。

## 背景

2026-09-15 用户需求：临时脚本调用 AiReviewService 审查剩余未审资源（m3 通道），实时日志便于查看；
配合当日新上的小树复检逻辑（<10M 重探测 → AI 判定全空/无效 → Share 模型软删）。

## 用法（在 backend/apps/crossPlatformBackend 目录下）

```bash
# 直接跑（console 实时输出）
../../node_modules/.bin/tsx ../../../.temp/ai-review-run/run.mts

# 落日志文件（实时 tee，Ctrl+C 随停——重跑自动断点续跑，已审不再审）
../../node_modules/.bin/tsx ../../../.temp/ai-review-run/run.mts 2>&1 | tee ../../../.temp/ai-review-run/run.log

# 自定义批大小
BATCH=20 ../../node_modules/.bin/tsx ../../../.temp/ai-review-run/run.mts
```

## 行为

- 通道 `m3`（内网 MiniMax-M3 免费）；LLM 探活预检失败直接退出
- 每轮 `runBatch({ limit: 50, apply: true })`：高置信违法下架 + 分类修正 + 小树空资源删除（软删可恢复）
- 每轮打印剩余待审数与累计状态分布；熔断（额度/权限）或 0 条但有剩余（防死循环）自动停
- 全量约 2800 条 × ~9s/条 ≈ 7 小时，随时中断续跑

## 日志怎么看

- `[AiReview] [n/total] <状态> <标题> cat=… match=… legal=… works=…` — 单条审查结论
- `[AiReview] 小树重探测修复（x→y）…` — <10M 重探测后树修复，用新树审查
- `[AiReview] 小树判定全空，删除（软删可恢复…）…` — 全空资源已软删
- `[AiReview] 黑名单下架（…）` — 内容黑名单命中直接下架

## 相关

- 服务逻辑：`src/service/Share/AiReviewService/`（index.ts 小树复检 / tinyTree.ts 纯逻辑）
- 验证探针：`.temp/m3-probe/`（tiny-e2e 四分支真实验证记录见同目录 readme）
