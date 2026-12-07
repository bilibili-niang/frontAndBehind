# 存量 notFound 修复有效性验证报告

> 日期：2026-12-07
> 验证对象：`0e781bca`（标题清洗根治）对存量 24,372 条 `notFound` 条目的实际效力
> 方式：**只读验证**——生产 admin 接口抽样 + 本地跑项目真实源码函数 + 生产 TMDB 搜索接口拿候选
> 结论：**修复真实有效**，可恢复样本命中率从 4.2% 提升到 65.0%（净 +60.8 个百分点）

---

## 一、为什么单测不够，必须实测

单测只能证明"函数按设计跑"，证明不了"对存量那批脏数据真的有用"。本次验证回答三个单测答不了的问题：

1. 24k 条里到底有多少比例是"标题带可剥离噪声"的受害者（`recoverableNotFound` 筛得准不准）；
2. 新清洗后的查询词，在真实 TMDB 上命中率是多少；
3. 和旧逻辑比，净提升多少。

## 二、验证方法（复刻真实链路，绝不复刻判定函数）

存量恢复真实链路（`ItemEnrichJob.enrichOne` → `TmdbMetaService.enrichByTitle`）：

```
原标题 → deriveTitleVariants() → stripReleaseNoise() → TMDB 搜 movie/tv
       → guardFirstHitByTitle()（cleanName 包含 / dice≥0.3）判首位 → 命中
```

验证脚本 `.temp/verify-*.ts`：

- **判定函数全部 import 源码**，不复刻：`cleanSearchQuery`、`analyzeRecoverable`、`cleanName`（`titleMatcher.ts`）、`dice`（`utils/textSimilarity.ts`）。
  - 过程中我第一版曾复刻 `cleanName`，发现与源码差十几条正则——**这正是刚写入 AGENTS.md §15 的"禁止第二实现"的活教材**，已改为 import。
- 仅复刻编排逻辑（`stripReleaseNoise` 正则、`pickBest` 的 popularity 比较），均已逐行对照源码并注明行号。
- 对照口径：旧逻辑 = `cleanName(原标题)` 直接送 TMDB（模拟修复前弱清洗）；新逻辑 = 首选变体 `cleanSearchQuery → stripReleaseNoise`。
- 抽样：`GET /admin/share/items?matchStatus=notFound`，1~60 页各 20 条，共 **1,196 条**样本，其中 `analyzeRecoverable().recoverable=true` 的 **可恢复样本 120 条**（约 10%）。

## 三、结果

### 主验证（120 条可恢复样本，multi 搜索 + 真实守卫判定）

| 指标 | 旧逻辑 | 新逻辑 | 差值 |
|---|---:|---:|---:|
| 命中数 | 5 | 78 | +73 |
| 命中率 | 4.2% | **65.0%** | **+60.8 个百分点** |
| 仅新命中 | — | 77 | — |
| 仅旧命中 | 4 | — | 旧逻辑的 4 条多为误命中 |

### 多变体重试验证（`deriveTitleVariants` 逐个变体，命中即停）

| 指标 | 值 |
|---|---:|
| 首选变体命中 | 78（65.0%） |
| 后续变体额外救回 | 1（+0.8%） |
| 合计 | 79（**65.8%**） |

→ 说明 65% 是**准确值而非保守低估**；`deriveTitleVariants` 的后续变体几乎不起作用（原因见下）。

### 典型救回案例（旧 → 新）

| 原标题 | 旧查询词（0 命中） | 新查询词（命中） |
|---|---|---|
| `Palmer 2021 ATVP DDP5 1 -UBWEB` | `palmer atvp ddp5 1 ubweb` | `Palmer` → Palmer |
| `冲锋车 Two Thumbs Up 2015 -AilMWeb` | `冲锋车 two thumbs up ailmweb` | `冲锋车 Two Thumbs Up` → 冲锋车 |
| `热泪伤痕 Dolores Claiborne 1995 -CSWEB` | 带水印整串 | `热泪伤痕 Dolores Claiborne` → 热泪伤痕 |
| `黑豹2 HDR` | `黑豹2 hdr` | `黑豹2` → 黑豹2 |
| `封神第一部：朝歌风云 HDR` | `封神 朝歌风云 hdr` | `封神第一部：朝歌风云` → 命中 |

## 四、未命中的 42 条：残留问题分类

