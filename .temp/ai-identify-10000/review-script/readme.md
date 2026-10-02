# notree 无树包审查产物生成器

## 用途

2026-10-02 全量回填任务中，为 `ai-identify-10000` 批次的 5 个无树包（`notree/pack-002` ~ `notree/pack-006`，每包 100 条，仅 title/platform/linkStatus、无文件树）生成 AI 审查产物 `identified/pack-XXX.review.json`。

判定标准与 `.temp/ai-identify-10000/AGENT_PROTOCOL.md`「无树包特殊规则」一致：

- `match` 一律 `not_applicable`、`matchConfidence` 0、`matchEvidence` 空数组
- `works` 空数组、`suspectTree` null
- `legal` 只审标题本身：正常标题 → legal（置信 0.8/0.85）；语义擦边 → suspicious；标题明确指向色情内容 → illegal（如 pack-006 `妻子的性幻想`）
- `legalEvidence` 固定为 `["标题: <原标题>"]`，标题从输入文件原样读取

## 实现

`generate-notree-reviews.mjs` 内嵌人工判定表（shareId → [kind, legal, 置信度, 违法类目]），shareId/title 一律从输入 JSON 读取不手抄；运行时强制校验判定表与输入资源一一对应（缺失或多余立即抛错），写盘后回读复验 shareId 序列。

## 用法

```bash
node R:/frontAndBehind/.temp/ai-identify-10000/review-script/generate-notree-reviews.mjs
```

运行后向 stdout 输出每包统计行（match/legal 分布、kind 分布）。

## 状态

2026-10-02 已执行完毕，5 个产物文件生成并校验通过。此脚本为一次性回填工具，后续若协议判定标准变更需同步更新判定表。
