# suggest 单字符关键词覆盖 hasTree 门槛修复方案

> 日期：2026-12-03
> 关联审查：`搜索速度优化逻辑审查-新建刮削路径.md`（§3.4 确认 bug）
> 引入提交：`5cd12fbb perf(share): ngram FULLTEXT 优化网盘关键词搜索`
> 状态：已实施并通过验证

## 1. 问题回顾

`findSuggestRows(keyword)`（ShareRepository）在搜索建议场景复用 `buildKeywordCondition`：

- 长词（≥ ngram token_size=2）→ `Op.and`（ngram FULLTEXT MATCH）
- **单字符** → 降级 `Op.or`（title LIKE OR tmdbMeta.originalTitle LIKE）

降级分支把 `cond[Op.or]` 直接作为 `extra[Op.or]` 传给 `buildPublicScopeWhere(extra)`。而
`buildPublicScopeWhereSync` 的合并方式是：

```ts
const { [Op.and]: extraAnd, ...rest } = extra
const where = {
  sourceType: ...,
  ...(gates.requireOnline ? { status: ONLINE } : {}),
  ...(gates.requireHasTree ? { [Op.or]: [hasTree=1, platform=MAGNET, EXISTS item_map] } : {}),
  ...rest          // ← extra 的 Op.or 在这里覆盖掉 hasTree 门槛的 Op.or
}
```

它只拆了 `Op.and`，没拆 `Op.or`。`...rest` 展开时，关键词的 `Op.or` 覆盖了 `hasTree` 门槛的
`Op.or`，导致用户敲第一个字符时（防抖 300ms 触发 suggest），搜索建议返回**无文件树/无封面的资源**，
与搜索结果列表口径不一致。

单测 `ShareServiceQuery.test.ts` 只覆盖了 `buildShareListWhere` 的长词（`Op.and`）路径，
没有覆盖 `findSuggestRows` 的单字符 + publicScope 组合，所以漏检。

## 2. 修复策略

在 `findSuggestRows` 侧修复（最小侵入，不动公共方法、不影响 rank/listWorks 调用方）：

把 `buildKeywordCondition` 的结果**整体**作为一个 `Op.and` 项交给 publicScope，而不是把内部
的 `Op.or` 摊平到 `extra` 顶层：

```ts
const cond = buildKeywordCondition(keyword)
const extra =
  cond[Op.and] || cond[Op.or] ? { [Op.and]: cond } : {}
```

`buildPublicScopeWhereSync` 对 `Op.and` 是追加（`where[Op.and] = [...extraAnd]`），不会覆盖
顶层的 `hasTree` 门槛 `Op.or`，二者形成顶层 AND。

## 3. 语义验证（关键：OR 不能退化成 AND）

| 关键词 | cond 形状 | extra 形状 | publicScope 合并结果 | 最终 SQL 语义 |
|---|---|---|---|---|
| 长词「三体」 | `{ Op.and: MATCH }` | `{ Op.and: {Op.and: MATCH} }` | `where.Op.and=[{Op.and:MATCH}]`，门槛 `Op.or` 保留 | `... AND (MATCH) AND (门槛)` ✓ |
| 单字符「沙」 | `{ Op.or: [LIKE, LIKE] }` | `{ Op.and: {Op.or:[LIKE,LIKE]} }` | `where.Op.and=[{Op.or:[LIKE,LIKE]}]`，门槛 `Op.or` 保留 | `... AND (LIKE OR LIKE) AND (门槛)` ✓ |

要点：把 `Op.or` **包进** `Op.and` 的一个元素里，OR 语义在嵌套层完整保留；若把 `[LIKE,LIKE]`
直接展开进 `Op.and` 数组会退化成 `LIKE AND LIKE`（语义错误），因此必须是 `{ [Op.and]: cond }`
整体包裹，不能是 `{ [Op.and]: cond[Op.or] }`。

## 4. 补测计划

在 `ShareServiceQuery.test.ts` 增加一组针对 `findSuggestRows` + `buildPublicScopeWhereSync` 组合的
纯逻辑测试（stub `model.findAll` 捕获 where，stub `buildPublicScopeWhere` 用固定默认 gates，零 DB）：

1. 单字符「沙」：断言 `where[Op.or]` 仍是 hasTree 门槛三项、`where[Op.and]` 含
   `{ Op.or: [title LIKE, originalTitle LIKE] }`（嵌套 OR，非摊平）
2. 长词「三体」：断言门槛 `Op.or` 保留、`Op.and` 含 MATCH literal（回归）
3. 白名单词典边界：`NGRAM_MIN_LEN` 两侧的分支都验证

## 5. 验证结果（2026-12-03 实测）

- 单测 `ShareServiceQuery.test.ts`：**17/17 通过**（原 14 + 新增 3：单字符门槛保留 / 长词 MATCH 回归 / 空词边界）。
  命令：`pnpm exec cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/ShareServiceQuery.test.ts`
- `pnpm exec tsc --noEmit`：本次改动文件**无类型错误**。输出 2 条**既有错误**且均不在本次改动范围
  （`AiQuizController.ts:22` 的 `statusCode`、`AiQuiz/index.ts:341` 的 `BusinessRateError`，两文件为 HEAD 版本无改动），未处理。
- 涉及文件：`ShareRepository.ts`、`ShareServiceQuery.test.ts`、本文档。
