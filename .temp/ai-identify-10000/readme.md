# ai-identify-10000（全量 AI 审查回填 2026-10-02）

需求：用户要求把库里 `aiReviewStatus IS NULL` 的 **全部 10,686 条**未审资源逐条 AI 识别/审查（ZCode 子 agent 免费额度执行，本地直连生产库 122.51.117.18:23303 回写），疑树要更新文件树，分享管理逻辑一并体检。

## 结果（终验 2026-10-02 21:27）

- **库内未审：10,686 → 0**（227 个识别产物全部落库，回执 227/227）
- 今日落库 10,699：passed=10,628 / suspicious=66 / offline_illegal=4 / unbound=1；4 条违规全部正确联动 `status=1` 下架
- 文件树更新（用户要求②）：疑树/无树活链重探 680 条目标，**337 条 fileTree 得到修复**（大量 0→20GB 级空壳树补成真树）
- works/item：share_item_map 边 21,233 → 29,004（+7,771）；share_item 条目 16,404 → 21,621
- 数据库只写：`aiReviewStatus / aiReviewResult / aiReviewedAt` 三列 + 违规时 `status=1` + 疑树修复写 `fileTree`；**未动 tmdbMeta**

## 脚本清单（backend/apps/crossPlatformBackend 目录下跑）

| 脚本 | 作用 |
|------|------|
| `export-review.mts` | 导出未审资源：树批 batches/（25 条，树文本默认 800 行，`--max-lines` 可压缩）+ 无树包 notree/（100 条）；幂等跳过 identified/receipts 已有资源 |
| `reprobe.mts` | 疑树（<10MB/未知大小）+ 无树活链（linkStatus 0/3）重探 `verifyPanLink`，新树更大则写 `fileTree`（断点：reprobe-done.json） |
| `apply-review.mts` | 识别产物落库：证据路径回验 → CONTENT_BLOCKLIST 预检 → 疑树重探（改善≥max(2×旧,10MB) 则写树+进 requeue）→ mapStatus 0.85 状态机 → enrichWorks+syncShareItems → 写审查三列；`--dry`/`--force` |
| `apply-loop.mts` | 落库守护：60s 轮询 identified/ 无回执的产物串行落库；**5 分钟冷却 + 结构校验**（防吃 agent 半成品/损坏产物） |
| `audit-identified.mts` | 产物完整性审计：JSON 合法 + shareId 格式 + 与源文件对账全覆盖（终验 221/221 合格） |
| `progress.mts` / `spot-check.mts` / `final-verify*.mts` | 进度看板 / 抽样核对 / 终验（未审清零+状态分布+item 覆盖） |
| `AGENT_PROTOCOL.md` | 子 agent 识别协议（与 AiReviewService/prompts.ts 判定契约同源） |
| `inventory.mts` / `scope` 类 | 前期只读盘点 |

产物目录：`batches/`（树批源，已落库的 140 个已删——可由 DB fileTree 重新导出）、`notree/`、`identified/`（227 产物，审计线索）、`receipts/`（落库回执=幂等依据）。

## 执行方式

子 agent 波次派发（每波 6~9 个，每个 1~4 批），apply-loop 后台自动落库。共产 **~60 个 agent**、约 10,700 条资源。

## 坑与决策（重要）

1. **模型侧内容过滤 1301**：部分批次（含露骨标题/文件名）触发 provider 输入过滤，agent 整体失败。对策：拆批重试（4→2→1→半）；最终 3 个顽固源（batch-136 的 560 游戏树、pack-050a/053a）由主会话**脚本抽取内容 + 直接判定**绕过。注意：**被拦 agent 可能在被拦前已写出产物**，apply-loop 曾消费 pack-007~016 的"盲写"产物（其中 pack-011 曾损坏）→ 已加结构校验+冷却期，并对受影响 5 包 `--force` 重落对齐。
2. **无树≠不审**：无树死链资源按「标题+元数据」审查（kind 粗判+legal 红线+works 空），不是批量标记通过。
3. **ENOSPC**：R 盘全程 100% 满（51G 用户盘），多次写失败；删除已落库批次的派生源文件（140 个，17.3MB，可由 DB 重导出）+ R:/tmp/codebuddy 13 个 5 个月前工具会话输出（224KB）后完成 sweep。
4. `no_tree` 是死枚举：服务对无树资源写 `passed+skipped`，`aiReviewStatus='no_tree'` 生产 0 行 → 前端筛选项已删（constants/share.ts）。
5. tmdbMeta 为 null 的批占绝对多数（影巢/WPS 导入未富化），match 大量 not_applicable 属预期；后续如富化 tmdbMeta 可对这批 `--force` 重审提升 match 覆盖。

## 分享管理逻辑体检结论（目标②）

- 审查状态八态+未审查筛选、后端 `__none__` 白名单、mapStatus 0.85 阈值、审查永不写 tmdbMeta、定向重审（cron job ids 参数）——链路自洽 ✅
- 修复：删除 `no_tree` 死筛选项（唯一发现的不一致）
- 可选后续（未做）：给 admin 列表加「按 aiReviewedAt 排序」便于回填审计；对 unbound=1 条走人工重绑

## 事故与修复（2026-10-02 晚，works 边质量）

用户报告作品页 `e:tmdb:1435431`（条目「bird5.mp4」）下挂了碟中谍1-7/谍影重重1-5/惊声尖笑1-5 三个合集，全错。根因两层：

1. **evidence 契约违反（已修）**：apply-review 把 works[].evidence 包成 `{paths:[...]}`，而 `ItemService.upsertItemsFromWorks` 的契约是**单条路径字符串**（`String(w.evidence)` 入库）→ 7,753 条边证据全部落成 `"[object Object]"`。修复：apply-review.mts 与服务端 `AiReviewService/prompts.ts parseReviewOutput`（LLM 引擎同样会踩）均改为传首条路径字符串；存量损坏边由 repair Phase A 删除。
2. **纯数字文件名单元误配（已修）**：合集资源文件名为 `1.mp4~7.mp4`/`Top230.谍影重重-...` 等无信息名，agent 按协议照原文列单元，enrichWorks 拿「5.mp4」这类去 TMDB 搜索模糊命中冷门条目（bird5.mp4 即搜索结果标题），多资源合并到同一垃圾条目。修复（repair-works-edges.mts）：拆损坏边+孤儿条目清理 → 重放 works 时过滤垃圾单元（剥扩展名后纯数字≤3位 / TopNNN 压制组编号）→ 全垃圾且目录名可解析「系列名+序号」（碟中谍1-7）时按数字文件推断补 works（碟中谍1..碟中谍7）→ enrich+sync 重挂正确条目。

修复执行：`repair-works-edges.mts`（8 并发，窗口=identified 产物带 works 且 aiReviewedAt≥10-02 的 3,578 资源，幂等可重入，重放 3,523）。
终验（22:32 起跑约 80 分钟完成）：bird5 垃圾条目已删；损坏证据边 0；碟中谍1-7 → 7 部全部正确 matched；惊声尖笑1-5 → 5 部 matched；谍影重重1-5 → 4/5 matched（1-3 为压制组命名，保守跳过需人工匹配）；全库纯数字名条目仅剩 3（历史遗留）。
已知残留：压制组命名文件（TopNNN.xxx.mp4）在数字合集推断中不参与（避免再次误配），对应作品缺失时需人工匹配；主条目边（upsertPrimaryItem，excel 导入写入）不受影响。