| 类型 | 样例 | 清洗后仍残留 | 性质 |
|---|---|---|---|
| 季词未剥 | `看不见的城市 ... 第1季`、`死前欲望清单 HDR 第1季` | `第1季` | **可低成本修**——`cleanTitle.ts` 已有季词正则，`cleanSearchQuery` 未复用 |
| 中文技术词未剥 | `钢琴家 HDR 杜比视界` | `杜比视界` | **可低成本修**——TECH_TOKENS 只有 `hdr`/`dolby`，无中文"杜比视界" |
| 平台词未剥 | `普通人 ... Viu -ZmWeb`、`Radiance 2017 NowPlayer` | `Viu`/`NowPlayer` | 可修，词表补齐 |
| 英文段拖累中文 | `鸟女 Sisters in Arms` | 整串搜 0，单独搜"鸟女"命中 11 条 | **策略问题**——中英双语标题应优先中文段 |
| 非中英语种 | `7인의 부활`、`東京リベンジ`、`Чингисийн` | `cleanName` 白名单只留中英数字，韩/日/俄被切碎 | 需改 `cleanName`，影响面大，谨慎 |
| 拼音标题 | `Shou Hu Jie Fang Xi` | 搜不到中文片 | 硬伤，非清洗可解 |
| TMDB 无片源 | `暂无出口`→只有"无处可逃" | — | 数据源真实缺失，正确行为 |

**关于"后续变体几乎无效"**：`deriveTitleVariants` 的 `stripped` 变体只作用于**原始标题**，不作用于 `cleanSearchQuery` 结果。所以"看不见的城市 ... 第1季"的变体是 `["...第1季", "...第1季", "...第1"]`——季词永远剥不干净，兜底失效。

## 五、结论与建议

**直接回答用户问题：新修复对存量数据真的有用。** 65% 的可恢复样本能被救回，相比修复前的 4.2% 是数量级提升。按此比例保守估算，24,372 条中若约 10% 是"标题带噪声"受害者（本次抽样口径），则约 **2,400 条可救回，实际能命中约 1,560 条**。

建议的操作顺序：

1. **先手工验证再批量执行**：调 `GET /admin/share/items/recoverable-notfound` 预览清单，抽查十几条，确认判定质量；
2. **分批重刮**：管理员勾选后走 `POST /admin/share/items/enrich`，每批不超过 500 条（`ITEM_ENRICH_MAX`），观察 WS 进度里的 `enriched/notFound` 比例；
3. **可选补强**（不在本次修复范围，需另立需求）：给 `cleanSearchQuery` 补 ① 复用 `cleanTitle` 季词正则 ② 中文技术词"杜比视界"等 ③ 中英双语时优先中文段。预计可把命中率从 65% 推到 70%+。

## 六、补强：季词与中文技术词（2026-12-07 二次提交）

用户要求"顺手补掉"第四节的同一根因残留（季词未剥、中文技术词未入表）。遵循 AGENTS.md §15 单一真源：

- **季词**：把 `cleanTitle` 第 5 步循环内的三条季词正则抽成模块级 `stripSeasonTokens()`，`cleanTitle` 与 `cleanSearchQuery` 共用——不再复制正则。`cleanTitle` 既有行为不变（同正则、同顺序、同循环位置）。
- **中文技术词**：`TECH_TOKENS` 补 `杜比视界/杜比全景声/杜比/臻彩视界/原盘/杜比音效`，`cleanSearchQuery` 复用同一 `TECH_RE`，零复制。
- 测试：更新 1 条旧断言（"末日地堡 第3季"现在剥为"末日地堡"，符合实测），新增 2 组补强用例；相关单测 **43/43**、typecheck、lint 通过。

### A/B 隔离验证（排除样本池变化的干扰）

补强后重跑第四节的大样本脚本，整体命中率从 65.0% "掉"到 52.5%——**这是假象**：剥季词让更多"第N季"标题（含大量防爬混淆垃圾，本就救不回）进入 `recoverable` 池，前 120 条样本构成变了，不能直接比。

改用 A/B 隔离脚本 `.temp/verify-fix-ab.ts`：固定 80 条标题含「第N季/杜比视界」的 notFound，唯一变量是清洗函数（旧版逐字保留作对照，判定/搜索完全一致）：

| 指标 | 旧版清洗 | 补强后 |
|---|---:|---:|
| 命中数 | 0 | **11** |
| 救回 | — | 11 |
| 倒退 | — | **0** |

典型救回：`钢琴家 HDR 杜比视界`（杜比视界→钢琴家）、`看不见的城市 ... 第1季`、`末日地堡 第3季`、`笑傲江湖 杜比视界`、`武动乾坤 第7季`。

**结论**：补强真实有效、零倒退。第四节的 65% 与本节 A/B 的 11/80 口径不同（前者整体可恢复池、后者季词/技术词子集），不可直接相减。

## 七、验证产物

- 脚本：`.temp/verify-notfound-recovery.ts`（主验证）、`verify-large-sample.ts`（大样本）、`verify-multivariant.ts`（多变体）、`verify-missed-diag.ts`（未命中诊断）、`verify-fix-ab.ts`（补强 A/B 隔离）、`probe-cleaned-miss.ts` / `probe-derive-variants.ts`（残留分析）。
- 全程**未对生产做任何写操作**；仅登录 + 只读查询 + 搜索接口。

## 八、教训：数字变化先查口径再下结论

