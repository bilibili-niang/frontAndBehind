# agent-workbench（batch-132~135 人工代理审查工作台）

2026-10-02 全量回填任务中，由审查 agent 为 batch-132/133/134/135 生成 review 产物所用的一次性工具。

## 流程

1. `node summarize.mjs` — 读取 `../batches/batch-132~135.json`，把每条资源的 treeText 压缩成
   目录结构 + 文件名模板摘要（数字串折叠为 `#`，长列表截断），写出 `digest-<batch>.txt` 供 agent 阅读。
2. agent 阅读摘要逐条判定，手写 `decisions-<batch>.json`（shareId → kind/match/legal/works 锚点）。
3. `node generate.mjs <batchId>` — 把判定与原 treeText 合并：works/legalEvidence 的路径锚点
   （`@ROOT` 或去掉根前缀的相对路径）回填为 treeText 原样行（去缩进），
   写出 `../identified/<batchId>.review.json`，并校验 25 条全覆盖、锚点全部命中。

## 文件

- `summarize.mjs` — 摘要生成器
- `generate.mjs` — 产物合成器（含锚点解析与覆盖校验）
- `digest-*.txt` — 各批次摘要（生成物）
- `decisions-*.json` — 各批次人工判定（生成物）

脚本仅服务本目录，不参与构建；产物文件名与批次 id 一一对应。
