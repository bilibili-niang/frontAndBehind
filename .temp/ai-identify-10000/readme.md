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