补强后"命中率下降"的第一反应可能是回滚。但先查了样本池构成，才发现是 `recoverable` 判定随清洗能力变化而纳入了新样本——**同一指标名，样本池不同，数字不可比**。这与"单一真源"是同一类严谨性问题：数字要有可追溯的口径，不能只看表面趋势。

## 九、下一轮：多语种混排标题的 CJK 主体段兜底

第四节的残留里，韩日俄语种与中英双语其实是**同一根因**：标题是"中文译名 + 外文原名"混排，整串送 TMDB 常 0 命中，单独中文段能命中（实测「鸟女 Sisters in Arms」整串 0、单独「鸟女」命中 11 条）。拼音标题（`Shou Hu Jie Fang Xi`）无 CJK 段，是硬伤，明确放弃。

### 先验证再改（A/B 隔离）

- `.temp/verify-cjk-segment.ts`：90 条混排样本，对比"整串查询"vs"CJK 段查询"——整串 46.7%、CJK 段 65.6%，但**有 2 条倒退**（「看不见的城市」「不要抬头 Don't Look Up」整串命中、CJK 段不中）。
- **关键决策**：绝不替换，只**追加变体**。`deriveTitleVariants` 本就是逐个尝试、命中即停——把 CJK 段放队列末尾，整串先命中那 2 条根本走不到兜底，规避倒退。

### 实现

- `ItemEnrichJob.ts` 新增导出纯函数 `cjkPrimarySegment(q)`：取最长纯 CJK 连续段（≥2 字），假名/谚文/西里尔/拉丁不进段（避免「東京リベンジ」把假名带进查询词）。
- `deriveTitleVariants` 末尾追加 CJK 段变体（去重、无 CJK 段不加）。
- 单测 5 例（混排/纯中文/纯外文/日文汉字/去重）+ 全部相关 **48/48**、typecheck、lint 通过。

### 复验（`.temp/verify-variant-ab.ts`，真实多变体命中即停）

| 指标 | 旧变体队列 | 加 CJK 兜底 |
|---|---:|---:|
| 命中率 | 46.7% | **67.8%** |
| 救回 | — | 19 条 |
| 倒退 | — | **0** |

典型救回：`普通人 Ordinary Person`、`鸟女 Sisters in Arms`、`东京复仇者2 ... 東京リベンジ`、`星球大战3：绝地归来 Star Wars...`、`魔性之线DEVIL'S LINE デビルズライン`、`大王饶命3`。

**结论**：多变体兜底策略真实有效、零倒退。剩下的纯外文/拼音标题无 CJK 信号，属数据源能力边界，不再追。

## 十、生产批量重刮执行结果（用户批准后）

前面各节均为只读验证；本节是用户明确批准后的**生产写操作**，只调用既有 `POST /admin/share/items/enrich`，未新增写接口、未直接改库。

### 前置修复（实测暴露的两个问题）

1. `GET /admin/share/items/recoverable-notfound` 被 `GET /admin/share/items/:id` 抢占，Swagger 有登记但生产实测返回「条目不存在」。将方法声明提前到详情路由之前，commit `b59a78ca`。
2. 预览单次上限 500 条，已处理的失败条目会永久占满首批，长尾无法触达。给 `listRecoverableNotFound` 加 `offset`（按可恢复结果集分页），controller 透传，commit `7f650f5c`。

### 执行方式

运维脚本 `.temp/share-notfound-reclip/run.mjs`（gitignore，不入库）：`preview` / `trial` / `full` 三模式；用本地 `processed.json` 去重，避免失败条目反复重刮。完成判定改为**轮询服务端单任务锁**——用不存在的 32 位 ID 调 enrich，`reused=true` 表示仍在运行，`jobId=''` 表示空闲，零写入；规避了单条小任务在 WS 订阅建立前就完成导致 finished 事件丢失的竞态。对生产部署重启造成的瞬时 502 加 5 次重试。

期间其他会话推送触发了两次后端自动部署（11:54、13:57 及后续），脚本均已重试续跑；被重启打断的批次因未标记完成而自动重入。

### 最终数据

| 项 | 数值 |
|---|---:|
| 试跑 | 20 条：17 命中、3 未命中、0 失败 |
| 去重后累计处理 | **3911 条** |
| 写后 `matched` | **2247 条（57.5%）** |
| 写后仍 `notFound` | 1664 条 |
| 任务失败 | 0 |
| 生产剩余可恢复 notFound | 1664（均为重刮仍未命中，已全部尝试过一遍） |

写后状态由生产库只读统计（`share_item.id IN (...)` 分组 `matchStatus`）核对，3911 条全部命中数据库行，无遗漏。

**残留说明**：池内混有软件、有声书、合集类标题（如 Adobe Photoshop、雅思真题、漫威合集），TMDB 无对应实体或只能命中相近条目；这批属于数据源边界，若需纠正应在管理端人工重匹配，不建议继续自动刮。
