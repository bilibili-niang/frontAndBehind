# m3-probe

AI 审查 LLM 适配器（2026-09-15 重构）的真实链路探针。

## 背景

`AiReviewService/llmClient.ts` 由双通道 if/else 重构为适配器注册表（stepfun / litellm / m3），`.env.development` 切 `AI_REVIEW_PROVIDER=m3`（内网 MiniMax-M3 免费）。本目录脚本逐步自测真实链路。

## probe.mts —— 适配器全链路探针（只读，不碰库）

验证：适配器解析（m3 → MiniMax-M3）→ `pingGateway` 探活 → 一次真实 `chat` 回显。

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/m3-probe/probe.mts
```

2026-09-15 实测：探活 OK，`HELLO-M3-PROBE` 正确回显，usage 为 Anthropic 协议格式。

## e2e-batch.mts —— 端到端增量审查验证（写 aiReview 三列，apply=false 不下架）

验证「已审不再审」：跑前查待审数 → `runBatch({ limit: 2, apply: false })` → 跑后再查，
断言待审数减少、已审行带 aiReviewStatus、重跑候选集不含已审行。

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/m3-probe/e2e-batch.mts
```

⚠️ 本地 .env.development 连的是**远程生产库**，运行会真实写 2 行 aiReview 列（审查结果，可重跑覆盖语义为跳过）。

## tiny-e2e.mts —— 小树复检真实链路验证（2026-09-15 新增）

按查询或 ID 前缀选一条资源走 `runBatch`，打印跑前/跑后 fileTree 与状态，验证小树复检各分支。
`APPLY=1` 允许真实删除（软删可恢复）；`LT=<bytes>` 控制候选阈值；`ID=<前缀>` 定向指定。

```bash
cd backend/apps/crossPlatformBackend
APPLY=0 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/tiny-e2e.mts          # 只读
ID=5e363ec7 APPLY=1 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/tiny-e2e.mts  # 定向+允许删除
```

实测四分支记录（2026-09-15）：
- reprobe→judge→review：月光骑士（QUARK 5.4MB）重探测更新树，AI 判定非全空（conf=0.95）正常审查 passed
- known=false→review：原神（totalSize=null 425 文件无大小信息）保守跳过重探测直接审查
- delete：弱小英雄（QUARK totalSize=0 单空目录）重探测仍空 → AI 判定全空 → aiReviewStatus=deleted_invalid + 软删（deletedAt 置位）
- 顺带实锤：MySQL JSON 路径 `totalSize < n` 会捞出 JSON null 行（`<> null` 条件拦不住），靠 computeTreeBytes 的 known=false 兜底不误处置

## find-empty-tree.mts —— 空树资源排查

查 status=0 且 totalSize 极小（默认 <1KB，含 0）的资源，打印树内文件 size 样本，用于定位全空候选。

```bash
LT=1024 ../../node_modules/.bin/tsx ../../../.temp/m3-probe/find-empty-tree.mts
```

实测：找到成批 totalSize=0 单文件空资源（弱小英雄/良医/赤裸狂奔/以柔克刚 316B/Bargain 297B 等）。


## concurrency-probe.mts —— 并发上限压测（2026-09-15 新增）

实测 m3 网关并发上限：审查同量级负载（长 system + 结构化输出），每档 2 轮样本，
判定看「单条摊薄时间」是否随并发下降（吞吐收益），而非绝对 RTT（探活类轻请求会失真）。

```bash
cd backend/apps/crossPlatformBackend
../../node_modules/.bin/tsx ../../../.temp/m3-probe/concurrency-probe.mts
```

实测（2026-09-15）：1→8 路全部 100% 成功，单条摊薄 5128→734ms（6 路拐点），
8 路摊薄回升 808ms 且中位 RTT 3723ms（网关排队）——**按实测取 6 路**，吞吐 ×6。
v1 教训：探活轻请求（2s RTT）测并发失真，2 路即误判"延迟恶化"；必须用审查同量级负载。

## 加档压测补充（2026-09-15 13:28）

LEVELS 加到 [6,8,10,14,18,24] 再压：**全部 100% 成功，摊薄一路降至 255ms（24 路），未到网关硬墙**。
上轮"6 路拐点"实为小样本噪声（每档 2 轮，摊薄抖动大——同档位两轮压测差近一倍：6 路 734ms vs 1335ms）。

真实跑批折中取 12 路（24 与 6 之间，留压测波动余量）：首轮 50 条 51s（7.9s/条中位 RTT，吞吐 ~58 条/分钟）。

结论：网关吞吐极强（≤24 路无失败），真实上限更高（未再往上压，避免对共享网关施压过度影响他人）；
短脉冲压测的"拐点"不可靠，定并发以真实跑批轮次速率为准。
